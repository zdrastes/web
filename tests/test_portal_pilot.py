import json

from fastapi.testclient import TestClient

from app import auth, db
from app.main import create_app
from test_api import login


def test_pilot_uses_the_same_session_check_and_preserves_legacy_routes(make_settings, pilot_dist):
    client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))
    anonymous = client.get("/portal/", follow_redirects=False)
    assert anonymous.status_code == 303
    assert anonymous.headers["location"] == "/"
    assert anonymous.headers["cache-control"] == "no-store"
    login(client, "viewer")
    vue = client.get("/portal/?from=test")
    assert vue.status_code == 200 and "Vue pilot" in vue.text
    assert vue.headers["cache-control"] == "no-store"
    assert "script-src 'self'" in vue.headers["content-security-policy"]
    assert client.get("/portal/pilot-assets/main.js").status_code == 200
    assert "javascript" in client.get("/portal/pilot-assets/main.js").headers["content-type"]
    assert client.get("/portal/pilot-assets/unknown.js").status_code == 404
    assert client.get("/portal/unknown.html").status_code == 404
    assert client.get("/portal/analytics.html", follow_redirects=False).headers["location"] == "/"
    assert client.get("/portal/tasks.html").status_code == 200
    assert client.get("/portal/employee.html").status_code == 200
    assert client.get("/portal/api/tasks").json() == {"tasks": []}
    assert client.get("/portal/api/tasks?personal=false").status_code == 403

    token = client.cookies.get(auth.SESSION_COOKIE)
    with client.app.state.session_factory() as session:
        session.get(db.UserSession, auth.token_hash(token)).expires_at = db.utcnow()
        session.commit()
    assert client.get("/portal/", follow_redirects=False).status_code == 303


def test_running_pilot_rejects_unlisted_assets_and_returns_503_when_build_changes(make_settings, pilot_dist):
    client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))
    login(client, "viewer")
    (pilot_dist / "pilot-assets" / "unlisted.txt").write_text("extra build file", encoding="utf-8")
    assert client.get("/portal/pilot-assets/unlisted.txt").status_code == 404
    assert client.head("/portal/pilot-assets/main.js").status_code == 200
    assert "Vue pilot" in client.get("/portal/").text

    index = pilot_dist / "index.html"
    original = index.read_text(encoding="utf-8")
    index.write_text(original.replace("main.js", "old.js"), encoding="utf-8")
    assert client.get("/portal/").status_code == 503
    index.write_text(original, encoding="utf-8")
    assert "Vue pilot" in client.get("/portal/").text

    (pilot_dist / "pilot-assets" / "main.css").unlink()
    assert client.get("/portal/").status_code == 503
    assert client.get("/portal/pilot-assets/main.js").status_code == 404


def test_all_pages_use_vue_and_offline_export_is_separate(make_settings, pilot_dist):
    client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))
    assert client.get("/readyz").json() == {"status": "ready"}
    assert "Vue analytics.html" in client.get("/").text
    export = client.get("/l2-report.html")
    assert "ld-source-data" in export.text
    assert export.headers["content-disposition"].startswith("attachment;")
    assert client.get("/portal/tasks.html", follow_redirects=False).status_code == 303
    login(client, "viewer")
    assert "Vue tasks.html" in client.get("/portal/tasks.html?view=team").text
    assert "Vue pilot" in client.get("/portal/").text
    assert "Vue employee.html" in client.get("/portal/employee.html").text
    assert client.get("/portal/api/tasks?personal=false").status_code == 403
    for path in ("/index.html", "/portal/css/portal.css", "/portal/js/portal-tasks.js",
                 "/portal/js/portal-profile.js", "/portal/js/task-assignments.js"):
        assert client.get(path).status_code == 404


def test_only_allowlisted_versioned_build_assets_are_immutable(make_settings, pilot_dist):
    assets = pilot_dist / "pilot-assets"
    (assets / "logo.png").rename(assets / "logo-Abcd1234.png")
    (assets / "stray-Abcd1234.png").write_bytes(b"unlisted")
    manifest = pilot_dist / ".vite" / "manifest.json"
    manifest.write_text(manifest.read_text().replace("logo.png", "logo-Abcd1234.png"))
    client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))

    versioned = client.head("/portal/pilot-assets/logo-Abcd1234.png")
    assert versioned.status_code == 200
    assert versioned.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert client.get("/portal/pilot-assets/main.js").headers["cache-control"] == "no-store"
    stray = client.get("/portal/pilot-assets/stray-Abcd1234.png")
    assert stray.status_code == 404 and stray.headers["cache-control"] == "no-store"

def test_missing_vue_artifact_returns_503_without_legacy_fallback(make_settings, tmp_path):
    client = TestClient(create_app(make_settings(), portal_pilot_dist=tmp_path / "missing"))
    assert client.get("/").status_code == 503
    assert client.get("/healthz").status_code == 200
    assert client.get("/readyz").status_code == 503
    assert client.get("/portal/", follow_redirects=False).status_code == 303
    login(client, "viewer")
    assert client.get("/portal/").status_code == 503

def test_offline_export_requires_its_vue_assets(make_settings, pilot_dist):
    client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))
    assert client.get("/offline-report-assets/report.css").headers["cache-control"] == "no-store"
    assert client.get("/offline-report-assets/unlisted.js").status_code == 404
    (pilot_dist / "offline" / "report.js").unlink()
    assert client.get("/offline-report-assets/report.js").status_code == 503
    assert client.get("/readyz").json()["detail"]["missing_offline_assets"] == ["report.js"]
    assert client.get("/").status_code == 200
