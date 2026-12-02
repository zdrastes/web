"""Loopback FastAPI server with a synthetic session for Playwright only."""

import argparse
import json
import os
import socket
from pathlib import Path

import uvicorn


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("dist", type=Path)
    args = parser.parse_args()
    os.environ.update({
        "DB_URL": "sqlite:///" + args.database.resolve().as_posix(),
        "VAULT_CONFIG_FILE": "",
        "TRACKER_BASE_URL": "",
        "TRACKER_USERNAME": "",
        "TRACKER_TOKEN": "",
        "TRACKER_NAMESPACE": "",
        "TRACKER_PROJECT": "",
        "KEYCLOAK_ISSUER": "https://keycloak.test/realms/pilot",
        "KEYCLOAK_ENABLED": "1",
        "KEYCLOAK_CLIENT_ID": "pilot-fixture",
        "KEYCLOAK_CLIENT_SECRET": "synthetic-pilot-fixture",
        "KEYCLOAK_REDIRECT_URI": "https://pilot.test/auth/callback",
        "SECURE_COOKIES": "1",
        "ADMINS": "",
    })
    from app import auth, db
    from app.main import create_app

    app = create_app(portal_pilot_dist=args.dist)

    with app.state.session_factory() as session:
        user = db.SiteUser(
            username="pilot.viewer", display_name="Тестовый сотрудник",
            role="viewer", permissions=["dashboard"],
        )
        session.add(user)
        token = auth.create_session(session, user, app.state.settings.session_ttl_hours)

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{sock.getsockname()[1]}"
        # The Playwright parent reads this through its private subprocess pipe.
        print(json.dumps({"origin": origin, "cookie": {"name": auth.SESSION_COOKIE, "value": token}}), flush=True)
        config = uvicorn.Config(app, log_level="warning", access_log=False, proxy_headers=False)
        uvicorn.Server(config).run(sockets=[sock])


if __name__ == "__main__":
    main()
