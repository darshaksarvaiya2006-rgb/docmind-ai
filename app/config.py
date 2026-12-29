"""Environment-based configuration for DocMind AI."""

from dataclasses import dataclass
from pathlib import Path
import os

from dotenv import load_dotenv

# Loads variables from local .env file (does NOT overwrite real OS/Docker env vars).
load_dotenv()


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "DocMind AI")
    app_env: str = os.getenv("APP_ENV", "development")
    app_version: str = os.getenv("APP_VERSION", "0.2.0")
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", "data/uploads"))
    index_dir: Path = Path(os.getenv("INDEX_DIR", "data/index"))
    max_upload_size_mb: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "10"))

    # Chat LLM (Groq by default; works with any OpenAI-compatible provider)
    llm_api_key: str = os.getenv("LLM_API_KEY", "")
    llm_base_url: str = os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1")
    llm_model: str = os.getenv("LLM_MODEL", "openai/gpt-oss-120b")

    # Embeddings (Jina AI — 10M free tokens, zero Google dependency)
    embedding_api_key: str = os.getenv("EMBEDDING_API_KEY", "")
    embedding_base_url: str = os.getenv(
        "EMBEDDING_BASE_URL", "https://api.jina.ai/v1/embeddings"
    )
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "jina-embeddings-v3")

# AWS S3 storage (leave S3_BUCKET_NAME blank to use local disk)
    aws_region: str = os.getenv("AWS_REGION", "ap-south-1")
    s3_bucket_name: str = os.getenv("S3_BUCKET_NAME", "")

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


settings = Settings()
