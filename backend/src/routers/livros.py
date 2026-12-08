from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.livro import (
    AutocompleteResponse,
    LivroCreateRequest,
    LivroListResponse,
    LivroResponse,
    LivroUpdateRequest,
    LivroVisibilidadeRequest,
)
from src.security import get_optional_current_user, require_profiles
from src.services import livro_service

router = APIRouter(tags=["Livros"])


@router.get("/livros", response_model=LivroListResponse)
def list_public_livros(
    nome: str | None = Query(default=None, description="Filtrar por nome do livro"),
    autor: str | None = Query(default=None, description="Filtrar por nome do autor"),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
) -> LivroListResponse:
    """Listagem pública de livros disponíveis com filtros e paginação."""

    return livro_service.list_public_livros(db, nome=nome, autor=autor, page=page, size=size)


@router.get("/livros/autocomplete", response_model=AutocompleteResponse)
def autocomplete_livros(
    q: str = Query(..., min_length=1, description="Termo digitado para sugestão"),
    limit: int = Query(default=10, ge=1, le=20),
    tipo: Literal["livro", "autor"] | None = Query(default=None, description="Filtra apenas livros ou autores"),
    db: Session = Depends(get_db),
) -> AutocompleteResponse:
    """Sugestões de livros disponíveis e autores enquanto o usuário digita."""

    return livro_service.autocomplete_public_livros(db, query=q, limit=limit, tipo=tipo)


@router.get("/livros/{id_livro}", response_model=LivroResponse)
def get_public_livro(
    id_livro: int,
    current_user: Usuario | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> LivroResponse:
    """Detalhes de um livro disponível (ou indisponível para o escritor dono e BackOffice)."""

    livro = livro_service.get_livro_detail(db, id_livro, current_user=current_user)
    return LivroResponse.model_validate(livro)


@router.get("/escritor/livros", response_model=LivroListResponse)
def list_meus_livros(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=50),
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.ESCRITOR)),
    db: Session = Depends(get_db),
) -> LivroListResponse:
    """Listagem exclusiva dos livros do escritor autenticado (incluindo indisponíveis)."""

    return livro_service.list_escritor_livros(db, current_user, page=page, size=size)


@router.post("/livros", response_model=LivroResponse, status_code=status.HTTP_201_CREATED)
def create_livro(
    payload: LivroCreateRequest,
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.ESCRITOR)),
    db: Session = Depends(get_db),
) -> LivroResponse:
    """Publica um novo livro (exclusivo para perfil ESCRITOR, mínimo 3 imagens)."""

    livro = livro_service.create_livro(db, payload, current_user)
    return LivroResponse.model_validate(livro)


@router.put("/livros/{id_livro}", response_model=LivroResponse)
def update_livro(
    id_livro: int,
    payload: LivroUpdateRequest,
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.ESCRITOR, PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> LivroResponse:
    """Edita um livro (escritor dono ou BackOffice)."""

    livro = livro_service.update_livro(db, id_livro, payload, current_user)
    return LivroResponse.model_validate(livro)


@router.patch("/livros/{id_livro}/visibilidade", response_model=LivroResponse)
def update_visibilidade(
    id_livro: int,
    payload: LivroVisibilidadeRequest,
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.ESCRITOR, PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> LivroResponse:
    """Altera a visibilidade (Disponivel) do livro."""

    livro = livro_service.update_livro_visibilidade(db, id_livro, payload, current_user)
    return LivroResponse.model_validate(livro)
