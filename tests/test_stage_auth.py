import pytest
from fastapi.testclient import TestClient

from app.config import load_settings
from app.main import create_app
from test_api import login


def test_disabled_keycloak_retains_config_but_rejects_sessions(make_settings, monkeypatch):
    settings = make_settings(keycloak_enabled=False)
    assert settings.keycloak_issuer
    assert not settings.keycloak_configured
    monkeypatch.setattr("app.keycloak.discover", lambda _: pytest.fail("SSO discovery when disabled"))
    client = TestClient(create_app(settings))
    login(client, "viewer")
    assert client.get("/healthz").json() == {"status": "ok"}
    assert client.get("/api/me").json()["username"] is None
    assert client.get("/api/data").status_code == 401
    assert client.get("/portal/api/tasks?personal=false").status_code == 401
    assert client.get("/portal/", follow_redirects=False).headers["location"] == "/"
    assert client.get("/auth/login").status_code == 503
    assert client.get("/auth/callback").status_code == 503


def test_keycloak_enabled_flag_is_explicit(monkeypatch):
    monkeypatch.setenv("VAULT_CONFIG_FILE", "")
    monkeypatch.delenv("KEYCLOAK_ENABLED", raising=False)
    assert load_settings().keycloak_enabled is True
    monkeypatch.setenv("KEYCLOAK_ENABLED", "0")
    assert load_settings().keycloak_enabled is False
    monkeypatch.setenv("KEYCLOAK_ENABLED", "unknown")
    with pytest.raises(RuntimeError, match="KEYCLOAK_ENABLED"):
        load_settings()
