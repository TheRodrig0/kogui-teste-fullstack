from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.imagem_livro import ImagemLivro
from src.models.livro import Livro
from src.models.usuario import Usuario
from src.routers.uploads import UPLOAD_DIR

# PNG 1x1 válido para garantir imagens funcionais offline no seed de demonstração
_DEMO_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00"
    b"\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)

DEMO_LIVROS = [
    (
        "Dom Casmurro",
        "Romance clássico brasileiro narrado por Bentinho sobre ciúme e memória.",
        True,
        "machado",
        ["demo_casmurro_1.png", "demo_casmurro_2.png", "demo_casmurro_3.png"],
    ),
    (
        "Memórias Póstumas (Rascunho)",
        "Edição em revisão antes da publicação no catálogo público.",
        False,
        "machado",
        ["demo_memorias_1.png", "demo_memorias_2.png", "demo_memorias_3.png"],
    ),
    (
        "A Hora da Estrela",
        "A história de Macabéa contada por Clarice Lispector.",
        True,
        "clarice",
        ["demo_estrela_1.png", "demo_estrela_2.png", "demo_estrela_3.png"],
    ),
]


def _ensure_demo_image(filename: str) -> str:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    target = UPLOAD_DIR / filename
    if not target.exists():
        target.write_bytes(_DEMO_PNG_BYTES)
    return f"/uploads/{filename}"


def seed_livros(db: Session, usuarios: dict[str, Usuario]) -> None:
    """Cria livros de demonstração com 3 imagens cada de forma idempotente."""

    for nome, descricao, disponivel, autor_login, arquivos in DEMO_LIVROS:
        autor = usuarios.get(autor_login)
        if autor is None:
            continue

        existing = db.scalar(
            select(Livro).where(Livro.Nome == nome, Livro.IDUsuario == autor.IDUsuario)
        )
        if existing is not None:
            continue

        imagens = [
            ImagemLivro(Caminho=_ensure_demo_image(arquivo), Ordem=idx)
            for idx, arquivo in enumerate(arquivos, start=1)
        ]
        livro = Livro(
            Nome=nome,
            Descricao=descricao,
            Disponivel=disponivel,
            IDUsuario=autor.IDUsuario,
            imagens=imagens,
        )
        db.add(livro)

    db.commit()
