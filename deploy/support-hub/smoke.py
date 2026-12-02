"""Read-only HTTP contract checks for SupportHub or its Ingress prefix."""

import argparse
import json
from html.parser import HTMLParser
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class PilotAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls: set[str] = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        path = values.get("src") if tag == "script" else values.get("href") if tag == "link" else None
        if path and path.startswith("/portal/pilot-assets/"):
            self.urls.add(path)


def verify(base_url: str, sso: str) -> None:
    opener = build_opener(NoRedirect)

    def get(path: str, status: int) -> tuple[dict[str, str], bytes]:
        try:
            response = opener.open(base_url.rstrip("/") + path, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            if response.code != status:
                raise RuntimeError(f"{path}: expected HTTP {status}, received {response.code}")
            return {key.lower(): value for key, value in response.headers.items()}, response.read()

    def require(condition: bool, message: str) -> None:
        if not condition:
            raise RuntimeError(message)

    _, health = get("/healthz", 200)
    require(json.loads(health) == {"status": "ok"}, "Unexpected /healthz body")
    headers, ready = get("/readyz", 200)
    require(json.loads(ready) == {"status": "ready"}, "Unexpected /readyz body")
    require(headers.get("cache-control") == "no-store", "Readiness must not be cached")
    headers, shell = get("/", 200)
    require(headers.get("cache-control") == "no-store", "Analytics shell must not be cached")
    require("script-src 'self'" in headers.get("content-security-policy", ""), "Missing script CSP")
    require(b"<title>" in shell, "Analytics root did not return HTML")

    assets = PilotAssets()
    assets.feed(shell.decode("utf-8"))
    require(any(url.endswith(".js") for url in assets.urls), "Vue script missing from HTML")
    require(any(url.endswith(".css") for url in assets.urls), "Vue stylesheet missing from HTML")
    for path in sorted(assets.urls):
        headers, body = get(path, 200)
        mime = headers.get("content-type", "").split(";", 1)[0]
        expected = {"application/javascript", "text/javascript"} if path.endswith(".js") else {"text/css"}
        require(bool(body) and mime in expected, f"Unexpected asset content type for {path}")
        require("immutable" in headers.get("cache-control", ""), f"Missing immutable cache for {path}")

    for path in (
        "/index.html", "/portal/css/portal.css", "/portal/js/portal-tasks.js",
        "/portal/js/employee-workspace.js", "/portal/js/portal-session.js",
        "/js/dashboard-app.js", "/js/dashboard-core.js", "/js/dashboard-import.js",
    ):
        get(path, 404)
    for path in ("/offline-report-assets/report.css", "/offline-report-assets/report.js"):
        headers, body = get(path, 200)
        require(bool(body) and headers.get("cache-control") == "no-store", f"Missing export asset {path}")
    get("/portal/pilot-assets/missing-file.js", 404)
    for path in ("/portal/", "/portal/tasks.html", "/portal/employee.html", "/portal/analytics.html"):
        headers, _ = get(path, 303)
        require(headers.get("location") == "/", f"{path}: expected the existing redirect to /")
        require(headers.get("cache-control") == "no-store", f"{path}: redirect must not be cached")

    _, me = get("/api/me", 200)
    require(json.loads(me)["username"] is None, "Anonymous request received a user")
    get("/api/data", 401)
    get("/portal/api/tasks?personal=false", 401)
    get("/api/missing", 404)
    if sso == "disabled":
        get("/auth/login", 503)
        get("/auth/callback", 503)
    get("/css/supporthub.css", 200)
    headers, export = get("/l2-report.html", 200)
    require(headers.get("content-disposition", "").startswith("attachment;"), "Export template must be an attachment")
    require(b"ld-source-data" in export and b"/offline-report-assets/report.js" in export, "Offline export template missing")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True, help="Origin or internal Ingress URL including its prefix")
    parser.add_argument("--sso", default="skip", choices=("disabled", "skip"))
    args = parser.parse_args()
    verify(args.base_url, args.sso)
    print(f"SupportHub smoke passed: frontend=vue, sso={args.sso}")


if __name__ == "__main__":
    main()
