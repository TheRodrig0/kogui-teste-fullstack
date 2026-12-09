<div align="center">

  <img src="frontend/public/logo-estante.svg" alt="Estante" width="84" />

  <h1>Estante — Plataforma de Publicação de Livros</h1>

  <p>
    <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
    <img src="https://img.shields.io/badge/SCSS-CC6699?style=for-the-badge&logo=sass&logoColor=white" alt="SCSS" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Angular_22-DD0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular 22" />
    <img src="https://img.shields.io/badge/RxJS-B7178C?style=for-the-badge&logo=reactivex&logoColor=white" alt="RxJS" />
    <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
    <img src="https://img.shields.io/badge/Python_3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Uvicorn-2C3E50?style=for-the-badge" alt="Uvicorn" />
    <img src="https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black" alt="Swagger" />
    <img src="https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy" />
    <img src="https://img.shields.io/badge/Pydantic_v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white" alt="Pydantic v2" />
    <img src="https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="JWT" />
    <img src="https://img.shields.io/badge/Pytest-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white" alt="Pytest" />
    <img src="https://img.shields.io/badge/PostgreSQL_16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
  </p>

</div>

---

Aplicação Full-Stack desenvolvida para o teste técnico da **Kogui**, dividida em `backend/` (FastAPI + PostgreSQL) e `frontend/` (Angular 22), com controle de acesso para os perfis **Visitante**, **Leitor**, **Escritor** e **BackOffice**.

---

## Pré-requisitos

- **Docker** e **Docker Compose** (PostgreSQL 16 + API FastAPI)
- **Node.js 22+ (LTS)** e **npm** (Front-End Angular)

---

## Variáveis de Ambiente

Crie o arquivo `.env` na raiz do projeto a partir do modelo:

```bash
cp .env.example .env
```

