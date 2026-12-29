"""Document upload, listing, lookup, and deletion endpoints."""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.config import settings
from app.schemas import DeleteDocumentResponse, DocumentListResponse, DocumentMetadata
from app.services.storage import LocalStorageService, S3StorageService, StorageService

router = APIRouter(prefix="/api/v1/documents", tags=["documents"])

# Every real PDF file starts with these 5 bytes ("%PDF-").
PDF_MAGIC_BYTES = b"%PDF-"


def get_storage() -> StorageService:
    """Use private AWS S3 when S3_BUCKET_NAME is set, else local disk."""
    if settings.s3_bucket_name:
        return S3StorageService(
            bucket_name=settings.s3_bucket_name,
            region=settings.aws_region,
        )
    return LocalStorageService(settings.upload_dir)


@router.post(
    "/upload",
    response_model=DocumentMetadata,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a PDF document",
)
async def upload_document(
    file: UploadFile = File(...),
    storage: StorageService = Depends(get_storage),
) -> DocumentMetadata:
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF files (.pdf) are supported.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds the {settings.max_upload_size_mb} MB limit.",
        )

    if not content.startswith(PDF_MAGIC_BYTES):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content is not a valid PDF.",
        )

    return storage.save_pdf(
        original_filename=filename,
        content=content,
        content_type=file.content_type or "application/pdf",
    )


@router.get(
    "",
    response_model=DocumentListResponse,
    summary="List uploaded documents",
)
def list_documents(
    storage: StorageService = Depends(get_storage),
) -> DocumentListResponse:
    docs = storage.list_documents()
    return DocumentListResponse(count=len(docs), documents=docs)


@router.get(
    "/{doc_id}",
    response_model=DocumentMetadata,
    summary="Get metadata for one document",
)
def get_document(
    doc_id: str,
    storage: StorageService = Depends(get_storage),
) -> DocumentMetadata:
    doc = storage.get_document(doc_id)
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{doc_id}' not found.",
        )
    return doc


@router.delete(
    "/{doc_id}",
    response_model=DeleteDocumentResponse,
    summary="Delete a document",
)
def delete_document(
    doc_id: str,
    storage: StorageService = Depends(get_storage),
) -> DeleteDocumentResponse:
    deleted = storage.delete_document(doc_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{doc_id}' not found.",
        )
    return DeleteDocumentResponse(deleted=True, doc_id=doc_id)