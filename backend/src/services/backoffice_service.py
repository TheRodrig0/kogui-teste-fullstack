from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.schemas.usuario import CreateEscritorRequest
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


def list_escritores(db: Session) -> list[Usuario]:
    """Lista todos os usuários com perfil ESCRITOR."""

    return list(
        db.scalars(
            select(Usuario)
            .where(Usuario.Perfil == PerfilUsuario.ESCRITOR)
            .order_by(Usuario.Nome.asc())
        ).all()
    )
