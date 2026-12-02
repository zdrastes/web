"""FastAPI-приложение «Аналитика L2»: API, статика, сессии, фоновая синхронизация.

Бэкенд отдаёт /api/data в формате отчёта, который использует Vue-аналитика.
"""
from __future__ import annotations

import hashlib
import html
import logging
import re
import secrets
import threading
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from . import aggregator, auth, db, keycloak, portal_pilot, sync_service
from .config import PROJECT_ROOT, Settings, load_settings
from .db import UserSession
from .scheduler import start_background_sync
from .tracker_client import TrackerError

logger = logging.getLogger(__name__)

LOGIN_REDIRECT_STATUS = 303
SESSION_PAGE_REDIRECT = LOGIN_REDIRECT_STATUS
RESERVED_USERNAMES = {"demo", "local-tracker-test"}
VUE_PAGES = ("index.html", "tasks.html", "analytics.html", "employee.html")
OFFLINE_REPORT_FILES = ("report.css", "report.js")


class LabelIn(BaseModel):
    label: str
    category: str | None = None


class GroupIn(BaseModel):
    name: str
    category: str | None = None
    product_id: int | None = None
    labels: list[LabelIn | str] = Field(default_factory=list)


class SettingsIn(BaseModel):
    groups: list[GroupIn] = Field(min_length=1)


class SprintIn(BaseModel):
    name: str
    date_from: date
    date_to: date


class SprintsIn(BaseModel):
    sprints: list[SprintIn] = Field(default_factory=list)


class LabelNotesIn(BaseModel):
    notes: dict[str, str] = Field(default_factory=dict)


class HiddenLabelsIn(BaseModel):
    labels: list[str] = Field(default_factory=list)


class ProductIn(BaseModel):
    name: str
    namespace: str = ""
    project_code: str = ""


class ProductUpdateIn(BaseModel):
    name: str | None = None
    namespace: str | None = None
    project_code: str | None = None


class UserIn(BaseModel):
    username: str = ""
    display_name: str = ""
    role: str = "viewer"
    # None = не заданы явно → берём пресет роли; [] = полностью без функций
    permissions: list[str] | None = None


class UserUpdateIn(BaseModel):
    display_name: str | None = None
    role: str | None = None
    permissions: list[str] | None = None


def _is_stale(state) -> bool:
    """Свежесть кэша: неудачная синхронизация позже последней успешной."""
    if state.last_error_at is None:
        return False
    return state.last_success_at is None or state.last_error_at > state.last_success_at


def _group_spec(group: GroupIn) -> dict[str, Any]:
    labels = [
        {"label": item, "category": None}
        if isinstance(item, str)
        else {"label": item.label, "category": item.category}
        for item in group.labels
    ]
    return {
        "name": group.name,
        "category": group.category,
        "product_id": group.product_id,
        "labels": [item for item in labels if item["label"].strip()],
    }


def _sprint_spec(sprint: SprintIn) -> dict[str, Any]:
    return {"name": sprint.name, "date_from": sprint.date_from, "date_to": sprint.date_to}


