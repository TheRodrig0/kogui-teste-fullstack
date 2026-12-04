from src.database import SessionLocal, init_db
from src.seeds.backoffice import run_seed
from src.seeds.livros import seed_livros
from src.seeds.usuario import seed_usuarios


def run_demo_seed() -> None:
    """Executa o seed completo de demonstração sob demanda (python -m src.seeds.demo)."""

    init_db()
    with SessionLocal() as db:
        run_seed(db)
        usuarios = seed_usuarios(db)
        seed_livros(db, usuarios)


if __name__ == "__main__":
    run_demo_seed()
    print("Seed de demonstração executado com sucesso.")
