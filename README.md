# DocMind AI

A cloud-deployed **RAG (Retrieval-Augmented Generation)** Document Q&A app built step by step to learn both **Applied AI / ML** and **Cloud / DevOps** engineering.

## Roadmap
- [x] **Phase 1:** Clean Python + FastAPI backend skeleton, PDF upload validation, local storage layer, and pytest tests
- [x] **Phase 2:** PDF text extraction, chunking, embeddings, Vector DB (Chroma/FAISS), and RAG Q&A with page citations
- [ ] **Phase 3:** Minimal React frontend + RAG evaluation script (`eval.py`) & structured logging
- [ ] **Phase 4:** Docker & Docker Compose (multi-stage build, volumes, `.env`)
- [ ] **Phase 5:** Swap local storage for private **AWS S3** (`boto3` + IAM Role)
- [ ] **Phase 6:** Deploy to **AWS EC2** + **Nginx** reverse proxy + **GitHub Actions CI/CD**
- [ ] **Phase 7:** Monitoring, cost notes, and optional **Terraform** IaC

## Project Structure
```text
docmind-ai/
├── app/
│   ├── main.py              # FastAPI app entry point & /health check
│   ├── config.py            # Environment-based configuration
│   ├── schemas.py           # Pydantic request/response models
│   ├── routers/
│   │   └── documents.py     # /api/v1/documents endpoints
│   └── services/
│       └── storage.py       # Storage layer (local now → AWS S3 in Phase 5)
├── tests/
│   └── test_api.py          # Automated API tests (pytest)
├── data/                    # Uploaded PDFs (gitignored)
├── .env.example             # Safe env var template
├── .gitignore
└── requirements.txt
```

## Quick Start (Local)
```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```
Open Swagger API docs at: `http://127.0.0.1:8000/docs`

## Run Tests
```bash
pytest -v
```