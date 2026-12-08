from sqlalchemy import select
from sqlalchemy.orm import Session

from src.config import settings
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.security import hash_password


def run_seed(db: Session) -> None:
    """Garante a existência do usuário BackOffice inicial de forma idempotente."""

    login = settings.BACKOFFICE_LOGIN.strip().lower()
    email = settings.BACKOFFICE_EMAIL.strip().lower()

    existing_admin = db.scalar(
        select(Usuario).where(
            (Usuario.Login == login)
            | (Usuario.Email == email)
        )
    )
    if existing_admin is not None:
        return

    admin = Usuario(
        Nome=settings.BACKOFFICE_NOME.strip(),
        Email=email,
        Login=login,
        SenhaHash=hash_password(settings.BACKOFFICE_SENHA),
        Perfil=PerfilUsuario.BACKOFFICE,
        Ativo=True,
    )
    db.add(admin)
    db.commit()
