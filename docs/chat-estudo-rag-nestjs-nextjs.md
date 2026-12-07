# Export do Chat — Debugging, Arquitetura RAG, NestJS, BullMQ e Next.js

> Conversa técnica realizada no projeto `rag-widget-mvp` (NestJS + BullMQ + pgvector + `@huggingface/transformers` + Next.js App Router).

---

## 1. Documento travado em `PROCESSING` para sempre (Debugging BullMQ + Transformers.js + NestJS Watch)

**Usuário:**
> Parece que ele ta processando o documento a vida toda

**Assistente:**
Encontrei a causa raiz — eram dois problemas combinados que travavam a ingestão para sempre:

1. **Loop de restart durante o download do modelo (`nest start --watch`):**
   - Por padrão, o `@huggingface/transformers` baixa o modelo para `backend/node_modules/@huggingface/transformers/.cache/`.
   - Como o `tsc --watch` (usado pelo `nest start --watch`) monitora pacotes importados em `node_modules`, assim que o download criava arquivos `.tmp`/`.json` nessa pasta, o Nest matava o processo no meio do download e reiniciava (deixando vários `model.onnx.tmp.*` incompletos).
   - Além disso, sem `dtype: 'q8'`, estava baixando o `model.onnx` completo (~470 MB) em vez da versão quantizada (~118 MB).

2. **Documento preso em `PROCESSING` quando o job dá *stall* no BullMQ:**
   - Após o processo ser morto duas vezes, o BullMQ falhava o job com `UnrecoverableError: job stalled more than allowable limit` fora do método `process()`. Como não havia handler `@OnWorkerEvent('failed')`, o `markFailed` nunca era chamado e o registro no Postgres ficava eternamente em `PROCESSING`.

**O que foi corrigido:**
- `embedding.provider.ts`:
  - Movido `env.cacheDir` para `~/.cache/huggingface/transformers` (fora do projeto/`node_modules`, evitando restarts do watch e preservando o cache entre reinstalações).
  - Configurado `dtype: 'q8'` no `pipeline('feature-extraction', ...)` para usar o modelo quantizado (~4x menor e mais rápido em CPU).
- `rag-ingestion.processor.ts`:
  - Aumentado `lockDuration` para `120_000` ms (2 minutos) para acomodar o primeiro download do modelo ou arquivos maiores.
  - Adicionado `@OnWorkerEvent('failed')` para marcar o documento como `FAILED` caso o BullMQ encerre um job por *stall*.

---

## 2. Convenção NestJS: `providers/` vs `utils/`

**Usuário:**
> por convenção, isso é uma duvida real, apenas tire essa duvida, o document file validator é de fato um provider ? isso não deveria entrar em um utils ou outra pasta ?

**Assistente:**
Você tem razão — **pela convenção oficial do NestJS, ele não é um provider**.

- **O que é um provider no NestJS:** uma classe marcada com `@Injectable()` (ou token registrado em `providers: []` do módulo) gerenciada pelo container de DI, geralmente porque tem dependências, estado ou efeito colateral — como o `document-storage.provider.ts` ou o `embedding.provider.ts`.
- **O que é o `document-file.validator.ts`:** são apenas **funções puras** (`validateDocumentFiles`, `getDocumentExtension`) importadas diretamente, sem `@Injectable()` e sem registro no módulo. O mesmo vale para o `text-chunker.ts`.

**Onde costumam ficar por convenção:**
- **`utils/` (ou `validators/` / `helpers/`)** dentro do módulo — ex.: `modules/documents/utils/document-file.validator.ts` (a opção mais idiomática para funções puras).
- Ou **`pipes/`**, caso a validação fosse feita na camada HTTP (como um `PipeTransform` / `ParseFilePipe` no controller em vez de chamada dentro do service).

**Decisão aplicada:**
Movidos `document-file.validator.ts` e `text-chunker.ts` (e seus specs) para `utils/` dentro de seus respectivos módulos, e atualizado o `backend/AGENTS.md` separando:
- `providers/`: classes `@Injectable()` internas do módulo (DI, estado ou I/O)
- `utils/`: funções puras e validadores/helpers sem DI internos do módulo

---

## 3. Modelo de Embedding Local vs LLM

**Usuário:**
> esse hugging face é um modelo de llm rodando ?

**Assistente:**
**Não** — ele é um **modelo de embedding** (encoder pequeno baseado em MiniLM/BERT, ~118 MB em `q8`), não um LLM gerador de texto.

