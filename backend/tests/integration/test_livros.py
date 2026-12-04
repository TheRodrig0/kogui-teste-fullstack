from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from fastapi.testclient import TestClient

from src.config import settings
from tests.integration.utils import (
    VALID_PNG_BYTES,
    backoffice_headers,
    criar_escritor_e_logar,
    criar_livro,
    imagens_validas,
)


def _upload_png(client: TestClient, headers: dict[str, str], filename: str = "capa.png") -> str:
    resp = client.post(
        "/imagens",
        headers=headers,
        files={"arquivo": (filename, VALID_PNG_BYTES, "image/png")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["Caminho"]


def test_post_livros_cria_com_imagens_ordenadas(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_create", "Clarice Lispector")

    payload = {
        "Nome": "A Hora da Estrela",
        "Descricao": "Romance brasileiro.",
        "Disponivel": True,
        "Imagens": imagens_validas(),
    }

    resp = client.post("/livros", headers=escritor, json=payload)
    assert resp.status_code == 201
    body = resp.json()
    assert body["Nome"] == "A Hora da Estrela"
    assert [img["Ordem"] for img in body["imagens"]] == [1, 2, 3]


def test_post_livros_rejeita_payload_invalido_de_imagens_e_descricao_com_422(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_val", "Autor Validacao")

    # Menos de 3 imagens
    assert client.post(
        "/livros",
        headers=escritor,
        json={"Nome": "Livro", "Descricao": "Desc.", "Disponivel": True, "Imagens": imagens_validas()[:2]},
    ).status_code == 422

    # Ordem duplicada
    assert client.post(
        "/livros",
        headers=escritor,
        json={
            "Nome": "Livro",
            "Descricao": "Desc.",
            "Disponivel": True,
            "Imagens": [
                {"Caminho": "/uploads/1.jpg", "Ordem": 1},
                {"Caminho": "/uploads/2.jpg", "Ordem": 1},
                {"Caminho": "/uploads/3.jpg", "Ordem": 2},
            ],
        },
    ).status_code == 422

    # Caminho duplicado
    assert client.post(
        "/livros",
        headers=escritor,
        json={
            "Nome": "Livro",
            "Descricao": "Desc.",
            "Disponivel": True,
            "Imagens": [
                {"Caminho": "/uploads/mesma.jpg", "Ordem": 1},
                {"Caminho": "/uploads/mesma.jpg", "Ordem": 2},
                {"Caminho": "/uploads/outra.jpg", "Ordem": 3},
            ],
        },
    ).status_code == 422

    # Descricao acima de 5000 caracteres
    assert client.post(
        "/livros",
        headers=escritor,
        json={"Nome": "Livro Longo", "Descricao": "a" * 5001, "Disponivel": True, "Imagens": imagens_validas()},
    ).status_code == 422


def test_post_livros_rejeita_caminhos_de_imagem_invalidos_com_422(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_xss", "Autor XSS")

    for caminho_invalido in [
        "javascript:alert(1)",
        "/uploads/../secret.png",
        "/uploads/..",
        "/uploads/.",
        "https://site.com/a.png",
    ]:
        resp = client.post(
            "/livros",
            headers=escritor,
            json={
                "Nome": "Livro Invalido",
                "Descricao": "Desc.",
                "Disponivel": True,
                "Imagens": [
                    {"Caminho": caminho_invalido, "Ordem": 1},
                    {"Caminho": "/uploads/valida2.png", "Ordem": 2},
                    {"Caminho": "/uploads/valida3.png", "Ordem": 3},
                ],
            },
        )
        assert resp.status_code == 422, f"Esperava 422 para {caminho_invalido}"


def test_get_livros_filtra_disponiveis_nome_autor_e_pagina(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_list", "Carlos Drummond")

    for i in range(1, 4):
        criar_livro(client, escritor, nome=f"Sentimento {i}", descricao="Poesias.")
    criar_livro(client, escritor, nome="Rascunho Oculto", descricao="Privado.", disponivel=False)

    page1 = client.get("/livros", params={"page": 1, "size": 2}).json()
    assert page1["total"] == 3
    assert page1["page"] == 1
    assert page1["size"] == 2
    assert len(page1["items"]) == 2

    page2 = client.get("/livros", params={"page": 2, "size": 2}).json()
    assert page2["total"] == 3
    assert len(page2["items"]) == 1

    filtered = client.get("/livros", params={"nome": "Sentimento 2", "autor": "Drummond"}).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["Nome"] == "Sentimento 2"


def test_get_livros_e_autocomplete_escapam_coringas_like(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_like", "Autor Normal")

    criar_livro(client, escritor, nome="Dom Casmurro", descricao="Clássico.")
    criar_livro(client, escritor, nome="Desconto 100% Literario", descricao="Com %.")
    criar_livro(client, escritor, nome="Codigo_Limpo", descricao="Com _.")

    res_percent = client.get("/livros", params={"nome": "%"}).json()
    assert res_percent["total"] == 1
    assert res_percent["items"][0]["Nome"] == "Desconto 100% Literario"

    auto_percent = client.get("/livros/autocomplete", params={"q": "%"}).json()
    assert [item["valor"] for item in auto_percent["sugestoes"]] == ["Desconto 100% Literario"]

    res_underscore = client.get("/livros", params={"nome": "_"}).json()
    assert res_underscore["total"] == 1
    assert res_underscore["items"][0]["Nome"] == "Codigo_Limpo"

    auto_underscore = client.get("/livros/autocomplete", params={"q": "_"}).json()
    assert [item["valor"] for item in auto_underscore["sugestoes"]] == ["Codigo_Limpo"]


def test_autocomplete_retorna_sugestoes_balanceadas_de_livro_e_autor(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_auto", "Carlos Drummond")

    criar_livro(client, escritor, nome="Drummond Livro 1")
    criar_livro(client, escritor, nome="Drummond Livro 2")

    auto = client.get("/livros/autocomplete", params={"q": "Drummond", "limit": 2}).json()
    tipos = {item["tipo"] for item in auto["sugestoes"]}
    assert "autor" in tipos
    assert "livro" in tipos


def test_get_livro_detalhe_token_expirado_ou_invalido_age_como_visitante(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_tok", "Autor Token")

    id_pub = criar_livro(client, escritor, nome="Livro Publico", disponivel=True)
    id_priv = criar_livro(client, escritor, nome="Livro Privado", disponivel=False)

    expired_token = jwt.encode(
        {
            "sub": "1",
            "perfil": "BACKOFFICE",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    for headers in [
        {"Authorization": f"Bearer {expired_token}"},
        {"Authorization": "Bearer token-invalido"},
    ]:
        assert client.get(f"/livros/{id_pub}", headers=headers).status_code == 200
        assert client.get(f"/livros/{id_priv}", headers=headers).status_code == 404


def test_get_escritor_livros_lista_somente_os_proprios_incluindo_indisponiveis(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor1 = criar_escritor_e_logar(client, bo_headers, "autor_meus1", "Autor Meus 1")
    escritor2 = criar_escritor_e_logar(client, bo_headers, "autor_meus2", "Autor Meus 2")

    criar_livro(client, escritor1, nome="Meu Publico", disponivel=True)
    criar_livro(client, escritor1, nome="Meu Rascunho", disponivel=False)
    criar_livro(client, escritor2, nome="Livro Alheio", disponivel=True)

    meus = client.get("/escritor/livros", headers=escritor1).json()
    assert meus["total"] == 2
    assert {item["Nome"] for item in meus["items"]} == {"Meu Publico", "Meu Rascunho"}


def test_put_livro_do_dono_atualiza_campos(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor1 = criar_escritor_e_logar(client, bo_headers, "autor_put1", "Autor Um")

    id_pub = criar_livro(client, escritor1, nome="Original")

    edit_owner = client.put(
        f"/livros/{id_pub}",
        headers=escritor1,
        json={
            "Nome": "Original (Revisado)",
            "Descricao": "Nova descrição.",
            "Disponivel": True,
            "Imagens": imagens_validas(),
        },
    )
    assert edit_owner.status_code == 200
    assert edit_owner.json()["Nome"] == "Original (Revisado)"
    assert edit_owner.json()["Descricao"] == "Nova descrição."

    persisted = client.get(f"/livros/{id_pub}")
    assert persisted.status_code == 200
    assert persisted.json()["Nome"] == "Original (Revisado)"
    assert persisted.json()["Descricao"] == "Nova descrição."
    assert [img["Ordem"] for img in persisted.json()["imagens"]] == [1, 2, 3]


def test_patch_livro_visibilidade_do_dono_altera_disponibilidade(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    escritor1 = criar_escritor_e_logar(client, bo_headers, "autor_pat1", "Autor Um")

    id_pub = criar_livro(client, escritor1, nome="Visibilidade")

    patch_owner = client.patch(
        f"/livros/{id_pub}/visibilidade",
        headers=escritor1,
        json={"Disponivel": False},
    )
    assert patch_owner.status_code == 200
    assert patch_owner.json()["Disponivel"] is False


def test_livro_inexistente_retorna_404(client: TestClient) -> None:
    bo_headers = backoffice_headers(client)
    payload = {"Nome": "Ghost", "Descricao": "Desc.", "Disponivel": True, "Imagens": imagens_validas()}

    assert client.get("/livros/999999").status_code == 404
    assert client.put("/livros/999999", headers=bo_headers, json=payload).status_code == 404
    assert client.patch("/livros/999999/visibilidade", headers=bo_headers, json={"Disponivel": False}).status_code == 404


def test_put_livro_remove_imagem_orfa_e_preserva_compartilhada(
    client: TestClient,
    uploads_dir: Path,
) -> None:
    bo_headers = backoffice_headers(client)
    escritor = criar_escritor_e_logar(client, bo_headers, "autor_orfao", "Autor Orfao")

    img_orfa = _upload_png(client, escritor, "orfa.png")
    img_compartilhada = _upload_png(client, escritor, "compartilhada.png")
    img_mantida = _upload_png(client, escritor, "mantida.png")
    img_livro2_a = _upload_png(client, escritor, "l2a.png")
    img_livro2_b = _upload_png(client, escritor, "l2b.png")
    img_nova1 = _upload_png(client, escritor, "nova1.png")
    img_nova2 = _upload_png(client, escritor, "nova2.png")

    livro1_id = criar_livro(
        client,
        escritor,
        nome="Livro 1",
        descricao="Desc 1.",
        imagens=[
            {"Caminho": img_orfa, "Ordem": 1},
            {"Caminho": img_compartilhada, "Ordem": 2},
            {"Caminho": img_mantida, "Ordem": 3},
        ],
    )

    criar_livro(
        client,
        escritor,
        nome="Livro 2",
        descricao="Desc 2.",
        imagens=[
            {"Caminho": img_compartilhada, "Ordem": 1},
            {"Caminho": img_livro2_a, "Ordem": 2},
            {"Caminho": img_livro2_b, "Ordem": 3},
        ],
    )

    put_resp = client.put(
        f"/livros/{livro1_id}",
        headers=escritor,
        json={
            "Nome": "Livro 1 Atualizado",
            "Descricao": "Desc 1 atualizada.",
            "Disponivel": True,
            "Imagens": [
                {"Caminho": img_mantida, "Ordem": 1},
                {"Caminho": img_nova1, "Ordem": 2},
                {"Caminho": img_nova2, "Ordem": 3},
            ],
        },
    )
    assert put_resp.status_code == 200

    assert not (uploads_dir / Path(img_orfa).name).exists()
    assert (uploads_dir / Path(img_compartilhada).name).exists()
    assert (uploads_dir / Path(img_mantida).name).exists()
    assert (uploads_dir / Path(img_nova1).name).exists()
    assert (uploads_dir / Path(img_nova2).name).exists()
