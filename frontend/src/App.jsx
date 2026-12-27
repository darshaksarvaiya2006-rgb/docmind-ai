import { useEffect, useState } from "react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [indexedIds, setIndexedIds] = useState(() => new Set());
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  async function loadDocuments() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/documents`);
      if (!res.ok) throw new Error("Could not reach backend API.");
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch (err) {
      setErrorMsg(`${err.message} Make sure uvicorn is running on port 8000.`);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  async function handleUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    setErrorMsg("");
    setStatusMsg("Uploading PDF...");
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch(`${API_BASE}/api/v1/documents/upload`, {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.detail || "Upload failed.");
      }

      setStatusMsg("Indexing PDF with Jina AI embeddings...");
      const indexRes = await fetch(
        `${API_BASE}/api/v1/chat/index/${uploadData.doc_id}`,
        { method: "POST" }
      );
      const indexData = await indexRes.json();
      if (!indexRes.ok) {
        throw new Error(indexData.detail || "Indexing failed.");
      }

      setIndexedIds((prev) => new Set(prev).add(uploadData.doc_id));
      setSelectedDoc(uploadData);
      setMessages([]);
      setStatusMsg(`Ready! Indexed ${indexData.chunk_count} chunks.`);
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err.message);
      setStatusMsg("");
    } finally {
      setUploading(false);
    }
  }

  async function handleIndexSelected(doc) {
    setErrorMsg("");
    setStatusMsg(`Indexing ${doc.filename}...`);
    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/chat/index/${doc.doc_id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Indexing failed.");
      setIndexedIds((prev) => new Set(prev).add(doc.doc_id));
      setStatusMsg(`Ready! Indexed ${data.chunk_count} chunks.`);
    } catch (err) {
      setErrorMsg(err.message);
      setStatusMsg("");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(docId) {
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/api/v1/documents/${docId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed.");
      if (selectedDoc?.doc_id === docId) {
        setSelectedDoc(null);
        setMessages([]);
      }
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAsk(event) {
    event.preventDefault();
    if (!selectedDoc || !question.trim() || asking) return;

    const userQuestion = question.trim();
    setQuestion("");
    setErrorMsg("");
    setMessages((prev) => [...prev, { role: "user", text: userQuestion }]);
    setAsking(true);

    try {
      const res = await fetch(`${API_BASE}/api/v1/chat/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_id: selectedDoc.doc_id,
          question: userQuestion,
          top_k: 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Could not get answer.");
      }

      setIndexedIds((prev) => new Set(prev).add(selectedDoc.doc_id));
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer,
          citations: data.citations || [],
          latencyMs: data.latency_ms,
          totalTokens: data.total_tokens,
          model: data.model,
        },
      ]);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <h1>DocMind AI</h1>
          <p>RAG Document Q&amp;A</p>
        </div>

        <label className={`upload-btn ${uploading ? "disabled" : ""}`}>
          {uploading ? "Processing..." : "+ Upload PDF"}
          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleUpload}
            disabled={uploading}
            hidden
          />
        </label>

        {statusMsg && <div className="status-banner">{statusMsg}</div>}

        <div className="doc-list">
          <div className="section-label">Documents ({documents.length})</div>
          {documents.length === 0 ? (
            <p className="empty-hint">Upload a PDF to start chatting.</p>
          ) : (
            documents.map((doc) => {
              const active = selectedDoc?.doc_id === doc.doc_id;
              return (
                <div
                  key={doc.doc_id}
                  className={`doc-item ${active ? "active" : ""}`}
                  onClick={() => {
                    setSelectedDoc(doc);
                    setMessages([]);
                    setErrorMsg("");
                  }}
                >
                  <div className="doc-info">
                    <div className="doc-name" title={doc.filename}>
                      {doc.filename}
                    </div>
                    <div className="doc-meta">
                      {formatBytes(doc.size_bytes)}
                      {indexedIds.has(doc.doc_id) ? " · Ready" : ""}
                    </div>
                  </div>
                  <button
                    className="delete-btn"
                    title="Delete PDF"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(doc.doc_id);
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <div>
            <h2>{selectedDoc ? selectedDoc.filename : "Select or upload a PDF"}</h2>
            {selectedDoc && (
              <span className="doc-id">ID: {selectedDoc.doc_id}</span>
            )}
          </div>
          {selectedDoc && (
            <button
              className="secondary-btn"
              onClick={() => handleIndexSelected(selectedDoc)}
              disabled={uploading}
            >
              Re-index PDF
            </button>
          )}
        </header>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        <div className="messages">
          {!selectedDoc ? (
            <div className="welcome">
              <h3>Chat with any PDF</h3>
              <p>Upload a PDF on the left — DocMind AI indexes it and answers strictly from its pages with citations.</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="welcome">
              <h3>Ready to ask questions</h3>
              <p>Try: &ldquo;Summarize this document in 3 bullet points.&rdquo;</p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={idx} className={`message ${msg.role}`}>
                <div className="bubble">{msg.text}</div>
                {msg.role === "assistant" && (
                  <div className="msg-footer">
                    <span>{msg.model}</span>
                    <span>{msg.latencyMs} ms</span>
                    {msg.totalTokens != null && <span>{msg.totalTokens} tokens</span>}
                  </div>
                )}
                {msg.citations && msg.citations.length > 0 && (
                  <details className="citations">
                    <summary>View {msg.citations.length} source citations</summary>
                    {msg.citations.map((c) => (
                      <div key={c.chunk_id} className="citation-card">
                        <div className="citation-head">
                          <span>Page {c.page_number}</span>
                          <span>Match {(c.score * 100).toFixed(0)}%</span>
                        </div>
                        <p>{c.snippet}</p>
                      </div>
                    ))}
                  </details>
                )}
              </div>
            ))
          )}
          {asking && <div className="message assistant"><div className="bubble">Thinking...</div></div>}
        </div>

        <form className="chat-input" onSubmit={handleAsk}>
          <input
            type="text"
            placeholder={
              selectedDoc ? "Ask a question about this PDF..." : "Upload a PDF first..."
            }
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={!selectedDoc || asking}
          />
          <button type="submit" disabled={!selectedDoc || !question.trim() || asking}>
            Send
          </button>
        </form>
      </main>
    </div>
  );
}