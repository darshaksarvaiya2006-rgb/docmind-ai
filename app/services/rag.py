"""RAG orchestrator combining PDF parsing, vector search, and LLM generation."""

from dataclasses import dataclass
from pathlib import Path

from app.services.llm_client import LLMClient
from app.services.pdf_parser import extract_and_chunk_pdf
from app.services.vector_store import SearchResult, VectorStore


@dataclass(frozen=True)
class RAGAnswer:
    doc_id: str
    question: str
    answer: str
    citations: list[SearchResult]
    model: str
    latency_ms: int
    total_tokens: int | None


class RAGService:
    """High-level interface for indexing PDFs and answering questions about them."""

    def __init__(
        self,
        vector_store: VectorStore,
        llm_client: LLMClient,
    ) -> None:
        self.vector_store = vector_store
        self.llm_client = llm_client

    def index_document(self, doc_id: str, pdf_path: Path) -> int:
        """Offline pipeline: extract text, chunk it, embed it, and store vectors."""
        chunks = extract_and_chunk_pdf(pdf_path=pdf_path, doc_id=doc_id)
        if not chunks:
            raise ValueError(
                "No selectable text found in this PDF (it may be scanned images)."
            )
        return self.vector_store.save_document_index(doc_id=doc_id, chunks=chunks)

    def ask(self, doc_id: str, question: str, top_k: int = 4) -> RAGAnswer:
        """Online pipeline: retrieve top chunks and ask the LLM for a grounded answer."""
        cleaned_question = question.strip()
        if not cleaned_question:
            raise ValueError("Question cannot be empty.")

        hits = self.vector_store.search(
            doc_id=doc_id,
            query=cleaned_question,
            top_k=top_k,
        )
        llm_result = self.llm_client.answer_question(
            question=cleaned_question,
            chunks=hits,
        )

        return RAGAnswer(
            doc_id=doc_id,
            question=cleaned_question,
            answer=llm_result.answer,
            citations=hits,
            model=llm_result.model,
            latency_ms=llm_result.latency_ms,
            total_tokens=llm_result.total_tokens,
        )