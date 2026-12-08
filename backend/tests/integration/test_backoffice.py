from fastapi.testclient import TestClient

from tests.integration.utils import (
    backoffice_headers,
    criar_escritor_e_logar,
    criar_leitor_e_logar,
    criar_livro,
    imagens_validas,
    login_headers,
)


def test_backoffice_cadastra_escritor_normaliza_e_bloqueia_duplicado(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    payload = {
        "Nome": "Machado de Assis",
        "Email": "  MACHADO@Exemplo.com  ",
        "Login": "  Machado  ",
        "Senha": "Senha@123",
    }
    resp = client.post("/backoffice/escritores", headers=bo_headers, json=payload)
    assert resp.status_code == 201
    body = resp.json()
    assert body["Perfil"] == "ESCRITOR"
    assert body["Email"] == "machado@exemplo.com"
    assert body["Login"] == "machado"

    dup_login = client.post(
        "/backoffice/escritores",
        headers=bo_headers,
        json={**payload, "Email": "outro@exemplo.com"},
    )
    assert dup_login.status_code == 400

    dup_email = client.post(
        "/backoffice/escritores",
        headers=bo_headers,
        json={**payload, "Login": "machado2"},
    )
    assert dup_email.status_code == 400


def test_backoffice_lista_escritores_paginado(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    for nome, login in [
        ("Machado de Assis", "machado"),
        ("Clarice Lispector", "clarice"),
        ("Jorge Amado", "jorge"),
    ]:
        resp = client.post(
            "/backoffice/escritores",
            headers=bo_headers,
            json={"Nome": nome, "Email": f"{login}@exemplo.com", "Login": login, "Senha": "Senha@123"},
        )
        assert resp.status_code == 201

    page1 = client.get("/backoffice/escritores", headers=bo_headers, params={"page": 1, "size": 2}).json()
    assert page1["total"] == 3
    assert page1["page"] == 1
    assert page1["size"] == 2
    assert len(page1["items"]) == 2

    page2 = client.get("/backoffice/escritores", headers=bo_headers, params={"page": 2, "size": 2}).json()
    assert page2["total"] == 3
    assert page2["page"] == 2
    assert page2["size"] == 2
    assert len(page2["items"]) == 1

    logins = {item["Login"] for item in page1["items"] + page2["items"]}
    assert logins == {"machado", "clarice", "jorge"}


def test_backoffice_lista_todos_os_livros_e_edita_qualquer_publicacao(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_bo", "Autor BO")

    criar_livro(client, escritor, nome="Livro Publico", disponivel=True)
    id_priv = criar_livro(client, escritor, nome="Livro Oculto", disponivel=False)

    all_bo = client.get("/backoffice/livros", headers=bo_headers).json()
    assert all_bo["total"] == 2

    bo_put = client.put(
        f"/livros/{id_priv}",
        headers=bo_headers,
        json={
            "Nome": "Publicado pelo BackOffice",
            "Descricao": "Editado pelo admin.",
            "Disponivel": True,
            "Imagens": imagens_validas(),
        },
    )
    assert bo_put.status_code == 200
    assert bo_put.json()["Disponivel"] is True
    assert bo_put.json()["Nome"] == "Publicado pelo BackOffice"

    bo_patch = client.patch(
        f"/livros/{id_priv}/visibilidade",
        headers=bo_headers,
        json={"Disponivel": False},
    )
    assert bo_patch.status_code == 200
    assert bo_patch.json()["Disponivel"] is False


def test_backoffice_desativa_e_reativa_escritor_e_bloqueia_nao_backoffice(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    create_resp = client.post(
        "/backoffice/escritores",
        headers=bo_headers,
        json={
            "Nome": "Graciliano Ramos",
            "Email": "graciliano@exemplo.com",
            "Login": "graciliano",
            "Senha": "Senha@123",
        },
    )
    assert create_resp.status_code == 201
    id_escritor = create_resp.json()["IDUsuario"]
    escritor_headers = login_headers(client, "graciliano", "Senha@123")
    leitor_headers = criar_leitor_e_logar(client, "leitor_status")

    # Não-BackOffice (escritor e leitor) recebem 403 ao tentar alterar status
    for forbidden_headers in (escritor_headers, leitor_headers):
        resp_forbidden = client.patch(
            f"/backoffice/escritores/{id_escritor}/status",
            headers=forbidden_headers,
            json={"Ativo": False},
        )
        assert resp_forbidden.status_code == 403

    # BackOffice desativa o escritor
    deactivate = client.patch(
        f"/backoffice/escritores/{id_escritor}/status",
        headers=bo_headers,
        json={"Ativo": False},
    )
    assert deactivate.status_code == 200
    assert deactivate.json()["Ativo"] is False

    # Escritor desativado recebe 401 ao autenticar e ao acessar rota protegida com token anterior
    login_blocked = client.post(
        "/auth/login",
        json={"Login": "graciliano", "Senha": "Senha@123"},
    )
    assert login_blocked.status_code == 401

    protected_blocked = client.get("/auth/me", headers=escritor_headers)
    assert protected_blocked.status_code == 401

    # BackOffice reativa o escritor
    reactivate = client.patch(
        f"/backoffice/escritores/{id_escritor}/status",
        headers=bo_headers,
        json={"Ativo": True},
    )
    assert reactivate.status_code == 200
    assert reactivate.json()["Ativo"] is True

    # Escritor reativado volta a autenticar e acessar rotas protegidas
    new_headers = login_headers(client, "graciliano", "Senha@123")
    me_resp = client.get("/auth/me", headers=new_headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["Login"] == "graciliano"


def test_validation_error_nao_expoe_chave_input(client: TestClient) -> None:
    resp = client.post(
        "/auth/register",
        json={
            "Nome": "A",
            "Email": "invalido",
            "Login": "ab",
            "Senha": "123",
        },
    )
    assert resp.status_code == 422
    body = resp.json()
    assert isinstance(body["details"], list)
    assert len(body["details"]) > 0
    for item in body["details"]:
        assert "input" not in item
