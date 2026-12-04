# Brainwave BI Assistant

Dashboard de BI conversacional: você pergunta em português, o backend transforma a pergunta em uma consulta SQL de leitura, executa no dataset de vendas e o frontend devolve resposta, gráfico, tabela, SQL gerado e insights.

## Funcionalidades

**Análise conversacional**
- Perguntas em português convertidas em SQL por regras controladas.
- Validação de segurança: só `SELECT` é executado. `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `CREATE`, `GRANT` e `REVOKE` são bloqueados.
- Resultado em abas (gráfico, tabela e SQL), com opção de copiar a consulta.
- Histórico de conversas e mensagens por usuário.

**Dashboard**
- Indicadores de receita total, pedidos, ticket médio e região líder, com tendência mensal.
- Gráficos em SVG com eixos, grade, rótulos e tooltip.
- Receita por região ou por categoria.
- Alertas de monitoramento com severidade e status.
- Análises salvas, que podem ser executadas de novo com um clique.
- Relatórios executivos com exportação em CSV.

**Dados**
- Importação de CSV de vendas (clique ou arraste e solte), substituindo a base atual.
- Amostra das últimas vendas e exportação do dataset em CSV.

**Conta e segurança**
- Cadastro e login com token JWT. A sessão expirada leva de volta ao login.
- Dados de análise isolados por usuário.

## Stack

| Camada | Tecnologias |
| --- | --- |
| Backend | Python, FastAPI, SQLAlchemy, Alembic, PostgreSQL, Pytest |
| Frontend | Vue 3, TypeScript, Vite, Tailwind CSS |
| Infraestrutura | Docker Compose, Nginx, GitHub Actions |

## Estrutura

```text
backend/
  app/
    api/           rotas da API (auth, chat, analytics, datasets, alerts, reports...)
    services/      regras de negócio e geração de SQL
    models/        modelos SQLAlchemy
    schemas/       schemas Pydantic
    db/            sessão e dados de demonstração
    data/sales.csv dataset de vendas inicial
  alembic/         migrações
  tests/           testes da API
frontend/
  src/
    components/    AuthView, ChatDashboard, AnalyticsChart
    services/      cliente da API
    utils/         formatação de moeda, números e datas
scripts/           certificado HTTPS local
```

## Como rodar com Docker

1. Copie o arquivo de variáveis de ambiente e ajuste os valores:

   ```bash
   cp .env.example .env
   ```

2. Suba os serviços:

   ```bash
   docker compose up -d --build
   ```

3. Acesse:

   - Aplicação: http://localhost:8080
   - API: http://localhost:8000
   - Documentação da API (Swagger): http://localhost:8000/docs

O serviço `alembic` aplica as migrações antes de o backend iniciar.

### HTTPS local (opcional)

```powershell
./scripts/generate-local-cert.ps1
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

A aplicação fica disponível em https://localhost:8443.

## Como rodar localmente

**Backend**

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Por padrão o backend usa PostgreSQL. Para testar sem banco, defina `DATABASE_URL=sqlite:///./brainwave.db` antes de iniciar.

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

O Vite encaminha as chamadas de `/api` para `http://localhost:8000`. Para apontar para outro backend, use `VITE_API_PROXY` (desenvolvimento) ou `VITE_API_URL` (build).

## Usuários de demonstração

Com `SEED_DEMO_DATA=true`, o backend cria estes usuários:

```text
analyst@brainwave.bi / analyst123
admin@brainwave.bi   / admin123
```

Também é possível criar uma conta nova pela tela de login.

## Variáveis de ambiente

| Variável | Descrição |
| --- | --- |
| `POSTGRES_SERVER`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Conexão com o PostgreSQL |
| `DATABASE_URL` | URL completa do banco (substitui as variáveis acima) |
| `SECRET_KEY` | Chave de assinatura dos tokens JWT |
| `SEED_DEMO_DATA` | Cria usuários e dados de demonstração na inicialização |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Reservadas para a futura geração de SQL com LLM |

## Perguntas de exemplo

- Qual produto vendeu mais?
- Mostre o faturamento por região.
- Como foi o faturamento mensal?
- Qual categoria teve maior receita?
- Mostre o ticket médio por categoria.

## Endpoints

Todos os endpoints ficam sob `/api/v1`. A documentação completa está no Swagger.

| Módulo | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Sistema | `GET /system/health`, `GET /system/readiness`, `GET /system/modules` |
| Chat | `POST /chat/ask`, `GET /chat/history`, `GET /chat/{chat_id}/messages` |
| Analytics | `GET /analytics/overview`, `GET/POST /analytics/connections`, `GET/POST /analytics/saved`, `DELETE /analytics/saved/{id}` |
| Datasets | `GET /datasets`, `GET /datasets/sales/sample`, `POST /datasets/sales/upload`, `GET /datasets/sales/export` |
| Alertas | `GET/POST /alerts`, `PATCH /alerts/{id}/status`, `DELETE /alerts/{id}` |
| Relatórios | `GET/POST /reports`, `GET /reports/{id}`, `GET /reports/{id}/export` |
| Documentos | `GET /documents/data-dictionary`, `GET /documents/system-map`, `POST /documents/embedding-preview` |
| Query | `POST /query/sql` (somente `SELECT`) |

## Testes

```bash
cd backend
pytest -v
```

Os testes cobrem health check, segurança do SQL, análises e datasets. O GitHub Actions roda a suíte contra PostgreSQL a cada push e pull request na `main`.

## Roadmap

- Geração de SQL com LLM, mantendo o validador de consultas seguras.
- Permissões por usuário e datasets privados.
- Relatórios em PDF.
- Demo online.
