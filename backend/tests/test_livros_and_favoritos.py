from pathlib import Path

from fastapi.testclient import TestClient

from src.routers import uploads as uploads_router
from tests.conftest import login_and_get_headers

VALID_PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
VALID_JPG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 16
VALID_WEBP_BYTES = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 8


def _criar_escritor_e_logar(
    client: TestClient,
    backoffice_headers: dict[str, str],
    login: str,
    nome: str,
) -> dict[str, str]:
    resp = client.post(
        "/backoffice/escritores",
        headers=backoffice_headers,
        json={
            "Nome": nome,
            "Email": f"{login}@exemplo.com",
            "Login": login,
            "Senha": "Senha@123",
        },
    )
    assert resp.status_code == 201
    return login_and_get_headers(client, login, "Senha@123")


def _imagens_validas() -> list[dict]:
    return [
        {"Caminho": "/uploads/capa3.jpg", "Ordem": 3},
        {"Caminho": "/uploads/capa1.jpg", "Ordem": 1},
        {"Caminho": "/uploads/capa2.jpg", "Ordem": 2},
    ]


def test_livro_validacoes_minimo_tres_imagens_ordem_caminho_e_perfis(
    client: TestClient,
    backoffice_headers: dict[str, str],
) -> None:
    escritor_headers = _criar_escritor_e_logar(client, backoffice_headers, "escritor1", "Clarice Lispector")

    # Menos de 3 imagens falha
    assert client.post(
        "/livros",
        headers=escritor_headers,
        json={
            "Nome": "A Hora da Estrela",
            "Descricao": "Romance brasileiro.",
            "Disponivel": True,
            "Imagens": _imagens_validas()[:2],
        },
    ).status_code == 422

    # Ordem duplicada falha
    assert client.post(
        "/livros",
        headers=escritor_headers,
        json={
            "Nome": "A Hora da Estrela",
            "Descricao": "Romance brasileiro.",
            "Disponivel": True,
            "Imagens": [
                {"Caminho": "/uploads/1.jpg", "Ordem": 1},
                {"Caminho": "/uploads/2.jpg", "Ordem": 1},
                {"Caminho": "/uploads/3.jpg", "Ordem": 2},
            ],
        },
    ).status_code == 422

    # Caminho repetido falha
    assert client.post(
        "/livros",
        headers=escritor_headers,
        json={
            "Nome": "A Hora da Estrela",
            "Descricao": "Romance brasileiro.",
            "Disponivel": True,
            "Imagens": [
                {"Caminho": "/uploads/mesma.jpg", "Ordem": 1},
                {"Caminho": "/uploads/mesma.jpg", "Ordem": 2},
                {"Caminho": "/uploads/outra.jpg", "Ordem": 3},
            ],
        },
    ).status_code == 422

    # Leitor e BackOffice não criam livro em /livros (autor precisa ser ESCRITOR)
    client.post(
        "/auth/register",
        json={"Nome": "Leitor", "Email": "leitor_livro@exemplo.com", "Login": "leitor_livro", "Senha": "Senha@123"},
    )
    leitor_headers = login_and_get_headers(client, "leitor_livro", "Senha@123")
    assert client.post(
        "/livros",
        headers=leitor_headers,
        json={"Nome": "Teste", "Descricao": "Desc", "Disponivel": True, "Imagens": _imagens_validas()},
    ).status_code == 403
    assert client.post(
        "/livros",
        headers=backoffice_headers,
        json={"Nome": "Teste BO", "Descricao": "Desc", "Disponivel": True, "Imagens": _imagens_validas()},
    ).status_code == 403
    assert client.get("/escritor/livros", headers=backoffice_headers).status_code == 403


