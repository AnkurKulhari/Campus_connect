"""Create one synthetic account in an isolated local test database."""
from getpass import getpass
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.auth.security import get_password_hash
from app.auth.validators import validate_password
from app.database.session import SessionLocal, engine
from app.models import User


if __name__ == "__main__":
    url = engine.url
    if (url.host not in ("localhost", "127.0.0.1") or url.query
            or not url.database or not url.database.endswith("_test")):
        sys.exit("Use a local database ending in _test.")
    password = getpass("New demo password: ")
    validate_password(password)
    with SessionLocal.begin() as db:
        db.add(User(username="demo_student", full_name="Demo Student",
                    college_email="999999@ipec.org.in", roll_number="999999",
                    hashed_password=get_password_hash(password), is_verified=True,
                    is_id_verified=True, course="B.Tech", branch="CSE", year="1st Year"))
    print("Created demo_student.")
