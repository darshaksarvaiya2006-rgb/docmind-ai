FROM python:3.11-slim

# Prevent .pyc files and make logs appear immediately in `docker logs`.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install dependencies first for better Docker layer caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy only the application code (never .env!).
COPY app/ ./app/

# Create runtime data folders and run as a non-root user (security best practice).
RUN useradd --create-home appuser \
    && mkdir -p /app/data/uploads /app/data/index \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]