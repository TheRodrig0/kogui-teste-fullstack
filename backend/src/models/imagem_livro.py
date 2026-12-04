from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import Base


class ImagemLivro(Base):
    """Entidade ImagemLivro conforme diagrama UML (composição de Livro)."""

    __tablename__ = "ImagemLivro"

    IDImagemLivro: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    IDLivro: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("Livro.IDLivro", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    
    Caminho: Mapped[str] = mapped_column(String(500), nullable=False)
    
    Ordem: Mapped[int] = mapped_column(Integer, nullable=False)

    livro = relationship("Livro", back_populates="imagens")
