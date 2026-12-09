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


def test_register_normaliza_campos_nao_expoe_hash_e_login_case_insensitive(client: TestClient) -> None:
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

    login_resp = client.post("/auth/login", json={"Login": "MARIA", "Senha": "Senha@123"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["Login"] == "maria"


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


def test_login_credenciais_invalidas_retorna_401(client: TestClient) -> None:
    wrong_login = client.post("/auth/login", json={"Login": "naoexiste", "Senha": "123"})
    assert wrong_login.status_code == 401
    assert wrong_login.json()["status"] == 401

    reg = client.post(
        "/auth/register",
        json={
            "Nome": "Usuario Senha",
            "Email": "senha@exemplo.com",
            "Login": "usuariosenha",
            "Senha": "Senha@123",
        },
    )
    assert reg.status_code == 201

    wrong_pass = client.post("/auth/login", json={"Login": "usuariosenha", "Senha": "SenhaErrada@123"})
    assert wrong_pass.status_code == 401
    assert wrong_pass.json()["status"] == 401


def test_register_rejeita_email_invalido_e_senha_acima_de_72_bytes_com_422(client: TestClient) -> None:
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

    long_utf8 = client.post(
        "/auth/register",
        json={
            "Nome": "Teste Bytes",
            "Email": "bytes@exemplo.com",
            "Login": "bytesuser",
            "Senha": "á" * 40,
        },
    )
    assert long_utf8.status_code == 422


def test_register_e_escritor_rejeitam_senha_fraca_com_422(client: TestClient) -> None:
    from tests.integration.utils import backoffice_headers

    senhas_fracas = [
        "Ab1@567",        # menos de 8 caracteres
        "senha@123",      # sem maiúscula
        "SENHA@123",      # sem minúscula
        "Senha@abc",      # sem número
        "Senha1234",      # sem caractere especial
    ]
    for idx, senha_fraca in enumerate(senhas_fracas):
        resp = client.post(
            "/auth/register",
            json={
                "Nome": f"Leitor Fraco {idx}",
                "Email": f"fraco{idx}@exemplo.com",
                "Login": f"fraco{idx}",
                "Senha": senha_fraca,
            },
        )
        assert resp.status_code == 422, f"Esperado 422 para {senha_fraca!r}"

    bo_headers = backoffice_headers(client)
    resp_escritor = client.post(
        "/backoffice/escritores",
        headers=bo_headers,
        json={
            "Nome": "Escritor Senha Fraca",
            "Email": "escfraco@exemplo.com",
            "Login": "escfraco",
            "Senha": "senha123",
        },
    )
    assert resp_escritor.status_code == 422


def test_auth_me_rejeita_sem_token_invalido_e_expirado(client: TestClient) -> None:
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer token-falso"}).status_code == 401

    resp = client.post(
        "/auth/register",
        json={
            "Nome": "Usuario Expirado",
            "Email": "expirado@exemplo.com",
            "Login": "expirado",
            "Senha": "Senha@123",
        },
    )
    assert resp.status_code == 201
    user_id = resp.json()["IDUsuario"]

    expired_token = jwt.encode(
        {
            "sub": str(user_id),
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