O `.env` centraliza as configurações do PostgreSQL (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`), da API (`DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`) e as credenciais iniciais do usuário **BackOffice** (`BACKOFFICE_NOME`, `BACKOFFICE_EMAIL`, `BACKOFFICE_LOGIN`, `BACKOFFICE_SENHA`).

---

## Como Executar

### 1. Back-End + PostgreSQL (Docker Compose)

Na raiz do repositório:

```bash
docker compose up --build -d
```

- A API sobe em `http://localhost:8000` (healthcheck em `http://localhost:8000/health`).
- Documentação interativa OpenAPI: **Swagger UI** em `http://localhost:8000/docs` e **ReDoc** em `http://localhost:8000/redoc`.
- O usuário **BackOffice** inicial é criado automaticamente na inicialização (`src/seeds/backoffice.py`).

### 2. Front-End (Angular 22)

Em outro terminal, dentro de `frontend/`:

```bash
cd frontend
npm install
npm start
```

A aplicação ficará disponível em `http://localhost:4200`.

---

## Credenciais de Acesso e Dados de Demonstração

### BackOffice inicial (padrão do `.env.example`)

| Nome | Login | E-mail | Senha | Perfil |
| --- | --- | --- | --- | --- |
| Administrador Estante | `admin` | `admin@estante.dev` | `Admin@123` | `BACKOFFICE` |

### Seed de demonstração (opcional)

Para popular a plataforma com escritores, leitor e livros de exemplo (idempotente):

```bash
docker compose exec api python -m src.seeds.demo
```

| Nome | Login | E-mail | Senha | Perfil |
| --- | --- | --- | --- | --- |
| Machado de Assis | `machado` | `machado@estante.com.br` | `Senha@123` | `ESCRITOR` |
| Clarice Lispector | `clarice` | `clarice@estante.com.br` | `Senha@123` | `ESCRITOR` |
| Maria Leitora | `maria` | `maria@estante.com.br` | `Senha@123` | `LEITOR` |

---

## Testes Automatizados

### Back-End (`pytest` — 89 testes de integração)

Requer **Python 3.12+** e ambiente virtual ativo dentro de `backend/`:

```bash
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1 | Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
pytest
```

### Front-End (`Vitest` — 69 testes unitários)

```bash
cd frontend
npm test -- --watch=false
```

---

## Diferenciais Implementados

- **D1 — API Dockerizada:** `backend/Dockerfile` (Python 3.12-slim, usuário não-root e `HEALTHCHECK`) e `docker-compose.yml`.
- **D2 — PostgreSQL 16 Dockerizado:** serviço `db` com healthcheck (`pg_isready`) e volumes persistentes para dados e uploads.
- **D3 — Documentação da API e do Portal em PDF (ISO/IEC/IEEE 15026-4:2021):** disponível em [`docs/documentacao-api-portal-iso-15026-4.pdf`](docs/documentacao-api-portal-iso-15026-4.pdf) (fonte HTML em [`docs/documentacao-iso-15026-4.html`](docs/documentacao-iso-15026-4.html)), contendo declaração de *tailoring*, visão de processos no ciclo de vida, catálogo dos 19 endpoints REST, mapa das 9 rotas do Portal, análise de riscos (`R01–R08`), matriz de rastreabilidade (*Assurance Case*) e evidências dos 158 testes automatizados.
- **Extras:** 89 testes de integração no Back-End, 69 testes unitários no Front-End, seed de demonstração (`src.seeds.demo`), configuração via `.env` e commits organizados em branches por feature.

---

## Decisões Técnicas, Premissas e Bibliotecas

### Premissas assumidas
- **Autenticação e sessão:** login realizado exclusivamente pelo campo `Login` (normalizado em minúsculas, assim como `Email`), com autocadastro público restrito ao perfil `LEITOR`. O token JWT (`HS256`, expiração padrão de 60 minutos) é revalidado contra `Usuario.Ativo` no banco a cada requisição autenticada. Senhas no cadastro exigem no mínimo 8 caracteres (com letra maiúscula, minúscula, número e caractere especial) e no máximo 72 bytes UTF-8 (limite nativo do `bcrypt`).
- **Livros, visibilidade e BackOffice:** livros não possuem exclusão física (`DELETE`), sendo ocultados do catálogo público via `Disponivel = false` para preservar histórico e autoria. Apenas `ESCRITOR` publica novas obras; o `BACKOFFICE` edita e alterna visibilidade de qualquer publicação preservando o autor original (`IDUsuario`). Por seguir o modelo de ações equivalentes ao escritor, caso o BackOffice precise impedir alterações de um escritor específico, pode desativar sua conta (`Ativo = false`), bloqueando login e tokens ativos imediatamente sem remover obras já publicadas.
- **Favoritos:** restritos exclusivamente ao perfil `LEITOR` (`403` para `ESCRITOR`/`BACKOFFICE`), com chave composta `(IDUsuario, IDLivro)` impedindo duplicidade. Livros indisponíveis não podem ser favoritados (`404`); se um livro já favoritado for ocultado depois, ele deixa de aparecer na listagem de favoritos, mas o vínculo é preservado no banco caso volte a ficar disponível.
- **Upload e ordem das imagens:** realizado em duas etapas (`POST /imagens` antes do JSON de `POST /livros` ou `PUT /livros/{id}`), mantendo a API REST limpa e permitindo preview/reordenação no Front-End (a imagem de menor `Ordem` é a capa). Cada livro aceita de **3 a 5 imagens** (mínimo exigido no teste e teto de 5 definido para evitar abuso de armazenamento e manter a galeria enxuta), nos formatos `.jpg`, `.jpeg`, `.png` e `.webp` até 2 MB, validados por extensão, `Content-Type` e *magic bytes*. Na edição de um livro, arquivos substituídos sem referência restante são removidos do disco automaticamente.
- **Busca, autocomplete e paginação:** `GET /livros` permite busca parcial *case-insensitive* (`ILIKE`) combinável por título e autor com escape de curingas (`%`, `_`, `\`). O `GET /livros/autocomplete` suporta consulta separada por `tipo` (`livro` ou `autor`, usada nos dois campos do Front-End com debounce de 250 ms) ou retorno misto balanceado.
- **Banco de dados e infraestrutura:** a estrutura é inicializada automaticamente no startup via `Base.metadata.create_all()` (conforme previsto na Seção 05 do teste), com timestamps gravados em UTC. O `docker-compose.yml` orquestra `db` (PostgreSQL 16) e `api` (diferenciais D1 e D2).

### Decisões de arquitetura e segurança
- **Separação de camadas:** Back-End organizado em `routers → services → schemas/models` (com `errors/` e `seeds/` dedicados); Front-End Angular 22 modularizado em `core/` (serviços, guards, interceptors), `features/` (telas) e `shared/` (componentes reutilizáveis).
- **Modelo de Dados:** segue o diagrama UML proposto em **PascalCase** (`Usuario`, `PerfilUsuario`, `Livro`, `ImagemLivro`, `Favorito`) e chaves no formato `ID + Entidade`.
- **Regras no Back-End:** todas as regras de domínio (mínimo de 3 imagens, unicidade de login/e-mail, ownership e controle por perfil via `require_profiles`) são garantidas na API, com respostas de erro padronizadas (`400`, `401`, `403`, `404`, `422` com sanitização do campo `input` para não expor senhas ou dados brutos inválidos).

### Bibliotecas auxiliares justificadas
- **Persistência (`SQLAlchemy 2` + `psycopg`):** `SQLAlchemy 2` modela o banco sem SQL manual (PostgreSQL no Docker e SQLite nos testes), com `psycopg` como driver moderno do PostgreSQL 16.
- **Validação e `.env` (`Pydantic v2` + `pydantic-settings`):** `Pydantic v2` (com `pydantic[email]`) valida contratos, e-mails em português e gera o Swagger; `pydantic-settings` valida o `.env` no startup.
- **Segurança (`PyJWT` + `bcrypt`):** `PyJWT` emite/valida tokens JWT (mais enxuta e mantida que `python-jose`), junto com `bcrypt` direto para hash de senhas (evitando quebras do `passlib` no Python 3.12+).
- **Uploads (`python-multipart`):** permite ao FastAPI receber arquivos (`UploadFile`) em `POST /imagens`.
- **Testes Back-End (`Pytest` + `HTTPX`):** `Pytest` organiza os 89 testes e fixtures, enquanto `HTTPX` sustenta o `TestClient` para testar a API em memória sem subir servidor.
- **Testes Front-End (`Vitest` + `jsdom`):** `Vitest` roda os 69 testes unitários (padrão rápido do Angular 22), com `jsdom` simulando o DOM no terminal sem navegador.

### Melhorias futuras
- **Refresh token:** renovação transparente de sessão sem exigir novo login ao expirar o access token.
- **Migrations versionadas com Alembic:** evolução controlada do schema PostgreSQL em ambientes de produção.
- **Limpeza periódica de uploads abandonados:** rotina para remover imagens enviadas via `POST /imagens` em formulários que não foram salvos.
- **Rate limiting:** proteção contra força bruta nos endpoints de autenticação e upload.
- **CI/CD e Dependabot:** pipeline de integração contínua (GitHub Actions executando `pytest`, `npm test` e `ng build` a cada PR) e Dependabot monitorando atualizações de dependências de Docker, Python (`backend/`) e Angular (`frontend/`).
