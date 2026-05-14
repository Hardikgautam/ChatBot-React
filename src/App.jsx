import { useEffect, useRef, useState } from "react";
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import "./App.css";

const API_BASE = "http://localhost:8911";

function getTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ThinkingDots() {
  return (
    <span className="thinking-dots">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function App() {
  const [messages, setMessages] = useState([
    {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "Hey! Upload a document or ask me anything.",
      time: getTime(),
    },
  ]);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const stompRef = useRef(null);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);

  // sessionId must be defined BEFORE useEffect
  const sessionId = useRef("session-" + Math.random().toString(36).slice(2));

  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_BASE}/ws`),
      reconnectDelay: 3000,
      onConnect: () => {
        setConnected(true);

        // ✅ FIX: subscribe to the correct topic that backend pushes to
        client.subscribe(`/topic/chat/${sessionId.current}`, (msg) => {
          const body = JSON.parse(msg.body);
          setIsThinking(false);
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              text: body.content || body.message || body.reply || String(body),
              time: getTime(),
            },
          ]);
        });
      },
      onDisconnect: () => setConnected(false),
      onStompError: () => setConnected(false),
    });

    client.activate();
    stompRef.current = client;
    return () => client.deactivate();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  function sendMessage() {
    const text = input.trim();
    if (!text || !connected || !stompRef.current) return;

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, time: getTime() },
    ]);
    setInput("");
    setIsThinking(true);

    // ✅ send sessionId so backend knows which topic to push reply to
    stompRef.current.publish({
      destination: "/app/chat",
      body: JSON.stringify({ message: text, sessionId: sessionId.current }),
    });
  }

  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  async function uploadDocument() {
    if (!selectedFile) return;
    setIsUploading(true);
    setUploadStatus("Uploading…");
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      const res = await fetch(`${API_BASE}/api/documents/upload`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      const data = await res.json().catch(() => null);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "user",
          text: `📎 Uploaded: ${selectedFile.name}`,
          time: getTime(),
        },
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text:
            data?.data?.message ||
            "Document indexed! Ask me anything about it.",
          time: getTime(),
        },
      ]);
      setUploadStatus("Upload complete.");
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setUploadStatus(err.message || "Upload failed.");
    } finally {
      setIsUploading(false);
    }
  }

  function removeFile() {
    setSelectedFile(null);
    setUploadStatus("");
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <main className="shell">
      <header className="chat-header">
        <div className="header-left">
          <div className="avatar">🤖</div>
          <div>
            <p className="header-title">Document Assistant</p>
            <p className="header-sub">Powered by Groq LLM + RAG</p>
          </div>
        </div>
        <div className={`status-pill ${connected ? "online" : "offline"}`}>
          <span className="dot" />
          {connected ? "Connected" : "Offline"}
        </div>
      </header>

      <section className="messages-area">
        {messages.map((m) => (
          <div key={m.id} className={`row ${m.role}`}>
            <div className="bubble">
              <p>{m.text}</p>
              <time>{m.time}</time>
            </div>
          </div>
        ))}
        {isThinking && (
          <div className="row assistant">
            <div className="bubble thinking">
              <ThinkingDots />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </section>

      <footer className="composer-section">
        <div className="composer">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Type your message…"
            rows={1}
          />
          <button onClick={sendMessage} disabled={!input.trim() || !connected}>
            Send
          </button>
        </div>

        <div className="upload-box">
          <div className="upload-info">
            <input
              ref={fileRef}
              id="doc-upload"
              type="file"
              accept=".pdf,.doc,.docx,.txt,.csv"
              hidden
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setUploadStatus("");
              }}
            />
            <label htmlFor="doc-upload" className="choose-btn">
              📎 Choose file
            </label>
            <div className="file-meta">
              {selectedFile ? (
                <>
                  <strong>{selectedFile.name}</strong>
                  <span>{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>
                </>
              ) : (
                <>
                  <strong>No file selected</strong>
                  <span>PDF, DOCX, TXT, CSV</span>
                </>
              )}
            </div>
          </div>
          <div className="upload-actions">
            {selectedFile && (
              <button
                className="ghost-btn"
                onClick={removeFile}
                disabled={isUploading}
              >
                Remove
              </button>
            )}
            <button
              onClick={uploadDocument}
              disabled={!selectedFile || isUploading}
            >
              {isUploading ? "Uploading…" : "Upload"}
            </button>
          </div>
        </div>

        {uploadStatus && <p className="upload-status">{uploadStatus}</p>}
      </footer>
    </main>
  );
}
