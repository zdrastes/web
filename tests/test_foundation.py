from fastapi.testclient import TestClient

from app.main import create_app


def test_foundation_is_available_only_when_explicitly_mounted(make_settings, tmp_path, pilot_dist):
    dist = tmp_path / "dist"
    assets = dist / "assets"
    assets.mkdir(parents=True)
    (dist / "index.html").write_text("<title>Foundation probe</title>", encoding="utf-8")
    (assets / "probe.js").write_text("export {};", encoding="utf-8")

    default_client = TestClient(create_app(make_settings(), portal_pilot_dist=pilot_dist))
    assert default_client.get("/__foundation/").status_code == 404

    client = TestClient(create_app(make_settings(), foundation_dist=dist, portal_pilot_dist=pilot_dist))
    shell = client.get("/__foundation/")
    assert shell.status_code == 200
    assert "Foundation probe" in shell.text
    assert "script-src 'self'" in shell.headers["content-security-policy"]
    asset = client.get("/__foundation/assets/probe.js")
    assert asset.status_code == 200
    assert "javascript" in asset.headers["content-type"]

    for path in ("/__foundation/missing", "/__foundation/assets/missing.js", "/api/missing", "/missing"):
        assert client.get(path).status_code == 404

    assert client.get("/healthz").json() == {"status": "ok"}
    assert client.get("/").status_code == 200
    assert client.get("/").content == default_client.get("/").content
    assert client.get("/l2-report.html").content == default_client.get("/l2-report.html").content
    assert client.get("/portal/", follow_redirects=False).status_code == 303
