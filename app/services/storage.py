"""Storage service layer (local disk in dev → private AWS S3 in production)."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from typing import Protocol
from uuid import uuid4

from app.schemas import DocumentMetadata

METADATA_FILE = "metadata.json"
S3_PREFIX = "uploads"


def _sanitize_filename(filename: str) -> str:
    """Keep only safe filename characters to prevent path traversal attacks."""
    base_name = Path(filename).name
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", base_name)
    return safe or "document.pdf"


class StorageService(Protocol):
    """Shared contract implemented by both LocalStorageService and S3StorageService."""

    def save_pdf(
        self,
        original_filename: str,
        content: bytes,
        content_type: str = "application/pdf",
    ) -> DocumentMetadata: ...

    def list_documents(self) -> list[DocumentMetadata]: ...

    def get_document(self, doc_id: str) -> DocumentMetadata | None: ...

    def get_pdf_bytes(self, doc_id: str) -> bytes | None: ...

    def delete_document(self, doc_id: str) -> bool: ...


class LocalStorageService:
    """Stores uploaded PDFs and a lightweight metadata index on local disk."""

    def __init__(self, upload_dir: Path) -> None:
        self.upload_dir = upload_dir
        self.metadata_path = self.upload_dir / METADATA_FILE
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        if not self.metadata_path.exists():
            self.metadata_path.write_text("{}", encoding="utf-8")

    def _read_index(self) -> dict[str, dict]:
        if not self.metadata_path.exists():
            return {}
        return json.loads(self.metadata_path.read_text(encoding="utf-8"))

    def _write_index(self, index: dict[str, dict]) -> None:
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.metadata_path.write_text(json.dumps(index, indent=2), encoding="utf-8")

    def save_pdf(
        self,
        original_filename: str,
        content: bytes,
        content_type: str = "application/pdf",
    ) -> DocumentMetadata:
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        doc_id = uuid4().hex[:12]
        safe_name = _sanitize_filename(original_filename)
        stored_name = f"{doc_id}_{safe_name}"
        (self.upload_dir / stored_name).write_bytes(content)

        meta = DocumentMetadata(
            doc_id=doc_id,
            filename=Path(original_filename).name,
            stored_name=stored_name,
            size_bytes=len(content),
            content_type=content_type,
            uploaded_at=datetime.now(timezone.utc),
        )

        index = self._read_index()
        index[doc_id] = meta.model_dump(mode="json")
        self._write_index(index)
        return meta

    def list_documents(self) -> list[DocumentMetadata]:
        index = self._read_index()
        docs = [DocumentMetadata.model_validate(item) for item in index.values()]
        docs.sort(key=lambda d: d.uploaded_at, reverse=True)
        return docs

    def get_document(self, doc_id: str) -> DocumentMetadata | None:
        item = self._read_index().get(doc_id)
        return DocumentMetadata.model_validate(item) if item else None

    def get_pdf_bytes(self, doc_id: str) -> bytes | None:
        doc = self.get_document(doc_id)
        if not doc:
            return None
        file_path = self.upload_dir / doc.stored_name
        return file_path.read_bytes() if file_path.exists() else None

    def delete_document(self, doc_id: str) -> bool:
        index = self._read_index()
        item = index.pop(doc_id, None)
        if not item:
            return False

        file_path = self.upload_dir / item["stored_name"]
        if file_path.exists():
            file_path.unlink()

        self._write_index(index)
        return True


class S3StorageService:
    """Stores uploaded PDFs privately in AWS S3 using boto3 + IAM Role."""

    def __init__(self, bucket_name: str, region: str = "ap-south-1") -> None:
        import boto3

        self.bucket_name = bucket_name
        self.metadata_key = f"{S3_PREFIX}/{METADATA_FILE}"
        # Uses default AWS credential chain (EC2 IAM Role in production — no keys!).
        self.client = boto3.client("s3", region_name=region)

    def _read_index(self) -> dict[str, dict]:
        from botocore.exceptions import ClientError

        try:
            obj = self.client.get_object(Bucket=self.bucket_name, Key=self.metadata_key)
            return json.loads(obj["Body"].read().decode("utf-8"))
        except ClientError as exc:
            if exc.response["Error"]["Code"] in ("NoSuchKey", "404"):
                return {}
            raise

    def _write_index(self, index: dict[str, dict]) -> None:
        self.client.put_object(
            Bucket=self.bucket_name,
            Key=self.metadata_key,
            Body=json.dumps(index, indent=2).encode("utf-8"),
            ContentType="application/json",
        )

    def save_pdf(
        self,
        original_filename: str,
        content: bytes,
        content_type: str = "application/pdf",
    ) -> DocumentMetadata:
        doc_id = uuid4().hex[:12]
        safe_name = _sanitize_filename(original_filename)
        stored_name = f"{S3_PREFIX}/{doc_id}_{safe_name}"

        self.client.put_object(
            Bucket=self.bucket_name,
            Key=stored_name,
            Body=content,
            ContentType=content_type,
        )

        meta = DocumentMetadata(
            doc_id=doc_id,
            filename=Path(original_filename).name,
            stored_name=stored_name,
            size_bytes=len(content),
            content_type=content_type,
            uploaded_at=datetime.now(timezone.utc),
        )

        index = self._read_index()
        index[doc_id] = meta.model_dump(mode="json")
        self._write_index(index)
        return meta

    def list_documents(self) -> list[DocumentMetadata]:
        index = self._read_index()
        docs = [DocumentMetadata.model_validate(item) for item in index.values()]
        docs.sort(key=lambda d: d.uploaded_at, reverse=True)
        return docs

    def get_document(self, doc_id: str) -> DocumentMetadata | None:
        item = self._read_index().get(doc_id)
        return DocumentMetadata.model_validate(item) if item else None

    def get_pdf_bytes(self, doc_id: str) -> bytes | None:
        from botocore.exceptions import ClientError

        doc = self.get_document(doc_id)
        if not doc:
            return None
        try:
            obj = self.client.get_object(Bucket=self.bucket_name, Key=doc.stored_name)
            return obj["Body"].read()
        except ClientError as exc:
            if exc.response["Error"]["Code"] in ("NoSuchKey", "404"):
                return None
            raise

    def delete_document(self, doc_id: str) -> bool:
        index = self._read_index()
        item = index.pop(doc_id, None)
        if not item:
            return False

        self.client.delete_object(Bucket=self.bucket_name, Key=item["stored_name"])
        self._write_index(index)
        return True