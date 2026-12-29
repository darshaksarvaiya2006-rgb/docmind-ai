"""Endpoints to index an uploaded PDF and ask grounded RAG questions."""

from pathlib import Path
import tempfile

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import settings
from app.routers.documents import get_storage
from app.schemas import AskRequest, AskResponse, CitationItem, IndexDocumentResponse
from app.services.llm_client import LLMClient
from app.services.rag import RAGService
from app.services.storage import StorageService
from app.services.vector_store import VectorStore

router = APIRouter(prefix="/api/v1/chat", tags=["chat"])


def get_rag_service() -> RAGService:
    """Dependency provider — makes mocking LLM/embeddings easy in automated tests."""
    vector_store = VectorStore(
        index_dir=settings.index_dir,
        api_key=settings.embedding_api_key,
        embedding_model=settings.embedding_model,
        base_url=settings.embedding_base_url,
    )
    llm_client = LLMClient(
        api_key=settings.llm_api_key,
        model=settings.llm_model,
        base_url=settings.llm_base_url,
    )
    return RAGService(vector_store=vector_store, llm_client=llm_client)


@router.post(
    "/index/{doc_id}",
    response_model=IndexDocumentResponse,
    summary="Extract, chunk, and embed an uploaded PDF",
)
def index_document(
    doc_id: str,
    storage: StorageService = Depends(get_storage),
    rag: RAGService = Depends(get_rag_service),
) -> IndexDocumentResponse:
    doc = storage.get_document(doc_id)
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{doc_id}' not found.",
        )

    pdf_bytes = storage.get_pdf_bytes(doc_id)
    if pdf_bytes is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"PDF file for '{doc_id}' is missing from storage.",
        )

    try:
        with tempfile.NamedTemporaryFile(suffix=".pdf") as tmp:
            tmp.write(pdf_bytes)
            tmp.flush()
            chunk_count = rag.index_document(doc_id=doc_id, pdf_path=Path(tmp.name))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return IndexDocumentResponse(
        doc_id=doc_id,
        chunk_count=chunk_count,
        status="indexed",
    )


@router.post(
    "/ask",
    response_model=AskResponse,
    summary="Ask a question about an indexed PDF",
)
def ask_document(
    payload: AskRequest,
    rag: RAGService = Depends(get_rag_service),
) -> AskResponse:
    try:
        result = rag.ask(
            doc_id=payload.doc_id,
            question=payload.question,
            top_k=payload.top_k,
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Document is not indexed yet. Call POST /api/v1/chat/index/{doc_id} first.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    citations = [
        CitationItem(
            chunk_id=c.chunk_id,
            page_number=c.page_number,
            score=c.score,
            snippet=c.text[:220] + ("..." if len(c.text) > 220 else ""),
        )
        for c in result.citations
    ]

    return AskResponse(
        doc_id=result.doc_id,
        question=result.question,
        answer=result.answer,
        citations=citations,
        model=result.model,
        latency_ms=result.latency_ms,
        total_tokens=result.total_tokens,
    )