import logging
from fastapi import FastAPI, Depends, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database.session import get_db
from app.core.config import settings
from app.routers import auth, users, posts, likes, notifications, messages, clubs
from app.routers.comments import posts_router as comments_posts_router, comments_router

app = FastAPI(title="CampusConnect API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if response.status_code == 401 and "cc_session" in request.cookies:
        response.delete_cookie("cc_session", path="/api/proxy", httponly=True)
    if request.url.path != "/health":
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    # Never echo submitted passwords, OTPs or complete request bodies.
    detail = [{k: error[k] for k in ("loc", "msg", "type")} for error in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.error("Request failed: %s %s", request.method, type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Request failed. Please try again later."},
    )

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(posts.router)
app.include_router(likes.router)
app.include_router(comments_posts_router)
app.include_router(comments_router)
app.include_router(notifications.router)
app.include_router(messages.router)
app.include_router(clubs.router)


@app.get("/", tags=["Root"])
def home():
    return {"message": "CampusConnect API"}


@app.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    """Health probe for Railway / cloud monitoring."""
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        logging.error("Database unavailable: %s", type(e).__name__)
        return JSONResponse(status_code=503, content={"status": "unhealthy"})
