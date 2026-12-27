"""FastAPI entry point for DocMind AI."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import chat, documents
from app.schemas import HealthResponse

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Cloud-deployed RAG Document Q&A backend. "
        "Phase 1 provides PDF upload, validation, metadata storage, and health checks."
    ),
)

# Allows your future React frontend (Phase 3) to call this API locally.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check() -> HealthResponse:
    """Liveness check used by Docker, load balancers, and monitoring."""
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
    )


app.include_router(documents.router)
app.include_router(chat.router)