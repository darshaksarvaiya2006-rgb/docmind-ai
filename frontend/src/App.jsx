import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

const STARTER_PROMPTS = [
  "Summarize this document in 3 concise bullet points.",
  "List the key names, dates, and numbers mentioned.",
  "What are the main takeaways or recommendations?",
];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Safely renders **bold** text and turns [Page N] / 【Page N】 into clickable pills
 * using pure React elements (no dangerouslySetInnerHTML).
 */
function renderInline(text, onCiteClick) {
  const tokenRegex = /(\*\*[^*]+\*\*|\[Page\s+\d+\]|【Page\s*\d+】)/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    const pageMatch = part.match(/^(?:\[|【)Page\s*(\d+)(?:\]|】)$/i);
    if (pageMatch) {
      const pageNum = Number(pageMatch[1]);
      return (
        <button
          key={idx}
          type="button"
          className="page-pill"
          onClick={() => onCiteClick?.(pageNum)}
          title={`View source snippets from Page ${pageNum}`}
        >
          p.{pageNum}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAnswer({ text, onCiteClick }) {
  const lines = text.split("\n");
  const blocks = [];
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="answer-list">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item, onCiteClick)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(idx);
    blocks.push(
      <p key={idx} className="answer-p">
        {renderInline(line, onCiteClick)}
      </p>
    );
  });
  flushList("end");

  return <div className="answer-body">{blocks}</div>;
}

/* Crisp inline SVG icons */
const IconBook = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
);

const IconFile = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="13" y2="17" />
  </svg>
);

const IconUpload = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);

const IconArrowUp = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);

