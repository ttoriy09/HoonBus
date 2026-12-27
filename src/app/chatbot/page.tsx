"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { FormEvent } from "react";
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

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || !engineRef.current || busy) return;
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next); setPrompt(""); setBusy(true); setError("");
    try {
      const system = "당신은 훈버스의 창작 세계관 대화 도우미 캐봇이다. 한국어로 친절하고 명료하게 답한다. 공식 세계관 정보는 사용자가 제공한 설정 자료만 근거로 삼는다. 설정이 없거나 불명확하면 추측하지 말고 질문한다. 사용자가 제공한 세계관 문서와 설정을 요약·확장할 때 원문과 창작 제안을 구분한다. 미성년자에게 안전하고 연령에 적합한 답변을 한다.\n\n[사용자가 제공한 세계관 자료]\n" + (lore.trim() || "아직 제공된 공식 세계관 자료가 없다. 공식 설정을 임의로 만들어내지 말 것.");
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
        <span className="caebot-local-tag">기기 내 실행 · 무료 오픈소스</span>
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
          <div className="caebot-chat-title"><div><b>캐봇과 대화</b><small>{ready ? "● 로컬 AI 연결됨" : "○ 모델 시작 전"}</small></div><button type="button" onClick={() => setMessages([{role:"assistant",content:"새 대화를 시작할게요. 세계관 자료를 바탕으로 질문해 주세요."}])}>대화 초기화</button></div>
          <div className="caebot-messages">
            {messages.map((message, index) => <article className={"caebot-message " + message.role} key={index}><b>{message.role === "assistant" ? "✦ 캐봇" : "나"}</b><p>{message.content}</p></article>)}
            {busy && ready && <div className="caebot-thinking">캐봇이 기기에서 답변을 만들고 있어요…</div>}
          </div>
          <form className="caebot-input" onSubmit={sendMessage}><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={ready ? "세계관에 관해 질문해 보세요…" : "먼저 기기에서 AI를 시작해 주세요."} rows={2} disabled={!ready || busy}/><button type="submit" disabled={!ready || busy || !prompt.trim()}>전송 ↑</button></form>
        </section>
      </section>
      <footer className="caebot-footer">훈버스 캐봇 · AI 응답은 참고용이며 공식 설정 및 작품의 정본 여부는 창작자가 확인해야 합니다.</footer>
    </main>
  );
}
