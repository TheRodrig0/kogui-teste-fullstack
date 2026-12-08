from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.errors.exceptions import NotFoundError
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.auth import UsuarioResponse
from src.schemas.usuario import CreateEscritorRequest, UsuarioListResponse
from src.security import hash_password
from src.services.auth_service import ensure_unique_login_and_email


def create_escritor(db: Session, payload: CreateEscritorRequest) -> Usuario:
    """Cadastra um novo usuário com perfil ESCRITOR (ação exclusiva do BackOffice)."""

    login = payload.Login.strip().lower()
    email = payload.Email.strip().lower()
    ensure_unique_login_and_email(db, login, email)

    escritor = Usuario(
        Nome=payload.Nome.strip(),
        Email=email,
        Login=login,
        SenhaHash=hash_password(payload.Senha),
        Perfil=PerfilUsuario.ESCRITOR,
        Ativo=True,
    )
    db.add(escritor)
    db.commit()
    db.refresh(escritor)
    return escritor


def list_escritores(db: Session, page: int = 1, size: int = 12) -> UsuarioListResponse:
    """Lista os usuários com perfil ESCRITOR com paginação."""

    stmt = (
        select(Usuario)
        .where(Usuario.Perfil == PerfilUsuario.ESCRITOR)
        .order_by(Usuario.Nome.asc())
    )
    total = db.scalar(
        select(func.count(Usuario.IDUsuario)).where(Usuario.Perfil == PerfilUsuario.ESCRITOR)
    ) or 0
    offset = (page - 1) * size
    escritores = db.scalars(stmt.offset(offset).limit(size)).all()

    return UsuarioListResponse(
        items=[UsuarioResponse.model_validate(escritor) for escritor in escritores],
        total=total,
        page=page,
        size=size,
    )


def set_escritor_status(db: Session, id_usuario: int, ativo: bool) -> Usuario:
    """Ativa ou desativa um escritor cadastrado (ação exclusiva do BackOffice)."""

    escritor = db.scalar(
        select(Usuario).where(
            Usuario.IDUsuario == id_usuario,
            Usuario.Perfil == PerfilUsuario.ESCRITOR,
        )
    )
    if escritor is None:
        raise NotFoundError("Escritor não encontrado.")

    escritor.Ativo = ativo
    db.commit()
    db.refresh(escritor)
    return escritor
