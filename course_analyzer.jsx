import { useState, useRef, useCallback } from "react";

const ANALYSIS_MODES = [
  { id: "resume", label: "Résumé", icon: "📋", prompt: "Fais un résumé structuré et détaillé de ce document de cours. Identifie les parties principales, les sous-parties et les points clés. Présente le tout de manière claire et pédagogique en français." },
  { id: "concepts", label: "Concepts Clés", icon: "💡", prompt: "Identifie et explique tous les concepts clés, définitions importantes et termes techniques présents dans ce document. Pour chaque concept, donne une définition claire, son importance dans le cours, et un exemple si possible. Réponds en français." },
  { id: "qcm", label: "QCM", icon: "✅", prompt: "Génère 10 questions à choix multiples (QCM) basées sur le contenu de ce document de cours. Pour chaque question, propose 4 réponses (A, B, C, D) et indique la bonne réponse avec une explication. Format: Question → Options → Réponse correcte + explication. En français." },
  { id: "flashcards", label: "Fiches Révision", icon: "🗂️", prompt: "Crée des fiches de révision (flashcards) à partir de ce document. Format: RECTO (question ou terme) | VERSO (réponse ou définition). Génère au moins 15 fiches couvrant les points essentiels du cours. En français." },
  { id: "mindmap", label: "Plan du Cours", icon: "🧠", prompt: "Analyse la structure de ce document et génère un plan détaillé sous forme d'arborescence. Identifie le titre principal, les chapitres, les sections et les sous-sections. Présente-le avec une hiérarchie claire en utilisant des indentations et des numéros. En français." },
  { id: "questions", label: "Questions d'Examen", icon: "📝", prompt: "Génère des questions ouvertes d'examen basées sur ce cours, classées par niveau de difficulté (Facile / Moyen / Difficile). Pour chaque question, donne des éléments de réponse attendus. En français." },
];

