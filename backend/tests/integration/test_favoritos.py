from fastapi.testclient import TestClient

from tests.integration.utils import (
    backoffice_headers,
    criar_escritor_e_logar,
    criar_leitor_e_logar,
    criar_livro,
)


def test_favoritar_livro_disponivel_retorna_formato_uml(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_fav1", "Cecília Meireles")
    livro_pub = criar_livro(client, escritor, nome="Romanceiro", descricao="Poesia.")
    leitor = criar_leitor_e_logar(client, "ana_fav1", "Ana Leitora")

    fav_resp = client.post(f"/favoritos/{livro_pub}", headers=leitor)
    assert fav_resp.status_code == 201
    assert set(fav_resp.json().keys()) == {"IDUsuario", "IDLivro", "CriadoEm"}
    assert fav_resp.json()["IDLivro"] == livro_pub


def test_favoritar_livro_duplicado_retorna_400(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_fav_dup", "Autor Dup")
    livro_pub = criar_livro(client, escritor, nome="Livro Dup")
    leitor = criar_leitor_e_logar(client, "leitor_dup")

    assert client.post(f"/favoritos/{livro_pub}", headers=leitor).status_code == 201
    assert client.post(f"/favoritos/{livro_pub}", headers=leitor).status_code == 400


def test_favoritar_livro_indisponivel_ou_inexistente_retorna_404(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_fav_404", "Autor 404")
    livro_priv = criar_livro(client, escritor, nome="Oculto", descricao="Privado.", disponivel=False)
    leitor = criar_leitor_e_logar(client, "leitor_404")

    assert client.post(f"/favoritos/{livro_priv}", headers=leitor).status_code == 404
    assert client.post("/favoritos/999999", headers=leitor).status_code == 404


def test_listar_favoritos_paginado_e_oculta_livro_indisponivel(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_fav_list", "Autor Favoritos")
    ids = [criar_livro(client, escritor, nome=f"Livro {i}") for i in range(1, 4)]

    leitor = criar_leitor_e_logar(client, "leitor_fav_list", "Leitor Fav")
    for livro_id in ids:
        assert client.post(f"/favoritos/{livro_id}", headers=leitor).status_code == 201

    page1 = client.get("/favoritos", headers=leitor, params={"page": 1, "size": 2}).json()
    assert page1["total"] == 3
    assert page1["page"] == 1
    assert page1["size"] == 2
    assert len(page1["items"]) == 2

    page2 = client.get("/favoritos", headers=leitor, params={"page": 2, "size": 2}).json()
    assert page2["total"] == 3
    assert page2["page"] == 2
    assert page2["size"] == 2
    assert len(page2["items"]) == 1

    assert {item["IDLivro"] for item in page1["items"] + page2["items"]} == set(ids)

    hide_resp = client.patch(f"/livros/{ids[0]}/visibilidade", headers=escritor, json={"Disponivel": False})
    assert hide_resp.status_code == 200
    after_hide = client.get("/favoritos", headers=leitor).json()
    assert after_hide["total"] == 2
    assert ids[0] not in {item["IDLivro"] for item in after_hide["items"]}


def test_remover_favorito_e_404_quando_inexistente(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_fav_del", "Autor Del")
    livro_id = criar_livro(client, escritor, nome="Livro Del")
    leitor = criar_leitor_e_logar(client, "leitor_fav_del")

    assert client.post(f"/favoritos/{livro_id}", headers=leitor).status_code == 201
    assert client.delete(f"/favoritos/{livro_id}", headers=leitor).status_code == 204
    assert client.delete(f"/favoritos/{livro_id}", headers=leitor).status_code == 404
