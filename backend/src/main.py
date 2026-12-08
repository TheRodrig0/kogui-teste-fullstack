from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from src.config import settings
from src.database import SessionLocal, init_db
from src.errors.handlers import register_exception_handlers
from src.routers import auth, backoffice, favoritos, livros, uploads
from src.routers.uploads import UPLOAD_DIR
from src.seeds.backoffice import run_seed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Inicializa banco de dados e usuário BackOffice ao subir a API."""

    init_db()
    with SessionLocal() as db:
        run_seed(db)
    yield


app = FastAPI(
    title="Estante - Plataforma de Publicação de Livros",
    description="API REST para publicação, busca, favoritos e gestão de livros.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(livros.router)
app.include_router(favoritos.router)
app.include_router(backoffice.router)
app.include_router(uploads.router)


@app.get("/health", tags=["Sistema"])
def health_check() -> dict[str, str]:
    """Verifica se a API está respondendo."""

    return {"status": "ok"}
