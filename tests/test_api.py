"""Automated API tests for Phase 1."""

from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.routers.documents import get_storage
from app.services.storage import LocalStorageService

SAMPLE_PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


@pytest.fixture
def client(tmp_path: Path):
    """Give every test its own clean temporary upload directory."""
    test_storage = LocalStorageService(tmp_path / "uploads")
    app.dependency_overrides[get_storage] = lambda: test_storage
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_health_check(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["app"] == "DocMind AI"


def test_upload_list_get_delete_pdf(client: TestClient) -> None:
    # Upload
    upload_res = client.post(
        "/api/v1/documents/upload",
        files={"file": ("notes.pdf", SAMPLE_PDF, "application/pdf")},
    )
    assert upload_res.status_code == 201
    doc = upload_res.json()
    doc_id = doc["doc_id"]
    assert doc["filename"] == "notes.pdf"
    assert doc["size_bytes"] == len(SAMPLE_PDF)

    # List
    list_res = client.get("/api/v1/documents")
    assert list_res.status_code == 200
    assert list_res.json()["count"] == 1

    # Get single
    get_res = client.get(f"/api/v1/documents/{doc_id}")
    assert get_res.status_code == 200
    assert get_res.json()["doc_id"] == doc_id

    # Delete
    del_res = client.delete(f"/api/v1/documents/{doc_id}")
    assert del_res.status_code == 200
    assert del_res.json() == {"deleted": True, "doc_id": doc_id}

    # Confirm deleted
    assert client.get(f"/api/v1/documents/{doc_id}").status_code == 404


def test_reject_non_pdf_extension(client: TestClient) -> None:
    res = client.post(
        "/api/v1/documents/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert res.status_code == 415


def test_reject_fake_pdf_content(client: TestClient) -> None:
    res = client.post(
        "/api/v1/documents/upload",
        files={"file": ("fake.pdf", b"not really a pdf", "application/pdf")},
    )
    assert res.status_code == 400