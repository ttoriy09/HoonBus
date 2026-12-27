"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { ChangeEvent, FormEvent } from "react";
import type { MLCEngine } from "@mlc-ai/web-llm";

type ChatMessage = { role: "user" | "assistant"; content: string };
const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";

export default function CaebotPage() {
  const engineRef = useRef<MLCEngine | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "안녕하세요! 저는 훈버스의 창작 세계관 대화 도우미 캐봇이에요. 세계관 설정이나 작품 속 인물·사건을 알려주시면 그 내용을 바탕으로 함께 이야기할게요. 아직 제공되지 않은 공식 설정은 사실처럼 만들지 않을게요." }
  ]);
  const [lore, setLore] = useState("");
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState("모델 미실행 · 기기에서 AI를 시작해 주세요.");
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentText, setAttachmentText] = useState("");

  async function startLocalModel() {
    if (busy || ready) return;
    setBusy(true); setError(""); setStatus("브라우저의 WebGPU 지원을 확인하고 있습니다…");
    try {
      if (!("gpu" in navigator)) throw new Error("이 브라우저 또는 기기는 WebGPU를 지원하지 않습니다. 최신 Chrome과 WebGPU 지원 기기에서 이용해 주세요.");
      setStatus("무료 오픈소스 모델을 기기에 준비하고 있습니다. 첫 실행에는 모델 다운로드와 저장 공간이 필요합니다.");
      const webllm = await import("@mlc-ai/web-llm");
      const engine = await webllm.CreateMLCEngine(MODEL_ID, {
        initProgressCallback: (report) => {
          setProgress(Math.round((report.progress ?? 0) * 100));
          setStatus(report.text || "기기에서 모델을 준비하고 있습니다…");
        }
      });
      engineRef.current = engine;
      setReady(true); setProgress(100); setStatus("준비 완료 · 대화 내용은 이 브라우저에서 처리됩니다.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message); setStatus("모델을 시작하지 못했습니다.");
    } finally { setBusy(false); }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 67 * 1024 * 1024) {
      setError("첨부 파일은 67MB 이하만 업로드할 수 있습니다.");
      event.target.value = "";
      return;
    }
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const supported = isPdf || /(text\/|application\/json|application\/xml)/i.test(file.type) || /\.(txt|md|csv|json|xml)$/i.test(file.name);
    if (!supported) {
      setError("현재는 PDF, TXT, MD, CSV, JSON, XML 파일을 지원합니다.");
      event.target.value = "";
      return;
    }
    try {
      let content = "";
      if (isPdf) {
        const { pdfjs } = await import("react-pdf");
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        const pages = Math.min(document.numPages, 30);
        const extracted: string[] = [];
        for (let pageNo = 1; pageNo <= pages; pageNo++) {
          const page = await document.getPage(pageNo);
          const textContent = await page.getTextContent();
          extracted.push(textContent.items.map((item) => "str" in item ? item.str : "").join(" "));
        }
        content = extracted.join("\n");
        if (document.numPages > pages) setError("PDF의 처음 30페이지만 읽었습니다.");
      } else {
        content = await file.text();
      }
      setAttachmentName(file.name);
      setAttachmentText(content.slice(0, 80000));
      if (content.length > 80000) setError("파일 내용이 길어 앞부분 80,000자만 대화에 첨부했습니다.");
    } catch {
      setError("파일을 읽지 못했습니다. 암호화된 PDF 또는 손상된 파일인지 확인해 주세요.");
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || !engineRef.current || busy) return;
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next); setPrompt(""); setBusy(true); setError("");
    try {
      const system = "당신은 훈버스의 창작 세계관 대화 도우미 캐봇이다. 한국어로 친절하고 명료하게 답한다. 공식 세계관 정보는 사용자가 제공한 설정 자료만 근거로 삼는다. 설정이 없거나 불명확하면 추측하지 말고 질문한다. 사용자가 제공한 세계관 문서와 설정을 요약·확장할 때 원문과 창작 제안을 구분한다. 미성년자에게 안전하고 연령에 적합한 답변을 한다.\n\n[사용자가 제공한 세계관 자료]\n" + (lore.trim() || "아직 제공된 공식 세계관 자료가 없다. 공식 설정을 임의로 만들어내지 말 것.") + (attachmentText ? "\n\n[첨부 파일: " + attachmentName + "]\n" + attachmentText : "");
      const response = await engineRef.current.chat.completions.create({
        messages: [
          { role: "system", content: system },
          ...next.slice(-12).map((item) => ({ role: item.role, content: item.content }))
        ],
        temperature: 0.7,
        max_tokens: 512
      });
      const answer = response.choices[0]?.message?.content;
      setMessages((items) => [...items, { role: "assistant", content: typeof answer === "string" ? answer : "답변을 생성하지 못했어요. 다시 시도해 주세요." }]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError("답변 생성 중 오류가 발생했습니다: " + message);
    } finally { setBusy(false); }
  }

  return (
    <main className="caebot-page">
      <header className="caebot-header">
        <Link href="/" className="caebot-back">← 훈버스로</Link>
        <div><span className="caebot-eyebrow">HOONVERSE CREATIVE UNIVERSE AI</span><h1>✦ 캐봇 <small>CAEBOT</small></h1><p>창작 세계관을 함께 탐험하는 기기 로컬 AI 대화 서비스</p></div>
        <span className="caebot-local-tag">기기 내 실행 · 무료 오픈소스</span><Link className="caebot-about-link" href="/chatbot/about/">캐봇 소개 ↗</Link>
      </header>
      <section className="caebot-layout">
        <aside className="caebot-settings">
          <h2>세계관 자료</h2>
          <p>대화에 참고할 작품 소개, 인물, 장소, 사건 설정을 입력하세요. 입력한 자료는 서버로 전송하지 않고 이 페이지의 대화 프롬프트에만 사용됩니다.</p>
          <textarea value={lore} onChange={(event) => setLore(event.target.value)} placeholder="예: 세계관 이름, 주요 인물, 배경, 공식 설정…" rows={9}/>
          <div className="caebot-model-card"><b>로컬 모델</b><span>Qwen2.5 0.5B · 4-bit</span><small>WebLLM / WebGPU</small></div>
          <button className="caebot-start" type="button" onClick={startLocalModel} disabled={busy || ready}>{ready ? "모델 실행 중" : busy ? "준비 중…" : "기기에서 AI 시작"}</button>
          <div className="caebot-progress"><span style={{ width: progress + "%" }}/></div>
          <small className="caebot-status">{status}</small>
          {error && <p className="caebot-error">{error}</p>}
          <p className="caebot-disclaimer">첫 실행에는 모델 파일 다운로드가 필요하며 기기 성능·저장 공간·WebGPU 지원 여부에 따라 실행되지 않을 수 있습니다. 대화는 계정이나 서버로 저장되지 않습니다.</p>
        </aside>
        <section className="caebot-chat">
          <div className="caebot-chat-title"><div><b>캐봇과 대화</b><small>{ready ? "● 로컬 AI 연결됨" : "○ 모델 시작 전"}</small></div><div className="caebot-chat-actions"><span className="caebot-history-soon">대화 내역 기록 · 출시 예정</span><button type="button" onClick={() => setMessages([{role:"assistant",content:"새 대화를 시작할게요. 세계관 자료를 바탕으로 질문해 주세요."}])}>대화 초기화</button></div></div>
          <div className="caebot-messages">
            {messages.map((message, index) => <article className={"caebot-message " + message.role} key={index}><b>{message.role === "assistant" ? "✦ 캐봇" : "나"}</b><p>{message.content}</p></article>)}
            {busy && ready && <div className="caebot-thinking">캐봇이 기기에서 답변을 만들고 있어요…</div>}
          </div>
          <form className="caebot-input" onSubmit={sendMessage}><label className="caebot-file-button" title="텍스트 파일 첨부">＋<input type="file" accept=".pdf,.txt,.md,.csv,.json,.xml,application/pdf,text/plain,text/markdown,text/csv,application/json,application/xml" onChange={handleFileChange} /></label><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={ready ? "세계관에 관해 질문해 보세요…" : "먼저 기기에서 AI를 시작해 주세요."} rows={2} disabled={!ready || busy}/><button type="submit" disabled={!ready || busy || !prompt.trim()} aria-label="메시지 전송">↑</button></form>{attachmentName && <div className="caebot-attachment">첨부됨: {attachmentName} <button type="button" onClick={() => {setAttachmentName("");setAttachmentText("");}}>삭제</button></div>}
        </section>
      </section>
      <footer className="caebot-footer">훈버스 캐봇 · AI 응답은 참고용이며 공식 설정 및 작품의 정본 여부는 창작자가 확인해야 합니다.</footer>
    </main>
  );
}
