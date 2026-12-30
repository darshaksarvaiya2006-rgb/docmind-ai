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
 * Safely renders **bold** text, `inline code`, and clickable [Page N] / 【Page N】 pills
 * using pure React elements (no dangerouslySetInnerHTML).
 */
function renderInline(text, onCiteClick) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[Page\s+\d+\]|【Page\s*\d+】)/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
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
          aria-label={`View source passages from page ${pageNum}`}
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
    const numMatch = line.match(/^\d+\.\s+(.*)$/);
    if (numMatch) {
      listItems.push(numMatch[1]);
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
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
);

const IconFile = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="13" y2="17" />
  </svg>
);

const IconUpload = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const IconSpinner = () => (
  <svg className="spin" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);

const IconArrowUp = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);

const IconCopy = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const IconCheck = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const IconRefresh = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

const IconSearch = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const IconMenu = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

const IconClose = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [indexedIds, setIndexedIds] = useState(() => new Set());
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(4);
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [apiOnline, setApiOnline] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [openCiteMsg, setOpenCiteMsg] = useState(null);
  const [highlightPage, setHighlightPage] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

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
      setErrorMsg(`${err.message} Make sure the backend server is running.`);
    }
  }

  useEffect(() => {
    checkHealth();
    loadDocuments();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        setIsDragging(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredDocs = documents.filter((doc) =>
    doc.filename.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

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
      setDrawerOpen(false);
      setStatusMsg(`Indexed ${indexData.chunk_count} passages`);
      await loadDocuments();
      inputRef.current?.focus();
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

  function selectDocument(doc) {
    setSelectedDoc(doc);
    setMessages([]);
    setErrorMsg("");
    setOpenCiteMsg(null);
    setHighlightPage(null);
    setDrawerOpen(false);
    setTimeout(() => inputRef.current?.focus(), 60);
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
    setTimeout(() => setCopiedIdx(null), 1600);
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
        <div className="drop-overlay" role="dialog" aria-label="Drop PDF to upload">
          <div className="drop-card">
            <div className="drop-icon">
              <IconUpload />
            </div>
            <h3>Release to add your PDF</h3>
            <p>Pages will be extracted and indexed automatically for cited Q&amp;A.</p>
          </div>
        </div>
      )}

      {drawerOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileChange}
        disabled={uploading}
        aria-label="Choose a PDF file to upload"
        hidden
      />

      {/* Slim Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label={drawerOpen ? "Close document library" : "Open document library"}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <IconClose /> : <IconMenu />}
          </button>
          <div className="brand-mark" aria-hidden="true">
            <IconBook />
          </div>
          <span className="brand-name">DocMind AI</span>
          <span className="topbar-divider" aria-hidden="true" />
          <div className="api-pill" aria-live="polite">
            <span
              className={`health-dot ${
                apiOnline === true ? "online" : apiOnline === false ? "offline" : ""
              }`}
              aria-hidden="true"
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
              aria-label={`Re-index ${selectedDoc.filename}`}
            >
              {uploading ? <IconSpinner /> : <IconRefresh />}
              <span className="btn-label">{uploading ? "Indexing..." : "Re-index"}</span>
            </button>
          )}
          <button
            type="button"
            className="primary-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? <IconSpinner /> : <IconUpload />}
            <span>{uploading ? "Processing..." : "Upload PDF"}</span>
          </button>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="workspace">
        {/* Floating Rounded Library Card (Drawer on Mobile) */}
        <aside
          className={`library-card ${drawerOpen ? "open" : ""}`}
          aria-label="Document library"
        >
          <div className="library-head">
            <h2 className="library-title">Library</h2>
            <span className="library-count" aria-label={`${documents.length} documents`}>
              {documents.length}
            </span>
          </div>

          {documents.length > 0 && (
            <div className="search-wrap">
              <IconSearch />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter PDFs..."
                aria-label="Filter uploaded PDFs"
              />
            </div>
          )}

          {statusMsg && (
            <div className="status-note" role="status" aria-live="polite">
              <span className="status-dot" aria-hidden="true" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="doc-list">
            {documents.length === 0 ? (
              <div className="empty-library">
                <p>Your desk is empty</p>
                <span>Drop a PDF anywhere or click Upload PDF above.</span>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="empty-library">
                <p>No matches</p>
                <span>Try a different search term.</span>
              </div>
            ) : (
              <ul className="doc-items">
                {filteredDocs.map((doc) => {
                  const active = selectedDoc?.doc_id === doc.doc_id;
                  const ready = indexedIds.has(doc.doc_id);
                  return (
                    <li key={doc.doc_id} className={`doc-item ${active ? "active" : ""}`}>
                      <button
                        type="button"
                        className="doc-select-btn"
                        onClick={() => selectDocument(doc)}
                        aria-current={active ? "true" : undefined}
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
                      </button>
                      <button
                        type="button"
                        className="delete-btn"
                        title={`Delete ${doc.filename}`}
                        aria-label={`Delete ${doc.filename}`}
                        onClick={() => handleDelete(doc.doc_id)}
                      >
                        <IconTrash />
                      </button>
                    </li>
                  );
                })}
              </ul>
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
              <div className="ribbon-left">
                <span className="ribbon-name">{selectedDoc.filename}</span>
                <span className="ribbon-meta">
                  ID {selectedDoc.doc_id} · {formatBytes(selectedDoc.size_bytes)}
                </span>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    setMessages([]);
                    setOpenCiteMsg(null);
                    setHighlightPage(null);
                  }}
                >
                  Clear chat
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="error-banner" role="alert">
              <span>{errorMsg}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setErrorMsg("")}
              >
                ×
              </button>
            </div>
          )}

          <div className="messages" aria-live="polite">
            {!selectedDoc ? (
              <section className="hero">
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
                  {uploading ? <IconSpinner /> : <IconUpload />}
                  <span>{uploading ? "Processing PDF..." : "Choose a PDF to begin"}</span>
                </button>
                <div className="hero-badges">
                  <span>Private S3 Storage</span>
                  <span>Page Citations</span>
                  <span>Anti-Hallucination</span>
                </div>
              </section>
            ) : messages.length === 0 ? (
              <section className="hero compact">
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
              </section>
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
                          <span className="dot-sep" aria-hidden="true">·</span>
                          <span>{msg.latencyMs} ms</span>
                          {msg.totalTokens != null && (
                            <>
                              <span className="dot-sep" aria-hidden="true">·</span>
                              <span>{msg.totalTokens} tokens</span>
                            </>
                          )}
                          <button
                            type="button"
                            className="copy-btn"
                            aria-label={copiedIdx === idx ? "Answer copied" : "Copy answer"}
                            onClick={() => handleCopy(msg.text, idx)}
                          >
                            {copiedIdx === idx ? <IconCheck /> : <IconCopy />}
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
                                    <div className="score-bar" aria-hidden="true">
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
                  <article className="entry assistant" aria-label="Generating answer">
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
                ref={inputRef}
                type="text"
                placeholder={
                  selectedDoc
                    ? `Ask a question about ${selectedDoc.filename}...`
                    : "Select or upload a PDF first..."
                }
                aria-label="Ask a question about the selected PDF"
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
                    aria-label="Number of source passages to retrieve"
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
              Press <kbd>Enter</kbd> to send · Strictly grounded in your PDF · Click any page pill to inspect the source.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
