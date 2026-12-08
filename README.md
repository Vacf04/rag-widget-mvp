# RAG Widget MVP

MVP multitenant de **chat com RAG (Retrieval-Augmented Generation)**, **filas assíncronas** e **widget embeddable**.

Cada conta cadastrada representa **1 tenant** isolado. Pelo painel, a empresa sobe documentos para sua base de conhecimento, configura os domínios autorizados (`allowed_origins`), copia o snippet `<script>` do widget para embutir em seu site, acompanha o histórico de conversas (somente leitura) e recebe notificações em tempo real quando novos visitantes entram em contato.

---

## Funcionalidades

- **Multitenancy isolado:** 1 empresa = 1 tenant, com isolamento obrigatório por `tenantId` nas consultas relacionais, buscas vetoriais e uploads em disco.
- **Base de conhecimento (RAG assíncrono):** upload de documentos (PDF/texto) processados em background via BullMQ (`PENDING` → `PROCESSING` → `READY` / `FAILED`), com extração de texto, chunking, geração de embeddings locais e persistência no `pgvector`.
- **Widget embeddable:** script leve (`widget.js`) que injeta botão flutuante + `<iframe>` apontando para `/embed/<publicKey>`, com validação de `Origin` e `Content-Security-Policy: frame-ancestors`.
- **Chat com LLM:** busca semântica top-K no `pgvector` + resposta gerada via Groq (Vercel AI SDK) baseada no contexto recuperado.
- **Histórico de conversas:** visualização somente leitura das conversas e mensagens recebidas pelo widget.
- **Notificações:** fila dedicada no BullMQ e stream (SSE) para alertar o tenant no painel quando um visitante inicia contato.

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Backend** | NestJS 11, TypeScript, Drizzle ORM, BullMQ, `class-validator`, `@nestjs/throttler`, Vitest |
| **IA / RAG** | Vercel AI SDK (`ai`), `@ai-sdk/groq`, `@huggingface/transformers` (embeddings locais), `unpdf` |
| **Frontend** | Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui (Radix UI), React Hook Form + Zod, Vitest + Testing Library |
| **Infraestrutura** | PostgreSQL 16 + `pgvector`, Redis 7, Docker Compose |

---

## Arquitetura dos Fluxos

1. **Ingestão RAG (assíncrona):**
   `Upload no painel` → Backend salva em `uploads/<tenantId>/` e cria registro `PENDING` → enfileira job no BullMQ (`rag-ingestion`) → Worker extrai texto, faz chunking, gera embeddings com `@huggingface/transformers`, grava em `document_chunks` (`pgvector`) e marca o documento como `READY` (ou `FAILED`).
2. **Chat no Widget:**
   Site do cliente carrega `widget.js` com `data-tenant-key="<publicKey>"` → injeta botão flutuante + `<iframe>` para `/embed/<publicKey>` → visitante envia pergunta → Backend resolve `tenantId` pela `publicKey`, valida `Origin` contra `allowed_origins`, gera embedding da pergunta, busca top-K chunks no `pgvector`, chama o LLM via `@ai-sdk/groq`, persiste a conversa e retorna a resposta.
3. **Notificações:**
   Ao iniciar uma nova conversa, o backend enfileira um job (`notifications`) que registra a notificação e a entrega ao painel via SSE.

---

## Estrutura do Monorepo

```text
rag-widget-mvp/
├── backend/                # API NestJS, Drizzle ORM, RAG e workers BullMQ
├── frontend/               # Painel Next.js, rota /embed/[publicKey] e public/widget.js
├── docker/postgres/        # Script de inicialização (extensão pgvector)
├── docker-compose.dev.yml  # Infra de desenvolvimento (PostgreSQL + Redis)
├── docker-compose.yml      # Stack completa containerizada
└── docs/                   # Documentação de arquitetura e fluxos
```

---

## Pré-requisitos

- **Node.js** 22+ e **npm**
- **Docker** e **Docker Compose**
- Uma chave de API da **Groq** (`GROQ_API_KEY`) para o chat do widget

---

## Como Rodar

### Opção 1: Modo Desenvolvimento (Recomendado)

#### 1. Suba o PostgreSQL (`pgvector`) e o Redis
```bash
docker compose -f docker-compose.dev.yml up -d
```
> O `docker-compose.dev.yml` expõe o PostgreSQL na porta `5432` e o Redis na porta `6380`.

#### 2. Configure as variáveis de ambiente
Copie os arquivos de exemplo caso ainda não existam:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Edite `backend/.env` e informe sua `GROQ_API_KEY`.

#### 3. Instale dependências, sincronize o banco e inicie o Backend
```bash
cd backend
npm install
npm run db:push
npm run start:dev
```
A API ficará disponível em `http://localhost:3001`.

#### 4. Inicie o Frontend (em outro terminal)
```bash
cd frontend
npm install
npm run dev
```
O painel ficará disponível em `http://localhost:3000`.

---

### Opção 2: Tudo via Docker (Build de produção)

Na raiz do projeto:
```bash
GROQ_API_KEY="sua-chave-groq" docker compose up --build
```
Em seguida, aplique o schema do banco (com o container do PostgreSQL rodando):
```bash
cd backend
npm run db:push
```

---

## Variáveis de Ambiente

### Backend (`backend/.env`)

| Variável | Exemplo (dev) | Descrição |
| --- | --- | --- |
| `NODE_ENV` | `development` | Ambiente de execução |
| `PORT` | `3001` | Porta HTTP da API |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/rag_widget` | String de conexão PostgreSQL |
| `REDIS_HOST` | `localhost` | Host do Redis (BullMQ e rate limiting) |
| `REDIS_PORT` | `6380` | Porta do Redis (`6380` no `docker-compose.dev.yml`) |
| `JWT_SECRET` | `dev-secret-change-me-min-16-chars` | Segredo para assinatura dos tokens JWT |
| `GROQ_API_KEY` | `gsk_...` | Chave da API Groq usada no chat RAG |
| `UPLOAD_DIR` | `./uploads` | Diretório local para arquivos enviados |

### Frontend (`frontend/.env`)

| Variável | Exemplo (dev) | Descrição |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | URL pública da API (browser) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | URL pública do frontend (usada no snippet do widget) |
| `INTERNAL_API_URL` | `http://localhost:3001` | URL interna da API (Server Components / Server Actions) |

---

## Como Embutir o Widget

1. Acesse o painel em `http://localhost:3000`, crie uma conta e faça upload de ao menos um documento em **Documentos** (aguarde o status `READY`).
2. Em **Widget**, cadastre a origem do site que vai hospedar o chat em `allowed_origins` (ex.: `http://localhost:3000` ou `https://meusite.com`).
3. Copie e cole o snippet na página do cliente:

```html
<script
  src="http://localhost:3000/widget.js"
  data-tenant-key="SUA_PUBLIC_KEY"
  async
></script>
```

---

## Scripts Úteis

### Backend (`backend/`)
- `npm run start:dev` — inicia a API em modo watch
- `npm run build` — compila o projeto NestJS
- `npm run test` — executa testes unitários (Vitest)
- `npm run test:e2e` — executa testes E2E (Vitest)
- `npm run lint` — executa o linter (`oxlint`)
- `npm run db:push` — aplica o schema Drizzle no PostgreSQL
- `npm run db:studio` — abre o Drizzle Studio para inspecionar o banco

### Frontend (`frontend/`)
- `npm run dev` — inicia o servidor de desenvolvimento Next.js
- `npm run build` — build de produção
- `npm run test` — executa testes (Vitest + React Testing Library)
- `npm run lint` — executa o ESLint