const IconCopy = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const IconRefresh = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [indexedIds, setIndexedIds] = useState(() => new Set());
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(4);
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [apiOnline, setApiOnline] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [openCiteMsg, setOpenCiteMsg] = useState(null);
  const [highlightPage, setHighlightPage] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  async function checkHealth() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      setApiOnline(res.ok);
    } catch {
      setApiOnline(false);
    }
  }

  async function loadDocuments() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/documents`);
      if (!res.ok) throw new Error("Could not reach backend API.");
      const data = await res.json();
      setDocuments(data.documents || []);
      setApiOnline(true);
    } catch (err) {
      setApiOnline(false);
      setErrorMsg(`${err.message} Make sure uvicorn is running on port 8000.`);
    }
  }

  useEffect(() => {
    checkHealth();
    loadDocuments();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  async function uploadAndIndexFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("Only PDF files (.pdf) are supported.");
      return;
    }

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

      setStatusMsg("Indexing pages with Jina AI...");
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
      setOpenCiteMsg(null);
      setHighlightPage(null);
      setStatusMsg(`Indexed ${indexData.chunk_count} passages`);
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err.message);
      setStatusMsg("");
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    uploadAndIndexFile(file);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    uploadAndIndexFile(file);
  }

  async function handleIndexSelected(doc) {
    setErrorMsg("");
    setStatusMsg(`Re-indexing ${doc.filename}...`);
    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/chat/index/${doc.doc_id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Indexing failed.");
      setIndexedIds((prev) => new Set(prev).add(doc.doc_id));
      setStatusMsg(`Indexed ${data.chunk_count} passages`);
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
        setStatusMsg("");
      }
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function submitQuestion(textToAsk) {
    const userQuestion = (textToAsk ?? question).trim();
    if (!selectedDoc || !userQuestion || asking) return;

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
          top_k: topK,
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

  function handleFormSubmit(event) {
    event.preventDefault();
    submitQuestion();
  }

  function handleCopy(text, idx) {
    navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  function handleCitePillClick(msgIdx, pageNum) {
    setOpenCiteMsg(msgIdx);
    setHighlightPage(pageNum);
  }

  return (
    <div
      className="shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            <div className="drop-icon">
              <IconUpload />
            </div>
            <h3>Release to add your PDF</h3>
            <p>Pages will be extracted and indexed automatically for cited Q&amp;A.</p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileChange}
        disabled={uploading}
        hidden
      />

      {/* Slim Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <IconBook />
          </div>
          <span className="brand-name">DocMind AI</span>
          <span className="topbar-divider" />
          <div className="api-pill">
            <span
              className={`health-dot ${
                apiOnline === true ? "online" : apiOnline === false ? "offline" : ""
              }`}
            />
            <span>
              {apiOnline === true ? "Connected" : apiOnline === false ? "API Offline" : "Checking"}
            </span>
          </div>
        </div>

        <div className="topbar-right">
          {selectedDoc && (
            <button
              type="button"
              className="ghost-btn"
              onClick={() => handleIndexSelected(selectedDoc)}
              disabled={uploading}
              title="Re-run PDF chunking and embeddings"
            >
              <IconRefresh />
              <span>{uploading ? "Indexing..." : "Re-index"}</span>
            </button>
          )}
          <button
            type="button"
            className="primary-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <IconUpload />
            <span>{uploading ? "Processing..." : "Upload PDF"}</span>
          </button>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="workspace">
        {/* Floating Rounded Card Sidebar */}
        <aside className="library-card">
          <div className="library-head">
            <span className="library-title">Library</span>
            <span className="library-count">{documents.length}</span>
          </div>

          {statusMsg && (
            <div className="status-note">
              <span className="status-dot" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="doc-list">
            {documents.length === 0 ? (
              <div className="empty-library">
                <p>Your desk is empty</p>
                <span>Drop a PDF anywhere or click Upload PDF above.</span>
              </div>
            ) : (
              documents.map((doc) => {
                const active = selectedDoc?.doc_id === doc.doc_id;
                const ready = indexedIds.has(doc.doc_id);
                return (
                  <div
                    key={doc.doc_id}
                    className={`doc-item ${active ? "active" : ""}`}
                    onClick={() => {
                      setSelectedDoc(doc);
                      setMessages([]);
                      setErrorMsg("");
                      setOpenCiteMsg(null);
                      setHighlightPage(null);
                    }}
                  >
                    <div className="doc-icon">
                      <IconFile />
                    </div>
                    <div className="doc-info">
                      <div className="doc-name" title={doc.filename}>
                        {doc.filename}
                      </div>
                      <div className="doc-meta">
                        <span>{formatBytes(doc.size_bytes)}</span>
                        {ready && <span className="ready-badge">Indexed</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="delete-btn"
                      title="Delete PDF"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(doc.doc_id);
                      }}
                    >
                      <IconTrash />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="library-foot">
            <span>Powered by Groq &amp; Jina AI</span>
          </div>
        </aside>

        {/* Centered Reading Column */}
        <main className="reading-area">
          {selectedDoc && (
            <div className="doc-ribbon">
              <span className="ribbon-name">{selectedDoc.filename}</span>
              <span className="ribbon-meta">
                ID {selectedDoc.doc_id} · {formatBytes(selectedDoc.size_bytes)}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="error-banner">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg("")}>×</button>
            </div>
          )}

          <div className="messages">
            {!selectedDoc ? (
              <div className="hero">
                <span className="eyebrow">Grounded Document Research</span>
                <h1>Read smarter, cite every fact.</h1>
                <p>
                  Upload any PDF to create a private, searchable workspace. DocMind AI
                  answers strictly from your pages with clickable citations and speed metrics.
                </p>
                <button
                  type="button"
                  className="hero-cta"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  <IconUpload />
                  <span>Choose a PDF to begin</span>
                </button>
              </div>
            ) : messages.length === 0 ? (
              <div className="hero compact">
                <span className="eyebrow">Document ready</span>
                <h2>{selectedDoc.filename}</h2>
                <p>Pick a starter prompt or ask a specific question below.</p>
                <div className="starter-grid">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="starter-card"
                      onClick={() => submitQuestion(prompt)}
                      disabled={asking}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="thread">
                {messages.map((msg, idx) => (
                  <article key={idx} className={`entry ${msg.role}`}>
                    {msg.role === "user" ? (
                      <div className="user-prompt">{msg.text}</div>
                    ) : (
                      <div className="assistant-card">
                        <div className="assistant-label">DocMind</div>
                        <FormattedAnswer
                          text={msg.text}
                          onCiteClick={(pageNum) => handleCitePillClick(idx, pageNum)}
                        />

                        <div className="msg-meta">
                          <span>{msg.model}</span>
                          <span className="dot-sep">·</span>
                          <span>{msg.latencyMs} ms</span>
                          {msg.totalTokens != null && (
                            <>
                              <span className="dot-sep">·</span>
                              <span>{msg.totalTokens} tokens</span>
                            </>
                          )}
                          <button
                            type="button"
                            className="copy-btn"
                            onClick={() => handleCopy(msg.text, idx)}
                          >
                            <IconCopy />
                            <span>{copiedIdx === idx ? "Copied" : "Copy"}</span>
                          </button>
                        </div>

                        {msg.citations && msg.citations.length > 0 && (
                          <details
                            className="citations"
                            open={openCiteMsg === idx ? true : undefined}
                            onToggle={(e) => {
                              if (e.currentTarget.open) setOpenCiteMsg(idx);
                              else if (openCiteMsg === idx) {
                                setOpenCiteMsg(null);
                                setHighlightPage(null);
                              }
                            }}
                          >
                            <summary>
                              {msg.citations.length} source passages
                            </summary>
                            <div className="citation-grid">
                              {msg.citations.map((c) => {
                                const pct = Math.max(
                                  0,
                                  Math.min(100, Math.round(c.score * 100))
                                );
                                const isHighlighted =
                                  openCiteMsg === idx && highlightPage === c.page_number;
                                return (
                                  <div
                                    key={c.chunk_id}
                                    className={`citation-card ${isHighlighted ? "highlighted" : ""}`}
                                  >
                                    <div className="citation-head">
                                      <span className="cite-page">Page {c.page_number}</span>
                                      <span className="cite-score">{pct}% match</span>
                                    </div>
                                    <div className="score-bar">
                                      <div className="score-fill" style={{ width: `${pct}%` }} />
                                    </div>
                                    <p>{c.snippet}</p>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                  </article>
                ))}

                {asking && (
                  <article className="entry assistant">
                    <div className="assistant-card thinking">
                      <div className="assistant-label">DocMind</div>
                      <div className="typing-row">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                      </div>
                    </div>
                  </article>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div className="composer-wrap">
            <form className="composer" onSubmit={handleFormSubmit}>
              <input
                type="text"
                placeholder={
                  selectedDoc
                    ? `Ask a question about ${selectedDoc.filename}...`
                    : "Select or upload a PDF first..."
                }
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={!selectedDoc || asking}
              />
              <div className="composer-actions">
                <label className="topk-pill" title="Number of PDF passages retrieved">
                  <span>Top</span>
                  <select
                    value={topK}
                    onChange={(e) => setTopK(Number(e.target.value))}
                    disabled={!selectedDoc || asking}
                  >
                    <option value={4}>4</option>
                    <option value={6}>6</option>
                    <option value={8}>8</option>
                  </select>
                </label>
                <button
                  type="submit"
                  className="send-btn"
                  disabled={!selectedDoc || !question.trim() || asking}
                  aria-label="Send question"
                >
                  <IconArrowUp />
                </button>
              </div>
            </form>
            <p className="footnote">
              Answers are strictly grounded in your uploaded PDF · Click any page pill to verify the source.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
