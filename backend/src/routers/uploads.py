from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, UploadFile, status

from src.errors.exceptions import BadRequestError
from src.models.enums import PerfilUsuario
from src.models.usuario import Usuario
from src.security import require_profiles

router = APIRouter(prefix="/uploads", tags=["Uploads"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
CHUNK_SIZE = 64 * 1024  # 64 KB


def _has_valid_image_signature(data: bytes, ext: str) -> bool:
    if ext in {".jpg", ".jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_imagem(
    arquivo: UploadFile = File(...),
    _user: Usuario = Depends(require_profiles(PerfilUsuario.ESCRITOR, PerfilUsuario.BACKOFFICE)),
) -> dict[str, str]:
    """Recebe upload de imagem válida (.jpg, .jpeg, .png, .webp) e devolve o Caminho."""

    ext = Path(arquivo.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS or arquivo.content_type not in ALLOWED_CONTENT_TYPES:
        raise BadRequestError("Formato de imagem inválido. Use .jpg, .jpeg, .png ou .webp.")

    chunks: list[bytes] = []
    total_size = 0
    while chunk := await arquivo.read(CHUNK_SIZE):
        total_size += len(chunk)
        if total_size > MAX_FILE_SIZE_BYTES:
            raise BadRequestError("A imagem excede o tamanho máximo permitido de 5 MB.")
        chunks.append(chunk)

    content = b"".join(chunks)
    if not _has_valid_image_signature(content, ext):
        raise BadRequestError("O arquivo enviado não corresponde a uma imagem válida.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}{ext}"
    (UPLOAD_DIR / filename).write_bytes(content)

    return {"Caminho": f"/uploads/{filename}"}
