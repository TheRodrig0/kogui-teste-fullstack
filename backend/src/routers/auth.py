from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.usuario import Usuario
from src.schemas.auth import LoginRequest, RegisterLeitorRequest, TokenResponse, UsuarioResponse
from src.security import get_current_user
from src.services import auth_service

router = APIRouter(prefix="/auth", tags=["Autenticação"])


@router.post("/register", response_model=UsuarioResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterLeitorRequest, db: Session = Depends(get_db)) -> Usuario:
    """Autocadastro público de usuário com perfil LEITOR."""

    return auth_service.register_leitor(db, payload)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Autentica usuário (Leitor, Escritor ou BackOffice) e retorna token JWT."""

    return auth_service.authenticate_user(db, payload)


@router.get("/me", response_model=UsuarioResponse)
def me(current_user: Usuario = Depends(get_current_user)) -> Usuario:
    """Retorna os dados do usuário autenticado pelo token JWT."""

    return current_user
