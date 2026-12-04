from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Favorito(Base):
    """Entidade associativa Favorito com chave primária composta (IDUsuario, IDLivro)."""

    __tablename__ = "Favorito"

    IDUsuario: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("Usuario.IDUsuario", ondelete="CASCADE"),
        primary_key=True,
    )

    IDLivro: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("Livro.IDLivro", ondelete="CASCADE"),
        primary_key=True,
    )

    CriadoEm: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )

    usuario = relationship("Usuario", back_populates="favoritos")
    livro = relationship("Livro", back_populates="favoritos")
