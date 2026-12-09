from sqlalchemy import select
from sqlalchemy.orm import Session

from src.errors.exceptions import BadRequestError, UnauthorizedError
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.auth import LoginRequest, RegisterLeitorRequest, TokenResponse, UsuarioResponse
from src.security import create_access_token, hash_password, verify_password


def ensure_unique_login_and_email(db: Session, login: str, email: str) -> None:
    """Garante unicidade de Login e Email já normalizados antes de criar um usuário."""

    normalized_login = login.strip().lower()
    normalized_email = email.strip().lower()

    existing_login = db.scalar(select(Usuario).where(Usuario.Login == normalized_login))
    if existing_login is not None:
        raise BadRequestError("Já existe um usuário cadastrado com este login.")

    existing_email = db.scalar(select(Usuario).where(Usuario.Email == normalized_email))
    if existing_email is not None:
        raise BadRequestError("Já existe um usuário cadastrado com este e-mail.")


def register_leitor(db: Session, payload: RegisterLeitorRequest) -> Usuario:
    """Realiza o autocadastro de um usuário com perfil LEITOR."""

    login = payload.Login.strip().lower()
    email = payload.Email.strip().lower()
    ensure_unique_login_and_email(db, login, email)

    leitor = Usuario(
        Nome=payload.Nome.strip(),
        Email=email,
        Login=login,
        SenhaHash=hash_password(payload.Senha),
        Perfil=PerfilUsuario.LEITOR,
        Ativo=True,
    )
    db.add(leitor)
    db.commit()
    db.refresh(leitor)
    return leitor


def authenticate_user(db: Session, payload: LoginRequest) -> TokenResponse:
    """Valida credenciais e retorna o JWT junto com os dados públicos do usuário."""

    user = db.scalar(select(Usuario).where(Usuario.Login == payload.Login.strip().lower()))
    if user is None or not verify_password(payload.Senha, user.SenhaHash):
        raise UnauthorizedError("Login e/ou senha inválidos.")

    if not user.Ativo:
        raise UnauthorizedError("Usuário inativo.")

    token = create_access_token(user_id=user.IDUsuario, perfil=user.Perfil)
    return TokenResponse(
        access_token=token,
        usuario=UsuarioResponse.model_validate(user),
    )
