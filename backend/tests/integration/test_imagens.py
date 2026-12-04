from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.integration.utils import (
    VALID_JPG_BYTES,
    VALID_PNG_BYTES,
    VALID_WEBP_BYTES,
    backoffice_headers,
    criar_escritor_e_logar,
)


@pytest.mark.parametrize(
    ("filename", "data", "content_type"),
    [
        ("capa.png", VALID_PNG_BYTES, "image/png"),
        ("capa.jpg", VALID_JPG_BYTES, "image/jpeg"),
        ("capa.webp", VALID_WEBP_BYTES, "image/webp"),
    ],
)
def test_upload_imagem_valido_por_escritor(
    client: TestClient,
    uploads_dir: Path,
    filename: str,
    data: bytes,
    content_type: str,
) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_up", "Graciliano Ramos")

    resp = client.post(
        "/imagens",
        headers=escritor,
        files={"arquivo": (filename, data, content_type)},
    )
    assert resp.status_code == 201
    caminho = resp.json()["Caminho"]
    assert caminho.startswith("/uploads/")
    assert (uploads_dir / Path(caminho).name).exists()


def test_upload_imagem_rejeita_assinatura_falsa(client: TestClient, uploads_dir: Path) -> None:
    bo_headers = backoffice_headers(client)
    resp = client.post(
        "/imagens",
        headers=bo_headers,
        files={"arquivo": ("falso.png", b"nao-sou-png", "image/png")},
    )
    assert resp.status_code == 400
    assert list(uploads_dir.iterdir()) == []


def test_upload_imagem_rejeita_extensao_invalida(client: TestClient, uploads_dir: Path) -> None:
    bo_headers = backoffice_headers(client)
    resp = client.post(
        "/imagens",
        headers=bo_headers,
        files={"arquivo": ("virus.txt", b"texto", "text/plain")},
    )
    assert resp.status_code == 400
    assert list(uploads_dir.iterdir()) == []


def test_upload_imagem_rejeita_arquivo_vazio(client: TestClient, uploads_dir: Path) -> None:
    bo_headers = backoffice_headers(client)
    resp = client.post(
        "/imagens",
        headers=bo_headers,
        files={"arquivo": ("vazio.png", b"", "image/png")},
    )
    assert resp.status_code == 400
    assert list(uploads_dir.iterdir()) == []


def test_upload_imagem_aceita_arquivo_exatamente_2mb(client: TestClient, uploads_dir: Path) -> None:
    bo_headers = backoffice_headers(client)
    png_header = b"\x89PNG\r\n\x1a\n"
    data = png_header + b"0" * (2 * 1024 * 1024 - len(png_header))
    resp = client.post(
        "/imagens",
        headers=bo_headers,
        files={"arquivo": ("exato2mb.png", data, "image/png")},
    )
    assert resp.status_code == 201
    caminho = resp.json()["Caminho"]
    assert (uploads_dir / Path(caminho).name).exists()


def test_upload_imagem_rejeita_arquivo_acima_de_2mb(client: TestClient, uploads_dir: Path) -> None:
    bo_headers = backoffice_headers(client)
    png_header = b"\x89PNG\r\n\x1a\n"
    data = png_header + b"0" * (2 * 1024 * 1024 + 1 - len(png_header))
    resp = client.post(
        "/imagens",
        headers=bo_headers,
        files={"arquivo": ("grande.png", data, "image/png")},
    )
    assert resp.status_code == 400
    assert list(uploads_dir.iterdir()) == []
