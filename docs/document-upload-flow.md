# Fluxo de Upload e Ingestão RAG (Guia Didático Arquivo por Arquivo)

Este guia explica, do zero e passo a passo, como funciona o upload de documentos e a ingestão na base de conhecimento do **rag-widget-mvp**. Ele foi escrito para quem **nunca trabalhou com RAG, vetores (`pgvector`) ou filas (`BullMQ`) no NestJS**.

---

## 1. Conceitos Fundamentais (do Zero)

Antes de olhar o código, vale entender as duas grandes engrenagens desta feature: **Ingestão RAG** e **Filas com BullMQ**.

### 1.1 O que é RAG e Ingestão?

**RAG** (*Retrieval-Augmented Generation*, ou Geração Aumentada por Recuperação) é uma técnica para fazer uma IA responder perguntas usando **os documentos da sua empresa**, em vez de depender só do que o modelo aprendeu no treinamento.

Pense em uma prova com consulta:
- Sem RAG, o aluno (LLM) responde só de memória e pode inventar fatos.
- Com RAG, antes de responder, o sistema abre o caderno da empresa, acha os parágrafos relevantes e entrega esses parágrafos para a IA formular a resposta.

Para conseguir "achar os parágrafos relevantes" em milissegundos, não basta jogar o PDF inteiro no banco. Precisamos preparar o material antes. Esse preparo é a **ingestão RAG**, dividida em 4 etapas:

1. **Extração de texto (`unpdf` / UTF-8)**
   - Um `.txt` ou `.md` já é texto puro (lido em UTF-8).
   - Um `.pdf` é um arquivo binário cheio de instruções de layout; usamos a biblioteca `unpdf` para extrair apenas o texto legível das páginas.

2. **Chunking (fatiamento com sobreposição)**
   - Um PDF de 30 páginas é grande demais para virar um único vetor ou ser enviado inteiro ao LLM.
   - **Chunking** é fatiar o texto em pedaços menores (*chunks*). Neste projeto, cada chunk tem no máximo **1000 caracteres**, com **overlap (sobreposição) de 200 caracteres** entre um pedaço e o seguinte (ou seja, a janela avança de 800 em 800 caracteres).
   - **Por que o overlap de 200 caracteres?** Imagine uma frase importante cortada bem no limite do caractere 1000. Com o overlap, o final do chunk 0 se repete no início do chunk 1, preservando o contexto na fronteira.
   - Exemplo prático: se um texto tem 1500 caracteres:
     - Chunk 0: caracteres `0` a `1000`
     - Chunk 1: caracteres `800` a `1500`
   - Pedaços que contêm apenas espaços ou quebras de linha são descartados.

