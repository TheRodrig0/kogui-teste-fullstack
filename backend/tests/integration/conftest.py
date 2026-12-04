from pathlib import Path

import bcrypt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from src import main as main_module
from src.database import Base, get_db
from src.main import app
from src.routers import uploads as uploads_router
from src.seeds.backoffice import run_seed

_ORIG_GENSALT = bcrypt.gensalt


@pytest.fixture(autouse=True)
def _fast_bcrypt(monkeypatch: pytest.MonkeyPatch) -> None:
    """Reduz o custo do bcrypt nos testes mantendo o algoritmo real."""
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": _ORIG_GENSALT(rounds=4, prefix=prefix))


@pytest.fixture()
def session_factory(tmp_path: Path):
    """Cria um banco SQLite isolado por teste e devolve a fábrica de sessões."""
    db_file = tmp_path / "test.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _enable_fk(dbapi_conn, _record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as session:
        run_seed(session)

    try:
        yield TestingSessionLocal
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(session_factory):
    """Sessão isolada para inspeção ou ajuste direto no banco dentro do teste."""
    session: Session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def uploads_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Isola o diretório de uploads em tmp_path para não tocar backend/uploads/ real."""
    upload_path = tmp_path / "uploads"
    upload_path.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(uploads_router, "UPLOAD_DIR", upload_path)
    return upload_path


@pytest.fixture()
def client(session_factory, uploads_dir: Path, monkeypatch: pytest.MonkeyPatch):
    """TestClient do FastAPI com uma nova sessão por requisição HTTP e uploads isolados."""

    def _override_get_db():
        db: Session = session_factory()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(main_module, "init_db", lambda: None)
    monkeypatch.setattr(main_module, "run_seed", lambda _db: None)
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