def create_app(
    settings: Settings | None = None, *, foundation_dist: Path | None = None,
    portal_pilot_dist: Path | None = None,
) -> FastAPI:
    settings = settings or load_settings()
    pilot_dist = portal_pilot_dist or PROJECT_ROOT / "frontend" / "dist-pilot"
    engine = db.create_engine(settings.database_url)
    default_products = []
    if settings.tracker_namespace and settings.tracker_project:
        default_products.append({
            "name": settings.tracker_project,
            "namespace": settings.tracker_namespace,
            "project_code": settings.tracker_project,
        })
    db.require_clean_database(engine)
    db.init_db(engine, default_products=default_products)
    db.seed_admins(engine, settings.admins)
    session_factory = db.session_factory(engine)
    sync_lock = threading.Lock()

    def sync_tracker() -> dict[str, Any]:
        # Concurrent requests must fail immediately with HTTP 409.
        if not sync_lock.acquire(blocking=False):  # pylint: disable=consider-using-with
            raise sync_service.SyncInProgress
        try:
            return sync_service.perform_sync(settings, session_factory)
        finally:
            sync_lock.release()

    def run_sync() -> None:
        try:
            sync_tracker()
        except sync_service.SyncInProgress:
            return
        except TrackerError as error:
            logger.warning("Синхронизация трекера не удалась: %s", error)
        except Exception as error:  # фоновая задача не должна ронять процесс; pylint: disable=broad-exception-caught
            logger.error("Сбой фоновой синхронизации (%s)", type(error).__name__)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        with session_factory() as startup_db:
            purged = auth.purge_expired_sessions(startup_db)
            startup_db.commit()
        if purged:
            logger.info("Удалено истёкших сессий: %d", purged)
        scheduler = None
        if settings.tracker_configured:
            threading.Thread(target=run_sync, name="tracker-sync-once", daemon=True).start()
            scheduler = start_background_sync(run_sync, settings.sync_interval_minutes)
        yield
        if scheduler is not None:
            scheduler.shutdown(wait=False)

    app = FastAPI(title="Аналитика L2", lifespan=lifespan, openapi_url=None)  # pylint: disable=redefined-outer-name
    app.state.settings = settings
    app.state.session_factory = session_factory

    def get_db() -> Iterator[DbSession]:
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    def valid_site_session(session: UserSession, db_session: DbSession) -> bool:
        return (
            settings.keycloak_configured
            and session.username not in RESERVED_USERNAMES
            and db_session.get(db.SiteUser, session.username) is not None
        )

    def current_user(request: Request, db_session: DbSession = Depends(get_db)) -> UserSession:
        session = auth.get_session(request.cookies, db_session)
        if session is None:
            raise HTTPException(status_code=401, detail="Требуется вход")
        if not valid_site_session(session, db_session):
            raise HTTPException(status_code=401, detail="Сессия недоступна")
        return session

    def require_permission(function: str):
        """Зависимость: функция должна быть выдана пользователю в карточке (вкладка «Пользователи»)."""

        def check(
            user: UserSession = Depends(current_user),
            db_session: DbSession = Depends(get_db),
        ) -> UserSession:
            # Права читаем из карточки на каждый запрос: смена роли действует сразу
            site_user = db_session.get(db.SiteUser, user.username)
            if site_user is None or function not in (site_user.permissions or []):
                raise HTTPException(status_code=403, detail="Недостаточно прав для этого действия")
            return user

        return check

    csp = (
        "default-src 'self'; script-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    public_url = urlsplit(settings.keycloak_redirect_uri)
    public_origin = f"{public_url.scheme}://{public_url.netloc}" if public_url.netloc else ""

    @app.middleware("http")
    async def protect_response(request: Request, call_next):
        path = request.url.path
        if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            origin = request.headers.get("origin")
            expected = public_origin or f"{request.url.scheme}://{request.url.netloc}"
            if (origin is not None and origin != expected) or request.headers.get("sec-fetch-site") == "cross-site":
                response = JSONResponse({"detail": "Источник запроса запрещён"}, status_code=403)
            else:
                response = await call_next(request)
        else:
            response = await call_next(request)
        response.headers["Content-Security-Policy"] = csp
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if public_url.scheme == "https":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if path.startswith(portal_pilot.ASSET_URL + "/") and response.status_code in {200, 206}:
            response.headers.setdefault("Cache-Control", "no-store")
        elif path.startswith(("/api/", "/auth/", "/portal/", "/offline-report-assets/")) or path.endswith(".html") or path in {"/", "/readyz"}:
            response.headers["Cache-Control"] = "no-store"
        elif path.startswith(("/css/", "/js/")):
            response.headers["Cache-Control"] = "no-cache"
        return response

    def vue_page(name: str) -> FileResponse:
        page = portal_pilot.load_portal_pilot(pilot_dist, name)
        if page is None:
            raise HTTPException(status_code=503, detail="Сборка интерфейса недоступна")
        return FileResponse(page.index)

    @app.get("/", include_in_schema=False)
    def index() -> FileResponse:
        return vue_page("analytics.html")

    @app.get("/css/supporthub.css", include_in_schema=False)
    def supporthub_styles() -> FileResponse:
        return FileResponse(PROJECT_ROOT / "docs" / "css" / "supporthub.css")

    def portal_page(request: Request, db_session: DbSession, name: str):
        session = auth.get_session(request.cookies, db_session)
        if session is None or not valid_site_session(session, db_session):
            return RedirectResponse("/", status_code=SESSION_PAGE_REDIRECT)
        return vue_page(name)

    @app.get("/portal/", include_in_schema=False)
    def portal_index(request: Request, db_session: DbSession = Depends(get_db)):
        return portal_page(request, db_session, "index.html")

    @app.get("/portal/analytics.html", include_in_schema=False)
    def portal_analytics() -> RedirectResponse:
        return RedirectResponse("/", status_code=SESSION_PAGE_REDIRECT)

    @app.get("/portal/{page}.html", include_in_schema=False)
    def portal_section(page: str, request: Request, db_session: DbSession = Depends(get_db)):
        if page not in {"tasks", "employee"}:
            raise HTTPException(status_code=404)
        return portal_page(request, db_session, f"{page}.html")

    @app.get("/portal/api/tasks")
    def portal_tasks(
        db_session: DbSession = Depends(get_db),
        user: UserSession = Depends(require_permission("dashboard")),
        personal: bool = True,
    ) -> dict[str, Any]:
        if not personal:
            site_user = db_session.get(db.SiteUser, user.username)
            if "settings" not in (site_user.permissions or []):
                raise HTTPException(status_code=403, detail="Недостаточно прав для просмотра задач проекта")
        tasks = []
        issues = db_session.query(db.IssueCache).order_by(
            db.IssueCache.created_at.desc(), db.IssueCache.product_id, db.IssueCache.key,
        ).yield_per(500)
        for issue in issues:
            raw = issue.raw if isinstance(issue.raw, dict) else {}
            executor = raw.get("executor")
            executor = executor if isinstance(executor, dict) else {}
            executor_login = executor.get("login")
            if personal and executor_login != user.username:
                continue
            if len(tasks) == 1000:
                break
            state = raw.get("state")
            state = state if isinstance(state, dict) else {}
            category = state.get("category")
            category = category.get("code") if isinstance(category, dict) else None
            category = category if isinstance(category, str) else None
            name = " ".join(
                value for field in ("lastName", "firstName")
                if isinstance(value := executor.get(field), str) and value
            )
            created_at = db.as_utc(issue.created_at)
            status = issue.status or state.get("name")
            status = status if isinstance(status, str) and status else "Без статуса"
            tasks.append({
                "id": issue.key,
                "cache_key": f"{issue.product_id}:{issue.key}",
                "title": issue.summary or raw.get("name") or issue.key,
                "status": status,
                "open": (
                    not raw.get("closedAt") and raw.get("isActive") is not False
                    and category not in {"done", "closed"}
                    and status.casefold() not in {"закрыта", "закрыто", "завершена", "выполнена", "closed", "done"}
                ),
                "labels": issue.labels or [],
                "created_at": created_at.isoformat() if created_at else None,
                "executor": executor.get("login") or executor.get("id") or "",
                "executor_name": name,
            })
        return {"tasks": tasks}

    @app.api_route(portal_pilot.ASSET_URL + "/{asset}", methods=["GET", "HEAD"], include_in_schema=False)
    def pilot_asset(asset: str) -> FileResponse:
        for page in VUE_PAGES:
            pilot = portal_pilot.load_portal_pilot(pilot_dist, page)
            if pilot is not None and asset in pilot.assets:
                headers = None
                if re.fullmatch(r".+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+", asset):
                    headers = {"Cache-Control": "public, max-age=31536000, immutable"}
                return FileResponse(pilot.assets[asset], headers=headers)
        raise HTTPException(status_code=404)

    @app.get("/offline-report-assets/{asset}", include_in_schema=False)
    def offline_report_asset(asset: str) -> FileResponse:
        if asset not in OFFLINE_REPORT_FILES:
            raise HTTPException(status_code=404)
        path = pilot_dist / "offline" / asset
        if not path.is_file():
            raise HTTPException(status_code=503, detail="Сборка офлайн-отчёта недоступна")
        return FileResponse(path, headers={"Cache-Control": "no-store"})

    @app.get("/l2-report.html", include_in_schema=False)
    def l2_report() -> FileResponse:
        """Чистый шаблон для кнопки «Скачать HTML»: фронт подставит свежие данные."""
        return FileResponse(PROJECT_ROOT / "app" / "report-template.html", filename="l2-report-template.html")

    @app.get("/healthz", include_in_schema=False)
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", include_in_schema=False)
    def readyz() -> dict[str, str]:
        missing = [page for page in VUE_PAGES if portal_pilot.load_portal_pilot(pilot_dist, page) is None]
        offline_missing = [name for name in OFFLINE_REPORT_FILES if not (pilot_dist / "offline" / name).is_file()]
        if missing or offline_missing:
            raise HTTPException(
                status_code=503,
                detail={"missing_vue_pages": missing, "missing_offline_assets": offline_missing},
            )
        return {"status": "ready"}

    @app.get("/api/me")
    def me(request: Request, db_session: DbSession = Depends(get_db)) -> dict[str, Any]:
        """Доступен без входа: аноним получает username=null и пустой список функций."""
        session = auth.get_session(request.cookies, db_session)
        if session is None or not valid_site_session(session, db_session):
            return {
                "username": None, "display_name": None, "is_admin": False, "permissions": [],
            }
        site_user = db_session.get(db.SiteUser, session.username)
        return {
            "username": session.username,
            "display_name": ((site_user.display_name if site_user else "") or session.username),
            "is_admin": bool(site_user and site_user.role == "admin"),
            "permissions": list(site_user.permissions or []) if site_user else [],
        }

    @app.get("/api/data")
    def get_data(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("dashboard")),
        weeks: int = Query(default=0, ge=1, le=104),
        date_from: date | None = Query(default=None),
        date_to: date | None = Query(default=None),
    ) -> dict[str, Any]:
        """Агрегат кэша трекера в формате ld-source-data.

        Спринты из настроек перекрывают недельное окно: параметр weeks действует,
        только пока спринты не заданы. Пользовательский диапазон date_from/date_to
        перекрывает и спринты, и окно: отчёт строится только по этим датам.
        """
        if (date_from is None) != (date_to is None):
            raise HTTPException(status_code=422, detail="Укажите обе даты периода: date_from и date_to")
        if date_from and date_to:
            days = (date_to - date_from).days
            if not 0 <= days < 728 or date_from.toordinal() <= days + 1:
                raise HTTPException(status_code=422, detail="Укажите корректный период до 104 недель")
        depth = weeks or settings.default_weeks
        issues = [
            {
                "created_at": db.as_utc(row.created_at),
                "labels": row.labels or [],
                "product_id": row.product_id,
            }
            for row in db_session.query(db.IssueCache).all()
        ]
        dashboard_data = aggregator.aggregate(
            issues,
            db.load_products(db_session),
            db.load_group_specs(db_session),
            depth,
            sprints=db.load_sprints(db_session),
            custom_range=(date_from, date_to) if date_from else None,
        )
        dashboard_data["label_notes"] = {
            **db.DEFAULT_LABEL_NOTES,
            **db.load_label_notes(db_session),
        }
        return {
            "source": "wb-tracker",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "stale": _is_stale(db.get_sync_state(db_session)),
            "data": dashboard_data,
        }

    @app.get("/api/settings")
    def get_settings(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Продукты и группы всех продуктов; вкладка «Настройки групп» редактирует по продукту."""
        return {"products": db.load_products(db_session), "groups": db.load_group_specs(db_session)}

    @app.put("/api/settings")
    def put_settings(
        payload: SettingsIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Полная атомарная замена групп всех продуктов; пересчёт дашборда произойдёт на фронте."""
        specs = [_group_spec(group) for group in payload.groups]
        try:
            db.replace_groups(db_session, specs)
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception:
            db_session.rollback()
            raise
        return {"products": db.load_products(db_session), "groups": db.load_group_specs(db_session)}

    @app.get("/api/products")
    def get_products(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        return {"products": db.load_products(db_session)}

    @app.post("/api/products")
    def post_product(
        payload: ProductIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Новый продукт: название + namespace/код проекта трекера (для синхронизации задач)."""
        try:
            db.create_product(db_session, payload.model_dump())
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        return {"products": db.load_products(db_session)}

    @app.put("/api/products/{product_id}")
    def put_product(
        product_id: int,
        payload: ProductUpdateIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        try:
            db.update_product(db_session, product_id, payload.model_dump(exclude_unset=True))
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        return {"products": db.load_products(db_session)}

    @app.delete("/api/products/{product_id}")
    def delete_product(
        product_id: int,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Продукт удаляется вместе с его группами и кэшем задач; единственный — нельзя."""
        try:
            db.delete_product(db_session, product_id)
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        return {"products": db.load_products(db_session), "groups": db.load_group_specs(db_session)}

    @app.get("/api/sprints")
    def get_sprints(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("sprints")),
    ) -> dict[str, Any]:
        """Спринты с диапазонами дат; пусто — обращения считаются по ISO-неделям."""
        return {"sprints": db.load_sprints(db_session)}

    @app.put("/api/sprints")
    def put_sprints(
        payload: SprintsIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("sprints")),
    ) -> dict[str, Any]:
        """Полная атомарная замена спринтов; пересечения диапазонов запрещены."""
        specs = [_sprint_spec(sprint) for sprint in payload.sprints]
        try:
            db.replace_sprints(db_session, specs)
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception:
            db_session.rollback()
            raise
        return {"sprints": db.load_sprints(db_session)}

    @app.get("/api/labels")
    def get_label_notes(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Сохранённые расшифровки меток и встроенные дефолты (для предзаполнения полей)."""
        return {"notes": db.load_label_notes(db_session), "defaults": db.DEFAULT_LABEL_NOTES}

    @app.put("/api/labels")
    def put_label_notes(
        payload: LabelNotesIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Полная атомарная замена расшифровок; пустая строка отменяет расшифровку (и дефолт)."""
        try:
            db.replace_label_notes(db_session, payload.notes)
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception:
            db_session.rollback()
            raise
        return {"notes": db.load_label_notes(db_session)}

    @app.get("/api/users")
    def get_users(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("users")),
    ) -> dict[str, Any]:
        """Пользователи сайта: логин, имя, роль и разрешённые функции (вкладка «Пользователи»)."""
        return {"users": db.load_users(db_session)}

    def require_user_admin(
        actor: UserSession = Depends(require_permission("users")),
        db_session: DbSession = Depends(get_db),
    ) -> UserSession:
        if db_session.get(db.SiteUser, actor.username).role != "admin":
            raise HTTPException(status_code=403, detail="Требуется роль администратора")
        return actor

    @app.post("/api/users")
    def post_user(
        payload: UserIn,
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_user_admin),
    ) -> dict[str, Any]:
        """Создание пользователя (вход он выполняет своим SSO-логином);
        роль задаёт стартовый набор функций."""
        try:
            db.create_user(db_session, payload.model_dump())
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception:
            db_session.rollback()
            raise
        return {"users": db.load_users(db_session)}

    @app.put("/api/users/{username}")
    def put_user(
        username: str,
        payload: UserUpdateIn,
        db_session: DbSession = Depends(get_db),
        actor: UserSession = Depends(require_user_admin),
    ) -> dict[str, Any]:
        """Изменение пользователя (имя, роль, функции).

        Свою роль и функции менять нельзя — иначе можно по ошибке отнять права у самого себя.
        """
        if username == actor.username and (payload.role is not None or payload.permissions is not None):
            raise HTTPException(status_code=422, detail="Нельзя менять собственную роль и функции")
        try:
            db.update_user(db_session, username, payload.model_dump(exclude_unset=True))
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception:
            db_session.rollback()
            raise
        return {"users": db.load_users(db_session)}

    def tracker_labels_response(db_session: DbSession, product_id: int) -> dict[str, Any]:
        """Метки продукта: видимые (из кэша задач + распределённые по группам) и удалённые."""
        cached = db_session.query(db.IssueCache.labels).filter(db.IssueCache.product_id == product_id).all()
        known = {str(label) for (labels_json,) in cached for label in (labels_json or [])}
        assigned: dict[str, list[str]] = {}
        for group in db.load_group_specs(db_session):
            if group["product_id"] != product_id:
                continue
            for item in group["labels"]:
                assigned.setdefault(item["label"], []).append(group["name"])
        hidden = set(db.load_hidden_labels(db_session).get(product_id, []))
        return {
            "product_id": product_id,
            # Удалённые метки скрываются, пока они свободны: уже распределённые по группам
            # остаются видимыми — их расшифровки правятся здесь же.
            "labels": [
                {"label": label, "groups": assigned.get(label, [])}
                for label in sorted((known | set(assigned)) - (hidden - set(assigned)))
            ],
            "hidden": sorted(hidden),
        }

    @app.get("/api/tracker/labels")
    def tracker_labels(
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
        product: int = Query(default=0),
    ) -> dict[str, Any]:
        """Метки выбранного продукта (из кэша его задач), группы, где они распределены,
        и список удалённых (hidden).

        Без параметра product берётся первый продукт — совместимо со старым фронтендом.
        """
        products = db.load_products(db_session)
        product_id = product or (products[0]["id"] if products else 0)
        return tracker_labels_response(db_session, product_id)

    @app.put("/api/tracker/labels/hidden")
    def put_hidden_labels(
        payload: HiddenLabelsIn,
        product: int = Query(...),
        db_session: DbSession = Depends(get_db),
        _user: UserSession = Depends(require_permission("settings")),
    ) -> dict[str, Any]:
        """Полная замена списка удалённых меток продукта; расшифровки меток не затрагиваются."""
        try:
            db.replace_hidden_labels(db_session, product, payload.labels)
            db_session.commit()
        except ValueError as error:
            db_session.rollback()
            raise HTTPException(status_code=422, detail=str(error)) from error
        return tracker_labels_response(db_session, product)

    @app.post("/api/sync")
    def sync_now(_user: UserSession = Depends(require_permission("sync"))) -> dict[str, Any]:
        """Форс-синхронизация кэша с трекером; при неудаче кэш остаётся прежним."""
        try:
            return sync_tracker()
        except sync_service.SyncInProgress:
            raise HTTPException(status_code=409, detail="Синхронизация уже выполняется") from None
        except sync_service.SyncNotConfigured as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        except TrackerError as error:
            raise HTTPException(status_code=503, detail="WB Tracker недоступен") from error

    def login_error_page(detail: str, status_code: int) -> HTMLResponse:
        """Простая страница ошибки входа: причина и ссылка на повторную попытку."""
        safe_detail = html.escape(detail)
        return HTMLResponse(
            "<!doctype html><html lang=ru><meta charset=utf-8><title>Вход не выполнен</title>"
            "<body style='font-family:Arial,sans-serif;max-width:460px;margin:80px auto;text-align:center'>"
            "<h1>Вход не выполнен</h1>"
            f"<p style='color:#666'>{safe_detail}</p>"
            "<p><a href='/auth/login'>Попробовать снова</a></p></body></html>",
            status_code=status_code,
        )

    @app.get("/auth/login", include_in_schema=False)
    def login_redirect(request: Request, db_session: DbSession = Depends(get_db)):
        """Вход: живая сессия — на дашборд, иначе редирект на страницу входа SSO."""
        session = auth.get_session(request.cookies, db_session)
        if session is not None and valid_site_session(session, db_session):
            return RedirectResponse("/", status_code=SESSION_PAGE_REDIRECT)
        if not keycloak.is_configured(settings):
            raise HTTPException(status_code=503, detail="Вход через SSO пока недоступен")
        challenge = keycloak.new_login_challenge()
        try:
            authorize_url = keycloak.authorization_url(settings, challenge)
        except keycloak.KeycloakError as keycloak_error:
            logger.warning("SSO недоступен при входе: %s", keycloak_error)
            return login_error_page("SSO временно недоступен.", 502)
        response = RedirectResponse(authorize_url, status_code=LOGIN_REDIRECT_STATUS)
        response.set_cookie(
            keycloak.OIDC_STATE_COOKIE,
            keycloak.pack_state_cookie(settings, challenge),
            max_age=keycloak.STATE_COOKIE_MAX_AGE_SECONDS,
            httponly=True,
            samesite="lax",
            secure=settings.secure_cookies,
            path="/",
        )
        return response

    @app.get("/auth/callback", include_in_schema=False)
    def login_callback(
        request: Request,
        db_session: DbSession = Depends(get_db),
        code: str = Query(default=""),
        state: str = Query(default=""),
        error: str = Query(default=""),
    ):
        """Ответ SSO: код обменивается на токены, создаётся серверная сессия.

        Провижининг пользователя (db.provision_oidc_user) и новая сессия уходят
        одним commit'ом внутри create_session.
        """
        if not settings.keycloak_configured:
            raise HTTPException(status_code=503, detail="Вход через SSO пока недоступен")
        if error:
            return login_error_page("SSO отклонил вход.", 401)
        challenge = keycloak.unpack_state_cookie(settings, request.cookies.get(keycloak.OIDC_STATE_COOKIE))
        if challenge is None or not secrets.compare_digest(challenge["state"].encode("ascii"), state.encode("utf-8")):
            return login_error_page("Сессия входа устарела или повреждена — попробуйте войти снова.", 401)
        if not code:
            return login_error_page("SSO не вернул код авторизации.", 401)
        try:
            claims = keycloak.exchange_code(settings, code, challenge["verifier"], challenge["nonce"])
        except keycloak.KeycloakError as keycloak_error:
            logger.warning("Вход через SSO не удался: %s", keycloak_error)
            return login_error_page("SSO временно недоступен.", 502)
        if claims["username"] in RESERVED_USERNAMES:
            raise HTTPException(status_code=403, detail="Вход запрещён")
        username = claims["username"]
        principal = hashlib.sha256(
            (settings.keycloak_issuer.rstrip("/") + "\0" + claims["subject"]).encode()
        ).hexdigest()
        identity = db_session.get(db.OidcIdentity, username)
        if identity is None:
            if db_session.query(db.OidcIdentity).filter_by(principal=principal).first():
                return login_error_page("Логин изменился. Обратитесь к администратору.", 403)
            db_session.add(db.OidcIdentity(username=username, principal=principal))
        elif identity.principal != principal:
            return login_error_page("Учётная запись не соответствует профилю.", 403)
        site_user = db.provision_oidc_user(db_session, claims, settings.admins)
        # истёкшие сессии уйдут тем же commit, что и новая (внутри create_session)
        auth.purge_expired_sessions(db_session)
        try:
            token = auth.create_session(db_session, site_user, settings.session_ttl_hours)
        except IntegrityError:
            db_session.rollback()
            return login_error_page("Вход не завершён. Попробуйте снова.", 409)
        logger.info("Вход через SSO: %s", site_user.username)
        response = RedirectResponse("/", status_code=SESSION_PAGE_REDIRECT)
        response.delete_cookie(keycloak.OIDC_STATE_COOKIE, path="/")
        auth.set_session_cookie(response, token, settings)
        return response

    @app.post("/auth/logout", include_in_schema=False)
    def logout(db_session: DbSession = Depends(get_db), user: UserSession = Depends(current_user)):
        """Локальный выход (сессия и cookie) + адрес выхода из SSO, если он объявлен."""
        db_session.delete(user)
        db_session.commit()
        response = JSONResponse({"ok": True, "logout_url": keycloak.end_session_url(settings)})
        auth.clear_session_cookie(response)
        return response

    if foundation_dist is not None:
        app.mount(
            "/__foundation",
            StaticFiles(directory=foundation_dist, html=True),
            name="foundation-preview",
        )

    # Статика монтируется последней, чтобы не перекрывать маршруты API и SSO.
    app.mount("/", StaticFiles(directory=settings.static_dir), name="static")

    return app


app = create_app()