3. **Embedding (transformar texto em vetor numérico)**
   - Bancos tradicionais buscam por palavra exata (`LIKE '%reembolso%'`). Se o cliente perguntar *"como peço meu dinheiro de volta?"*, uma busca por palavra exata não encontra a frase *"política de estorno"*.
   - Um **Embedding** é uma lista de números decimais (um vetor) gerada por um modelo de IA que representa o **significado** de um texto. Textos com significados parecidos geram vetores próximos no espaço matemático.
   - Neste projeto, rodamos um modelo **local** via `@huggingface/transformers`: `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (suporta português muito bem). Ele transforma cada chunk em um vetor de **384 dimensões** (um array de 384 números), com `pooling: 'mean'` e `normalize: true`.

4. **Armazenamento e busca vetorial (`pgvector`)**
   - **`pgvector`** é uma extensão do PostgreSQL que adiciona o tipo de coluna `vector(384)`.
   - Guardamos cada chunk na tabela `document_chunks` com `tenant_id`, `document_id`, `chunk_index`, `content` (texto original do pedaço) e `embedding` (o vetor de 384 números), indexado com HNSW.
   - Quando o widget de chat existir, ele vai gerar o embedding da pergunta do visitante e pedir ao PostgreSQL os chunks mais próximos matematicamente **daquele `tenant_id`**.

---

### 1.2 O que é BullMQ e por que usar filas?

Extrair texto de um PDF e calcular embeddings localmente usa bastante CPU e pode levar vários segundos. Se o endpoint `POST /documents` fizesse tudo isso antes de responder ao navegador:
- O usuário ficaria preso em um loading longo (ou tomaria timeout).
- Se o servidor reiniciasse no meio, o trabalho se perderia.

A solução é usar uma **fila assíncrona** com **BullMQ** (que usa o **Redis** como armazenamento):

- **Fila (*Queue*):** uma lista persistida no Redis (aqui chamada `rag-ingestion`). Funciona como um balcão de pedidos de um restaurante.
- **Job:** um pedido colocado na fila. Nosso job se chama `ingest-document` e carrega um payload mínimo: `{ documentId, tenantId }`. Não colocamos o arquivo inteiro no Redis; só os IDs.
- **Produtor (*Producer*):** quem coloca o job na fila (`DocumentsService`, no momento do upload ou reprocessamento).
- **Worker / Processor:** quem fica escutando a fila, pega um job por vez e executa o trabalho pesado (`RagIngestionProcessor`).
- **`attempts` (tentativas):** quantas vezes o BullMQ tenta rodar um job que lançou erro. Configuramos `attempts: 3`.
- **`backoff` (espera entre tentativas):** quanto tempo esperar antes de tentar de novo. Usamos `backoff: { type: 'exponential', delay: 5000 }` — ou seja, ~5 s após a 1ª falha, ~10 s após a 2ª falha. Isso evita sobrecarregar banco/CPU em falhas temporárias.
- **`UnrecoverableError`:** erro especial do BullMQ que diz *"não adianta tentar de novo"*. Usamos quando o arquivo não tem nenhum texto extraível: o documento vai direto para `FAILED` sem gastar as outras tentativas.

### 1.3 Como o `@nestjs/bullmq` conecta tudo no NestJS

No NestJS, a biblioteca `@nestjs/bullmq` integra o BullMQ com injeção de dependência usando 4 peças:

1. **`BullModule.forRootAsync(...)`** (em `app.module.ts`): configura uma única vez a conexão global com o Redis (`REDIS_HOST`, `REDIS_PORT`).
2. **`BullModule.registerQueue({ name, defaultJobOptions })`** (em `documents.module.ts` e `rag.module.ts`): registra a fila `rag-ingestion` nos módulos que produzem ou consomem jobs dela.
3. **`@InjectQueue(RAG_INGESTION_QUEUE)`** (em `documents.service.ts`): injeta a instância `Queue<IngestionJobData>` no construtor do service para chamar `this.ingestionQueue.add(...)`.
4. **`@Processor(RAG_INGESTION_QUEUE, { concurrency: 1 })` + `extends WorkerHost`** (em `rag-ingestion.processor.ts`): transforma a classe em um Worker que escuta a fila e executa o método `process(job)` para cada item (com `concurrency: 1`, processando um documento por vez para não travar o event loop da API).

---

## 2. Visão Geral do Fluxo (Diagramas)

### 2.1 Do clique em "Enviar" até o `READY` no banco

```mermaid
flowchart TD
    A[DocumentUploadForm<br/>Client Component] -->|FormData files| B[uploadDocumentsAction<br/>Server Action]
    B -->|apiClient POST /documents<br/>Bearer JWT| C[DocumentsController<br/>DocumentUploadInterceptor]
    C --> D[DocumentsService.upload]
    D -->|validateDocumentFiles| D
    D -->|DocumentStorageProvider.save| E[(uploads/tenantId/documentId.ext)]
    D -->|INSERT status PENDING| F[(Postgres: documents)]
    D -->|queue.add ingest-document| G[(Redis: rag-ingestion)]
    G --> H[RagIngestionProcessor<br/>WorkerHost, concurrency 1]
    H --> I[IngestionService.ingest]
    I -->|UPDATE status PROCESSING| F
    I --> J[TextExtractorProvider<br/>UTF-8 ou unpdf]
    J --> K[chunkText<br/>1000 chars / overlap 200]
    K --> L[EmbeddingProvider<br/>384 dimensões]
    L -->|Transação: DELETE antigos,<br/>INSERT chunks, UPDATE READY| M[(Postgres: document_chunks + documents)]
    I -.->|sem texto ou 3ª tentativa| N[UPDATE status FAILED + errorMessage]
    P[DocumentList<br/>Client Component] -->|router.refresh a cada 10s<br/>enquanto PENDING/PROCESSING| Q[page.tsx -> getDocuments]
    Q -->|GET /documents| C
