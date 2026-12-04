from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from src.errors.exceptions import BadRequestError, NotFoundError
from src.models.favorito import Favorito
from src.models.livro import Livro
from src.models.usuario import Usuario
from src.schemas.livro import LivroListResponse, LivroResponse


def list_favoritos(
    db: Session,
    current_user: Usuario,
    page: int = 1,
    size: int = 12,
) -> LivroListResponse:
    """Lista os livros disponíveis favoritados pelo leitor autenticado com paginação."""

    filters = (Favorito.IDUsuario == current_user.IDUsuario, Livro.Disponivel.is_(True))
    stmt = (
        select(Livro)
        .join(Favorito, Favorito.IDLivro == Livro.IDLivro)
        .options(joinedload(Livro.autor), joinedload(Livro.imagens))
        .where(*filters)
        .order_by(Favorito.CriadoEm.desc())
    )
    count_stmt = (
        select(func.count(Livro.IDLivro))
        .join(Favorito, Favorito.IDLivro == Livro.IDLivro)
        .where(*filters)
    )
    total = db.scalar(count_stmt) or 0
    offset = (page - 1) * size
    livros = db.scalars(stmt.offset(offset).limit(size)).unique().all()

    return LivroListResponse(
        items=[LivroResponse.model_validate(livro) for livro in livros],
        total=total,
        page=page,
        size=size,
    )


def add_favorito(db: Session, id_livro: int, current_user: Usuario) -> Favorito:
    """Adiciona um livro disponível aos favoritos do leitor."""

    livro = db.scalar(select(Livro).where(Livro.IDLivro == id_livro))
    if livro is None or not livro.Disponivel:
        raise NotFoundError("Livro não encontrado.")

    existing = db.scalar(
        select(Favorito).where(
            Favorito.IDUsuario == current_user.IDUsuario,
            Favorito.IDLivro == id_livro,
        )
    )
    if existing is not None:
        raise BadRequestError("Este livro já está nos seus favoritos.")

    favorito = Favorito(IDUsuario=current_user.IDUsuario, IDLivro=id_livro)
    db.add(favorito)
    db.commit()
    db.refresh(favorito)
    return favorito


def remove_favorito(db: Session, id_livro: int, current_user: Usuario) -> None:
    """Remove um livro da lista de favoritos do leitor."""

    favorito = db.scalar(
        select(Favorito).where(
            Favorito.IDUsuario == current_user.IDUsuario,
            Favorito.IDLivro == id_livro,
        )
    )
    if favorito is None:
        raise NotFoundError("Livro não está nos favoritos.")

    db.delete(favorito)
    db.commit()
