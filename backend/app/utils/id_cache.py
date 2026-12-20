import secrets
import time
from threading import Lock, Timer
from fastapi import HTTPException

CACHE_TTL_SECONDS = 900
MAX_CACHE_BYTES = 64 * 1024 * 1024
_CACHE: dict[str, dict] = {}
_lock = Lock()


def store_cached_id_card(file_bytes: bytes, full_name: str, roll_number: str, email: str, year: str, year_back: bool = False) -> str:
    token = f"temp_id_{secrets.token_urlsafe(24)}"
    with _lock:
        if len(_CACHE) >= 128 or sum(len(item["bytes"]) for item in _CACHE.values()) + len(file_bytes) > MAX_CACHE_BYTES:
            raise HTTPException(503, "Verification is busy. Please retry in a few minutes.")
        expiry = Timer(CACHE_TTL_SECONDS, pop_cached_id_card, args=(token,))
        expiry.daemon = True
        _CACHE[token] = {"bytes": file_bytes, "identity": (full_name.strip().casefold(), roll_number, email, year, year_back),
                         "expires_at": time.monotonic() + CACHE_TTL_SECONDS, "timer": expiry}
        expiry.start()
    return token


def get_cached_id_card(token: str, name: str, roll: str, email: str, year: str, year_back: bool = False) -> dict:
    with _lock:
        item = _CACHE.get(token)
        if (not item or item["expires_at"] <= time.monotonic()
                or item["identity"] != (name.strip().casefold(), roll, email, year, year_back)):
            raise HTTPException(400, "Your document session expired or details changed. Upload your ID again.")
        return item


def pop_cached_id_card(token: str) -> None:
    with _lock:
        item = _CACHE.pop(token, None)
        if item:
            item["timer"].cancel()
