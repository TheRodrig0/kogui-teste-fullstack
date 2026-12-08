import secrets
from html import escape

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.database import SessionLocal, init_db
from src.models.enums import PerfilUsuario
from src.models.imagem_livro import ImagemLivro
from src.models.livro import Livro
from src.models.usuario import Usuario
from src.routers.uploads import UPLOAD_DIR
from src.security import hash_password
from src.seeds.backoffice import run_seed

DEMO_USERS = [
    ("Machado de Assis", "machado@estante.com.br", "machado", "Senha@123", PerfilUsuario.ESCRITOR),
    ("Clarice Lispector", "clarice@estante.com.br", "clarice", "Senha@123", PerfilUsuario.ESCRITOR),
    ("Maria Leitora", "maria@estante.com.br", "maria", "Senha@123", PerfilUsuario.LEITOR),
]

DEMO_LIVROS = [
    (
        "Dom Casmurro",
        "Romance clássico brasileiro narrado por Bentinho sobre ciúme e memória.",
        True,
        "machado",
        ["demo_casmurro_1.svg", "demo_casmurro_2.svg", "demo_casmurro_3.svg"],
    ),
    (
        "Memórias Póstumas (Rascunho)",
        "Edição em revisão antes da publicação no catálogo público.",
        False,
        "machado",
        ["demo_memorias_1.svg", "demo_memorias_2.svg", "demo_memorias_3.svg"],
    ),
    (
        "A Hora da Estrela",
        "A história de Macabéa contada por Clarice Lispector.",
        True,
        "clarice",
        ["demo_estrela_1.svg", "demo_estrela_2.svg", "demo_estrela_3.svg"],
    ),
]


def _build_demo_svg(titulo: str, ordem: int) -> str:
    r, g, b = (secrets.randbelow(110) + 20 for _ in range(3))
    cor = f"#{r:02x}{g:02x}{b:02x}"
    titulo_seguro = escape(titulo)

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="440" viewBox="0 0 320 440">'
        f'<rect width="320" height="440" rx="12" fill="{cor}"/>'
        f'<text x="24" y="200" fill="#f8fafc" font-family="Arial, sans-serif" font-size="22" font-weight="bold">'
        f"{titulo_seguro}</text>"
        f'<text x="24" y="236" fill="#cbd5e1" font-family="Arial, sans-serif" font-size="14">'
        f"Imagem {ordem}</text>"
        f"</svg>"
    )


def _ensure_demo_image(filename: str, titulo: str, ordem: int, *, force: bool = False) -> str:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    target = UPLOAD_DIR / filename

    if force or not target.exists():
        target.write_text(_build_demo_svg(titulo, ordem), encoding="utf-8")

    return f"/uploads/{filename}"


def _seed_demo_data(db: Session) -> None:
    usuarios: dict[str, Usuario] = {}

    for nome, email, login, senha, perfil in DEMO_USERS:
        existing = db.scalar(select(Usuario).where((Usuario.Login == login) | (Usuario.Email == email)))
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

    for nome, descricao, disponivel, autor_login, arquivos in DEMO_LIVROS:
        autor = usuarios.get(autor_login)
        if autor is None:
            continue

        existing = db.scalar(select(Livro).where(Livro.Nome == nome, Livro.IDUsuario == autor.IDUsuario))
        if existing is not None:
            for idx, arquivo in enumerate(arquivos, start=1):
                _ensure_demo_image(arquivo, nome, idx, force=True)
            continue

        imagens = [
            ImagemLivro(Caminho=_ensure_demo_image(arquivo, nome, idx, force=True), Ordem=idx)
            for idx, arquivo in enumerate(arquivos, start=1)
        ]
        
        db.add(
            Livro(
                Nome=nome,
                Descricao=descricao,
                Disponivel=disponivel,
                IDUsuario=autor.IDUsuario,
                imagens=imagens,
            )
        )

    db.commit()


def run_demo_seed() -> None:
    """Executa o seed completo de demonstração sob demanda (python -m src.seeds.demo)."""

    init_db()
    with SessionLocal() as db:
        run_seed(db)
        _seed_demo_data(db)


if __name__ == "__main__":
    run_demo_seed()
    print("Seed de demonstração executado com sucesso.")
