"""Pydantic schemas defining the API's request and response contracts."""

from datetime import datetime
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = Field(examples=["ok"])
    app: str
    version: str
    environment: str


class DocumentMetadata(BaseModel):
    doc_id: str = Field(description="Unique server-generated document ID")
    filename: str = Field(description="Original filename uploaded by the user")
    stored_name: str = Field(description="Safe internal filename or S3 object key")
    size_bytes: int = Field(ge=0)
    content_type: str
    uploaded_at: datetime


class DocumentListResponse(BaseModel):
    count: int
    documents: list[DocumentMetadata]


class DeleteDocumentResponse(BaseModel):
    deleted: bool
    doc_id: str


class IndexDocumentResponse(BaseModel):
    doc_id: str
    chunk_count: int
    status: str = Field(examples=["indexed"])


class CitationItem(BaseModel):
    chunk_id: str
    page_number: int
    score: float
    snippet: str


class AskRequest(BaseModel):
    doc_id: str
    question: str = Field(min_length=1, max_length=1000)
    top_k: int = Field(default=4, ge=1, le=8)


class AskResponse(BaseModel):
    doc_id: str
    question: str
    answer: str
    citations: list[CitationItem]
    model: str
    latency_ms: int
    total_tokens: int | None