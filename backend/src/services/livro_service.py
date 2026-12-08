from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from src.errors.exceptions import ForbiddenError, NotFoundError
from src.models.enums import PerfilUsuario
from src.models.imagem_livro import ImagemLivro
from src.models.livro import Livro
from src.models.usuario import Usuario
from src.routers import uploads as uploads_router
from src.schemas.livro import (
    AutocompleteItem,
    AutocompleteResponse,
    ImagemLivroInput,
    LivroCreateRequest,
    LivroListResponse,
    LivroResponse,
    LivroUpdateRequest,
    LivroVisibilidadeRequest,
)


def _get_livro_or_404(db: Session, id_livro: int) -> Livro:
    livro = db.scalar(
        select(Livro)
        .options(joinedload(Livro.autor), joinedload(Livro.imagens))
        .where(Livro.IDLivro == id_livro)
    )
    if livro is None:
        raise NotFoundError("Livro não encontrado.")
    return livro


def _can_manage_livro(livro: Livro, current_user: Usuario | None) -> bool:
    if current_user is None:
        return False

    is_backoffice = current_user.Perfil == PerfilUsuario.BACKOFFICE
    is_owner_writer = (
        current_user.Perfil == PerfilUsuario.ESCRITOR
        and livro.IDUsuario == current_user.IDUsuario
    )
    return is_backoffice or is_owner_writer


def _ensure_can_manage_livro(livro: Livro, current_user: Usuario) -> None:
    if not _can_manage_livro(livro, current_user):
        raise ForbiddenError("Você não tem permissão para alterar este livro.")


def _build_imagens(imagens: list[ImagemLivroInput]) -> list[ImagemLivro]:
    return [
        ImagemLivro(Caminho=img.Caminho.strip(), Ordem=img.Ordem)
        for img in sorted(imagens, key=lambda item: item.Ordem)
    ]


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _remove_orphan_upload_files(db: Session, removed_paths: set[str]) -> None:
    if not removed_paths:
        return

    still_referenced = set(
        db.scalars(
            select(ImagemLivro.Caminho).where(ImagemLivro.Caminho.in_(removed_paths))
        ).all()
    )
    upload_root = uploads_router.UPLOAD_DIR.resolve()

    for caminho in removed_paths - still_referenced:
        if not caminho.startswith("/uploads/"):
            continue
        filename = caminho.removeprefix("/uploads/")
        file_path = (upload_root / filename).resolve()
        if file_path.parent == upload_root and file_path.is_file():
            file_path.unlink(missing_ok=True)


def _paginate_livros(stmt, count_stmt, db: Session, page: int, size: int) -> LivroListResponse:
    total = db.scalar(count_stmt) or 0
    offset = (page - 1) * size
    livros = db.scalars(stmt.offset(offset).limit(size)).unique().all()

    return LivroListResponse(
        items=[LivroResponse.model_validate(livro) for livro in livros],
        total=total,
        page=page,
        size=size,
    )


def list_public_livros(
    db: Session,
    nome: str | None = None,
    autor: str | None = None,
    page: int = 1,
    size: int = 12,
) -> LivroListResponse:
    """Lista apenas livros disponíveis para exibição pública com filtros e paginação."""

    filters = [Livro.Disponivel.is_(True)]

    if nome:
        filters.append(Livro.Nome.ilike(f"%{_escape_like(nome.strip())}%", escape="\\"))

    if autor:
        filters.append(Usuario.Nome.ilike(f"%{_escape_like(autor.strip())}%", escape="\\"))

    stmt = (
        select(Livro)
        .join(Livro.autor)
        .options(joinedload(Livro.autor), joinedload(Livro.imagens))
        .where(*filters)
        .order_by(Livro.CriadoEm.desc())
    )
    count_stmt = select(func.count(Livro.IDLivro)).join(Livro.autor).where(*filters)
    return _paginate_livros(stmt, count_stmt, db, page, size)


