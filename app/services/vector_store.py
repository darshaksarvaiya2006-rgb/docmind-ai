"""Lightweight embedding & cosine-similarity vector store (Jina AI + NumPy)."""

from dataclasses import asdict, dataclass
import json
from pathlib import Path

import httpx
import numpy as np

from app.services.pdf_parser import TextChunk

EMBEDDING_DIM = 768


@dataclass(frozen=True)
class SearchResult:
    chunk_id: str
    doc_id: str
    page_number: int
    text: str
    score: float


class VectorStore:
    """Embeds chunks with Jina AI REST API and searches them with cosine similarity."""

    def __init__(
        self,
        index_dir: Path,
        api_key: str,
        embedding_model: str = "jina-embeddings-v3",
        base_url: str = "https://api.jina.ai/v1/embeddings",
    ) -> None:
        self.index_dir = index_dir
        self.embedding_model = embedding_model
        self.base_url = base_url
        self._api_key = api_key
        self.index_dir.mkdir(parents=True, exist_ok=True)

    def _paths(self, doc_id: str) -> tuple[Path, Path]:
        return (
            self.index_dir / f"{doc_id}.npz",
            self.index_dir / f"{doc_id}_chunks.json",
        )

    def embed_texts(
        self,
        texts: list[str],
        task: str = "retrieval.passage",
        batch_size: int = 16,
    ) -> np.ndarray:
        """Convert a list of texts into a float32 NumPy matrix of embeddings."""
        if not self._api_key:
            raise ValueError("EMBEDDING_API_KEY is missing in your .env file.")

        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        all_vectors: list[list[float]] = []

        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            payload = {
                "model": self.embedding_model,
                "task": task,
                "dimensions": EMBEDDING_DIM,
                "input": batch,
            }
            response = httpx.post(
                self.base_url,
                headers=headers,
                json=payload,
                timeout=60.0,
            )
            if response.status_code >= 400:
                raise ValueError(
                    f"Embedding API error ({response.status_code}): {response.text}"
                )

            # Sort by index to guarantee embeddings match input chunk order.
            items = sorted(response.json()["data"], key=lambda item: item["index"])
            all_vectors.extend([item["embedding"] for item in items])

        return np.array(all_vectors, dtype=np.float32)

    def save_document_index(self, doc_id: str, chunks: list[TextChunk]) -> int:
        """Embed all chunks of a document and save vectors + metadata to disk."""
        if not chunks:
            raise ValueError("No text chunks to index.")

        vectors = self.embed_texts(
            [c.text for c in chunks],
            task="retrieval.passage",
        )
        vec_path, meta_path = self._paths(doc_id)

        np.savez_compressed(vec_path, vectors=vectors)
        meta_path.write_text(
            json.dumps([asdict(c) for c in chunks], indent=2),
            encoding="utf-8",
        )
        return len(chunks)

    def has_index(self, doc_id: str) -> bool:
        vec_path, meta_path = self._paths(doc_id)
        return vec_path.exists() and meta_path.exists()

    def delete_index(self, doc_id: str) -> None:
        vec_path, meta_path = self._paths(doc_id)
        for path in (vec_path, meta_path):
            if path.exists():
                path.unlink()

    def search(self, doc_id: str, query: str, top_k: int = 4) -> list[SearchResult]:
        """Return the top_k most semantically similar chunks for a question."""
        vec_path, meta_path = self._paths(doc_id)
        if not vec_path.exists() or not meta_path.exists():
            raise FileNotFoundError(f"Document '{doc_id}' has not been indexed yet.")

        doc_vectors = np.load(vec_path)["vectors"]
        chunks = json.loads(meta_path.read_text(encoding="utf-8"))

        query_vec = self.embed_texts([query], task="retrieval.query")[0]

        # Normalize to unit length so dot product == cosine similarity.
        query_norm = query_vec / (np.linalg.norm(query_vec) + 1e-10)
        doc_norms = doc_vectors / (
            np.linalg.norm(doc_vectors, axis=1, keepdims=True) + 1e-10
        )
        scores = doc_norms @ query_norm

        top_indices = np.argsort(scores)[::-1][:top_k]
        return [
            SearchResult(
                chunk_id=chunks[idx]["chunk_id"],
                doc_id=chunks[idx]["doc_id"],
                page_number=chunks[idx]["page_number"],
                text=chunks[idx]["text"],
                score=round(float(scores[idx]), 4),
            )
            for idx in top_indices
        ]
