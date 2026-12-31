"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ChangeEvent, FormEvent } from "react";
import { auth, functions } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";

type ChatMessage = { role: "user" | "assistant"; content: string; createdAt: number };
type Conversation = { id: string; title: string; messages: ChatMessage[]; updatedAt: number };
const STORAGE_KEY = "caebot-conversations-v2";
const MODEL_ID = "Qwen3-0.6B-q4f16_1-MLC";
const FALLBACK_MODEL_ID = "Qwen3-0.6B-q4f16_1-MLC";
const welcome = "안녕하세요! 창작을 돕는 캐봇입니다. 세계관 설정, 캐릭터, 시놉시스, 대본, 장면 구성과 이미지 프롬프트를 함께 정리해 볼 수 있어요. 공식 설정과 새롭게 제안하는 아이디어는 구분해서 답할게요.";
function makeConversation(): Conversation {
  return { id: "chat-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7), title: "새 창작 대화", messages: [{ role: "assistant", content: welcome, createdAt: Date.now() }], updatedAt: Date.now() };
}

export default function CaebotPage() {
  const engineRef = useRef<MLCEngine | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [lore, setLore] = useState("");
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState("모델 미실행 · 캐봇 서버 연결 전");
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [activeModel, setActiveModel] = useState("Qwen3 0.6B · 저메모리 추론 모드");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentText, setAttachmentText] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) as Conversation[] : [];
      if (Array.isArray(saved) && saved.length) { setConversations(saved); setActiveId(saved[0].id); }
      else { const first = makeConversation(); setConversations([first]); setActiveId(first.id); }
    } catch { const first = makeConversation(); setConversations([first]); setActiveId(first.id); }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, 80))); }, [conversations, loaded]);
  useEffect(() => () => { const engine = engineRef.current; engineRef.current = null; if (engine) void engine.unload().catch(() => undefined); }, []);
  const active = useMemo(() => conversations.find((item) => item.id === activeId) ?? conversations[0], [conversations, activeId]);
  const messages = active?.messages ?? [];
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, busy]);

  function updateMessages(id: string, next: ChatMessage[]) {
    setConversations((items) => items.map((item) => item.id === id ? { ...item, messages: next, title: item.title === "새 창작 대화" && next.some((m) => m.role === "user") ? (next.find((m) => m.role === "user")?.content.slice(0, 28) ?? item.title) : item.title, updatedAt: Date.now() } : item).sort((a, b) => b.updatedAt - a.updatedAt));
  }
  function newConversation() {
    const next = makeConversation(); setConversations((items) => [next, ...items]); setActiveId(next.id);
    setPrompt(""); setError(""); setAttachmentName(""); setAttachmentText(""); setShowHistory(false);
  }
  function deleteConversation(id: string) {
    const remaining = conversations.filter((item) => item.id !== id);
    if (!remaining.length) { const next = makeConversation(); setConversations([next]); setActiveId(next.id); }
    else { setConversations(remaining); if (activeId === id) setActiveId(remaining[0].id); }
  }
  async function startLocalModel() {
    if (busy || ready) return;
    setBusy(true); setError(""); setStatus("캐봇 AI 서버 연결 상태를 확인하고 있습니다…");
    try {
      if (!auth || !functions || !auth.currentUser) {
        throw new Error("훈버스 로그인이 필요합니다. 로그인한 뒤 다시 시도해 주세요.");
      }
      const statusCall = httpsCallable<Record<string, never>, { ready: boolean; status: string; model: string }>(functions, "cabotServerStatus");
      const result = await statusCall({});
      if (!result.data.ready) throw new Error("캐봇 AI 서버는 응답했지만 모델이 아직 준비되지 않았습니다.");
      setActiveModel(result.data.model || "CABOT 자체 모델");
      setReady(true); setProgress(100);
      setStatus("연결 완료 · 훈버스 인증 게이트웨이 · 자체 추론 서버");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      setStatus("캐봇 AI 서버에 연결하지 못했습니다.");
    } finally { setBusy(false); }
  }
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    if (file.size > 67 * 1024 * 1024) { setError("첨부 파일은 67MB 이하만 선택할 수 있습니다."); event.target.value = ""; return; }
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const supported = isPdf || /(text\/|application\/json|application\/xml)/i.test(file.type) || /\.(txt|md|csv|json|xml)$/i.test(file.name);
    if (!supported) { setError("현재는 PDF, TXT, MD, CSV, JSON, XML 파일을 지원합니다."); event.target.value = ""; return; }
    try {
      let content = "";
      if (isPdf) {
        const { pdfjs } = await import("react-pdf");
        pdfjs.GlobalWorkerOptions.workerSrc = "https://unpkg.com/pdfjs-dist@" + pdfjs.version + "/build/pdf.worker.min.mjs";
        const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        const pages = Math.min(document.numPages, 30); const extracted: string[] = [];
        for (let pageNo = 1; pageNo <= pages; pageNo++) { const page = await document.getPage(pageNo); const textContent = await page.getTextContent(); extracted.push(textContent.items.map((item) => "str" in item ? item.str : "").join(" ")); }
        content = extracted.join("\n"); if (document.numPages > pages) setError("PDF의 처음 30페이지만 읽었습니다.");
      } else content = await file.text();
      setAttachmentName(file.name); setAttachmentText(content.slice(0, 80000));
      if (content.length > 80000) setError("파일 내용이 길어 앞부분 80,000자만 첨부 문맥에 사용합니다.");
    } catch { setError("파일을 읽지 못했습니다. 암호화된 PDF 또는 손상된 파일인지 확인해 주세요."); }
    event.target.value = "";
  }
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const text = prompt.trim();
    if (!text || busy || !active) return;
    if (!auth?.currentUser || !functions) { setError("훈버스 로그인이 필요합니다."); return; }
    const chatId = active.id;
    const next = [...active.messages, { role: "user" as const, content: text, createdAt: Date.now() }];
    updateMessages(chatId, next); setPrompt(""); setBusy(true); setError("");
    try {
      const system = "당신은 캐봇, 창작과 학습을 돕는 한국어 추론형 AI다. 복잡한 질문은 목표와 조건을 파악하고, 여러 접근법을 비교한 뒤 근거가 있는 결론과 실행 단계를 구조화해 답하라. 내부 추론 원문을 노출하지 말고 핵심 근거·가정·결론만 설명하라. 아이디어 발상, 세계관 정리, 캐릭터 설계, 시놉시스, 대본, 장면 분할, 스토리보드, 이미지·영상 프롬프트, 작품 소개와 제작 계획을 돕는다. 공식 설정과 제안을 구분하고 모르는 사실은 지어내지 않는다. 필요한 정보가 부족하면 핵심 질문 하나를 한다. 저작권을 존중하고 특정 생존 작가나 스튜디오의 고유 스타일 복제 대신 일반적인 시각적 특징으로 제안한다. 미성년자에게 안전하고 연령에 적합하게 답한다.\\n\\n[창작 세계관 자료]\\n" + (lore.trim() || "아직 제공된 공식 세계관 자료가 없다.") + (attachmentText ? "\\n\\n[첨부 자료: " + attachmentName + "]\\n" + attachmentText : "");
      const call = httpsCallable<{ messages: Array<{ role: string; content: string }> }, { choices?: Array<{ message?: { content?: string } }> }>(functions, "cabotChat", { timeout: 120000 });
      const result = await call({ messages: [{ role: "system", content: system }, ...next.slice(-10).map((item) => ({ role: item.role, content: item.content }))] });
      const answer = result.data.choices?.[0]?.message?.content;
      updateMessages(chatId, [...next, { role: "assistant", content: typeof answer === "string" && answer.trim() ? answer.trim() : "답변을 생성하지 못했어요. 다시 시도해 주세요.", createdAt: Date.now() }]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError("캐봇 응답 오류: " + message);
    } finally { setBusy(false); }
  }
  function exportConversation() {
    if (!active) return;
    const body = active.messages.map((m) => (m.role === "user" ? "사용자\n" : "캐봇\n") + m.content).join("\n\n");
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = (active.title.replace(/[\\/:*?"<>|]/g, "_") || "caebot-chat") + ".txt"; anchor.click(); URL.revokeObjectURL(url);
  }
  const shortcuts = ["새 애니메이션 시놉시스 만들기", "주요 캐릭터 3명 설계하기", "대본을 장면별로 나누기", "이미지 생성 프롬프트 만들기"];

  return (
    <main className="caebot-page caebot-workspace">
      <header className="caebot-header">
        <Link href="/" className="caebot-back">← 훈버스로 나가기</Link>
        <div className="caebot-brand-lockup"><span className="caebot-brand-mark">✦</span><div><span className="caebot-eyebrow">CREATIVE AI WORKSPACE</span><h1>CAEBOT <small>창작 AI 스튜디오</small></h1><p>사용자 편의성 · 비용 걱정 없는 창작 환경</p></div></div>
        <nav className="caebot-service-nav"><Link href="/chatbot/about/">서비스 소개</Link><Link href="/frame-studio/">프레임 투 비디오</Link><Link href="/image-studio/">AI 이미지 생성</Link><Link href="/updates/">업데이트 로그</Link><Link href="/" className="caebot-home-link">훈버스 홈 ↗</Link></nav>
      </header>
      <section className="caebot-shell">
        <aside className={"caebot-sidebar " + (showHistory ? "is-open" : "")}>
          <button className="caebot-new-chat" onClick={newConversation}>＋ 새 창작 대화</button>
          <div className="caebot-history-heading"><b>대화 기록</b><span>{conversations.length}</span></div>
          <div className="caebot-history-list">{conversations.map((item) => <div className={"caebot-history-item " + (item.id === activeId ? "active" : "")} key={item.id}>
            <button onClick={() => { setActiveId(item.id); setShowHistory(false); }}><b>{item.title}</b><small>{new Date(item.updatedAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small></button>
            <button className="caebot-delete-chat" aria-label="대화 삭제" onClick={() => deleteConversation(item.id)}>×</button>
          </div>)}</div>
          <div className="caebot-sidebar-bottom"><span>이 기기에 자동 저장</span><small>브라우저 데이터 삭제 시 기록도 삭제됩니다.</small></div>
        </aside>
        <section className="caebot-main-chat">
          <div className="caebot-chat-toolbar"><button className="caebot-mobile-history" onClick={() => setShowHistory(!showHistory)}>☰ 기록</button><div><b>{active?.title ?? "새 창작 대화"}</b><small>{ready ? "● 캐봇 AI 서버 연결됨" : "○ 서버 연결 전"}</small></div><button onClick={exportConversation} disabled={!active}>대화 내보내기 ↓</button></div>
          <div className="caebot-messages">
            {!ready && <div className="caebot-model-welcome"><span>✦</span><h2>창작의 다음 장면을 함께 설계해요.</h2><p>훈버스 계정으로 로그인한 뒤 캐봇 AI 서버에 연결하면 대화할 수 있습니다.</p><button className="caebot-start" onClick={startLocalModel} disabled={busy}>{busy ? "모델 준비 중…" : "캐봇 AI 서버 연결"}</button><div className="caebot-progress"><span style={{ width: progress + "%" }}/></div><small>{status}</small></div>}
            {messages.map((message, index) => <article className={"caebot-message " + message.role} key={activeId + "-" + index}><b>{message.role === "assistant" ? "✦ CAEBOT" : "나"}</b><p>{message.content}</p></article>)}
            {busy && ready && <div className="caebot-thinking">캐봇이 창작 아이디어를 정리하고 있어요…</div>}<div ref={messagesEndRef}/>
          </div>
          {messages.length <= 1 && <div className="caebot-shortcuts" aria-label="추천 질문">{shortcuts.map((item) => <button type="button" key={item} onClick={() => setPrompt(item)}>{item} ↗</button>)}</div>}
          <form className="caebot-input" onSubmit={sendMessage}>
            <label className="caebot-file-button" title="PDF 또는 텍스트 자료 첨부">＋<input type="file" accept=".pdf,.txt,.md,.csv,.json,.xml,application/pdf,text/plain,text/markdown,text/csv,application/json,application/xml" onChange={handleFileChange}/></label>
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={ready ? "아이디어, 대본, 캐릭터, 장면에 대해 물어보세요…" : "AI 모델을 먼저 실행해 주세요."} rows={2} disabled={!ready || busy}/>
            <button type="submit" disabled={!ready || busy || !prompt.trim()} aria-label="메시지 전송">↑</button>
          </form>
          {attachmentName && <div className="caebot-attachment">첨부 자료: {attachmentName}<button type="button" onClick={() => { setAttachmentName(""); setAttachmentText(""); }}>삭제</button></div>}
          {error && <p className="caebot-error">{error}</p>}
          <div className="caebot-input-note">사용자 편의성을 위하여! · AI 추론은 인증된 캐봇 서버에서 처리됩니다.</div>
        </section>
        <aside className="caebot-tools-panel">
          <div><span className="caebot-eyebrow">CREATOR TOOLS</span><h2>창작 도구</h2><p>대화를 실제 제작 단계로 이어가세요.</p></div>
          <Link href="/image-studio/" className="caebot-tool-card"><span>✧</span><b>AI 이미지 자동 생성</b><small>프롬프트 + 참고 이미지 · 서버 연결</small></Link><Link href="/frame-studio/" className="caebot-tool-card"><span>▧</span><b>이미지 2장으로 영상 만들기</b><small>RIFE AI 프레임 보간 · 서버 추론</small></Link>
          <button className="caebot-tool-card" onClick={() => setPrompt("내 작품을 위한 세계관 바이블을 구성해 줘. 배경, 규칙, 역사, 주요 장소, 인물 관계를 표로 정리해 줘.")}><span>◇</span><b>세계관 설계</b><small>설정과 인물 관계 정리</small></button>
          <button className="caebot-tool-card" onClick={() => setPrompt("내 아이디어를 3막 구조의 시놉시스와 주요 장면 목록으로 발전시켜 줘.")}><span>▤</span><b>스토리 기획</b><small>시놉시스와 장면 구성</small></button>
          <button className="caebot-tool-card" onClick={() => setPrompt("아래 장면을 영상 제작용 스토리보드 표로 바꿔 줘. 컷 번호, 화면 구성, 인물 행동, 카메라, 배경, 대사, 길이를 포함해 줘.")}><span>▣</span><b>스토리보드 보조</b><small>컷·카메라·대사 정리</small></button>
          <div className="caebot-model-card"><b>캐봇 추론 서버</b><span>{activeModel}</span><small>WebLLM · WebGPU · 추론 모드</small><div className="caebot-progress"><span style={{ width: progress + "%" }}/></div><small>{status}</small></div>
        </aside>
      </section>
      <footer className="caebot-footer">CAEBOT · 독립 창작 AI 서비스 · AI 결과물은 창작자가 검토하고 확정해야 합니다.</footer>
    </main>
  );
}
