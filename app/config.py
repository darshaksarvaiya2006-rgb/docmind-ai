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
    app_version: str = os.getenv("APP_VERSION", "0.1.0")
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", "data/uploads"))
    max_upload_size_mb: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "10"))

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


settings = Settings()