import json
import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings

# Тесты настраивают окружение ДО импорта app.main: у модульного app = create_app()
# не должно появляться своей базы в рабочей папке.
os.environ.setdefault("DB_URL", "sqlite:///" + Path(tempfile.gettempdir()).as_posix() + "/l2_analytics_default_test.db")

from app.main import create_app

STATIC_DIR = Path(__file__).resolve().parent.parent / "app" / "static"


@pytest.fixture()
def make_settings(tmp_path):
    """Фабрика настроек: SSO настроен, но обмен кода тесты мокают сами
    (см. test_auth_oidc) — сетевых запросов к SSO тесты не делают.
    Путь к тестовой базе можно передать первым аргументом (как раньше) или не
    передавать — тогда он берётся из фикстуры tmp_path."""

    def _make(database_dir=None, **overrides):
        target = Path(database_dir) if database_dir is not None else tmp_path
        defaults = dict(
            tracker_base_url="https://tracker.test",
            tracker_token="",
            tracker_username="svc-test",
            tracker_namespace="LOGSUPPORT",
            tracker_project="SPL",
            tracker_status_ids=(),
            keycloak_issuer="https://keycloak.test/realms/l2",
            keycloak_client_id="l2-analytics",
            keycloak_client_secret="test-secret",
            keycloak_redirect_uri="https://l2.test/auth/callback",
            admins=frozenset({"admin"}),
            session_ttl_hours=12,
            secure_cookies=False,
            database_url="sqlite:///" + (target / "test.db").as_posix(),
            sync_interval_minutes=30,
            default_weeks=6,
            static_dir=STATIC_DIR,
        )
        defaults.update(overrides)
        return Settings(**defaults)

    return _make


@pytest.fixture
def pilot_dist(tmp_path):
    dist = tmp_path / "dist-pilot"
    assets = dist / "pilot-assets"
    assets.mkdir(parents=True)
    (dist / "index.html").write_text(
        '<title>Vue pilot</title><script type="module" src="/portal/pilot-assets/main.js"></script>'
        '<link rel="stylesheet" href="/portal/pilot-assets/main.css">',
        encoding="utf-8",
    )
    (assets / "main.js").write_text("export {};", encoding="utf-8")
    (assets / "main.css").write_text("body {}", encoding="utf-8")
    (assets / "logo.png").write_bytes(b"synthetic asset")
    manifest = dist / ".vite"
    manifest.mkdir()
    (manifest / "manifest.json").write_text(json.dumps({
        "index.html": {
            "file": "pilot-assets/main.js", "isEntry": True,
            "css": ["pilot-assets/main.css"], "assets": ["pilot-assets/logo.png"],
        },
    }), encoding="utf-8")
    manifest_path = manifest / "manifest.json"
    entries = json.loads(manifest_path.read_text(encoding="utf-8"))
    html = (dist / "index.html").read_text(encoding="utf-8")
    for name in ("analytics.html", "tasks.html", "employee.html"):
        entries[name] = dict(entries["index.html"])
        (dist / name).write_text(html.replace("Vue pilot", "Vue " + name), encoding="utf-8")
    manifest_path.write_text(json.dumps(entries), encoding="utf-8")
    offline = dist / "offline"
    offline.mkdir()
    (offline / "report.css").write_text("body {}", encoding="utf-8")
    (offline / "report.js").write_text("void 0;", encoding="utf-8")
    return dist


@pytest.fixture()
def client(tmp_path, make_settings, monkeypatch, pilot_dist):
    def unexpected_discovery(settings):
        from app.keycloak import KeycloakError
        raise KeycloakError("Test has no OIDC fixture")
    monkeypatch.setattr("app.keycloak.discover", unexpected_discovery)
    return TestClient(create_app(make_settings(tmp_path), portal_pilot_dist=pilot_dist))
