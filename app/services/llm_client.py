"""OpenAI-compatible LLM client (works with Groq, OpenRouter, Ollama, OpenAI)."""

from dataclasses import dataclass
import time

import httpx

from app.services.vector_store import SearchResult

SYSTEM_INSTRUCTION = (
    "You are DocMind AI, a strict document question-answering assistant. "
    "Answer the user's question ONLY using the provided context snippets. "
    "Cite page numbers like [Page 2] when referencing facts. "
    "If the answer is not present in the context, reply: "
    "'I could not find this answer in the uploaded document.'"
)


@dataclass(frozen=True)
class LLMResult:
    answer: str
    model: str
    latency_ms: int
    total_tokens: int | None


class LLMClient:
    """Calls any OpenAI-compatible /chat/completions endpoint using httpx."""

    def __init__(
        self,
        api_key: str,
        model: str = "openai/gpt-oss-120b",
        base_url: str = "https://api.groq.com/openai/v1",
    ) -> None:
        self._api_key = api_key
        self.model = model
        self.base_url = base_url.rstrip("/")

    def _build_prompt(self, question: str, chunks: list[SearchResult]) -> str:
        context_blocks = [
            f"[Page {chunk.page_number} | relevance={chunk.score}]\n{chunk.text}"
            for chunk in chunks
        ]
        context_text = "\n\n---\n\n".join(context_blocks)
        return (
            f"Context from the document:\n{context_text}\n\n"
            f"Question: {question}\n\n"
            "Answer clearly using only the context above:"
        )

    def answer_question(self, question: str, chunks: list[SearchResult]) -> LLMResult:
        if not self._api_key:
            raise ValueError("LLM_API_KEY is missing in your .env file.")

        prompt = self._build_prompt(question, chunks)
        payload = {
            "model": self.model,
            "temperature": 0.2,
            "messages": [
                {"role": "system", "content": SYSTEM_INSTRUCTION},
                {"role": "user", "content": prompt},
            ],
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        start = time.perf_counter()
        response = httpx.post(
            f"{self.base_url}/chat/completions",
            headers=headers,
            json=payload,
            timeout=60.0,
        )
        latency_ms = int((time.perf_counter() - start) * 1000)

        if response.status_code >= 400:
            raise ValueError(f"LLM API error ({response.status_code}): {response.text}")

        data = response.json()
        answer = data["choices"][0]["message"]["content"].strip()
        usage = data.get("usage") or {}

        return LLMResult(
            answer=answer,
            model=self.model,
            latency_ms=latency_ms,
            total_tokens=usage.get("total_tokens"),
        )