A divisão no projeto fica assim:
- **Hugging Face local (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`):** não gera texto nem "conversa". Ele só converte cada chunk do documento (e depois a pergunta do visitante) em um **vetor numérico de 384 números** que representa o sentido da frase, para fazer busca por similaridade no `pgvector`.
- **LLM (Groq via `@ai-sdk/groq`):** é quem de fato gera a resposta em linguagem natural, rodando na API externa da Groq — recebendo apenas a pergunta + os trechos mais parecidos encontrados pelo `pgvector`.

---

**Usuário:**
> porém ele é um modelo de IA que roda no servidor ?

**Assistente:**
**Sim!** Ele é uma rede neural real (um modelo Transformer no formato ONNX) rodando localmente **dentro do próprio processo Node.js do seu backend**, usando a CPU do servidor via ONNX Runtime.

Na prática, isso significa:
- **Vantagem:** custo zero de API para gerar embeddings (tanto na ingestão dos documentos quanto em cada pergunta do chat) e nenhuma dependência externa nessa etapa depois que o arquivo do modelo é baixado para o cache.
- **Contrapartida:** consome RAM (~200–400 MB em memória enquanto carregado como singleton) e CPU do próprio servidor do backend durante o cálculo dos vetores — por isso o worker usa `concurrency: 1` e, em produção com mais volume, costuma-se isolar o worker num container separado ou trocar o `EmbeddingProvider` por uma API externa (ex.: OpenAI/Cohere/Voyage).

---

## 4. Concorrência: Fila na Ingestão vs Chat Síncrono e Separação de Processos (API vs Worker)

**Usuário:**
> em tese ele vai processar um arquivo por vez por conta da fila, porém no envio da mensagem do cliente é dificil ter esse controle né

**Assistente:**
**Exato.** No chat do visitante a chamada é **síncrona (HTTP)** e vários visitantes podem mandar perguntas ao mesmo tempo — não dá para enfileirar atrás de uma ingestão pesada sem matar a latência da conversa.

Na prática, o impacto fica assim:
- **Uma pergunta de chat é minúscula:** gerar o embedding de 1 frase curta leva na casa de **~10–30 ms** em CPU. O gargalo pesado está na **ingestão** (um PDF com 200 chunks, por exemplo), não numa pergunta isolada.
- **Onde começa a apertar se escalar:** se vários visitantes mandarem mensagem ao mesmo tempo *enquanto* o worker está vetorizando um PDF grande no **mesmo processo Node.js**, os dois disputam CPU e o event loop (e o ONNX Runtime usa threads internas), aumentando a latência das respostas.

Caminhos naturais para produção:
1. **Separar o processo do worker:** rodar a API (que atende o chat) e o Worker do BullMQ (que ingere arquivos) em processos/containers separados.
2. **Trocar o `EmbeddingProvider` por uma API externa** (ex.: OpenAI `text-embedding-3-small`, Cohere) ou microserviço dedicado de embeddings.
3. **No MVP atual:** o `ThrottlerGuard` (rate limit global) já dá proteção básica no endpoint público, e `concurrency: 1` no worker evita que múltiplos uploads saturem a máquina ao mesmo tempo.

---

**Usuário:**
> quando você diz separar o processo seria botar em maquinas de servidores diferentes ?

**Assistente:**
**Não necessariamente** — "separar o processo" começa no nível do sistema operacional/container, e **permite** ir para máquinas diferentes depois quando precisar:

1. **Mesma máquina, processos/containers diferentes (passo 1):**
   - Você roda o mesmo repositório NestJS com dois entrypoints: um sobe só a **API HTTP** (`main.ts`), outro sobe só os **workers BullMQ** (`worker.ts`, sem abrir porta HTTP).
   - Mesmo na mesma VPS, isso já isola o event loop do Node e a memória. No Docker você ainda pode limitar CPU/RAM do container do worker.
2. **Máquinas/servidores diferentes (passo 2, quando escalar):**
   - Como a API e o Worker só se falam via **Redis** (fila) e **Postgres**, mover o container do worker para outra máquina não exige mudar a arquitetura — só exige storage compartilhado (S3/MinIO em vez de disco local `uploads/`).
   - E você escala os dois de forma independente (ex.: 3 réplicas da API + 1 worker para ingestão).

---

**Usuário:**
> 1 -> isso não rola já ?

**Assistente:**
**Hoje ainda não** — neste MVP os dois rodam juntos **no mesmo processo Node.js**.

- Existe um único entrypoint (`main.ts`) que sobe o `app.module.ts`, que importa o `rag.module.ts` com o `RagIngestionProcessor` dentro.
- Para o escopo de MVP isso tem uma vantagem prática: o modelo do Hugging Face fica carregado **uma única vez na RAM** (compartilhado entre a ingestão e a busca do chat), em vez de duplicar o consumo de memória em dois processos.

---

**Usuário:**
> me de um exemplo de como seria separado

**Assistente:**

### Estrutura de arquivos
```text
backend/src/
├── main.ts            # Sobe APENAS a API HTTP (sem processors)
├── app.module.ts      # Módulos HTTP (Auth, Documents, Chat...) — enfileira jobs, não consome
├── worker.ts          # Sobe APENAS os workers BullMQ (sem porta HTTP)
└── worker.module.ts   # Registra apenas Database, BullMQ e os *Processor
```

### `worker.module.ts`
```ts
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvConfig, true>) => ({
        connection: {
          host: config.get('REDIS_HOST', { infer: true }),
          port: config.get('REDIS_PORT', { infer: true }),
        },
      }),
    }),
    DatabaseModule,
    RagWorkerModule, // contém RagIngestionProcessor + IngestionService + EmbeddingProvider
  ],
})
export class WorkerModule {}
```

### `worker.ts`
```ts
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

