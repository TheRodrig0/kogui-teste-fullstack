from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.config import settings
from src.database import get_db
from src.errors.exceptions import ForbiddenError, UnauthorizedError
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Gera hash seguro da senha usando bcrypt."""

    password_bytes = password.encode("utf-8")
    hashed = bcrypt.hashpw(password_bytes, bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Compara uma senha em texto puro com o hash armazenado."""

    password_bytes = password.encode("utf-8")
    if len(password_bytes) > 72:
        return False

    return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))


def create_access_token(user_id: int, perfil: PerfilUsuario) -> str:
    """Gera um token JWT assinado contendo ID e perfil do usuário."""

    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "perfil": perfil.value,
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Decodifica e valida assinatura e expiração do JWT."""

    try:
        return jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Token inválido ou expirado.") from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Usuario:
    """Obtém o usuário autenticado a partir do header Authorization: Bearer <token>."""

    if credentials is None or not credentials.credentials:
        raise UnauthorizedError("Token de autenticação não informado.")

    payload = decode_access_token(credentials.credentials)

    sub = payload.get("sub")
    if sub is None or not str(sub).isdigit():
        raise UnauthorizedError("Token inválido.")

    user = db.scalar(select(Usuario).where(Usuario.IDUsuario == int(sub)))
    if user is None or not user.Ativo:
        raise UnauthorizedError("Usuário não encontrado ou inativo.")

    return user


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Usuario | None:
    """Retorna o usuário autenticado se houver token válido; caso contrário retorna None."""

    if credentials is None or not credentials.credentials:
        return None

    try:
        return get_current_user(credentials=credentials, db=db)
    except UnauthorizedError:
        return None


def require_profiles(*allowed_profiles: PerfilUsuario):
    """Cria uma dependência FastAPI que restringe o endpoint aos perfis informados."""

    def _check_profile(current_user: Usuario = Depends(get_current_user)) -> Usuario:
        if current_user.Perfil not in allowed_profiles:
            raise ForbiddenError("Você não tem permissão para acessar este recurso.")
        return current_user

    return _check_profile
