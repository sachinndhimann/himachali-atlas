"""Accounts API for Himachali Atlas: Google sign-in, session cookie, saved items and notes.

The evidence itself stays public and static. This service only holds what a signed-in
person adds: who they are, what they saved, and their notes.

Environment:
  GOOGLE_CLIENT_ID   OAuth client id for Google sign-in (the web client).
  SESSION_SECRET     long random string used to sign the session cookie.
  DATABASE_URL       Postgres URL (for example from the Neon integration). Without it
                     the service falls back to a local SQLite file, fine for development only.
  REVIEWER_EMAILS    optional, comma-separated emails that get the reviewer role.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
from typing import Literal

from fastapi import APIRouter, Cookie, FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import (Column, MetaData, String, Table, Text, create_engine, delete, insert,
                        select, update)
from sqlalchemy.engine import Engine

COOKIE = "atlas_session"
SESSION_DAYS = 30
KINDS = ("entity", "claim", "place", "source")
REF_RE = re.compile(r"^[A-Za-z0-9_.:#-]{1,128}$")

meta = MetaData()
users = Table(
    "users", meta,
    Column("id", String(64), primary_key=True),          # Google subject id
    Column("email", String(320), nullable=False),
    Column("name", String(200)),
    Column("picture", Text),
    Column("created_at", String(32), nullable=False),
)
saved = Table(
    "saved", meta,
    Column("user_id", String(64), primary_key=True),
    Column("kind", String(16), primary_key=True),
    Column("ref", String(128), primary_key=True),
    Column("note", Text, nullable=False, default=""),
    Column("created_at", String(32), nullable=False),
    Column("updated_at", String(32), nullable=False),
)


def _now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def make_engine(url: str | None = None) -> Engine:
    url = url or os.environ.get("DATABASE_URL") or "sqlite:///./atlas-dev.db"
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    engine = create_engine(url, pool_pre_ping=True)
    meta.create_all(engine)
    return engine


# ---------- session cookie (HMAC-signed, no server-side session table) ----------

def _secret() -> bytes:
    s = os.environ.get("SESSION_SECRET", "")
    if len(s) < 16:
        raise HTTPException(503, "Accounts are not configured on this deployment.")
    return s.encode()


def sign_session(uid: str, now: float | None = None) -> str:
    exp = int((now or time.time()) + SESSION_DAYS * 86400)
    body = base64.urlsafe_b64encode(json.dumps({"u": uid, "e": exp}).encode()).decode().rstrip("=")
    sig = hmac.new(_secret(), body.encode(), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def read_session(token: str | None, now: float | None = None) -> str | None:
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    good = hmac.new(_secret(), body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, good):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    except Exception:
        return None
    if data.get("e", 0) < (now or time.time()):
        return None
    return data.get("u")


# ---------- Google ID token ----------

def verify_google(credential: str) -> dict:
    """Verify a Google ID token and return its claims. Replaced in tests."""
    from google.auth.transport import requests as grequests
    from google.oauth2 import id_token

    client_id = os.environ.get("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(503, "Google sign-in is not configured on this deployment.")
    try:
        info = id_token.verify_oauth2_token(credential, grequests.Request(), client_id)
    except ValueError:
        raise HTTPException(401, "Google did not accept that sign-in.")
    if not info.get("email_verified"):
        raise HTTPException(401, "That Google account's email is not verified.")
    return info


# ---------- app ----------

class GoogleLogin(BaseModel):
    credential: str = Field(min_length=10, max_length=4096)


class SaveItem(BaseModel):
    kind: Literal["entity", "claim", "place", "source"]
    ref: str
    note: str = Field(default="", max_length=2000)


router = APIRouter()


def _engine(request: Request) -> Engine:
    if not hasattr(request.app.state, "engine"):
        request.app.state.engine = make_engine()
    return request.app.state.engine


def _user(request: Request, token: str | None) -> dict | None:
    uid = read_session(token)
    if not uid:
        return None
    with _engine(request).connect() as c:
        row = c.execute(select(users).where(users.c.id == uid)).mappings().first()
    if not row:
        return None
    reviewers = {e.strip().lower() for e in os.environ.get("REVIEWER_EMAILS", "").split(",") if e.strip()}
    return {"id": row["id"], "email": row["email"], "name": row["name"], "picture": row["picture"],
            "reviewer": row["email"].lower() in reviewers}


def _need_user(request: Request, token: str | None) -> dict:
    u = _user(request, token)
    if not u:
        raise HTTPException(401, "Sign in first.")
    return u


@router.get("/config")
def config():
    return {"auth": bool(os.environ.get("GOOGLE_CLIENT_ID") and len(os.environ.get("SESSION_SECRET", "")) >= 16),
            "google_client_id": os.environ.get("GOOGLE_CLIENT_ID")}


@router.get("/me")
def me(request: Request, atlas_session: str | None = Cookie(default=None)):
    return {"user": _user(request, atlas_session)}


@router.post("/auth/google")
def login(body: GoogleLogin, request: Request, response: Response):
    info = verify_google(body.credential)
    uid = str(info["sub"])
    now = _now()
    with _engine(request).begin() as c:
        exists = c.execute(select(users.c.id).where(users.c.id == uid)).first()
        vals = {"email": info["email"], "name": info.get("name"), "picture": info.get("picture")}
        if exists:
            c.execute(update(users).where(users.c.id == uid).values(**vals))
        else:
            c.execute(insert(users).values(id=uid, created_at=now, **vals))
    response.set_cookie(COOKIE, sign_session(uid), max_age=SESSION_DAYS * 86400, httponly=True,
                        secure=request.url.scheme == "https", samesite="lax", path="/")
    return {"user": _user(request, sign_session(uid))}


@router.post("/auth/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/saved")
def list_saved(request: Request, atlas_session: str | None = Cookie(default=None)):
    u = _need_user(request, atlas_session)
    with _engine(request).connect() as c:
        rows = c.execute(select(saved).where(saved.c.user_id == u["id"])
                         .order_by(saved.c.updated_at.desc())).mappings().all()
    return {"items": [{k: r[k] for k in ("kind", "ref", "note", "created_at", "updated_at")} for r in rows]}


@router.put("/saved")
def put_saved(item: SaveItem, request: Request, atlas_session: str | None = Cookie(default=None)):
    u = _need_user(request, atlas_session)
    if not REF_RE.match(item.ref):
        raise HTTPException(422, "That reference is not valid.")
    now = _now()
    with _engine(request).begin() as c:
        cond = (saved.c.user_id == u["id"], saved.c.kind == item.kind, saved.c.ref == item.ref)
        if c.execute(select(saved.c.ref).where(*cond)).first():
            c.execute(update(saved).where(*cond).values(note=item.note, updated_at=now))
        else:
            c.execute(insert(saved).values(user_id=u["id"], kind=item.kind, ref=item.ref, note=item.note,
                                           created_at=now, updated_at=now))
    return {"ok": True}


@router.delete("/saved/{kind}/{ref}")
def delete_saved(kind: str, ref: str, request: Request, atlas_session: str | None = Cookie(default=None)):
    u = _need_user(request, atlas_session)
    if kind not in KINDS:
        raise HTTPException(422, "Unknown kind.")
    with _engine(request).begin() as c:
        c.execute(delete(saved).where(saved.c.user_id == u["id"], saved.c.kind == kind, saved.c.ref == ref))
    return {"ok": True}


app = FastAPI(title="Himachali Atlas accounts", docs_url=None, redoc_url=None, openapi_url=None)
# Serve under /api/... and also bare, so it works whichever way the platform forwards the path.
app.include_router(router, prefix="/api")
app.include_router(router)