def test_visibilidade_detalhe_edicao_filtros_e_autocomplete_balanceado(
    client: TestClient,
    backoffice_headers: dict[str, str],
) -> None:
    escritor1 = _criar_escritor_e_logar(client, backoffice_headers, "autor1", "Carlos Drummond")
    escritor2 = _criar_escritor_e_logar(client, backoffice_headers, "autor2", "Jorge Amado")

    pub_resp = client.post(
        "/livros",
        headers=escritor1,
        json={
            "Nome": "Sentimento do Mundo",
            "Descricao": "Poesias.",
            "Disponivel": True,
            "Imagens": _imagens_validas(),
        },
    )
    assert pub_resp.status_code == 201
    pub_body = pub_resp.json()
    id_pub = pub_body["IDLivro"]
    assert [img["Ordem"] for img in pub_body["imagens"]] == [1, 2, 3]

    priv_resp = client.post(
        "/livros",
        headers=escritor1,
        json={
            "Nome": "Rascunho Secreto",
            "Descricao": "Ainda não publicado.",
            "Disponivel": False,
            "Imagens": _imagens_validas(),
        },
    )
    assert priv_resp.status_code == 201
    id_priv = priv_resp.json()["IDLivro"]

    # Visitante vê livro disponível por ID e na listagem, mas não vê o indisponível
    assert client.get(f"/livros/{id_pub}").status_code == 200
    assert client.get(f"/livros/{id_priv}").status_code == 404
    assert client.get("/livros").json()["total"] == 1

    # Escritor dono e BackOffice conseguem abrir detalhe de livro indisponível
    assert client.get(f"/livros/{id_priv}", headers=escritor1).status_code == 200
    assert client.get(f"/livros/{id_priv}", headers=backoffice_headers).status_code == 200
    assert client.get(f"/livros/{id_priv}", headers=escritor2).status_code == 404

    # Filtros e paginação
    filtered = client.get("/livros", params={"nome": "Sentimento", "autor": "Drummond", "page": 1, "size": 5}).json()
    assert filtered["total"] == 1
    assert filtered["page"] == 1

    # Autocomplete garante sugestão de autor mesmo havendo livros
    client.post(
        "/livros",
        headers=escritor1,
        json={"Nome": "Drummond Livro 2", "Descricao": "Desc", "Disponivel": True, "Imagens": _imagens_validas()},
    )
    auto = client.get("/livros/autocomplete", params={"q": "Drummond", "limit": 2}).json()
    tipos = {item["tipo"] for item in auto["sugestoes"]}
    assert "autor" in tipos
    assert "livro" in tipos

    # Escritor dono edita com sucesso
    edit_owner = client.put(
        f"/livros/{id_pub}",
        headers=escritor1,
        json={
            "Nome": "Sentimento do Mundo (Ed. Revisada)",
            "Descricao": "Nova descrição.",
            "Disponivel": True,
            "Imagens": _imagens_validas(),
        },
    )
    assert edit_owner.status_code == 200
    assert edit_owner.json()["Nome"] == "Sentimento do Mundo (Ed. Revisada)"

    # Outro escritor NÃO pode editar nem alterar visibilidade de livro alheio (403)
    assert client.put(
        f"/livros/{id_pub}",
        headers=escritor2,
        json={"Nome": "Invadido", "Descricao": "Nope", "Disponivel": True, "Imagens": _imagens_validas()},
    ).status_code == 403
    assert client.patch(
        f"/livros/{id_pub}/visibilidade",
        headers=escritor2,
        json={"Disponivel": False},
    ).status_code == 403

    # BackOffice lista todos os livros e edita qualquer publicação
    all_bo = client.get("/backoffice/livros", headers=backoffice_headers).json()
    assert all_bo["total"] == 3

    bo_put = client.put(
        f"/livros/{id_priv}",
        headers=backoffice_headers,
        json={
            "Nome": "Publicado pelo BackOffice",
            "Descricao": "Editado pelo admin.",
            "Disponivel": True,
            "Imagens": _imagens_validas(),
        },
    )
    assert bo_put.status_code == 200
    assert bo_put.json()["Disponivel"] is True


