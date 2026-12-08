from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.auth import UsuarioResponse
from src.schemas.livro import LivroListResponse
from src.schemas.usuario import CreateEscritorRequest, EscritorStatusRequest, UsuarioListResponse
from src.security import require_profiles
from src.services import backoffice_service, livro_service

router = APIRouter(prefix="/backoffice", tags=["BackOffice"])


@router.post("/escritores", response_model=UsuarioResponse, status_code=status.HTTP_201_CREATED)
def create_escritor(
    payload: CreateEscritorRequest,
    _admin: Usuario = Depends(require_profiles(PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> Usuario:
    """Cadastra um novo escritor (exclusivo do perfil BACKOFFICE)."""

    return backoffice_service.create_escritor(db, payload)


@router.get("/escritores", response_model=UsuarioListResponse)
def list_escritores(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=50),
    _admin: Usuario = Depends(require_profiles(PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> UsuarioListResponse:
    """Lista todos os escritores cadastrados na plataforma com paginação."""

    return backoffice_service.list_escritores(db, page=page, size=size)


@router.patch("/escritores/{id_usuario}/status", response_model=UsuarioResponse)
def set_escritor_status(
    id_usuario: int,
    payload: EscritorStatusRequest,
    _admin: Usuario = Depends(require_profiles(PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> Usuario:
    """Ativa ou desativa um escritor (exclusivo do perfil BACKOFFICE)."""

    return backoffice_service.set_escritor_status(db, id_usuario=id_usuario, ativo=payload.Ativo)


@router.get("/livros", response_model=LivroListResponse)
def list_all_livros(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=50),
    _admin: Usuario = Depends(require_profiles(PerfilUsuario.BACKOFFICE)),
    db: Session = Depends(get_db),
) -> LivroListResponse:
    """Lista todas as publicações da plataforma (inclusive indisponíveis) para gestão do BackOffice."""

    return livro_service.list_all_livros_backoffice(db, page=page, size=size)
