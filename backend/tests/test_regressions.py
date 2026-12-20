"""Offline tests with synthetic users. Providers are never contacted."""
import asyncio
import io
import json
import ssl
import os
import secrets
import shutil
import unittest
from datetime import UTC, datetime
from unittest.mock import Mock, patch

from fastapi import BackgroundTasks, HTTPException
from fastapi.exceptions import RequestValidationError
from PIL import Image, ImageDraw, ImageFont
from pydantic import ValidationError
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from starlette.requests import Request

os.environ["SECRET_KEY"] = secrets.token_urlsafe(48)
os.environ["DATABASE_URL"] = "postgresql://localhost/unused_test"

from app.auth.jwt import create_access_token, get_current_user
from app.auth.validators import validate_link, validate_standing
from app.database.session import Base
from app.main import app, health_check, validation_error_handler
from app.routers import auth as auth_routes, clubs
from app.schemas.club import ClubRegisterRequest, ClubUpdateRequest, ClubMemberAddRequest, TransferPresidencyRequest
from app.services.notification_service import get_unread_count, mark_all_as_read
from app.models import Conversation, Message, User, PasswordResetRequest, PendingRegistration, Post
from app.schemas.auth import ForgotPassword, ResetPassword, UserCreate, VerifyEmail
from app.schemas.message import MessageStart
from app.schemas.post import PostCreate
from app.schemas.user import UserProfileResponse, UserProfileUpdate
from app.services import auth_service as auth, message_service as chat, post_service as posts
from app.services.comment_service import get_comments
from app.services.like_service import toggle_like
from app.services.user_service import get_user_profile, search_users, update_my_profile
from app.utils import id_cache, id_verification, moderation, email
from app.utils.otp import otp_verifier


class CampusTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, autoflush=False, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)
        # SQLite drops timezone information on load. Match PostgreSQL's UTC timestamps.
        @event.listens_for(self.db, "loaded_as_persistent")
        def restore_timezone(session, record):
            if isinstance(record, (PendingRegistration, PasswordResetRequest)):
                record.otp_expires_at = record.otp_expires_at.replace(tzinfo=UTC)
                record.last_otp_sent_at = record.last_otp_sent_at.replace(tzinfo=UTC)

        self.users = [User(id=i, username=f"student{i}", full_name=f"Student {i}", is_year_back=i == 2,
                           college_email=f"{100000 + i}@ipec.org.in", is_verified=True, is_id_verified=True,
                           hashed_password="unused") for i in range(1, 52)]
        self.db.add_all(self.users)
        self.db.commit()
        self.me = self.users[0]

    def test_private_profile_projection_and_query_budget(self):
        peer = get_user_profile("student2", 1, self.db)
        self.assertNotIn("is_year_back", UserProfileResponse.model_validate(peer).model_dump())
        self.assertNotIn("roll_number", peer)
        self.assertTrue(get_user_profile("student2", 2, self.db)["is_year_back"])
        calls = Mock()
        event.listen(self.engine, "before_cursor_execute", calls)
        data = search_users("student", None, None, 1, 50, 1, self.db)
        self.assertEqual(len(data["users"]), 50)
        self.assertLessEqual(calls.call_count, 3)

    def test_profile_update(self):
        self.me.bio = "Hello"
        update_my_profile(self.me, UserProfileUpdate(bio=None), self.db)
        self.assertIsNone(self.me.bio)
        with self.assertRaises(ValidationError):
            UserProfileUpdate(profile_picture="https://example.org/test")
        with self.assertRaises(HTTPException):
            update_my_profile(self.me, UserProfileUpdate(full_name="Different Name"), self.db)
        with self.assertRaises(HTTPException):
            validate_link("https://example.org/linkedin.com/", "linkedin.com")
        self.assertEqual(validate_link("https://www.linkedin.com/in/student", "linkedin.com"),
                         "https://linkedin.com/in/student")

    def test_conversations_and_receipts(self):
        self.db.add_all([Conversation(id=i-1, user1_id=1, user2_id=i) for i in range(2, 52)])
        self.db.add_all([Message(id=i, sender_id=2, receiver_id=1, conversation_id=1, content=str(i),
                                 created_at=datetime(2026, 1, 1, tzinfo=UTC)) for i in range(1, 102)])
        self.db.commit()
        calls = Mock()
        event.listen(self.engine, "before_cursor_execute", calls)
        rows = chat.list_conversations(self.me, self.db)
        self.assertEqual(len(rows), 50)
        self.assertEqual(calls.call_count, 1)
        self.assertEqual(next(c for c in rows if c["id"] == 1)["last_message"]["id"], 101)
        page = chat.get_conversation_messages(1, self.me, self.db)
        self.assertEqual([m.id for m in page], list(range(52, 102)))
        self.assertEqual(chat.get_total_unread_count(self.me, self.db), 101)
        chat.mark_messages_read(1, [m.id for m in page], self.me, self.db)
        self.assertEqual(chat.get_total_unread_count(self.me, self.db), 51)
        self.assertEqual(chat.get_conversation_messages(1, self.me, self.db, before=52)[-1].id, 51)
        with self.assertRaises(HTTPException):
            chat.get_conversation_messages(1, self.users[2], self.db)
        chat.block_user("student2", self.me, self.db)
        with self.assertRaises(HTTPException):
            chat.send_message(1, "hello", self.me, self.db)
        chat.unblock_user("student2", self.me, self.db)
        self.assertEqual(chat.send_message(1, "hello", self.me, self.db).receiver_id, 2)
        with self.assertRaises(ValidationError):
            MessageStart(message="a" * 2001)

    def test_post_retry_and_quarantine(self):
        def publish(key):
            return posts.create_post(PostCreate(content="Campus event"), [], self.me, self.db, submission_id=key)
        post = publish("a")
        self.assertEqual(post.id, publish("a").id)
        self.assertNotEqual(post.id, publish("b").id)
        post.is_hidden = True
        self.db.commit()
        with self.assertRaises(HTTPException):
            posts.get_post(post.id, 2, self.db)
        with self.assertRaises(HTTPException):
            toggle_like(post.id, self.users[1], self.db)
        with self.assertRaises(HTTPException):
            get_comments(post.id, 1, 50, self.db)
        posts.delete_post(post.id, self.me, BackgroundTasks(), self.db)

    def test_failed_upload_cleanup(self):
        asset = {"url": "example", "public_id": "test", "media_type": "image"}
        with (
            patch.object(posts, "upload_media", side_effect=[asset, HTTPException(400)]),
            patch.object(posts, "delete_media") as cleanup,
        ):
            with self.assertRaises(HTTPException):
                posts.create_post(PostCreate(), [Mock(), Mock()], self.me, self.db)
        cleanup.assert_called_once_with("test", "image")
        self.assertIsNone(self.db.scalar(select(Post)))

    def test_security_boundaries(self):
        paths = app.openapi()["paths"]
        self.assertNotIn("/auth/test-email", paths)
        for path, methods in paths.items():
            if not path.startswith("/auth/") and path not in ("/", "/health"):
                for op in methods.values():
                    self.assertTrue(op.get("security"), path)
        for address in ("100001@gmail.com", " 100001@ipec.org.in", "name@ipec.org.in"):
            with self.assertRaises(HTTPException) as error:
                ForgotPassword(college_email=address)
            self.assertEqual(error.exception.status_code, 400)
        with self.assertRaises(HTTPException):
            validate_standing("100001@ipec.org.in", "100001", "B.Tech", "4th Year", False)
        with self.assertRaises(HTTPException):
            validate_standing("2300300100032@ipec.org.in", "2400300100032", "B.Tech", "3rd Year", False)
        db = Mock()
        db.execute.side_effect = RuntimeError("private details")
        with self.assertLogs(level="ERROR"):
            result = health_check(db)
        self.assertEqual(result.status_code, 503)
        self.assertNotIn(b"private", result.body)

    def test_academic_standing(self):
        with patch("app.auth.validators.datetime") as clock:
            clock.now.return_value = datetime(2026, 9, 1, tzinfo=UTC)
            for roll, year in [("26001234", "1st Year"), ("25001234", "2nd Year"),
                               ("2400300100032", "3rd Year"), ("2300300100032", "4th Year"),
                               ("1803012345", "Alumni")]:
                validate_standing(f"{roll}@ipec.org.in", roll, "B.Tech", year, False)
            validate_standing("234567@ipec.org.in", "25001234", "B.Tech", "2nd Year", False)
            validate_standing("2300300100032@ipec.org.in", "2300300100032", "B.Tech", "3rd Year", True)
            with self.assertRaises(HTTPException):
                validate_standing("234567@ipec.org.in", "2300300100032", "B.Tech", "4th Year", False)
            with self.assertRaises(HTTPException):
                validate_standing("25001234@ipec.org.in", "25001234", "B.Tech", "3rd Year", False)

    def test_validation_error_redaction(self):
        error = RequestValidationError([{"loc": ("body", "otp"), "msg": "Invalid OTP",
                                         "type": "string_pattern_mismatch", "input": "private-value"}])
        result = asyncio.run(validation_error_handler(Request({"type": "http"}), error))
        self.assertEqual(result.status_code, 422)
        self.assertNotIn(b"private-value", result.body)
        self.assertIn(b"Invalid OTP", result.body)

    def test_club_fields_ownership_and_notifications(self):
        self.me.year = "3rd Year"
        club = clubs.register_club(ClubRegisterRequest(
            name="Chess Society", slug="chess", declaration_accepted=True, tagline="Meet weekly",
            description="Open to all", website_url="https://example.org"
        ), self.me, self.db)
        with self.assertRaises(HTTPException):
            clubs.update_club(club.slug, ClubUpdateRequest(tagline="Changed"), self.users[1], self.db)
        with self.assertRaises(HTTPException):
            clubs.update_club(club.slug, ClubUpdateRequest(logo_url="https://example.org/image"), self.me, self.db)
        with self.assertRaises(ValidationError):
            ClubMemberAddRequest(username="student2", role="PRESIDENT")
        cleared = clubs.update_club(club.slug, ClubUpdateRequest(tagline=None, description=None), self.me, self.db)
        self.assertIsNone(cleared.tagline)
        self.assertIsNone(cleared.description)
        self.assertEqual(cleared.website_url, "https://example.org/")
        result = clubs.transfer_presidency(club.slug, TransferPresidencyRequest(new_president_id=2), self.me, self.db)
        self.assertEqual(result.owner_id, 2)
        mark_all_as_read(1, self.db)
        self.assertEqual(get_unread_count(2, self.db), 1)
        mark_all_as_read(2, self.db)
        self.assertEqual(get_unread_count(2, self.db), 0)

    def test_existing_student_reverification_preserves_account(self):
        student = self.me
        student.is_id_verified = False
        student.hashed_password = auth.get_password_hash("Test-passWord42")
        self.db.commit()
        address = student.college_email
        token = id_cache.store_cached_id_card(b"scan", "Test Student", "100001", address, "1st Year")
        self.addCleanup(id_cache.pop_cached_id_card, token)
        data = UserCreate(college_email=address, full_name="Test Student", username=student.username,
                          roll_number="100001", course="B.Tech", branch="CSE", year="1st Year",
                          id_card_url=token, password="Wrong-passWord42")
        with self.assertRaises(HTTPException):
            auth.register_user(data, BackgroundTasks(), self.db)
        data.password = "Test-passWord42"
        with patch.object(auth, "generate_otp", return_value="005432"):
            auth.register_user(data, BackgroundTasks(), self.db)
        confirm = VerifyEmail(college_email=address, otp="005432")
        with patch.object(auth, "upload_media_bytes", return_value="private-id"):
            verified = auth.verify_email_service(confirm, self.db)
        self.assertEqual(verified["user"].id, 1)
        self.assertTrue(verified["user"].is_id_verified)

    def test_verified_email_transport_and_sender(self):
        with (
            patch.object(email.settings, "BREVO_API_KEY", "test"),
            patch.object(email.settings, "RESEND_API_KEY", "test"),
            patch.object(email.settings, "RESEND_FROM_EMAIL", "verify@example.org"),
            patch.object(email.urllib.request, "urlopen") as deliver,
        ):
            deliver.return_value.__enter__.return_value.status = 201
            self.assertTrue(email.send_via_brevo("delivered@resend.dev", "000000"))
            self.assertTrue(email.send_via_resend("delivered@resend.dev", "000000"))
            for call in deliver.call_args_list:
                tls = call.kwargs["context"]
                self.assertEqual(tls.verify_mode, ssl.CERT_REQUIRED)
                self.assertTrue(tls.check_hostname)
                self.assertGreater(tls.cert_store_stats()["x509_ca"], 0)
            payload = json.loads(deliver.call_args.args[0].data)
            self.assertEqual(payload["from"], "CampusConnect <verify@example.org>")

    def test_otp_delivery_logs(self):
        with (
            patch.object(email, "send_via_brevo", return_value=False),
            patch.object(email, "send_via_resend", return_value=False),
            self.assertLogs(email.logger, level="INFO") as messages,
        ):
            email.send_otp_email(self.me.college_email, "005432")
        self.assertNotIn("005432", str(messages.output))
        self.assertNotIn(self.me.college_email, str(messages.output))

    def test_reset_revokes_sessions(self):
        request = Request({"type": "http", "headers": []})
        token = create_access_token(self.me)
        self.assertEqual(get_current_user(request, token, self.db).id, 1)
        value = self.me.college_email
        reset = PasswordResetRequest(college_email=value, otp=otp_verifier("reset", value, "005432"))
        self.db.add(reset)
        self.db.commit()
        auth.reset_password_service(ResetPassword(college_email=value, otp="005432",
                                                  new_password="Test-passWord42"), self.db)
        with self.assertRaises(HTTPException):
            get_current_user(request, token, self.db)
        self.assertIsNone(self.db.scalar(select(PasswordResetRequest)))

    def test_challenge_limits(self):
        for model in (PendingRegistration, PasswordResetRequest):
            fields = {} if model is PasswordResetRequest else dict(username="pending", hashed_password="unused",
                                                                   full_name="Test Student")
            record = model(college_email="234567@ipec.org.in", otp="x" * 64, **fields)
            self.db.add(record)
            self.db.commit()
            for _ in range(5):
                with self.assertRaises(HTTPException):
                    auth._check_otp(record, "000000", self.db)
            self.assertIsNone(self.db.scalar(select(model)))

    def test_registration_expiry_and_retry(self):
        address = "234567@ipec.org.in"
        token = id_cache.store_cached_id_card(b"scan", "Test Student", "234567", address, "1st Year")
        self.addCleanup(id_cache.pop_cached_id_card, token)
        data = UserCreate(college_email=address, full_name="Test Student", username="new_student",
                          roll_number="234567", course="B.Tech", branch="CSE", year="1st Year",
                          id_card_url=token, password="Test-passWord42")
        with patch.object(auth, "generate_otp", return_value="005432"):
            auth.register_user(data, BackgroundTasks(), self.db)
        record = self.db.scalar(select(PendingRegistration))
        self.assertNotEqual(record.otp, "005432")
        confirm = VerifyEmail(college_email=address, otp="005432")
        with patch.object(auth, "upload_media_bytes", side_effect=[HTTPException(502), "private-id"]) as upload:
            with patch.object(id_cache.time, "monotonic", return_value=float("inf")):
                with self.assertRaises(HTTPException):
                    auth.verify_email_service(confirm, self.db)
            upload.assert_not_called()
            with self.assertRaises(HTTPException):
                auth.verify_email_service(confirm, self.db)
            verified = auth.verify_email_service(confirm, self.db)
            self.assertTrue(verified["user"].is_id_verified)
            self.assertNotIn(token, id_cache._CACHE)

    @unittest.skipUnless(shutil.which("tesseract"), "Requires the Tesseract OCR runtime")
    def test_real_document_ocr(self):
        image = Image.new("RGB", (1200, 510), "white")
        draw = ImageDraw.Draw(image)
        font = ImageFont.load_default(size=48)
        for i, line in enumerate(["IPEC TEST ONLY", "Name: Test Student", "Enrollment: 2300300100032", "4th Year"]):
            draw.text((40, 45 + 100 * i), line, font=font, fill="black")
        buf = io.BytesIO()
        image.save(buf, format="PNG")
        fields = (buf.getvalue(), "Test Student", "2300300100032", "2300300100032")
        valid, reason = id_verification.verify_id_card_name(*fields, "4th Year", year_back=True)
        self.assertTrue(valid, reason)
        self.assertFalse(id_verification.verify_id_card_name(*fields, "3rd Year", year_back=True)[0])

    def test_multipart_document_upload(self):
        document = io.BytesIO()
        Image.new("RGB", (80, 80), color="white").save(document, "PNG")
        fields = dict(full_name="Test Student", roll_number="234567", college_email="234567@ipec.org.in",
                      year="1st Year", is_year_back="false")
        body = b"".join(
            f'--form\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
            for key, value in fields.items()
        )
        body += (b'--form\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\n'
                 b'Content-Type: image/png\r\n\r\n' + document.getvalue() + b'\r\n--form--\r\n')

        async def receive():
            return {"type": "http.request", "body": body, "more_body": False}

        request = Request({"type": "http", "headers": [(b"content-type", b"multipart/form-data; boundary=form")]},
                          receive=receive)
        with (
            patch.object(auth_routes, "enforce_rate_limit"),
            patch.object(auth_routes, "assert_safe_image") as scan,
            patch.object(id_verification, "extract_text_from_image", return_value="IPEC Test Student 234567 1st Year"),
        ):
            result = asyncio.run(auth_routes.upload_id_card(request))
        token = result["temp_token"]
        self.addCleanup(id_cache.pop_cached_id_card, token)
        self.assertTrue(token.startswith("temp_id_"))
        scan.assert_called_once_with(document.getvalue(), "College ID Card")
        self.assertEqual(id_cache.get_cached_id_card(token, "Test Student", "234567",
                         fields["college_email"], "1st Year")["bytes"], document.getvalue())
        with self.assertRaises(HTTPException):
            id_cache.get_cached_id_card(token, "Test Student", "234567", fields["college_email"], "2nd Year")

    def test_moderation_and_document(self):
        for text in ["Branding workshop", "Parachute design", "Kamini Sharma", "Chutney festival", "Ankur Kulhari"]:
            self.assertFalse(moderation.is_explicit_text(text)[0], text)
        for text in ["chut_ka_saudagar", "Ankur raand", "Mera lund chus lo", "ankurraand", "chutkasaudagar"]:
            self.assertTrue(moderation.is_explicit_text(text)[0], text)
        buf = io.BytesIO()
        Image.new("RGB", (32, 32)).save(buf, "PNG")
        with patch.object(id_verification.subprocess, "run", side_effect=FileNotFoundError):
            with self.assertRaises(HTTPException) as error:
                id_verification.extract_text_from_image(buf.getvalue())
            self.assertEqual(error.exception.status_code, 503)
        with patch.object(id_verification, "extract_text_from_image", return_value="IPEC Test Student 234567 1st Year"):
            for name, expected in [("Test Student", True), ("Test Other", False)]:
                matched, _ = id_verification.verify_id_card_name(buf.getvalue(), name, "234567", "234567", "1st Year")
                self.assertEqual(matched, expected)
        with patch.object(moderation, "get_nude_detector") as detector:
            detector.return_value.detect.side_effect = RuntimeError()
            with self.assertRaises(HTTPException) as error:
                moderation.assert_safe_image(buf.getvalue())
            self.assertEqual(error.exception.status_code, 503)