def autocomplete_public_livros(
    db: Session,
    query: str,
    limit: int = 10,
    tipo: Literal["livro", "autor"] | None = None,
) -> AutocompleteResponse:
    """Retorna sugestões balanceadas de livros disponíveis e/ou autores conforme o usuário digita."""

    termo = query.strip()
    if not termo:
        return AutocompleteResponse(sugestoes=[])

    like_term = f"%{_escape_like(termo)}%"

    livros_items: list[AutocompleteItem] = []
    if tipo in (None, "livro"):
        livros_rows = db.execute(
            select(Livro.IDLivro, Livro.Nome)
            .where(Livro.Disponivel.is_(True), Livro.Nome.ilike(like_term, escape="\\"))
            .order_by(Livro.Nome.asc())
            .limit(limit)
        ).all()
        livros_items = [AutocompleteItem(tipo="livro", id=row.IDLivro, valor=row.Nome) for row in livros_rows]

    autores_items: list[AutocompleteItem] = []
    if tipo in (None, "autor"):
        autores_rows = db.execute(
            select(Usuario.IDUsuario, Usuario.Nome)
            .join(Livro, Livro.IDUsuario == Usuario.IDUsuario)
            .where(Livro.Disponivel.is_(True), Usuario.Nome.ilike(like_term, escape="\\"))
            .distinct()
            .order_by(Usuario.Nome.asc())
            .limit(limit)
        ).all()
        autores_items = [AutocompleteItem(tipo="autor", id=row.IDUsuario, valor=row.Nome) for row in autores_rows]

    if tipo == "livro":
        return AutocompleteResponse(sugestoes=livros_items)
    if tipo == "autor":
        return AutocompleteResponse(sugestoes=autores_items)

    livros_quota = min(len(livros_items), max(limit - len(autores_items), (limit + 1) // 2))
    autores_quota = limit - livros_quota
    sugestoes = livros_items[:livros_quota] + autores_items[:autores_quota]

    return AutocompleteResponse(sugestoes=sugestoes)


def get_livro_detail(db: Session, id_livro: int, current_user: Usuario | None = None) -> Livro:
    """Retorna detalhes de livro disponível, ou indisponível se for o escritor dono ou BackOffice."""

    livro = _get_livro_or_404(db, id_livro)
    if not livro.Disponivel and not _can_manage_livro(livro, current_user):
        raise NotFoundError("Livro não encontrado.")

    return livro


def list_escritor_livros(db: Session, current_user: Usuario, page: int = 1, size: int = 12) -> LivroListResponse:
    """Lista exclusivamente os livros do escritor autenticado (incluindo indisponíveis)."""

    stmt = (
        select(Livro)
        .options(joinedload(Livro.autor), joinedload(Livro.imagens))
        .where(Livro.IDUsuario == current_user.IDUsuario)
        .order_by(Livro.CriadoEm.desc())
    )
    count_stmt = select(func.count(Livro.IDLivro)).where(Livro.IDUsuario == current_user.IDUsuario)
    return _paginate_livros(stmt, count_stmt, db, page, size)


def list_all_livros_backoffice(db: Session, page: int = 1, size: int = 12) -> LivroListResponse:
    """Lista todos os livros da plataforma (disponíveis ou não) para o BackOffice."""

    stmt = (
        select(Livro)
        .options(joinedload(Livro.autor), joinedload(Livro.imagens))
        .order_by(Livro.CriadoEm.desc())
    )
    count_stmt = select(func.count(Livro.IDLivro))
    return _paginate_livros(stmt, count_stmt, db, page, size)


def create_livro(db: Session, payload: LivroCreateRequest, current_user: Usuario) -> Livro:
    """Cria um novo livro para o escritor autenticado."""

    livro = Livro(
        Nome=payload.Nome.strip(),
        Descricao=payload.Descricao.strip(),
        Disponivel=payload.Disponivel,
        IDUsuario=current_user.IDUsuario,
        imagens=_build_imagens(payload.Imagens),
    )
    db.add(livro)
    db.commit()
    return _get_livro_or_404(db, livro.IDLivro)


def update_livro(db: Session, id_livro: int, payload: LivroUpdateRequest, current_user: Usuario) -> Livro:
    """Atualiza um livro garantindo que apenas o escritor dono ou BackOffice possa editar."""

    livro = _get_livro_or_404(db, id_livro)
    _ensure_can_manage_livro(livro, current_user)

    old_paths = {img.Caminho for img in livro.imagens}
    new_paths = {img.Caminho.strip() for img in payload.Imagens}
    removed_paths = old_paths - new_paths

    livro.Nome = payload.Nome.strip()
    livro.Descricao = payload.Descricao.strip()
    livro.Disponivel = payload.Disponivel
    livro.imagens.clear()
    livro.imagens.extend(_build_imagens(payload.Imagens))

    db.commit()
    _remove_orphan_upload_files(db, removed_paths)
    return _get_livro_or_404(db, livro.IDLivro)


def update_livro_visibilidade(
    db: Session,
    id_livro: int,
    payload: LivroVisibilidadeRequest,
    current_user: Usuario,
) -> Livro:
    """Altera a visibilidade (Disponivel) de um livro."""

    livro = _get_livro_or_404(db, id_livro)
    _ensure_can_manage_livro(livro, current_user)

    livro.Disponivel = payload.Disponivel
    db.commit()
    return _get_livro_or_404(db, livro.IDLivro)
