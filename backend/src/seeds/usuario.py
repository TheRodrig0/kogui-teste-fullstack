from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.security import hash_password

DEMO_USERS = [
    ("Machado de Assis", "machado@kogui.com.br", "machado", "Senha@123", PerfilUsuario.ESCRITOR),
    ("Clarice Lispector", "clarice@kogui.com.br", "clarice", "Senha@123", PerfilUsuario.ESCRITOR),
    ("Maria Leitora", "maria@kogui.com.br", "maria", "Senha@123", PerfilUsuario.LEITOR),
]


def seed_usuarios(db: Session) -> dict[str, Usuario]:
    """Cria usuários de demonstração (escritores e leitor) de forma idempotente."""

    usuarios: dict[str, Usuario] = {}

    for nome, email, login, senha, perfil in DEMO_USERS:
        existing = db.scalar(
            select(Usuario).where((Usuario.Login == login) | (Usuario.Email == email))
        )
        if existing is not None:
            usuarios[login] = existing
            continue

        user = Usuario(
            Nome=nome,
            Email=email,
            Login=login,
            SenhaHash=hash_password(senha),
            Perfil=perfil,
            Ativo=True,
        )
        db.add(user)
        db.flush()
        usuarios[login] = user

    db.commit()
    return usuarios
