from datetime import datetime, UTC
from fastapi import HTTPException
import re

def validate_password(password: str):
    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters long."
        )

    if not re.search(r"[A-Z]", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least one uppercase letter."
        )

    if not re.search(r"[a-z]", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least one lowercase letter."
        )

    if not re.search(r"\d", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least one number."
        )

    if not re.search(r"[!@#$%^&*(),.?\":{}|<>_\-+=/\\[\]~`';]", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least one special character."
        )

def validate_username(username: str):
    clean_username = username.strip().lower()
    if clean_username.isdigit():
        raise HTTPException(400, "Include a letter or underscore to distinguish your username from a roll number.")
    if len(clean_username) < 3:
        raise HTTPException(status_code=400,detail="Username must be at least 3 characters long.")

    if len(clean_username) > 30:
        raise HTTPException(status_code=400, detail="Username must be at most 30 characters long.")

    if not re.fullmatch(r"^[a-z0-9_.]+$", clean_username):
        raise HTTPException(status_code=400, detail="Username can only contain letters, numbers, periods (.) and underscores (_).")

    if ".." in clean_username:
        raise HTTPException(status_code=400, detail="Username must not contain consecutive periods.")

    if clean_username.startswith("."):
        raise HTTPException(status_code=400, detail="Username must not start with a period.")

    if clean_username.endswith("."):
        raise HTTPException(status_code=400, detail="Username must not end with a period.")


def validate_email(college_email: str):
    if not college_email:
        raise HTTPException(status_code=400, detail="College email is required.")

    if college_email != college_email.strip():
        raise HTTPException(status_code=400, detail="College email cannot contain leading or trailing spaces.")

    email_clean = college_email.strip().lower()
    local_part, sep, domain = email_clean.partition("@")

    if not sep or domain != "ipec.org.in":
        raise HTTPException(
            status_code=400,
            detail="College email must end with '@ipec.org.in' (e.g. 2300300100032@ipec.org.in)."
        )

    if not local_part.isascii() or not local_part.isdigit():
        raise HTTPException(
            status_code=400,
            detail="College email must contain your numeric student ID or roll number (e.g. 592603@ipec.org.in or 2100300100045@ipec.org.in)."
        )

    # IPEC Student Roll Number / College Email validation:
    # 1. AKTU Affiliated batches (3rd & 4th Year): 13 digits, digits 3-6 must be college code "0030"
    # 2. Autonomous batches (1st & 2nd Year): Admitted 2023 onwards (batch prefix 23, 24, 25, 26), 8-14 numeric digits
    # 3. Junior/Autonomous ERP Student ID format: 5 to 7 digits (e.g. 592603@ipec.org.in or 578595@ipec.org.in)
    # 4. Legacy alumni batches: 10 digits, digits 3-5 must be college code "030"
    is_valid_aktu_13 = len(local_part) == 13 and local_part[2:6] == "0030"
    is_valid_aktu_10 = len(local_part) == 10 and local_part[2:5] == "030"
    is_valid_autonomous = (
        len(local_part) >= 8
        and len(local_part) <= 14
        and local_part[:2] in {"23", "24", "25", "26"}
    )
    is_valid_student_id = len(local_part) >= 5 and len(local_part) <= 7

    if not (is_valid_aktu_13 or is_valid_aktu_10 or is_valid_autonomous or is_valid_student_id):
        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid college email format. Must be your official IPEC student email ending in @ipec.org.in "
                "(e.g. 592603@ipec.org.in for 1st/2nd years or 2100300100045@ipec.org.in for seniors)."
            )
        )

def validate_standing(email: str, roll: str, course: str, year: str, year_back: bool) -> None:
    validate_email(email)
    validate_email(f"{roll}@ipec.org.in")
    student_id = email.split("@")[0]
    if student_id != roll and len(student_id) > 7:
        raise HTTPException(400, "Use the roll number from your college email.")
    years = ["1st Year", "2nd Year", "3rd Year", "4th Year"]
    duration = 4 if course == "B.Tech" else 2
    if len(student_id) <= 7 and year not in years[:2]:
        raise HTTPException(400, "Use your university roll number and college email for senior or alumni registration.")
    if len(roll) <= 7:
        if roll != student_id:
            raise HTTPException(400, "Use the student ID from your college email.")
        return
    now = datetime.now(UTC)
    standing = now.year - (now.month < 7) - (2000 + int(roll[:2])) + 1
    if year == "Alumni":
        if standing > duration and (len(roll) == 10 and roll[2:5] == "030" or
                                     len(roll) == 13 and roll[2:6] == "0030"):
            return
    elif year in years[:duration]:
        claimed = years.index(year) + 1
        if claimed >= 3 and not (len(roll) == 13 and roll[2:6] == "0030"):
            raise HTTPException(400, "Use the 13-digit AKTU roll number on your ID.")
        if (claimed == standing and not year_back) or (year_back and claimed < standing):
            return
    raise HTTPException(400, "Check your admission batch, course, year and year-back selection.")


def validate_link(value: str | None, domain: str | None = None) -> str | None:
    from urllib.parse import urlsplit

    if not value:
        return None
    try:
        url = urlsplit(value.strip())
        if (url.scheme == "https" and url.hostname and not url.username and not url.password
                and url.port in (None, 443) and "\\" not in value
                and (not domain or url.hostname in (domain, "www." + domain))):
            return url._replace(netloc=url.hostname.removeprefix("www.") if domain else url.hostname,
                                path=url.path or "/").geturl()
    except ValueError as exc:
        raise HTTPException(400, "Enter a valid HTTPS link.") from exc
    raise HTTPException(400, f"Enter an HTTPS link to {domain or 'a valid website'}.")
