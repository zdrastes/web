"""Стартовые продукты: коды чтения задач трекера и миграция баз с ошибочными alias'ами."""
import pytest

from app import db


def products_by_name(engine) -> dict[str, tuple[str, str]]:
    with db.session_factory(engine)() as session:
        return {
            product["name"]: (product["namespace"], product["project_code"])
            for product in db.load_products(session)
        }


def test_database_starts_without_fixture_products(tmp_path):
    engine = db.create_engine("sqlite:///" + (tmp_path / "fresh.db").as_posix())
    db.init_db(engine)
    assert products_by_name(engine) == {}
    engine.dispose()


def test_rejects_database_with_fixture_products(tmp_path):
    engine = db.create_engine("sqlite:///" + (tmp_path / "old.db").as_posix())
    db.init_db(engine, default_products=[
        {"name": "DEMO", "namespace": "demo-namespace", "project_code": "DEMO"},
    ])
    with pytest.raises(RuntimeError, match="DB_URL"):
        db.require_clean_database(engine)
    assert "DEMO" in products_by_name(engine)
    engine.dispose()


def test_init_db_keeps_custom_codes(tmp_path):
    engine = db.create_engine("sqlite:///" + (tmp_path / "custom.db").as_posix())
    db.Base.metadata.create_all(engine)
    with db.session_factory(engine)() as session:
        session.add(db.Product(name="Свой", namespace="MYNS", project_code="MYPROJ", sort_order=0))
        session.commit()

    db.init_db(engine)

    assert products_by_name(engine)["Свой"] == ("MYNS", "MYPROJ")
    engine.dispose()
