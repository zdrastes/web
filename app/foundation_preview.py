"""Локальная раздача собранной диагностической страницы Vue."""

import argparse
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

from .config import PROJECT_ROOT


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4176)
    args = parser.parse_args()
    dist = PROJECT_ROOT / "frontend" / "dist"
    if not (dist / "index.html").is_file():
        parser.error("Run npm --prefix frontend run build before starting the preview")

    with TemporaryDirectory(prefix="supporthub-foundation-", ignore_cleanup_errors=True) as temp:
        # app.main initializes its default app at import time. Override external
        # settings before importing it, including any inherited Vault config.
        os.environ.update({
            "DB_URL": "sqlite:///" + (Path(temp) / "preview.sqlite").as_posix(),
            "VAULT_CONFIG_FILE": "",
            "TRACKER_BASE_URL": "",
            "TRACKER_TOKEN": "",
            "TRACKER_NAMESPACE": "",
            "TRACKER_PROJECT": "",
            "KEYCLOAK_ISSUER": "",
            "KEYCLOAK_CLIENT_ID": "",
            "KEYCLOAK_CLIENT_SECRET": "",
            "KEYCLOAK_REDIRECT_URI": "",
            "ADMINS": "",
        })
        from .main import create_app  # pylint: disable=import-outside-toplevel

        uvicorn.run(create_app(foundation_dist=dist), host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