```

### 2.2 Ciclo de vida de um job no Worker

```mermaid
sequenceDiagram
    participant W as BullMQ Worker
    participant P as RagIngestionProcessor
    participant S as IngestionService
    participant DB as Postgres (pgvector)

    W->>P: process(job { documentId, tenantId })
    P->>S: ingest(job.data)
    S->>DB: UPDATE documents SET status = 'PROCESSING' WHERE id AND tenantId
    alt documento foi excluído antes do job rodar
        S-->>P: return (encerra sem erro)
    else documento existe
        S->>S: lê disco -> extrai texto -> chunkText
        alt nenhum chunk gerado
            S-->>P: throw UnrecoverableError("Nenhum texto encontrado no arquivo.")
        else chunks prontos
            S->>S: EmbeddingProvider.embed(chunks)
            S->>DB: TRANSACTION: DELETE chunks antigos -> INSERT novos -> UPDATE READY
        end
    end
    P-->>W: sucesso ou relança erro
    Note over P: No catch: se UnrecoverableError ou última tentativa (3/3), chama markFailed()
```

---

## 3. Passo a Passo Arquivo por Arquivo (na Ordem da Requisição)

Abaixo está **cada arquivo criado ou alterado** por esta feature, exatamente na ordem em que uma requisição percorre o sistema.

### Etapa A — Configuração e Entrada no Frontend (Next.js)

1. **`frontend/next.config.ts`** *(alterado)*
   - Por padrão, Next.js limita o corpo de uma Server Action a **1 MB**. Como permitimos até 5 arquivos de 10 MB cada, configuramos `experimental.serverActions.bodySizeLimit: '55mb'`.
   - **Por que o upload passa por Server Action?** Porque o JWT do tenant fica em um cookie `httpOnly` (`access_token`). O navegador não consegue ler esse cookie para chamar o NestJS diretamente; o servidor Next.js lê o cookie e encaminha o `FormData` com segurança.

2. **`frontend/src/features/documents/types/index.ts`** *(novo)*
   - Define os tipos compartilhados do domínio no frontend: `DocumentStatus` (`'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'`) e `KnowledgeDocument` (`id`, `filename`, `status`, `errorMessage`, `createdAt`).

3. **`frontend/src/features/documents/schemas/document-files-schema.ts`** *(novo)*
   - Schema Zod (`documentFilesSchema`) que valida a lista de `File[]` **antes** mesmo de bater no backend: mínimo 1, máximo 5 arquivos, extensão `.pdf`/`.txt`/`.md` e tamanho ≤ 10 MB.
   - Usa exatamente as mesmas mensagens de erro do backend para feedback instantâneo.

4. **`frontend/src/features/documents/components/document-upload-form.tsx`** *(novo)*
   - Formulário Client Component usando React Hook Form + `zodResolver` (`mode: 'onTouched'`).
   - Mostra `<Input type="file" multiple accept=".pdf,.txt,.md" />`, lista os arquivos selecionados, bloqueia o envio quando há erro de validação, troca o botão para `"Enviando..."` (desabilitado) durante a requisição, limpa a seleção no sucesso e mantém os arquivos selecionados se der erro no backend.

5. **`frontend/src/features/documents/actions/upload-documents-action.ts`** *(novo)*
   - Server Action (`'use server'`) chamada pelo formulário.
   - Extrai os arquivos do `FormData`, revalida com `documentFilesSchema`, lê o JWT via `getAuthToken()`, envia `POST /documents` pelo `apiClient` e chama `revalidatePath('/documents')` para atualizar a lista exibida na página.

---

### Etapa B — Recebimento, Validação, Disco e Enfileiramento no Backend (NestJS)

6. **`backend/src/infra/queues/queues.constants.ts`** *(alterado)*
   - Centraliza o nome da fila (`RAG_INGESTION_QUEUE = 'rag-ingestion'`), o nome do job (`RAG_INGESTION_JOB_NAME = 'ingest-document'`) e as opções padrão (`RAG_INGESTION_JOB_OPTIONS`: `attempts: 3`, `backoff` exponencial a partir de `5000` ms, `removeOnComplete: true`, `removeOnFail: 100`).

7. **`backend/src/modules/documents/interfaces/document.interface.ts`** *(novo)*
   - Define `DocumentStatus`, `DocumentView` (apenas os campos públicos seguros: `id`, `filename`, `status`, `errorMessage`, `createdAt` — nunca expõe `filePath` nem `tenantId`) e `UploadedDocumentFile`.

8. **`backend/src/modules/rag/interfaces/ingestion-job.interface.ts`** *(novo)*
   - Define o contrato tipado do payload enviado pela fila: `IngestionJobData { documentId: string; tenantId: string }`.

9. **`backend/src/modules/documents/interceptors/document-upload.interceptor.ts`** *(novo)*
   - Encapsula o `FilesInterceptor('files', MAX_FILES, { storage: memoryStorage(), limits: { fileSize: MAX_FILE_SIZE } })` do Multer.
   - Mantém os arquivos **em memória** primeiro (nada vai para o disco antes da validação passar) e traduz erros crus do Multer (`LIMIT_FILE_SIZE` → `413` `"Arquivo maior que 10 MB."`; `LIMIT_UNEXPECTED_FILE` → `400` `"Envie no máximo 5 arquivos por vez."`).

10. **`backend/src/modules/documents/documents.controller.ts`** *(novo)*
    - Expõe as 4 rotas autenticadas (o `JwtAuthGuard` global injeta o tenant em `@CurrentTenant()`):
      - `POST /documents` (`201`) — recebe o upload com `DocumentUploadInterceptor`.
      - `GET /documents` (`200`) — lista documentos do tenant.
      - `DELETE /documents/:id` (`200`, valida UUID com `ParseUUIDPipe`) — remove documento.
      - `POST /documents/:id/reprocess` (`200`, `ParseUUIDPipe`) — reenfileira um documento `FAILED`.
    - O `tenantId` vem **sempre** do JWT, nunca do body ou query.

11. **`backend/src/modules/documents/providers/document-file.validator.ts`** *(novo)*
    - Função pura `validateDocumentFiles(files)` e `getDocumentExtension(name)`:
      - Rejeita lote vazio (`400`), mais de 5 arquivos (`400`), extensão diferente de `.pdf`/`.txt`/`.md` (`400`), arquivo > 10 MB (`413`).
      - Para `.pdf`, confere os **magic bytes** `%PDF-` no início do buffer para barrar arquivos renomeados que não são PDFs de verdade.
      - Se qualquer arquivo do lote falhar, a requisição inteira é rejeitada antes de gravar qualquer coisa.

12. **`backend/src/modules/documents/providers/document-storage.provider.ts`** *(novo)*
    - Encapsula todo acesso a disco em `UPLOAD_DIR/<tenantId>/<documentId><ext>`:
      - `save(...)`: cria a pasta do tenant se não existir e grava o buffer usando o UUID do documento como nome (evita *path traversal* e colisão de nomes; o nome original fica só no banco).
      - `read(filePath)`: lê o arquivo para o worker processar.
      - `remove(filePath)`: apaga o arquivo ignorando `ENOENT` (se já não existir no disco, não falha).

13. **`backend/src/modules/documents/documents.service.ts`** *(novo)*
    - Orquestra as regras de negócio com `DRIZZLE_DB`, `DocumentStorageProvider` e `@InjectQueue(RAG_INGESTION_QUEUE)`:
      - `upload`: valida → salva arquivos no disco → insere todas as linhas em `documents` com `status = 'PENDING'` (se o `INSERT` falhar, apaga os arquivos órfãos) → chama `this.ingestionQueue.add(RAG_INGESTION_JOB_NAME, { documentId, tenantId }, RAG_INGESTION_JOB_OPTIONS)` para cada documento.
      - `list`: retorna apenas documentos do `tenantId`, ordenados por `createdAt DESC`.
      - `remove`: deleta a linha filtrando por `id` e `tenantId` (as linhas de `document_chunks` somem juntas por `ON DELETE CASCADE`) e remove o arquivo do disco.
      - `reprocess`: exige que o documento exista para o tenant (`404`) e esteja `FAILED` (`409` caso contrário); volta para `PENDING` com `errorMessage: null` e enfileira um novo job.

14. **`backend/src/modules/documents/documents.module.ts`** *(novo)*
    - Registra a fila via `BullModule.registerQueue({ name: RAG_INGESTION_QUEUE, defaultJobOptions: RAG_INGESTION_JOB_OPTIONS })`, declara `DocumentsController`, `DocumentsService` e exporta `DocumentStorageProvider` para o `RagModule` conseguir ler os arquivos salvos.

---

### Etapa C — Processamento Assíncrono (Worker RAG + pgvector)

15. **`backend/src/modules/rag/rag-ingestion.processor.ts`** *(novo)*
    - Classe decorada com `@Processor(RAG_INGESTION_QUEUE, { concurrency: 1 })` que estende `WorkerHost`.
    - O método `process(job)` chama `ingestionService.ingest(job.data)`.
    - **Tratamento de erro e retries:**
      - Se lançar `UnrecoverableError` (arquivo sem texto) → chama `markFailed(job.data, error.message)` imediatamente e relança o erro (o BullMQ não faz retry).
      - Se for erro comum e `job.attemptsMade + 1 < attempts` (tentativa 1 ou 2 de 3) → registra log de aviso, **mantém o documento como `PROCESSING`** e relança o erro para o BullMQ tentar novamente com `backoff` exponencial.
      - Na última tentativa (3 de 3) → chama `markFailed(job.data, 'Falha ao processar o arquivo.')` e relança.

16. **`backend/src/modules/rag/ingestion.service.ts`** *(novo)*
    - Executa o pipeline de ingestão filtrando **todas** as queries por `documentId` e `tenantId`:
      1. Atualiza o documento para `PROCESSING` com `RETURNING`. Se não retornar linha (tenant excluiu o documento enquanto estava na fila), encerra sem erro.
      2. Lê o arquivo do disco (`DocumentStorageProvider.read`).
      3. Extrai o texto (`TextExtractorProvider.extract`).
      4. Fatia em chunks (`chunkText`). Se vier vazio, lança `UnrecoverableError('Nenhum texto encontrado no arquivo.')`.
      5. Gera os vetores (`EmbeddingProvider.embed`).
      6. Dentro de **uma única transação** (`this.db.transaction`): remove chunks antigos daquele documento (garantindo idempotência em reprocessamentos/retries), insere os novos chunks numerados de `chunkIndex: 0` em diante com o vetor de 384 dimensões e marca o documento como `READY` com `errorMessage: null`.

17. **`backend/src/modules/rag/providers/text-extractor.provider.ts`** *(novo)*
    - Para `.txt` e `.md`, converte o buffer para string UTF-8.
    - Para `.pdf`, chama `extractText(new Uint8Array(buffer), { mergePages: true })` da biblioteca `unpdf`.

18. **`backend/src/modules/rag/providers/text-chunker.ts`** *(novo)*
    - Função pura `chunkText(text, size = 1000, overlap = 200)`: normaliza `\r\n` para `\n`, desliza uma janela de 1000 caracteres com passo de 800, aplica `trim()` e descarta chunks vazios.

19. **`backend/src/modules/rag/providers/embedding.provider.ts`** *(novo)*
    - Mantém uma única `Promise` em cache (`extractorPromise`) para carregar o modelo `Xenova/paraphrase-multilingual-MiniLM-L12-v2` **apenas uma vez por processo** (lazy singleton).
    - Processa os textos em lotes de 16 (`EMBEDDING_BATCH_SIZE = 16`) com `{ pooling: 'mean', normalize: true }` e retorna `number[][]` (cada vetor com 384 floats).

20. **`backend/src/modules/rag/rag.module.ts`** *(novo)*
    - Chama `BullModule.registerQueue(...)`, importa `DocumentsModule` (para injetar `DocumentStorageProvider`) e registra `RagIngestionProcessor`, `IngestionService`, `TextExtractorProvider` e `EmbeddingProvider`.

21. **`backend/src/app.module.ts`** *(alterado)*
    - Importa `DocumentsModule` e `RagModule` ao lado de `BullModule.forRootAsync(...)`, ligando as rotas HTTP e o worker no mesmo processo da API.

---

### Etapa D — Listagem, Polling, Exclusão e Reprocessamento no Frontend

22. **`frontend/src/features/documents/services/get-documents.ts`** *(novo)*
    - Service server-side que chama `apiClient<KnowledgeDocument[]>('/documents', { method: 'GET', cache: 'no-store' })`.

23. **`frontend/src/features/documents/utils/document-status.ts`** *(novo)*
    - Helpers puros da feature:
      - `DOCUMENT_STATUS_LABELS`: traduz `PENDING` → `"Pendente"`, `PROCESSING` → `"Processando"`, `READY` → `"Pronto"`, `FAILED` → `"Falhou"`.
      - `hasPendingDocuments(docs)`: retorna `true` se houver algum documento `PENDING` ou `PROCESSING`.
      - `formatDocumentDate(iso)`: formata a data no padrão `dd/MM/yyyy HH:mm`.

24. **`frontend/src/components/ui/badge.tsx` e `frontend/src/components/ui/table.tsx`** *(novos)*
    - Primitivos shadcn/ui estilizados exclusivamente com tokens semânticos (`primary`, `muted`, `destructive`, `border`).

25. **`frontend/src/features/documents/components/document-status-badge.tsx`** *(novo)*
    - Renderiza o `Badge` correspondente ao status do documento usando `DOCUMENT_STATUS_LABELS`.

26. **`frontend/src/features/documents/actions/delete-document-action.ts`** *(novo)*
    - Server Action que chama `DELETE /documents/:id` com o JWT e revalida `/documents`.

27. **`frontend/src/features/documents/components/delete-document-dialog.tsx`** *(novo)*
    - Diálogo de confirmação `"Excluir documento?"` exibindo o nome do arquivo, botões `"Cancelar"` e `"Excluir"`, e exibindo dentro do próprio modal qualquer erro retornado pelo backend.

28. **`frontend/src/features/documents/actions/reprocess-document-action.ts`** *(novo)*
    - Server Action que chama `POST /documents/:id/reprocess` com o JWT e revalida `/documents`.

29. **`frontend/src/features/documents/components/reprocess-document-button.tsx`** *(novo)*
    - Botão `"Reprocessar"` exibido apenas em linhas `FAILED`, desabilitado enquanto a Server Action está em andamento e exibindo eventual erro retornado.

30. **`frontend/src/features/documents/components/document-list.tsx`** *(novo)*
    - Tabela de documentos com nome, `errorMessage` (quando `FAILED`), `DocumentStatusBadge`, data formatada em `<time suppressHydrationWarning>`, `ReprocessDocumentButton` (só em `FAILED`) e `DeleteDocumentDialog`.
    - Quando a lista está vazia, mostra `"Nenhum documento enviado ainda."`.
    - **Polling automático:** um `useEffect` verifica `hasPendingDocuments(documents)`. Enquanto for `true`, chama `router.refresh()` a cada **10 segundos** (reexecutando o Server Component sem expor token no navegador). Assim que todos ficarem `READY` ou `FAILED`, o intervalo é limpo automaticamente; se o usuário clicar em `"Reprocessar"`, o documento volta a `PENDING` e o polling retoma.

31. **`frontend/src/app/(dashboard)/documents/page.tsx` e `loading.tsx`** *(novos)*
    - `page.tsx`: Server Component que busca os documentos via `getDocuments()`, renderiza o breadcrumb, o `DocumentUploadForm` e o `DocumentList` (ou o alerta `"Não foi possível carregar os documentos."` se a API falhar).
    - `loading.tsx`: skeleton exibido pelo Next.js enquanto a rota carrega.

---

## 4. Como Rodar e Testar Localmente

### 4.1 Subir infraestrutura (PostgreSQL + pgvector e Redis)

```bash
docker compose up -d
```

### 4.2 Subir o backend (API + Worker no mesmo processo)

```bash
cd backend
npm run start:dev
```

> Na primeira ingestão, o `@huggingface/transformers` baixa o modelo `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (~120 MB) e salva em cache local. As ingestões seguintes reutilizam o modelo já em memória/cache.

