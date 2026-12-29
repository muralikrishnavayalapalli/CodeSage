<div align="center">

# CodeSage — Agentic Codebase Assistant

**Ask questions about public GitHub repositories. Explore architecture, trace implementation, and get evidence-backed answers.**

[![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Web-Next.js_16-black?logo=next.js)](https://nextjs.org/)
[![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)](https://langchain-ai.github.io/langgraph/)
[![Qdrant](https://img.shields.io/badge/Vector_DB-Qdrant-DC244C)](https://qdrant.tech/)

</div>

---

## What is CodeSage?

CodeSage is a repository-aware AI assistant. Give it a public GitHub repository URL, let it index the codebase, and ask questions in natural language.

It is designed for questions such as:

- What does this project do, and how is it structured?
- Where is a particular API or feature implemented?
- How do two modules interact?
- What happens when a request enters the application?
- Which files should I inspect to understand a particular workflow?

The assistant retrieves code chunks and repository-level structural context before generating an answer. The agent workflow can route questions to codebase retrieval, web search, or a direct response, and can assess whether the available evidence is sufficient.

**Product scope:** public GitHub repositories, with no mandatory visitor account or login for the core experience. A global repository catalogue, private repositories, user workspaces, and RBAC are intentionally out of scope for the current version.

## Deployment URLs

| Component | URL |
|---|---|
| Frontend (Vercel) | https://codesage-web.vercel.app |
| Backend API (Render) | https://codesage-api-vrbv.onrender.com |
| Backend readiness | https://codesage-api-vrbv.onrender.com/health/ready |

These are the project's configured deployment URLs. Availability and feature-gate settings can change independently; a reachable frontend does not by itself confirm that chat or ingestion is enabled. The readiness endpoint checks the job-store database and Qdrant connectivity. The health endpoints are public; application API routes require the server-side `X-API-Key` header.

The frontend uses Next.js server-side Route Handlers (the BFF) to communicate with FastAPI. The backend service key and provider credentials must remain in server-side environment variables and must never be exposed through `NEXT_PUBLIC_*` variables.

## Architecture

<p align="center">
  <img src="assets/architecture.png" alt="CodeSage system architecture" width="100%">
</p>

### Ingestion and retrieval

1. Validate a public HTTPS GitHub repository URL.
2. Clone the repository into a temporary workspace and identify its commit revision. The workspace is deleted after ingestion.
3. Parse supported source files with Tree-sitter and create AST-aware chunks.
4. Generate dense embeddings with Gemini and lexical sparse vectors.
5. Store vectors, source metadata, and repository manifest data in Qdrant.
6. Retrieve relevant chunks with hybrid dense/sparse search and pass bounded context to the agent.

Repository generations are staged before their manifest is published, so an incomplete re-index does not become the active generation.

**Retrieval details:** the current code retrieval path requests up to three code chunks. For project-level questions, CodeSage can prepend the repository map to the retrieved context. Dense semantic retrieval uses Gemini embeddings; sparse lexical vectors use stable hashed terms, with Qdrant applying IDF weighting.

### Agent workflow

```mermaid
flowchart TD
    Q[Question] --> R{Router}
    R -- kb --> W[Rewrite the question] --> S["Search Qdrant: 3 chunks,<br>plus the repository map for project questions"] --> G{"Model grades<br>the evidence"}
    G -- good --> A[Answer with file paths and lines]
    G -- weak --> F[Say that the evidence is missing]
    R -- web --> WS[Web search] --> GW{"Model grades<br>the results"}
    GW -- good --> WA[Answer with links]
    GW -- weak --> F
    R -- direct --> D[General programming answer]
```

There is no retry loop: a weak grade ends in the fallback answer. `app/agent/graph.py` is the source of this diagram. The image `assets/Agent flow - early design idea.png` shows ideas that are not built, such as self-correction and searching code and web together. `app/tools/code_exec.py` is an experiment and is not connected to the agent.

The workflow routes a question, retrieves evidence when appropriate, grades retrieved context, and generates a grounded response or an insufficient-evidence fallback. Web search is available for questions that require external information. A weak codebase retrieval result leads to the repository-specific insufficient-evidence fallback; it does not silently switch a repository question to web search.

## Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript | Public chat experience and repository workflow |
| UI data layer | Redux Toolkit, RTK Query | Client-side API state |
| Backend | FastAPI, Pydantic | Chat, ingestion, status, and metrics endpoints |
| Agent orchestration | LangGraph | Routing, retrieval, grading, and answer generation |
| Code understanding | Tree-sitter | AST-aware parsing and chunking |
| Dense embeddings | Gemini `gemini-embedding-001` | Semantic code and query vectors |
| Sparse retrieval | Hashed lexical vectors + Qdrant IDF | Exact-term/code-symbol matching |
| Vector database | Qdrant | Hybrid retrieval and repository metadata |
| LLM providers | Groq, OpenRouter, Gemini fallback | Agent routing and response generation |
| Web search | Tavily, DuckDuckGo | External evidence when needed |
| Job persistence | PostgreSQL (`DATABASE_URL`) / SQLite fallback | Durable hosted job records; local SQLite development |
| Testing | Pytest, Vitest, Testing Library | Backend and frontend validation |

## Project structure

```text
CodeSage/
├── app/
│   ├── agent/                 # LangGraph workflow and agent nodes
│   ├── api/                   # FastAPI routes and service-key validation
│   ├── ingestion/             # Clone, Tree-sitter, chunking, embeddings, Qdrant
│   ├── persistence/           # PostgreSQL/SQLite queue, leases, retries
│   ├── worker.py              # Standalone ingestion worker process
│   └── config.py
├── web/                       # Next.js App Router frontend and BFF
├── tests/                     # Backend tests
├── eval/                      # Retrieval, LangSmith, and latency evaluation
├── assets/                    # Architecture and workflow diagrams
├── Dockerfile                 # FastAPI backend image
├── docker-compose.yml         # Local Qdrant service
└── docker-compose.prod.yml    # PostgreSQL + Qdrant + API + worker
```

## Local development

### Prerequisites

- Python 3.13
- Node.js version supported by the installed Next.js release
- Docker Desktop / Docker Engine
- Gemini API key for embeddings
- At least one configured LLM provider key (Groq or OpenRouter)

### 1. Clone and configure

```bash
git clone https://github.com/muralikrishna1729/CodeSage.git
cd CodeSage
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp` if the alias is unavailable.

Add provider keys to `.env`. Generate an internal backend service key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set the result as `CODESAGE_API_KEY`. This is a server-to-server credential between the Next.js BFF and FastAPI; it is not a visitor login or account credential.

### 2. Start Qdrant

```bash
docker compose up -d
```

The local Compose file maps Qdrant's container port 6333 to host port 6335. The checked-in `.env.example` sets `QDRANT_PORT=6335`; keep `QDRANT_HOST=localhost`. If you omit `QDRANT_PORT`, the Python settings default is 6333, which does not match this Compose host mapping.

### 3. Install Python dependencies and start FastAPI

Use Python 3.13 for the pinned Tree-sitter dependency combination.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.api.routes:app --reload --port 8010
```

The backend requires the `CODESAGE_API_KEY` header on application API requests. The `/health` and `/health/ready` endpoints are intentionally public. The Next.js BFF adds the key server-side.

In a separate terminal, start the ingestion worker. The API only writes jobs to the queue; this process performs ingestion:

```powershell
python -m app.worker
```

There is also a scheduled worker without an extra server: `.github/workflows/ingestion-worker.yml` runs `python -m app.worker --once`. It is scheduled every 10 minutes and handles one job per run, so a new repository can wait for some time. It needs the GitHub Actions secrets `DATABASE_URL`, `QDRANT_URL`, `QDRANT_API_KEY` and `GEMINI_API_KEY`.

A repository that is already indexed at the same commit is skipped. After a change in chunking or embeddings, send `"force": true` to `POST /ingest/async` to index it again.

For local development, SQLite is used when `DATABASE_URL` is unset. The API and worker must use the same `JOB_DB_PATH` if you override the default.

### 4. Start the Next.js frontend

In another terminal:

```powershell
cd web
npm install
Copy-Item .env.example .env.local
```

Set these values in `web/.env.local`:

```dotenv
CODESAGE_API_BASE_URL=http://localhost:8010
CODESAGE_API_KEY=the_same_generated_backend_service_key
CODESAGE_BFF_ENABLED=true
CODESAGE_ENABLE_INGESTION=true
```

Then run:

```powershell
npm run dev
```

Open **http://localhost:3000**.

## API overview

| Endpoint | Purpose |
|---|---|
| `GET /health` | Public liveness check |
| `GET /health/ready` | Public readiness check for the job-store database and Qdrant |
| `POST /ingest` | Compatibility endpoint; enqueues ingestion |
| `POST /ingest/async` | Enqueue public GitHub repository ingestion (HTTP 202) |
| `GET /ingest/status/{job_id}` | Read ingestion progress |
| `POST /chat` | Ask a question about an indexed repository |
| `POST /chat/debug` | Chat with routing and evidence diagnostics |
| `GET /repos` | List indexed repositories |
| `GET /metrics` | Read pipeline latency percentiles |
| `POST /metrics/reset` | Reset latency samples |

Interactive API documentation is available at **http://localhost:8010/docs** during local development. All application endpoints other than the two health endpoints require the internal `X-API-Key` header.

## Public access and service protection

Visitors do not need to register or supply provider credentials. The service keeps its provider keys and backend service key on the server.

Current implementation safeguards include:

- HTTPS GitHub repository URL validation at API admission.
- Bounded repository URL, chat question, message, and history sizes.
- A PostgreSQL-backed queue for hosted multi-process ingestion, with SQLite retained for local development.
- Atomic job claims, per-repository concurrency protection, worker leases, heartbeats, bounded retries, and expired-lease recovery.
- A server-side BFF that does not forward backend error bodies or expose the service key.
- Separate feature gates for the BFF and ingestion.

The API process does not execute ingestion or load local embedding models at startup. It persists the full request in the job store and returns `202`. A separately deployed `python -m app.worker` process atomically claims jobs, renews leases, records progress, and retries expired or failed work within a bounded attempt budget. PostgreSQL serializes short claim transactions and prevents concurrent jobs for the same repository. SQLite is intended for single-machine local development only. Delivery is at-least-once, so ingestion must tolerate retries.

The public BFF routes and backend service are separate trust boundaries. Before enabling public traffic, configure and test edge-level rate limits for chat and ingestion independently. Keep Qdrant's REST and gRPC interfaces private. The current repository code does not itself implement a complete public-edge rate-limiting policy.

### Production launch checklist

- [x] Pin the Qdrant container version used by local and production Compose files (`qdrant/qdrant:v1.20.3`).
- [ ] Confirm the deployed FastAPI service requires the server-to-server `X-API-Key`; keep the key in server-only environment configuration.
- [ ] Confirm the deployed Next.js BFF points to the intended backend and that its feature gates match the intended public experience.
- [ ] Configure separate edge-level rate limits for public chat and ingestion routes, based on expected traffic and provider quotas.
- [ ] Verify forwarded client-IP behavior before configuring IP-based limits; do not trust arbitrary client-supplied forwarding headers.
- [ ] Keep Qdrant's REST and gRPC ports private; do not publish them to the public internet.
- [ ] Confirm the API and worker share the same durable PostgreSQL database and Qdrant collection/configuration in the hosted environment.
- [ ] Run a deployment smoke test: health/readiness, repository ingestion, ingestion status polling, chat, and expected 429 behavior under a controlled rate-limit test.

The checkboxes above are deployment verification tasks, not claims that each control has already been confirmed on the live hosting accounts. The repository does not prescribe a specific edge provider. Implement the rate-limit policies in the selected hosting platform or trusted reverse proxy, then record the actual policy and thresholds in the deployment runbook.

### Ingestion persistence and execution model

- `DATABASE_URL` selects PostgreSQL through psycopg; legacy `postgres://` URLs are normalized to `postgresql://`.
- If `DATABASE_URL` is unset, the SQLite store and `JOB_DB_PATH` behavior remain available for local development.
- Hosted GitHub clones are created under a per-ingestion temporary directory and removed after ingestion. Qdrant remains the durable store for indexed code chunks and repository manifests.
- The separate worker renews a lease while processing. If it exits unexpectedly, another worker can reclaim the job after the lease expires, subject to the configured retry limit. This is at-least-once execution, not exactly-once execution; a worker can be interrupted after making some Qdrant writes, so ingestion must tolerate retries.

## Deployment topology

CodeSage supports two deployment approaches. They are alternatives, not one combined stack.

### Hosted demo topology: Vercel + Render + managed services

| Component | Target | Deployment boundary |
|---|---|---|
| Next.js 16 frontend and BFF | Vercel | Server-side Route Handlers; never expose backend/provider secrets to browser code |
| FastAPI backend | Render Web Service | Public HTTPS endpoint; require the existing `X-API-Key` on application API requests |
| Ingestion worker | Render Background Worker or another worker host | Separate process running `python -m app.worker`; no public HTTP endpoint |
| Job database | Managed PostgreSQL | Shared by the API and worker through `DATABASE_URL` |
| Vector database | Qdrant Cloud | Managed cluster; connect from FastAPI using the cluster URL, API key, and TLS |

This is a demo-first topology, not private Vercel-to-Render networking. The Vercel BFF reaches the Render service over public HTTPS, protected by the backend service key. The API and worker must use the same PostgreSQL database and Qdrant configuration. Verify the selected Render worker plan and pricing rather than assuming a background worker is included for free.

The URLs above identify the project's configured deployment endpoints; this README does not assert that every feature gate, worker, database, or provider integration has been live-tested at the time you read it. Confirm service state and environment settings in the hosting dashboards before enabling ingestion.

### Hosted deployment considerations

- Vercel Hobby is limited to personal, non-commercial use. Confirm that this fits the intended use before choosing it.
- Render Free web services can sleep after inactivity and have ephemeral filesystems. Do not rely on local files for durable job records or indexed data.
- Use managed PostgreSQL for hosted job records. SQLite is the local-development fallback and is not suitable for a multi-instance hosted API/worker deployment.
- Remote source clones use disposable temporary workspaces and are removed after ingestion; indexed chunks and repository manifests remain in Qdrant. No clone object-storage bucket is required for the current ingestion flow.
- Qdrant Cloud plan limits, availability, and inactivity policies can change. Check the current provider terms and capacity before using it for anything beyond a small demo.
- Keep Qdrant's REST and gRPC ports private and use TLS plus the Qdrant API key for hosted connections.

### Self-hosted Docker Compose topology

The root `docker-compose.prod.yml` is a separate self-hosted deployment option. It runs PostgreSQL, Qdrant, FastAPI, and the separate worker on one Docker Compose network. The backend and worker connect to the internal Qdrant service name `qdrant` on port 6333. Set `POSTGRES_PASSWORD` and `CODESAGE_API_KEY` before starting it. Do not expose Qdrant ports publicly.

The root Dockerfile is shared by the FastAPI backend and ingestion worker; override the command with `python -m app.worker` for the worker.

Do not deploy the Next.js app as a static-only site: its Route Handlers are required for the server-side API proxy.

## Evaluation and validation

The repository includes evaluation tooling; the presence of scripts or a dataset does not, by itself, establish a current retrieval-accuracy score.

- `eval/dataset.jsonl` contains a small, hand-authored retrieval evaluation dataset.
- `eval/retrieval_metrics.py` calculates retrieval metrics including Recall@K, Precision@K, and Mean Reciprocal Rank (MRR), using expected file/symbol relevance.
- `eval/retrieval_benchmark.py` runs the retrieval benchmark against a configured Qdrant collection.
- `eval/langsmith_eval.py` supports LangSmith-based evaluation of end-to-end answers and routing.
- `eval/latency_benchmark.py` measures pipeline latency.

Run evaluation against the intended indexed repository and matching embedding/Qdrant configuration. Record provider errors, collection identity, dataset version, and run date alongside results. Do not compare scores from different collections or embedding configurations as if they were the same experiment.

### Validation commands

Backend:

```bash
python -m pytest
docker build -t codesage-backend .
```

Frontend (from `web/`):

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

Run these checks against the deployment branch before merging or enabling public ingestion.

---

## Current project focus

Make the core loop dependable: **paste a public GitHub URL → index the repository → ask useful questions → receive evidence-backed answers.**

Features that do not improve that loop are deliberately deferred.
