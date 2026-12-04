from datetime import datetime, timedelta, timezone

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.config import settings
from src.models.usuario import Usuario


def test_health_e_rota_inexistente_padronizada(client: TestClient) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    not_found = client.get("/rota-que-nao-existe")
    assert not_found.status_code == 404
    assert not_found.json()["status"] == 404
    assert "message" in not_found.json()


def test_register_leitor_login_case_insensitive_e_token_expirado(client: TestClient) -> None:
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer token-falso"}).status_code == 401

    resp = client.post(
        "/auth/register",
        json={
            "Nome": "Maria Leitora",
            "Email": "  Maria@Exemplo.COM  ",
            "Login": "  Maria  ",
            "Senha": "Senha@123",
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["Perfil"] == "LEITOR"
    assert body["Email"] == "maria@exemplo.com"
    assert body["Login"] == "maria"
    assert "SenhaHash" not in body

    # Login funciona independente de maiúsculas/minúsculas
    login_resp = client.post("/auth/login", json={"Login": "MARIA", "Senha": "Senha@123"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["Login"] == "maria"

    # Token expirado deve retornar 401
    expired_token = jwt.encode(
        {
            "sub": str(body["IDUsuario"]),
            "perfil": "LEITOR",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401


def test_usuario_inativo_bloqueado_no_login_e_no_token(client: TestClient, db_session: Session) -> None:
    client.post(
        "/auth/register",
        json={
            "Nome": "Usuario Inativo",
            "Email": "inativo@exemplo.com",
            "Login": "inativo",
            "Senha": "Senha@123",
        },
    )
    token = client.post("/auth/login", json={"Login": "inativo", "Senha": "Senha@123"}).json()["access_token"]

    user = db_session.scalar(select(Usuario).where(Usuario.Login == "inativo"))
    assert user is not None
    user.Ativo = False
    db_session.commit()

    assert client.post("/auth/login", json={"Login": "inativo", "Senha": "Senha@123"}).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_register_bloqueia_login_e_email_duplicados_com_espacos_e_case(client: TestClient) -> None:
    payload = {
        "Nome": "João Silva",
        "Email": "joao@exemplo.com",
        "Login": "joao",
        "Senha": "Senha@123",
    }
    assert client.post("/auth/register", json=payload).status_code == 201

    dup_login = client.post(
        "/auth/register",
        json={**payload, "Login": "  JOAO  ", "Email": "outro@exemplo.com"},
    )
    assert dup_login.status_code == 400
    assert dup_login.json()["status"] == 400

    dup_email = client.post(
        "/auth/register",
        json={**payload, "Login": "joao2", "Email": "  JOAO@EXEMPLO.COM "},
    )
    assert dup_email.status_code == 400
    assert dup_email.json()["status"] == 400


def test_validacao_espacos_em_branco_senha_acima_72_bytes_email_e_login_errado(client: TestClient) -> None:
    only_spaces = client.post(
        "/auth/register",
        json={
            "Nome": "   ",
            "Email": "teste@exemplo.com",
            "Login": "   ",
            "Senha": "Senha@123",
        },
    )
    assert only_spaces.status_code == 422

    # Senha com 40 caracteres multibyte ("á" = 2 bytes UTF-8 -> 80 bytes > 72) não pode dar erro 500
    long_utf8_password = client.post(
        "/auth/register",
        json={
            "Nome": "Teste Bytes",
            "Email": "bytes@exemplo.com",
            "Login": "bytesuser",
            "Senha": "á" * 40,
        },
    )
    assert long_utf8_password.status_code == 422

    bad_email = client.post(
        "/auth/register",
        json={
            "Nome": "Teste",
            "Email": "email-invalido",
            "Login": "teste123",
            "Senha": "Senha@123",
        },
    )
    assert bad_email.status_code == 422
    assert bad_email.json()["status"] == 422
    assert "details" in bad_email.json()

    wrong_login = client.post("/auth/login", json={"Login": "naoexiste", "Senha": "123"})
    assert wrong_login.status_code == 401
    assert wrong_login.json()["status"] == 401


def test_backoffice_cadastra_e_lista_escritores_e_bloqueia_outros_perfis(
    client: TestClient,
    backoffice_headers: dict[str, str],
) -> None:
    create_resp = client.post(
        "/backoffice/escritores",
        headers=backoffice_headers,
        json={
            "Nome": "Machado de Assis",
            "Email": "MACHADO@Exemplo.com",
            "Login": "Machado",
            "Senha": "Senha@123",
        },
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["Perfil"] == "ESCRITOR"
    assert create_resp.json()["Email"] == "machado@exemplo.com"
    assert create_resp.json()["Login"] == "machado"

    list_resp = client.get("/backoffice/escritores", headers=backoffice_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["Login"] == "machado"

    client.post(
        "/auth/register",
        json={
            "Nome": "Leitor Comum",
            "Email": "leitor@exemplo.com",
            "Login": "leitor",
            "Senha": "Senha@123",
        },
    )
    leitor_token = client.post("/auth/login", json={"Login": "leitor", "Senha": "Senha@123"}).json()["access_token"]
    leitor_headers = {"Authorization": f"Bearer {leitor_token}"}

    assert client.post(
        "/backoffice/escritores",
        headers=leitor_headers,
        json={
            "Nome": "Outro",
            "Email": "outro@exemplo.com",
            "Login": "outro",
            "Senha": "Senha@123",
        },
    ).status_code == 403
    assert client.get("/backoffice/escritores", headers=leitor_headers).status_code == 403
    assert client.get("/backoffice/livros", headers=leitor_headers).status_code == 403