def test_favoritos_fluxo_completo_do_leitor(
    client: TestClient,
    backoffice_headers: dict[str, str],
) -> None:
    escritor = _criar_escritor_e_logar(client, backoffice_headers, "autor_fav", "Cecília Meireles")
    livro_pub = client.post(
        "/livros",
        headers=escritor,
        json={"Nome": "Romanceiro", "Descricao": "Poesia.", "Disponivel": True, "Imagens": _imagens_validas()},
    ).json()["IDLivro"]
    livro_priv = client.post(
        "/livros",
        headers=escritor,
        json={"Nome": "Oculto", "Descricao": "Privado.", "Disponivel": False, "Imagens": _imagens_validas()},
    ).json()["IDLivro"]

    client.post(
        "/auth/register",
        json={"Nome": "Ana Leitora", "Email": "ana@exemplo.com", "Login": "ana", "Senha": "Senha@123"},
    )
    leitor = login_and_get_headers(client, "ana", "Senha@123")

    fav_resp = client.post(f"/favoritos/{livro_pub}", headers=leitor)
    assert fav_resp.status_code == 201
    assert set(fav_resp.json().keys()) == {"IDUsuario", "IDLivro", "CriadoEm"}

    assert client.post(f"/favoritos/{livro_pub}", headers=leitor).status_code == 400
    assert client.post(f"/favoritos/{livro_priv}", headers=leitor).status_code == 404
    assert client.post("/favoritos/999999", headers=leitor).status_code == 404

    favs = client.get("/favoritos", headers=leitor).json()
    assert len(favs) == 1
    assert favs[0]["IDLivro"] == livro_pub

    client.patch(f"/livros/{livro_pub}/visibilidade", headers=escritor, json={"Disponivel": False})
    assert client.get("/favoritos", headers=leitor).json() == []

    assert client.post(f"/favoritos/{livro_pub}", headers=escritor).status_code == 403

    assert client.delete(f"/favoritos/{livro_pub}", headers=leitor).status_code == 204
    assert client.delete(f"/favoritos/{livro_pub}", headers=leitor).status_code == 404


def test_upload_imagem_validacoes_de_assinatura_tamanho_e_perfil(
    client: TestClient,
    backoffice_headers: dict[str, str],
    tmp_path: Path,
    monkeypatch,
) -> None:
    monkeypatch.setattr(uploads_router, "UPLOAD_DIR", tmp_path)
    escritor = _criar_escritor_e_logar(client, backoffice_headers, "autor_up", "Graciliano Ramos")

    # PNG, JPG e WEBP válidos (testando também perfil ESCRITOR)
    for filename, data, content_type in [
        ("capa.png", VALID_PNG_BYTES, "image/png"),
        ("capa.jpg", VALID_JPG_BYTES, "image/jpeg"),
        ("capa.webp", VALID_WEBP_BYTES, "image/webp"),
    ]:
        ok_resp = client.post(
            "/uploads",
            headers=escritor,
            files={"arquivo": (filename, data, content_type)},
        )
        assert ok_resp.status_code == 201
        caminho = ok_resp.json()["Caminho"]
        assert caminho.startswith("/uploads/")
        assert (tmp_path / Path(caminho).name).exists()

    # Extensão .png com conteúdo texto falso deve falhar
    assert client.post(
        "/uploads",
        headers=backoffice_headers,
        files={"arquivo": ("falso.png", b"nao-sou-png", "image/png")},
    ).status_code == 400

    # Extensão inválida
    assert client.post(
        "/uploads",
        headers=backoffice_headers,
        files={"arquivo": ("virus.txt", b"texto", "text/plain")},
    ).status_code == 400

    # Acima de 5 MB deve falhar
    assert client.post(
        "/uploads",
        headers=backoffice_headers,
        files={"arquivo": ("grande.png", b"\x89PNG\r\n\x1a\n" + b"0" * (5 * 1024 * 1024 + 1), "image/png")},
    ).status_code == 400

    # Leitor não pode fazer upload
    client.post(
        "/auth/register",
        json={"Nome": "Leitor Up", "Email": "leitor_up@exemplo.com", "Login": "leitor_up", "Senha": "Senha@123"},
    )
    leitor = login_and_get_headers(client, "leitor_up", "Senha@123")
    assert client.post(
        "/uploads",
        headers=leitor,
        files={"arquivo": ("capa.png", VALID_PNG_BYTES, "image/png")},
    ).status_code == 403