export default function CourseAnalyzer() {
  const [file, setFile] = useState(null);
  const [fileData, setFileData] = useState(null);
  const [fileType, setFileType] = useState(null);
  const [activeMode, setActiveMode] = useState("resume");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [tab, setTab] = useState("analyze"); // analyze | chat
  const fileRef = useRef();
  const chatEndRef = useRef();

  const readFile = (f) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(f);
    });
  };

  const handleFile = useCallback(async (f) => {
    if (!f) return;
    const allowed = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(f.type)) {
      alert("Format non supporté. Utilisez PDF, PNG, JPG ou WEBP.");
      return;
    }
    setFile(f);
    setResult("");
    setChatMessages([]);
    const data = await readFile(f);
    setFileData(data);
    setFileType(f.type);
  }, []);

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const buildContent = (prompt) => {
    const mediaType = fileType === "application/pdf" ? "application/pdf" : fileType;
    const contentType = fileType === "application/pdf" ? "document" : "image";
    return [
      {
        type: contentType,
        source: { type: "base64", media_type: mediaType, data: fileData },
      },
      { type: "text", text: prompt },
    ];
  };

  const analyze = async () => {
    if (!fileData) return;
    setLoading(true);
    setResult("");
    const mode = ANALYSIS_MODES.find((m) => m.id === activeMode);
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: buildContent(mode.prompt) }],
        }),
      });
      const data = await resp.json();
      const text = data.content?.map((b) => b.text || "").join("") || "Erreur lors de l'analyse.";
      setResult(text);
    } catch {
      setResult("Une erreur s'est produite. Veuillez réessayer.");
    }
    setLoading(false);
  };

  const sendChat = async () => {
    if (!chatInput.trim() || !fileData) return;
    const userMsg = { role: "user", text: chatInput };
    const newHistory = [...chatMessages, userMsg];
    setChatMessages(newHistory);
    setChatInput("");
    setChatLoading(true);

    const messages = newHistory.map((m, i) => {
      if (m.role === "user") {
        if (i === 0) {
          return { role: "user", content: buildContent(`Tu es un assistant pédagogique expert. Voici un document de cours. Réponds toujours en français.\n\nQuestion: ${m.text}`) };
        }
        return { role: "user", content: m.text };
      }
      return { role: "assistant", content: m.text };
    });

    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1000, messages }),
      });
      const data = await resp.json();
      const text = data.content?.map((b) => b.text || "").join("") || "Erreur.";
      setChatMessages([...newHistory, { role: "assistant", text }]);
    } catch {
      setChatMessages([...newHistory, { role: "assistant", text: "Erreur de connexion." }]);
    }
    setChatLoading(false);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const formatResult = (text) => {
    return text.split("\n").map((line, i) => {
      if (line.startsWith("###")) return <h3 key={i} style={{ color: "#f59e0b", marginTop: "1.2rem", marginBottom: "0.4rem", fontSize: "1rem", fontWeight: 700 }}>{line.replace(/^#+\s*/, "")}</h3>;
      if (line.startsWith("##")) return <h2 key={i} style={{ color: "#fbbf24", marginTop: "1.4rem", marginBottom: "0.5rem", fontSize: "1.1rem", fontWeight: 800, borderBottom: "1px solid #374151", paddingBottom: "0.3rem" }}>{line.replace(/^#+\s*/, "")}</h2>;
      if (line.startsWith("#")) return <h1 key={i} style={{ color: "#f59e0b", marginTop: "1.5rem", marginBottom: "0.6rem", fontSize: "1.25rem", fontWeight: 900 }}>{line.replace(/^#+\s*/, "")}</h1>;
      if (line.startsWith("**") && line.endsWith("**")) return <p key={i} style={{ fontWeight: 700, color: "#e5e7eb", margin: "0.5rem 0" }}>{line.replace(/\*\*/g, "")}</p>;
      if (line.startsWith("- ") || line.startsWith("• ")) return <li key={i} style={{ marginLeft: "1.2rem", marginBottom: "0.3rem", color: "#d1d5db", listStyle: "disc" }}>{line.slice(2).replace(/\*\*(.*?)\*\*/g, (_, t) => `<strong>${t}</strong>`)}</li>;
      if (line.match(/^\d+\./)) return <li key={i} style={{ marginLeft: "1.2rem", marginBottom: "0.3rem", color: "#d1d5db", listStyle: "decimal" }}>{line.replace(/^\d+\.\s*/, "")}</li>;
      if (line.trim() === "") return <br key={i} />;
      return <p key={i} style={{ margin: "0.3rem 0", color: "#d1d5db", lineHeight: 1.7 }}>{line.replace(/\*\*(.*?)\*\*/g, (_, t) => `<strong style="color:#e5e7eb">${t}</strong>`)}</p>;
    });
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0a0f1e", fontFamily: "'Georgia', serif", color: "#e5e7eb", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <header style={{ borderBottom: "1px solid #1f2a44", padding: "1.25rem 2rem", display: "flex", alignItems: "center", gap: "1rem", background: "#0d1424" }}>
        <div style={{ width: 40, height: 40, background: "linear-gradient(135deg, #f59e0b, #ef4444)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>📚</div>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 900, letterSpacing: "-0.02em", color: "#f9fafb" }}>CourseAI <span style={{ color: "#f59e0b" }}>Analyzer</span></h1>
          <p style={{ margin: 0, fontSize: "0.75rem", color: "#6b7280", fontFamily: "monospace" }}>Analyseur intelligent de cours & polycopiés</p>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {["analyze", "chat"].map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: "0.4rem 1rem", borderRadius: 8, border: "1px solid", borderColor: tab === t ? "#f59e0b" : "#374151", background: tab === t ? "#f59e0b22" : "transparent", color: tab === t ? "#f59e0b" : "#9ca3af", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600, transition: "all 0.2s" }}>
              {t === "analyze" ? "🔍 Analyser" : "💬 Chat"}
            </button>
          ))}
        </div>
      </header>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Sidebar */}
        <aside style={{ width: 280, background: "#0d1424", borderRight: "1px solid #1f2a44", padding: "1.5rem 1rem", display: "flex", flexDirection: "column", gap: "1.2rem", overflowY: "auto" }}>
          {/* Upload Zone */}
          <div
            onDrop={onDrop}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileRef.current.click()}
            style={{ border: `2px dashed ${dragOver ? "#f59e0b" : file ? "#22c55e" : "#374151"}`, borderRadius: 12, padding: "1.5rem 1rem", textAlign: "center", cursor: "pointer", background: dragOver ? "#f59e0b0a" : file ? "#22c55e0a" : "#111827", transition: "all 0.3s" }}
          >
            <input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
            <div style={{ fontSize: 32, marginBottom: 8 }}>{file ? "✅" : "📄"}</div>
            {file ? (
              <div>
                <p style={{ margin: 0, fontSize: "0.8rem", color: "#22c55e", fontWeight: 700 }}>{file.name}</p>
                <p style={{ margin: "4px 0 0", fontSize: "0.7rem", color: "#6b7280" }}>{(file.size / 1024).toFixed(0)} KB</p>
              </div>
            ) : (
              <div>
                <p style={{ margin: 0, fontSize: "0.82rem", color: "#9ca3af", fontWeight: 600 }}>Glisser ou cliquer</p>
                <p style={{ margin: "4px 0 0", fontSize: "0.7rem", color: "#4b5563" }}>PDF, PNG, JPG, WEBP</p>
              </div>
            )}
          </div>

          {/* Mode Selector */}
          {tab === "analyze" && (
            <div>
              <p style={{ margin: "0 0 0.6rem", fontSize: "0.7rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.1em", fontFamily: "monospace" }}>Mode d'analyse</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {ANALYSIS_MODES.map((m) => (
                  <button key={m.id} onClick={() => setActiveMode(m.id)} style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.6rem 0.8rem", borderRadius: 8, border: "1px solid", borderColor: activeMode === m.id ? "#f59e0b" : "#1f2a44", background: activeMode === m.id ? "#f59e0b18" : "transparent", color: activeMode === m.id ? "#fbbf24" : "#9ca3af", cursor: "pointer", fontSize: "0.85rem", fontWeight: activeMode === m.id ? 700 : 400, textAlign: "left", transition: "all 0.2s" }}>
                    <span>{m.icon}</span> {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Analyze Button */}
          {tab === "analyze" && (
            <button onClick={analyze} disabled={!file || loading} style={{ marginTop: "auto", padding: "0.75rem", borderRadius: 10, border: "none", background: !file || loading ? "#1f2a44" : "linear-gradient(135deg, #f59e0b, #ef4444)", color: !file || loading ? "#4b5563" : "#fff", cursor: !file || loading ? "not-allowed" : "pointer", fontWeight: 800, fontSize: "0.9rem", letterSpacing: "-0.01em", transition: "all 0.3s" }}>
              {loading ? "⏳ Analyse en cours..." : "⚡ Lancer l'analyse"}
            </button>
          )}
        </aside>

        {/* Main Content */}
        <main style={{ flex: 1, overflowY: "auto", padding: "2rem" }}>
          {tab === "analyze" ? (
            <div>
              {!result && !loading && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "60vh", gap: "1rem", color: "#374151" }}>
                  <div style={{ fontSize: 64 }}>🎓</div>
                  <h2 style={{ margin: 0, fontSize: "1.3rem", color: "#4b5563" }}>Chargez votre cours pour commencer</h2>
                  <p style={{ margin: 0, fontSize: "0.9rem", color: "#374151", maxWidth: 400, textAlign: "center" }}>Supports acceptés : Polycopiés PDF, Notes de cours scannées, Slides, Images de tableau...</p>
                </div>
              )}
              {loading && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "60vh", gap: "1rem" }}>
                  <div style={{ width: 60, height: 60, border: "3px solid #1f2a44", borderTop: "3px solid #f59e0b", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                  <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>Analyse du document en cours...</p>
                  <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
              )}
              {result && (
                <div style={{ maxWidth: 800, margin: "0 auto" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.8rem", marginBottom: "1.5rem", paddingBottom: "1rem", borderBottom: "1px solid #1f2a44" }}>
                    <span style={{ fontSize: 24 }}>{ANALYSIS_MODES.find(m => m.id === activeMode)?.icon}</span>
                    <h2 style={{ margin: 0, fontSize: "1.1rem", color: "#f9fafb", fontWeight: 800 }}>{ANALYSIS_MODES.find(m => m.id === activeMode)?.label}</h2>
                    <span style={{ marginLeft: "auto", fontSize: "0.7rem", color: "#4b5563", fontFamily: "monospace" }}>{file?.name}</span>
                  </div>
                  <div style={{ lineHeight: 1.8, fontSize: "0.92rem" }}>
                    {formatResult(result)}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Chat Tab */
            <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 130px)" }}>
              <div style={{ flex: 1, overflowY: "auto", paddingBottom: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
                {chatMessages.length === 0 && (
                  <div style={{ textAlign: "center", color: "#374151", paddingTop: "4rem" }}>
                    <div style={{ fontSize: 48, marginBottom: "1rem" }}>💬</div>
                    <p style={{ fontSize: "0.9rem" }}>Posez vos questions sur le cours chargé</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: "1rem" }}>
                      {["Explique-moi la partie principale", "Quelles sont les formules importantes ?", "Fais un exemple d'application", "Quels points risquent de tomber à l'examen ?"].map(s => (
                        <button key={s} onClick={() => setChatInput(s)} style={{ padding: "0.4rem 0.8rem", borderRadius: 20, border: "1px solid #1f2a44", background: "#0d1424", color: "#6b7280", cursor: "pointer", fontSize: "0.78rem" }}>{s}</button>
                      ))}
                    </div>
                  </div>
                )}
                {chatMessages.map((m, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
                    <div style={{ maxWidth: "75%", padding: "0.8rem 1.1rem", borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px", background: m.role === "user" ? "linear-gradient(135deg, #f59e0b, #ef4444)" : "#111827", border: m.role === "assistant" ? "1px solid #1f2a44" : "none", color: m.role === "user" ? "#fff" : "#d1d5db", fontSize: "0.88rem", lineHeight: 1.7 }}>
                      {m.text}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div style={{ display: "flex", gap: 4, padding: "0.8rem 1.1rem", background: "#111827", border: "1px solid #1f2a44", borderRadius: "18px 18px 18px 4px", width: "fit-content" }}>
                    {[0, 1, 2].map(i => <div key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: "#f59e0b", animation: `bounce 1s ${i * 0.2}s infinite`, opacity: 0.7 }} />)}
                    <style>{`@keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }`}</style>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div style={{ borderTop: "1px solid #1f2a44", paddingTop: "1rem", display: "flex", gap: "0.8rem" }}>
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendChat()}
                  placeholder={file ? "Posez votre question sur le cours..." : "Chargez d'abord un document..."}
                  disabled={!file || chatLoading}
                  style={{ flex: 1, padding: "0.75rem 1rem", borderRadius: 10, border: "1px solid #1f2a44", background: "#111827", color: "#e5e7eb", fontSize: "0.9rem", outline: "none", fontFamily: "Georgia, serif" }}
                />
                <button onClick={sendChat} disabled={!file || chatLoading || !chatInput.trim()} style={{ padding: "0.75rem 1.2rem", borderRadius: 10, border: "none", background: !file || chatLoading ? "#1f2a44" : "linear-gradient(135deg, #f59e0b, #ef4444)", color: !file ? "#4b5563" : "#fff", cursor: !file ? "not-allowed" : "pointer", fontWeight: 700, fontSize: "1rem" }}>
                  ↑
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
