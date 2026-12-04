from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Livro(Base):
    """Entidade Livro conforme diagrama UML."""

    __tablename__ = "Livro"

    IDLivro: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    Nome: Mapped[str] = mapped_column(String(200), nullable=False, index=True)

    Descricao: Mapped[str] = mapped_column(Text, nullable=False)

    Disponivel: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    IDUsuario: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("Usuario.IDUsuario", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    CriadoEm: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )

    AtualizadoEm: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
        nullable=False,
    )

    autor = relationship("Usuario", back_populates="livros")
    imagens = relationship(
        "ImagemLivro",
        back_populates="livro",
        cascade="all, delete-orphan",
        order_by="ImagemLivro.Ordem",
    )
    favoritos = relationship("Favorito", back_populates="livro", cascade="all, delete-orphan")
