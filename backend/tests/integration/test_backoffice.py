from fastapi.testclient import TestClient

from tests.integration.utils import backoffice_headers, criar_escritor_e_logar, criar_livro, imagens_validas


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
