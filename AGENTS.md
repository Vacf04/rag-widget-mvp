# AGENTS.md — rag-widget-mvp

## Visão Geral

MVP multitenant enxuto para praticar **RAG**, **filas** e **widget embeddable**.

- **1 empresa = 1 tenant** (sem múltiplas roles/permissões).
- **Painel:** gerar/copiar script do widget, subir arquivos para a base de conhecimento, visualizar histórico de mensagens (somente leitura) e receber notificação quando alguém entrar em contato.
- **Widget:** embutido no site do cliente para responder dúvidas com base nos arquivos do tenant.

## Estrutura do Monorepo

```text
rag-widget-mvp/
├── backend/          # NestJS (API REST, RAG, BullMQ workers) -> ver backend/AGENTS.md
├── frontend/         # Next.js (Painel + rota /embed + widget.js) -> ver frontend/AGENTS.md
├── docker-compose.yml # PostgreSQL (pgvector) + Redis
└── AGENTS.md
```

## Fluxos Principais (Arquitetura Macro)

1. **Ingestão RAG (assíncrona):**
   - Empresa envia arquivo no painel → Backend salva em `uploads/<tenantId>/` → cria registro com status `PENDING` → enfileira job no BullMQ (`rag-ingestion`).
   - Worker extrai texto → faz chunking → gera embeddings localmente (`@huggingface/transformers`) → salva chunks + vetores no `pgvector` → marca documento como `READY` (ou `FAILED`).
2. **Chat no Widget:**
   - Site do cliente carrega `widget.js` com `data-tenant-key="<publicKey>"` → injeta botão + `<iframe>` apontando para `/embed/<publicKey>`.
   - Visitante envia pergunta → Backend resolve `tenantId` pela `publicKey`, gera embedding da pergunta, busca top-K chunks no `pgvector` filtrando por `tenantId`, chama LLM via Vercel AI SDK (`@ai-sdk/groq`), persiste a troca no histórico e retorna a resposta.
3. **Notificações:**
   - Quando um visitante inicia contato, o backend enfileira um job (`notifications`) para registrar/notificar o tenant no painel.

## Regras Globais

- **Isolamento multitenant obrigatório:** toda query relacional, busca vetorial e caminho de arquivo deve ser filtrado por `tenantId`.
- **Escopo enxuto:** fora de escopo ter múltiplas roles, handoff humano (assumir conversa) ou storage em nuvem (S3/MinIO).
- **Sem over-engineering:** prefira código direto, tipado e fácil de ler sobre abstrações prematuras.
