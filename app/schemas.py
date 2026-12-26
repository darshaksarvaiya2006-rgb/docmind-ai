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