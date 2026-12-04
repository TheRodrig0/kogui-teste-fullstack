from sqlalchemy import select
from sqlalchemy.orm import Session

from src.config import settings
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.security import hash_password


def run_seed(db: Session) -> None:
    """Garante a existência do usuário BackOffice inicial de forma idempotente."""

    existing_admin = db.scalar(
        select(Usuario).where(
            (Usuario.Login == settings.BACKOFFICE_LOGIN)
            | (Usuario.Email == settings.BACKOFFICE_EMAIL)
        )
    )
    if existing_admin is not None:
        return

    admin = Usuario(
        Nome=settings.BACKOFFICE_NOME,
        Email=settings.BACKOFFICE_EMAIL,
        Login=settings.BACKOFFICE_LOGIN,
        SenhaHash=hash_password(settings.BACKOFFICE_SENHA),
        Perfil=PerfilUsuario.BACKOFFICE,
        Ativo=True,
    )
    db.add(admin)
    db.commit()