async function bootstrap() {
  // createApplicationContext inicializa DI e workers BullMQ sem abrir porta HTTP
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks(); // garante fechar o worker esperando o job atual terminar
}

void bootstrap();
```

### `docker-compose.yml` (mesma imagem Docker, comandos diferentes)
```yaml
services:
  api:
    build: ./backend
    command: npm run start:api
    ports: ["3001:3001"]

  worker:
    build: ./backend
    command: npm run start:worker
    deploy:
      resources:
        limits:
          cpus: "1.0"
          memory: 1G
```

---

**Usuário:**
> em tese eu vou estar rodando na mesma maquina mas de forma separada, qual vantagem disso ?

**Assistente:**
Mesmo na **mesma máquina**, separar em dois processos Node.js traz 4 vantagens concretas:

1. **Event loop isolado (o maior ganho em Node.js):** o Node é single-thread. Se um PDF gigante travar o event loop por alguns segundos durante parse/chunking, trava **só o worker**. A API roda em outro processo/núcleo da CPU, então login, listagem e chat continuam rápidos.
2. **Isolamento de crash / memória (blast radius):** se um arquivo corrompido estourar a memória (OOM) ou derrubar o processo nativo do ONNX/`unpdf`, **só o worker cai e reinicia** — a API continua de pé e nenhum usuário toma `502`.
3. **Limite de CPU e RAM por processo (Docker/cgroups):** você consegue cravar limites (ex.: no máximo 1 núcleo e 1 GB para o worker), garantindo que a ingestão nunca sufoque os núcleos reservados para a API.
4. **Reinicio / escala independente:** dá para reiniciar a API sem interromper uma ingestão longa no meio (ou subir 2 workers se a fila acumular).

**Contrapartida:** consome mais RAM (dois processos Node.js e, com embedding local, o modelo carregado duas vezes na memória).

---

## 5. Frontend Next.js: `apiClient` e Token nas Server Actions

**Usuário:**
> tem um porém aqui no meu frontend, meu api client na teoria já deveria tratar do token mas em toda action ali em documents ele da um getAuthToken e se não retornar nada ele simplesmente vai dar o mesmo erro, porque não tratar isso no api cliente ??
>
> vamos simplificar ? `const accessToken = token ?? (await cookies()).get(AUTH_COOKIE_NAME)?.value;` ... ele já n passa o token aqui ? n to entendendo

**Assistente:**
**Sim, o `apiClient` já lê o cookie `access_token` automaticamente e injeta `Authorization: Bearer <token>`!**

Se você simplesmente remover `getAuthToken()`, `if (!token)` e o `token` manual das Server Actions:
1. O `apiClient` lê o cookie `access_token` automaticamente e envia o header `Authorization`.
2. Se não houver cookie (ou se o JWT estiver expirado), a requisição bate no backend, o `JwtAuthGuard` já devolve `401` no envelope padrão `ApiResponse` (`success: false, message: 'Token de autenticação ausente ou inválido'`), e a action já trata no `if (!response.success)`.

**Decisão aplicada:**
Removido `getAuthToken()` / `if (!token)` / `token` redundante das 5 Server Actions autenticadas (`uploadDocumentsAction`, `deleteDocumentAction`, `reprocessDocumentAction`, `updateAccountAction`, `deleteAccountAction`). Mantido `getAuthToken()` apenas em `getCurrentTenant()`, onde evita uma chamada HTTP desnecessária ao `/auth/me` nas páginas públicas de `/login` e `/register`.

---

## 6. Next.js App Router: Como funciona o `router.refresh()` no Polling

**Usuário:**
> me explique o que em tese esse router.refresh na parte do pooling em documents list faz em tese ? ele de fato atualiza a pagina ou atualiza o server componente que o documents list foi renderizado ?

**Assistente:**
Ele **não** dá reload na página (não é um F5 / `window.location.reload()`). Ele **reexecuta os Server Components da rota atual** no servidor Next.js e atualiza só o que mudou na tela.

Passo a passo do que acontece a cada 10s no `DocumentList`:
1. `router.refresh()` dispara uma requisição em background para o servidor Next.js pedindo o novo **RSC payload** da rota `/documents`.
2. O servidor reexecuta o Server Component `DocumentsPage` (e os layouts da rota), chamando `getDocuments()` de novo com `cache: 'no-store'`.
3. O React no navegador **mescla (reconcilia)** a nova árvore recebida sem desmontar a página — ou seja, o `<DocumentList documents={...} />` recebe a nova lista de props, mas o **estado dos Client Components é preservado** (arquivos selecionados no `DocumentUploadForm`, modal aberto, posição de scroll, etc. não se perdem).
4. Quando nenhum documento está mais em `PENDING` ou `PROCESSING`, `shouldPoll` vira `false` e o `useEffect` encerra o `setInterval` automaticamente.
