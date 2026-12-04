"""Matriz de autorização: rotas protegidas x perfis de usuário.

Perfis: visitante (sem token), leitor, escritor (dono), outro_escritor (só onde há checagem de dono) e backoffice.
"""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from tests.integration.utils import (
    VALID_PNG_BYTES,
    backoffice_headers,
    criar_escritor_e_logar,
    criar_leitor_e_logar,
    criar_livro,
    imagens_validas,
)


def _livro_payload(nome: str = "Livro", disponivel: bool = True) -> dict:
    return {"Nome": nome, "Descricao": "Descrição.", "Disponivel": disponivel, "Imagens": imagens_validas()}


@pytest.fixture()
def cenario(client: TestClient) -> dict:
    bo = backoffice_headers(client)
    headers = {
        "visitante": {},
        "leitor": criar_leitor_e_logar(client, "leitor"),
        "escritor": criar_escritor_e_logar(client, bo, "escritor", "escritor"),
        "outro_escritor": criar_escritor_e_logar(client, bo, "outro_escritor", "outro_escritor"),
        "backoffice": bo,
    }
    id_livro = criar_livro(client, headers["escritor"])
    return {"headers": headers, "id_livro": id_livro}


Chamada = Callable[[TestClient, dict, dict], object]


def _upload(client: TestClient, h: dict, _c: dict):
    return client.post("/imagens", headers=h, files={"arquivo": ("capa.png", VALID_PNG_BYTES, "image/png")})


# rota -> (chamada, {perfil: status esperado})
ROTAS: dict[str, tuple[Chamada, dict[str, int]]] = {
    "GET /auth/me": (
        lambda c, h, s: c.get("/auth/me", headers=h),
        {"visitante": 401, "leitor": 200, "escritor": 200, "backoffice": 200},
    ),
    "GET /favoritos": (
        lambda c, h, s: c.get("/favoritos", headers=h),
        {"visitante": 401, "leitor": 200, "escritor": 403, "backoffice": 403},
    ),
    "POST /favoritos/{id}": (
        lambda c, h, s: c.post(f"/favoritos/{s['id_livro']}", headers=h),
        {"visitante": 401, "leitor": 201, "escritor": 403, "backoffice": 403},
    ),
    "DELETE /favoritos/{id}": (
        # leitor autorizado, mas sem favorito prévio -> 404 (regra de negócio, não de perfil)
        lambda c, h, s: c.delete(f"/favoritos/{s['id_livro']}", headers=h),
        {"visitante": 401, "leitor": 404, "escritor": 403, "backoffice": 403},
    ),
    "GET /escritor/livros": (
        lambda c, h, s: c.get("/escritor/livros", headers=h),
        {"visitante": 401, "leitor": 403, "escritor": 200, "backoffice": 403},
    ),
    "POST /livros": (
        lambda c, h, s: c.post("/livros", headers=h, json=_livro_payload("Novo")),
        {"visitante": 401, "leitor": 403, "escritor": 201, "backoffice": 403},
    ),
    "PUT /livros/{id}": (
        lambda c, h, s: c.put(f"/livros/{s['id_livro']}", headers=h, json=_livro_payload("Editado")),
        {"visitante": 401, "leitor": 403, "escritor": 200, "outro_escritor": 403, "backoffice": 200},
    ),
    "PATCH /livros/{id}/visibilidade": (
        lambda c, h, s: c.patch(f"/livros/{s['id_livro']}/visibilidade", headers=h, json={"Disponivel": False}),
        {"visitante": 401, "leitor": 403, "escritor": 200, "outro_escritor": 403, "backoffice": 200},
    ),
    "POST /imagens": (
        _upload,
        {"visitante": 401, "leitor": 403, "escritor": 201, "backoffice": 201},
    ),
    "POST /backoffice/escritores": (
        lambda c, h, s: c.post(
            "/backoffice/escritores",
            headers=h,
            json={"Nome": "Novo", "Email": "novo@exemplo.com", "Login": "novo", "Senha": "Senha@123"},
        ),
        {"visitante": 401, "leitor": 403, "escritor": 403, "backoffice": 201},
    ),
    "GET /backoffice/escritores": (
        lambda c, h, s: c.get("/backoffice/escritores", headers=h),
        {"visitante": 401, "leitor": 403, "escritor": 403, "backoffice": 200},
    ),
    "GET /backoffice/livros": (
        lambda c, h, s: c.get("/backoffice/livros", headers=h),
        {"visitante": 401, "leitor": 403, "escritor": 403, "backoffice": 200},
    ),
}

CASOS = [(rota, perfil, status) for rota, (_, esperados) in ROTAS.items() for perfil, status in esperados.items()]


@pytest.mark.parametrize(("rota", "perfil", "esperado"), CASOS, ids=[f"{r}|{p}" for r, p, _ in CASOS])
def test_matriz_autorizacao(client: TestClient, cenario: dict, rota: str, perfil: str, esperado: int) -> None:
    chamada, _ = ROTAS[rota]
    resp = chamada(client, cenario["headers"][perfil], cenario)
    assert resp.status_code == esperado, f"{perfil} em {rota}: {resp.status_code} {resp.text}"


def test_visibilidade_livro_indisponivel_por_perfil(client: TestClient, cenario: dict) -> None:
    h = cenario["headers"]
    id_oculto = criar_livro(client, h["escritor"], nome="Oculto Secreto", disponivel=False)

    assert client.get(f"/livros/{id_oculto}").status_code == 404
    assert client.get(f"/livros/{id_oculto}", headers=h["leitor"]).status_code == 404
    assert client.get(f"/livros/{id_oculto}", headers=h["outro_escritor"]).status_code == 404
    assert client.get(f"/livros/{id_oculto}", headers=h["escritor"]).status_code == 200
    assert client.get(f"/livros/{id_oculto}", headers=h["backoffice"]).status_code == 200

    list_resp = client.get("/livros")
    assert list_resp.status_code == 200
    assert "Oculto Secreto" not in [i["Nome"] for i in list_resp.json()["items"]]

    auto_resp = client.get("/livros/autocomplete", params={"q": "Oculto"})
    assert auto_resp.status_code == 200
    assert "Oculto Secreto" not in [item["valor"] for item in auto_resp.json()["sugestoes"]]