### 4.3 Subir o frontend

```bash
cd frontend
npm run dev
```

### 4.4 Testar o fluxo ponta a ponta no navegador

1. Acesse `http://localhost:3000/login` (ou crie uma conta em `/register`).
2. Abra **Documentos** no menu lateral (`/documents`).
3. Envie 1 arquivo `.txt`, 1 `.md` e 1 `.pdf` com texto juntos.
   - Eles aparecem imediatamente como **Pendente**.
   - Sem recarregar a página, o polling de 10 s atualiza o status para **Processando** e depois **Pronto**.
4. Teste o cenário de erro: envie um `.txt` completamente vazio.
   - O worker marca como **Falhou** com a mensagem `"Nenhum texto encontrado no arquivo."` e exibe o botão **Reprocessar**.
5. Teste a exclusão: clique em **Excluir**, confirme no modal `"Excluir documento?"` e verifique que a linha desaparece.

### 4.5 Inspecionar os chunks gerados no PostgreSQL

```bash
docker compose exec postgres psql -U postgres -d rag_widget -c \
  "SELECT d.filename, d.status, count(c.id) AS chunks
   FROM documents d
   LEFT JOIN document_chunks c ON c.document_id = d.id
   GROUP BY d.id
   ORDER BY d.created_at DESC;"
```

### 4.6 Rodar a suíte de testes automatizados

```bash
# Backend (unitários + e2e)
cd backend && npm test && npm run test:e2e

# Frontend (unitários)
cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test
```
