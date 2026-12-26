"""Storage service layer (local disk in Phase 1 → AWS S3 in Phase 5)."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from uuid import uuid4

from app.schemas import DocumentMetadata

METADATA_FILE = "metadata.json"


def _sanitize_filename(filename: str) -> str:
    """Keep only safe filename characters to prevent path traversal attacks."""
    base_name = Path(filename).name
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", base_name)
    return safe or "document.pdf"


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
        file_path = self.upload_dir / stored_name
        file_path.write_bytes(content)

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
        if not item:
            return None
        return DocumentMetadata.model_validate(item)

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