from fastapi.testclient import TestClient

from src.config import settings

VALID_PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
VALID_JPG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 16
VALID_WEBP_BYTES = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 8


def login_headers(client: TestClient, login: str, senha: str) -> dict[str, str]:
    resp = client.post("/auth/login", json={"Login": login, "Senha": senha})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def backoffice_headers(client: TestClient) -> dict[str, str]:
    return login_headers(client, settings.BACKOFFICE_LOGIN, settings.BACKOFFICE_SENHA)


def criar_escritor_e_logar(
    client: TestClient,
    bo_headers: dict[str, str],
    login: str,
    nome: str,
) -> dict[str, str]:
    resp = client.post(
        "/backoffice/escritores",
        headers=bo_headers,
        json={"Nome": nome, "Email": f"{login}@exemplo.com", "Login": login, "Senha": "Senha@123"},
    )
    assert resp.status_code == 201, resp.text
    return login_headers(client, login, "Senha@123")


def criar_leitor_e_logar(client: TestClient, login: str, nome: str = "Leitor") -> dict[str, str]:
    resp = client.post(
        "/auth/register",
        json={"Nome": nome, "Email": f"{login}@exemplo.com", "Login": login, "Senha": "Senha@123"},
    )
    assert resp.status_code == 201, resp.text
    return login_headers(client, login, "Senha@123")


def imagens_validas() -> list[dict]:
    return [
        {"Caminho": "/uploads/capa3.jpg", "Ordem": 3},
        {"Caminho": "/uploads/capa1.jpg", "Ordem": 1},
        {"Caminho": "/uploads/capa2.jpg", "Ordem": 2},
    ]


def criar_livro(
    client: TestClient,
    headers: dict[str, str],
    nome: str = "Livro",
    descricao: str = "Desc.",
    disponivel: bool = True,
    imagens: list[dict] | None = None,
) -> int:
    resp = client.post(
        "/livros",
        headers=headers,
        json={
            "Nome": nome,
            "Descricao": descricao,
            "Disponivel": disponivel,
            "Imagens": imagens if imagens is not None else imagens_validas(),
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["IDLivro"]
