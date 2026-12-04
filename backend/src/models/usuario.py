from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Enum as SqlEnum, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import Base
from src.models.enums import PerfilUsuario


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Usuario(Base):
    """Entidade Usuario conforme diagrama UML."""

    __tablename__ = "Usuario"

    IDUsuario: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    Nome: Mapped[str] = mapped_column(String(150), nullable=False)

    Email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )

    Login: Mapped[str] = mapped_column(
        String(80),
        unique=True,
        nullable=False,
        index=True,
    )

    SenhaHash: Mapped[str] = mapped_column(String(255), nullable=False)

    Perfil: Mapped[PerfilUsuario] = mapped_column(
        SqlEnum(PerfilUsuario, name="PerfilUsuario"),
        nullable=False,
    )

    Ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    CriadoEm: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )

    livros = relationship("Livro", back_populates="autor")
    favoritos = relationship("Favorito", back_populates="usuario", cascade="all, delete-orphan")
