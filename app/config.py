"""Конфигурация приложения: переменные окружения или файл Vault."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

PROJECT_ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    """Все настраиваемые параметры сайта. Загружаются при запуске."""

    tracker_base_url: str
    tracker_token: str = field(repr=False)
    tracker_namespace: str
    tracker_project: str
    tracker_status_ids: tuple[str, ...]

    keycloak_issuer: str
    keycloak_client_id: str
    keycloak_client_secret: str = field(repr=False)
    keycloak_redirect_uri: str

    # Логины, получающие роль admin при первом входе; остальные — viewer.
    admins: frozenset[str]

    session_ttl_hours: int
    secure_cookies: bool

    database_url: str = field(repr=False)
    sync_interval_minutes: int
    default_weeks: int
    static_dir: Path
    tracker_username: str = ""
    keycloak_enabled: bool = True

    @property
    def tracker_configured(self) -> bool:
        return bool(self.tracker_token and self.tracker_base_url and self.tracker_username)

    @property
    def keycloak_configured(self) -> bool:
        return bool(
            self.keycloak_enabled
            and self.keycloak_issuer
            and self.keycloak_client_id
            and self.keycloak_client_secret
            and self.keycloak_redirect_uri
        )


def is_https_url(value: str) -> bool:
    try:
        url = urlsplit(value)
        return bool(
            url.scheme == "https" and url.hostname and url.port != 0 and
            not (url.username or url.password or url.fragment or url.query)
        )
    except ValueError:
        return False


def load_settings() -> Settings:
    vault_file = os.environ.get("VAULT_CONFIG_FILE", "").strip()
    values = os.environ
    if vault_file:
        try:
            with Path(vault_file).open(encoding="utf-8") as stream:
                values = {**os.environ, **dotenv_values(stream=stream, interpolate=False)}
        except OSError:
            raise RuntimeError("Файл настроек Vault недоступен") from None

    def _env(name: str, default: str = "") -> str:
        return (values.get(name) or "").strip() or default

    admins = frozenset(part.strip() for part in _env("ADMINS").split(",") if part.strip())
    status_ids = tuple(part.strip() for part in _env("TRACKER_STATUS_IDS").split(",") if part.strip())

    keycloak_enabled = _env("KEYCLOAK_ENABLED", "1").lower()
    if keycloak_enabled not in {"0", "1", "false", "true", "no", "yes"}:
        raise RuntimeError("KEYCLOAK_ENABLED должен быть 0 или 1")

    settings = Settings(
        tracker_base_url=_env("TRACKER_BASE_URL"),
        tracker_token=_env("TRACKER_TOKEN"),
        tracker_namespace=_env("TRACKER_NAMESPACE"),
        tracker_project=_env("TRACKER_PROJECT"),
        tracker_status_ids=status_ids,
        keycloak_issuer=_env("KEYCLOAK_ISSUER"),
        keycloak_client_id=_env("KEYCLOAK_CLIENT_ID"),
        keycloak_client_secret=_env("KEYCLOAK_CLIENT_SECRET"),
        keycloak_redirect_uri=_env("KEYCLOAK_REDIRECT_URI"),
        admins=admins,
        session_ttl_hours=int(_env("SESSION_TTL_HOURS", "12")),
        secure_cookies=_env("SECURE_COOKIES", "1") in {"1", "true", "yes"},
        database_url=_env("DB_URL", "sqlite:///" + (PROJECT_ROOT / "l2_analytics.db").as_posix()),
        sync_interval_minutes=int(_env("SYNC_INTERVAL_MINUTES", "30")),
        default_weeks=int(_env("DEFAULT_WEEKS", "6")),
        static_dir=Path(__file__).resolve().parent / "static",
        tracker_username=_env("TRACKER_USERNAME"),
        keycloak_enabled=keycloak_enabled in {"1", "true", "yes"},
    )

    for name, value in (
        ("KEYCLOAK_ISSUER", settings.keycloak_issuer),
        ("KEYCLOAK_REDIRECT_URI", settings.keycloak_redirect_uri),
        ("TRACKER_BASE_URL", settings.tracker_base_url),
    ):
        if value and not is_https_url(value):
            raise RuntimeError(f"{name} должен быть HTTPS URL без учётных данных и параметров")
    if settings.keycloak_redirect_uri and urlsplit(settings.keycloak_redirect_uri).path != "/auth/callback":
        raise RuntimeError("KEYCLOAK_REDIRECT_URI должен указывать на /auth/callback")
    if settings.keycloak_configured and not settings.secure_cookies:
        raise RuntimeError("Для Keycloak необходим SECURE_COOKIES=1")
    if settings.session_ttl_hours <= 0 or settings.sync_interval_minutes <= 0 or not 1 <= settings.default_weeks <= 104:
        raise RuntimeError("Некорректная числовая настройка приложения")
    return settings
