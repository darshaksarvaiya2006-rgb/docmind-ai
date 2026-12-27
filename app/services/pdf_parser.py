"""Extracts text from PDFs page-by-page and splits it into overlapping chunks."""

from dataclasses import dataclass
from pathlib import Path
import re

from pypdf import PdfReader


@dataclass(frozen=True)
class TextChunk:
    chunk_id: str
    doc_id: str
    page_number: int
    text: str


def _clean_text(text: str) -> str:
    """Collapse messy PDF whitespace/newlines into clean single spaces."""
    return re.sub(r"\s+", " ", text).strip()


def extract_and_chunk_pdf(
    pdf_path: Path,
    doc_id: str,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
) -> list[TextChunk]:
    """Read a PDF page by page and return overlapping TextChunk objects."""
    if chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be smaller than chunk_size.")

    reader = PdfReader(str(pdf_path))
    chunks: list[TextChunk] = []
    chunk_index = 0

    for page_idx, page in enumerate(reader.pages, start=1):
        raw_text = page.extract_text() or ""
        cleaned = _clean_text(raw_text)
        if not cleaned:
            # Skips blank pages (or scanned image-only pages without OCR).
            continue

        start = 0
        while start < len(cleaned):
            end = start + chunk_size
            piece = cleaned[start:end].strip()
            if piece:
                chunks.append(
                    TextChunk(
                        chunk_id=f"{doc_id}_c{chunk_index}",
                        doc_id=doc_id,
                        page_number=page_idx,
                        text=piece,
                    )
                )
                chunk_index += 1

            if end >= len(cleaned):
                break
            start = end - chunk_overlap

    return chunks