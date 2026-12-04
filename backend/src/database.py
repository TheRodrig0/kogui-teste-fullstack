from collections.abc import Generator
from datetime import datetime, timezone

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from src.config import settings

is_sqlite = settings.DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Classe base para todos os modelos ORM."""


def utc_now() -> datetime:
    """Retorna o timestamp atual em UTC."""

    return datetime.now(timezone.utc)


def get_db() -> Generator[Session, None, None]:
    """Abre uma sessão por requisição e garante o fechamento ao final."""

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Cria as tabelas no banco caso ainda não existam."""

    from src.models.favorito import Favorito  # noqa: F401
    from src.models.imagem_livro import ImagemLivro  # noqa: F401
    from src.models.livro import Livro  # noqa: F401
    from src.models.usuario import Usuario  # noqa: F401

    Base.metadata.create_all(bind=engine)
