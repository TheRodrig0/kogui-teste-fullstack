from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.favorito import FavoritoResponse
from src.schemas.livro import LivroListResponse
from src.security import require_profiles
from src.services import favorito_service

router = APIRouter(prefix="/favoritos", tags=["Favoritos"])


@router.get("", response_model=LivroListResponse)
def list_favoritos(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=50),
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.LEITOR)),
    db: Session = Depends(get_db),
) -> LivroListResponse:
    """Lista os livros favoritados pelo leitor autenticado com paginação."""

    return favorito_service.list_favoritos(db, current_user, page=page, size=size)


@router.post("/{id_livro}", response_model=FavoritoResponse, status_code=status.HTTP_201_CREATED)
def add_favorito(
    id_livro: int,
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.LEITOR)),
    db: Session = Depends(get_db),
) -> FavoritoResponse:
    """Adiciona um livro aos favoritos do leitor autenticado."""

    fav = favorito_service.add_favorito(db, id_livro, current_user)
    return FavoritoResponse.model_validate(fav)


@router.delete("/{id_livro}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorito(
    id_livro: int,
    current_user: Usuario = Depends(require_profiles(PerfilUsuario.LEITOR)),
    db: Session = Depends(get_db),
) -> Response:
    """Remove um livro dos favoritos do leitor autenticado."""

    favorito_service.remove_favorito(db, id_livro, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
