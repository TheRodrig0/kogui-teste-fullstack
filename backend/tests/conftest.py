from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from src import main as main_module
from src.config import settings
from src.database import Base, get_db
from src.main import app
from src.seeds.backoffice import run_seed


@pytest.fixture()
def db_session(tmp_path: Path):
    """Cria um banco SQLite isolado por teste para não afetar o database.db local."""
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

    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def client(db_session: Session, monkeypatch: pytest.MonkeyPatch):
    """TestClient do FastAPI usando banco isolado e sem tocar o database.db real no lifespan."""

    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    monkeypatch.setattr(main_module, "init_db", lambda: None)
    monkeypatch.setattr(main_module, "run_seed", lambda _db: None)
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def login_and_get_headers(client: TestClient, login: str, senha: str) -> dict[str, str]:
    """Autentica um usuário e devolve o header Authorization Bearer."""
    response = client.post("/auth/login", json={"Login": login, "Senha": senha})
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def backoffice_headers(client: TestClient) -> dict[str, str]:
    return login_and_get_headers(client, settings.BACKOFFICE_LOGIN, settings.BACKOFFICE_SENHA)
