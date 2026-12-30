# DocMind AI — Cloud-Deployed RAG Document Q&A

A full-stack **Applied AI + Cloud/DevOps** application where users upload PDFs, store them privately in **AWS S3**, index their pages into **semantic embeddings**, and ask questions answered strictly from the source document with **clickable page citations**, **latency tracking**, and **automated CI/CD deployment to AWS EC2**.

## Architecture

```mermaid
flowchart LR
    U["User Browser (React UI)"] -->|"HTTP :80"| N["Nginx Reverse Proxy (Docker)"]
    N -->|"/api/* & /health"| A["FastAPI Backend (Docker, non-root)"]
    A -->|"PDF Storage (IAM Role)"| S["AWS S3 (Private Bucket)"]
    A -->|"Chunk & Embed"| J["Jina AI (jina-embeddings-v3)"]
    A -->|"Cosine Search"| V["NumPy Vector Index (.npz)"]
    A -->|"Grounded Prompt"| G["Groq LLM (openai/gpt-oss-120b)"]
    GH["GitHub Actions CI/CD"] -->|"pytest → SSH Deploy"| N
```

## Key Features

### AI / ML Engineering
- **Two-Stage RAG Pipeline:** Separates offline indexing (`pypdf` → overlapping chunks → embeddings) from online querying (semantic search → grounded prompt → answer).
- **Lightweight Vector Search:** Built cosine-similarity retrieval in pure **NumPy** using 768-dim Matryoshka embeddings (`jina-embeddings-v3`, asymmetric `retrieval.passage` / `retrieval.query` tasks) to run smoothly inside 1 GB RAM Free Tier servers.
- **Anti-Hallucination & Citations:** Low-temperature grounded system prompt cites exact pages (`[Page N]`) and refuses unanswerable questions; returns matched snippets, relevance scores, `latency_ms`, and `total_tokens`.
- **Provider-Agnostic LLM Client:** Calls any OpenAI-compatible `/chat/completions` API via `httpx` (Groq, OpenRouter, Ollama, OpenAI) — swap providers with `.env` only.
- **Evaluation Script (`eval.py`):** Measures answer accuracy, hallucination refusal, average latency, and token usage.

### Cloud & DevOps Engineering
- **Security First:** PDF magic-byte validation (`%PDF-`), filename sanitization against path traversal, `.gitignore`/`.dockerignore` secret hygiene, non-root Docker user, and **EC2 IAM Role** least-privilege access to a private S3 bucket (zero static AWS keys).
- **Containerization:** Multi-stage `frontend/Dockerfile` (Node builds React → slim `nginx:alpine` serves static bundle and reverse-proxies `/api/` & `/health`), plus `docker-compose.yml` with named volume persistence and `/health` readiness checks.
- **Automated CI/CD (`.github/workflows/ci-cd.yml`):** Every push to `main` runs `pytest -v`, blocks broken builds, SSHs into AWS EC2 via GitHub Secrets, rebuilds containers, and prunes dangling images.

## Tech Stack
- **Backend:** Python 3.11, FastAPI, Pydantic, `pypdf`, NumPy, `httpx`, `boto3`, `pytest`
- **AI / RAG:** Jina AI Embeddings (`jina-embeddings-v3`), Groq (`openai/gpt-oss-120b`)
- **Frontend:** React 19, Vite (Warm Editorial floating workspace UI)
- **Cloud & DevOps:** Docker, Docker Compose, Nginx, AWS S3, AWS EC2, AWS IAM Roles, GitHub Actions

## Completed Roadmap
- [x] **Phase 1:** FastAPI backend skeleton, PDF upload validation, storage interface, and `pytest` tests
- [x] **Phase 2:** PDF chunking, Jina AI embeddings, NumPy cosine search, and Groq grounded RAG chat
- [x] **Phase 3:** React upload/chat UI (clickable citations, drag-and-drop, `/health` status) + `eval.py`
- [x] **Phase 4:** Multi-stage Dockerfiles, Nginx reverse proxy, and `docker-compose.yml`
- [x] **Phase 5:** Private **AWS S3** storage (`S3StorageService` with `boto3` + IAM Role fallback to local disk)
- [x] **Phase 6:** Deployed live on **AWS EC2** + **GitHub Actions CI/CD** auto-deploy pipeline

## Project Structure
```text
docmind-ai/
├── .github/workflows/
│   └── ci-cd.yml            # CI (pytest) + CD (SSH deploy to EC2)
├── app/
│   ├── main.py              # FastAPI entry point, CORS, /health
│   ├── config.py            # Environment-based configuration
│   ├── schemas.py           # Pydantic request/response contracts
│   ├── routers/
│   │   ├── documents.py     # Upload, list, get, delete PDF endpoints
│   │   └── chat.py          # Index & RAG Q&A endpoints
│   └── services/
│       ├── storage.py       # LocalStorageService & S3StorageService
│       ├── pdf_parser.py    # Page-by-page PDF text chunking
│       ├── vector_store.py  # Jina AI embeddings + NumPy cosine search
│       ├── llm_client.py    # OpenAI-compatible HTTP LLM client (Groq)
│       └── rag.py           # Offline indexing & online query orchestrator
├── frontend/                # React + Vite UI, Nginx config, multi-stage Dockerfile
├── tests/
│   └── test_api.py          # Automated FastAPI endpoint tests
├── eval.py                  # RAG accuracy, hallucination & latency evaluator
├── Dockerfile               # Slim non-root Python backend image
├── docker-compose.yml       # Full-stack orchestration with volume & healthcheck
├── .env.example             # Safe environment variable template
└── requirements.txt
```

## Quick Start (Local)

### Option A — Docker Compose (Recommended)
```bash
cp .env.example .env
# Fill in LLM_API_KEY (Groq) and EMBEDDING_API_KEY (Jina AI) in .env
docker compose up --build
```
Open **`http://localhost:8080`** (app) and **`http://localhost:8080/health`** (API health).

### Option B — Run Locally Without Docker
```bash
# Backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload

# Frontend (in a second terminal)
cd frontend
npm install
npm run dev
```

## Testing & Evaluation
```bash
# Automated API tests
pytest -v

# RAG accuracy, grounding & latency evaluation
python eval.py <DOC_ID>
```

## Environment Variables
| Variable | Purpose |
| :--- | :--- |
| `LLM_API_KEY` | Groq (or OpenAI-compatible) API key |
| `LLM_BASE_URL` | Defaults to `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | Defaults to `openai/gpt-oss-120b` |
| `EMBEDDING_API_KEY` | Jina AI API key |
| `EMBEDDING_MODEL` | Defaults to `jina-embeddings-v3` |
| `AWS_REGION` | Region of your private S3 bucket |
| `S3_BUCKET_NAME` | Leave blank for local disk; set to enable private S3 storage |
