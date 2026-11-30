import importlib
import sys
from pathlib import Path

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("sqlalchemy")
from fastapi.testclient import TestClient  # noqa: E402

API = Path(__file__).resolve().parent.parent / "api"


@pytest.fixture()
def api(monkeypatch, tmp_path):
    monkeypatch.setenv("SESSION_SECRET", "x" * 32)
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "client-id")
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path/'t.db'}")
    monkeypatch.setenv("REVIEWER_EMAILS", "rev@example.com")
    monkeypatch.syspath_prepend(str(API))
    sys.modules.pop("main", None)
    mod = importlib.import_module("main")
    return mod, TestClient(mod.app)


def test_config_reports_auth_on(api):
    _, c = api
    assert c.get("/api/config").json() == {"auth": True, "google_client_id": "client-id"}


def test_signed_out_has_no_user_and_cannot_save(api):
    _, c = api
    assert c.get("/api/me").json() == {"user": None}
    assert c.put("/api/saved", json={"kind": "entity", "ref": "kangra"}).status_code == 401


def test_login_save_note_list_delete(api):
    mod, c = api
    mod.verify_google = lambda cred: {"sub": "A", "email": "a@example.com", "name": "A", "email_verified": True}
    assert c.post("/api/auth/google", json={"credential": "x" * 20}).json()["user"]["email"] == "a@example.com"
    assert c.get("/api/me").json()["user"]["reviewer"] is False
    assert c.put("/api/saved", json={"kind": "entity", "ref": "kangra", "note": "check p. 35"}).status_code == 200
    c.put("/api/saved", json={"kind": "entity", "ref": "kangra", "note": "checked"})
    items = c.get("/api/saved").json()["items"]
    assert len(items) == 1 and items[0]["note"] == "checked"
    assert c.delete("/api/saved/entity/kangra").status_code == 200
    assert c.get("/api/saved").json()["items"] == []


def test_each_person_sees_only_their_own_items(api):
    mod, c = api
    mod.verify_google = lambda cred: {"sub": "A", "email": "a@example.com", "email_verified": True}
    c.post("/api/auth/google", json={"credential": "x" * 20})
    c.put("/api/saved", json={"kind": "place", "ref": "mandi-town"})
    other = TestClient(mod.app)
    mod.verify_google = lambda cred: {"sub": "B", "email": "b@example.com", "email_verified": True}
    other.post("/api/auth/google", json={"credential": "y" * 20})
    assert other.get("/api/saved").json()["items"] == []


def test_reviewer_role_comes_from_env(api):
    mod, c = api
    mod.verify_google = lambda cred: {"sub": "R", "email": "Rev@Example.com", "email_verified": True}
    assert c.post("/api/auth/google", json={"credential": "z" * 20}).json()["user"]["reviewer"] is True


def test_bad_refs_and_kinds_are_refused(api):
    mod, c = api
    mod.verify_google = lambda cred: {"sub": "A", "email": "a@example.com", "email_verified": True}
    c.post("/api/auth/google", json={"credential": "x" * 20})
    assert c.put("/api/saved", json={"kind": "entity", "ref": "a b/../x"}).status_code == 422
    assert c.put("/api/saved", json={"kind": "bogus", "ref": "x"}).status_code == 422


def test_tampered_or_expired_session_is_rejected(api):
    mod, _ = api
    tok = mod.sign_session("A", now=1000)
    assert mod.read_session(tok, now=1001) == "A"
    assert mod.read_session(tok[:-2] + "00", now=1001) is None
    assert mod.read_session(tok, now=1000 + 31 * 86400) is None
