"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "@/lib/firebase";
import type { User } from "firebase/auth";

const MODEL_ID = "unsloth/Qwen-Image-2.1-Turbo-GGUF";
const DB_NAME = "hoonverse-local-image-gallery";

type GeneratedImage = { id: string; blob: Blob; prompt: string; createdAt: number };
type ImagePipeline = {
  enable_model_cpu_offload?: () => void;
  dispose?: () => Promise<void>;
  (options: Record<string, unknown>): Promise<{ images: Array<{ toBlob: () => Promise<Blob> }> }>;
};

function openGallery(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("기기 저장소를 열 수 없습니다."));
  });
}

async function saveImage(blob: Blob, prompt: string): Promise<void> {
  const db = await openGallery();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("images", "readwrite");
    tx.objectStore("images").put({ id: "image-" + Date.now(), blob, prompt, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("이미지를 기기에 저장하지 못했습니다."));
    tx.onabort = () => reject(tx.error ?? new Error("이미지 저장이 취소되었습니다."));
  });
  db.close();
}

export default function ImageStudioPage() {
  const pipelineRef = useRef<ImagePipeline | null>(null);
  const [prompt, setPrompt] = useState("");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState("");
  const [modelReady, setModelReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("모델을 준비하면 이미지 생성 작업을 시작할 수 있습니다.");
  const [error, setError] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [saved, setSaved] = useState(false);
  const [executionMode, setExecutionMode] = useState<"local" | "colab">("colab");
  const [user, setUser] = useState<User | null>(null);
  const [workerUrl, setWorkerUrl] = useState("");
  const [workerKey, setWorkerKey] = useState("");
  const [workerBusy, setWorkerBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState("Colab 서버 연결 상태를 확인해 주세요.");

  useEffect(() => { if (!auth) return; return onAuthStateChanged(auth, (nextUser) => setUser(nextUser)); }, []);
  useEffect(() => () => {
    if (referencePreview) URL.revokeObjectURL(referencePreview);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [referencePreview, resultUrl]);
  useEffect(() => () => { const pipeline = pipelineRef.current; pipelineRef.current = null; if (pipeline?.dispose) void pipeline.dispose().catch(() => undefined); }, []);

  function chooseReference(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("참고 파일은 PNG, JPG, WEBP 이미지로 선택해 주세요."); return; }
    if (file.size > 12 * 1024 * 1024) { setError("참고 이미지는 12MB 이하로 선택해 주세요."); return; }
    if (referencePreview) URL.revokeObjectURL(referencePreview);
    setReferenceFile(file);
    setReferencePreview(URL.createObjectURL(file));
    setError("");
  }

  async function loadModel() {
    if (busy || modelReady) return;
    setBusy(true); setError(""); setProgress(0);
    try {
      if (!("gpu" in navigator)) throw new Error("이 브라우저는 WebGPU를 지원하지 않습니다. 최신 Chrome 계열 브라우저에서 확인해 주세요.");
      setStatus("기기 GPU가 모델을 실행할 수 있는지 확인하고 있습니다…");
      const library = await import("@huggingface/diffusers");
      const availability = await library.QwenImage21Pipeline.checkAvailability(MODEL_ID);
      if (!availability.ok) throw new Error(availability.reason || "이 기기의 GPU에서 모델을 실행할 수 없습니다.");
      setStatus("Qwen Image 2.1 Turbo 모델을 다운로드하고 있습니다. 최초 다운로드는 약 9.3GB이며 네트워크와 저장 공간이 필요합니다.");
      const pipeline = await library.QwenImage21Pipeline.from_pretrained(MODEL_ID);
      pipeline.enable_model_cpu_offload();
      pipelineRef.current = pipeline as unknown as ImagePipeline;
      setModelReady(true); setProgress(100);
      setStatus("모델 준비 완료 · 이후 이미지 추론은 브라우저와 기기 GPU에서 실행됩니다.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("모델 준비에 실패했습니다. 기기 GPU 메모리와 브라우저 호환성을 확인해 주세요.");
    } finally { setBusy(false); }
  }

  async function generate() {
    const pipeline = pipelineRef.current;
    if (!prompt.trim() || !pipeline || busy) return;
    setBusy(true); setError(""); setSaved(false); setProgress(5);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultUrl("");
    try {
      let image: ImageData | undefined;
      if (referenceFile) {
        setStatus("참고 이미지를 기기에서 전처리하고 있습니다…");
        const bitmap = await createImageBitmap(referenceFile);
        const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(64, Math.round(bitmap.width * scale));
        canvas.height = Math.max(64, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("참고 이미지를 처리할 수 없습니다.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        image = context.getImageData(0, 0, canvas.width, canvas.height);
      }
      setProgress(20); setStatus("이미지를 생성하고 있습니다. 기기 성능에 따라 시간이 걸릴 수 있습니다…");
      const { Generator } = await import("@huggingface/diffusers");
      const options: Record<string, unknown> = {
        prompt: prompt.trim(),
        height: 768,
        width: 768,
        num_inference_steps: 8,
        generator: new Generator().manual_seed(Math.floor(Math.random() * 1000000))
      };
      if (image) options.image = image;
      const output = await pipeline(options);
      if (!output.images[0]) throw new Error("모델에서 이미지 결과를 받지 못했습니다.");
      const blob = await output.images[0].toBlob();
      const url = URL.createObjectURL(blob);
      setResultUrl(url); setProgress(100); setStatus("생성 완료 · 결과 이미지를 기기에 저장할 수 있습니다.");
      try { await saveImage(blob, prompt.trim()); setSaved(true); }
      catch { setStatus("이미지 생성은 완료했지만 자동 저장에 실패했습니다. 아래 저장 버튼으로 내려받아 주세요."); }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(/GPUBuffer|mapAsync|device lost/i.test(message) ? "GPU 메모리 처리 중 오류가 발생했습니다. 캐봇의 언어 모델과 이미지 생성 모델은 GPU 메모리를 공유할 수 있습니다. 다른 AI 세션을 종료하고 페이지를 새로고침한 뒤 다시 시도해 주세요." : message);
      setStatus("이미지 생성에 실패했습니다.");
    } finally { setBusy(false); }
  }

  async function connectColabWorker() {
    if (!user || user.email !== "hanchaeho0914@gmail.com") { setError("Colab 서버 연결 설정은 훈버스 소유자 계정만 할 수 있습니다."); return; }
    if (!functions) { setError("Firebase Functions 설정이 없습니다."); return; }
    if (!workerUrl.trim() || workerKey.trim().length < 24) { setError("Colab HTTPS 주소와 24자 이상의 API 키를 입력해 주세요."); return; }
    setWorkerBusy(true); setError(""); setCloudStatus("서버 연결 정보를 등록하고 있습니다…");
    try { const register = httpsCallable(functions, "registerColabImageWorker"); await register({ endpoint: workerUrl.trim(), apiKey: workerKey.trim() }); setWorkerKey(""); setCloudStatus("Colab 서버 연결 정보가 등록되었습니다."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "서버 등록에 실패했습니다."); setCloudStatus("서버 연결 정보를 등록하지 못했습니다."); }
    finally { setWorkerBusy(false); }
  }

  async function checkColabWorker() {
    if (!user || !functions) { setError("훈버스 로그인과 Firebase 연결이 필요합니다."); return; }
    setWorkerBusy(true); setError(""); setCloudStatus("Colab 서버 상태를 확인하고 있습니다…");
    try {
      const check = httpsCallable(functions, "checkColabImageWorker");
      const response = await check({});
      const data = response.data as { online?: boolean; configured?: boolean; model?: string; gpu?: boolean };
      setCloudStatus(data.online ? "연결 정상 · " + (data.model || "SD-Turbo") + (data.gpu ? " · GPU 사용 가능" : " · GPU 미확인") : data.configured ? "서버 정보는 등록됐지만 Colab 세션에 연결할 수 없습니다." : "서버가 아직 등록되지 않았습니다.");
    } catch (cause) {
      setCloudStatus("서버 상태 확인 실패");
      setError(cause instanceof Error ? cause.message : "서버 상태를 확인하지 못했습니다.");
    } finally { setWorkerBusy(false); }
  }

  async function generateWithColab() {
    if (!user) { setError("이미지 생성 전에 훈버스에 로그인해 주세요."); return; }
    if (!functions) { setError("Firebase Functions에 연결할 수 없습니다."); return; }
    if (prompt.trim().length < 3) { setError("이미지 설명을 3자 이상 입력해 주세요."); return; }
    setBusy(true); setError(""); setSaved(false); setProgress(10); setCloudStatus("Cloudflare 터널을 통해 Colab GPU 서버에 생성 작업을 요청하고 있습니다…");
    if (resultUrl) URL.revokeObjectURL(resultUrl); setResultUrl("");
    try {
      const call = httpsCallable(functions, "generateImageOnColab", { timeout: 240000 });
      const response = await call({ prompt: prompt.trim(), width: 512, height: 512 });
      const data = response.data as { image?: string; mimeType?: string; model?: string };
      if (!data.image || data.image.length > 12000000) throw new Error("서버가 유효하지 않거나 너무 큰 이미지 결과를 반환했습니다.");
      const binary = atob(data.image); const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || "image/png" }); const url = URL.createObjectURL(blob);
      setResultUrl(url); setProgress(100); setCloudStatus("생성 완료 · " + (data.model || "SD-Turbo"));
      try { await saveImage(blob, prompt.trim()); setSaved(true); } catch { setCloudStatus("생성은 완료했지만 자동 저장에 실패했습니다. 이미지 저장 버튼을 이용해 주세요."); }
    } catch (cause) { const message = cause instanceof Error ? cause.message : String(cause); setError(message.includes("deadline-exceeded") ? "생성 시간이 초과되었습니다. Colab 모델 로딩 상태를 확인해 주세요." : message); setCloudStatus("생성 요청에 실패했습니다. Colab 세션을 확인해 주세요."); }
    finally { setBusy(false); }
  }
  async function downloadResult() {
    if (!resultUrl) return;
    const anchor = document.createElement("a");
    anchor.href = resultUrl; anchor.download = "hoonverse-ai-image.png"; anchor.click();
  }

  const testPrompt = "밝고 따뜻한 2D TV 애니메이션 배경화, 구름이 둥실 떠 있는 초록 언덕 위 작은 시계탑, 봄 햇살, 파스텔 색감, 넓은 구도, 인물 없음.";

  return (
    <main className="image-studio-page">
      <header className="image-studio-header">
        <Link href="/" className="image-studio-back">← 훈버스로</Link>
        <div><span className="image-studio-eyebrow">HOONVERSE · ON-DEVICE CREATIVE LAB</span><h1>AI 이미지 스튜디오</h1><p>프롬프트와 참고 이미지를 사용해 나만의 창작 이미지를 만드세요.</p></div>
        <nav><Link href="/chatbot/">캐봇 AI</Link><Link href="/frame-studio/">프레임 투 비디오</Link></nav>
      </header>

      <section className="image-studio-layout">
        <div className="image-studio-panel">
          <div className="image-studio-section-title"><span>01</span><div><b>이미지 설명</b><small>원하는 장면을 구체적으로 적어 주세요.</small></div></div>
          <label className="image-studio-field">생성 프롬프트<textarea value={prompt} onChange={event => setPrompt(event.target.value)} rows={6} maxLength={1800} placeholder="예: 푸른 하늘 아래 작은 시계탑이 서 있는 초록 언덕, 따뜻한 봄 햇살, 부드러운 파스텔 색감, 2D 애니메이션 배경화."/></label>
          <div className="image-studio-test"><b>테스트 프롬프트 1개</b><p>{testPrompt}</p><button type="button" onClick={() => setPrompt(testPrompt)}>테스트 문장 사용</button></div>
          <div className="image-studio-section-title"><span>02</span><div><b>참고 이미지</b><small>선택 사항 · 이미지 한 장 · 최대 12MB</small></div></div>
          <label className="image-studio-upload">＋ 참고 이미지 선택<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => chooseReference(event.target.files?.[0])}/></label>
          {referencePreview && <div className="image-studio-reference"><img src={referencePreview} alt="참고 이미지 미리보기"/><div><b>{referenceFile?.name}</b><button type="button" onClick={() => { setReferenceFile(null); setReferencePreview(""); }}>참고 이미지 제거</button></div></div>}
          <div className="image-studio-section-title"><span>03</span><div><b>실행 환경 선택</b><small>비용이 발생하지 않는 두 가지 방식</small></div></div>
          <div className="image-studio-mode-switch">
            <button type="button" className={executionMode === "local" ? "active" : ""} onClick={() => { setExecutionMode("local"); setError(""); }}>내 기기에서 실행</button>
            <button type="button" className={executionMode === "colab" ? "active" : ""} onClick={() => { setExecutionMode("colab"); setError(""); }}>Colab 무료 클라우드</button>
          </div>
          {executionMode === "local" ? <>
            <div className="image-studio-model"><b>Qwen Image 2.1 Turbo</b><span>모델 파일 약 9.3GB · WebGPU</span><p>첫 실행에 대용량 모델을 내려받습니다. 생성은 기기에서 처리하며 서버 GPU 비용은 없습니다. 스마트폰은 메모리와 발열 때문에 매우 느리거나 실행되지 않을 수 있습니다.</p><button type="button" onClick={loadModel} disabled={busy || modelReady}>{busy && !modelReady ? "모델 준비 중…" : modelReady ? "모델 준비 완료" : "기기에 모델 준비"}</button></div>
            <div className="image-studio-progress"><span style={{width: progress + "%"}}/></div><small className="image-studio-status">{status}</small>
            {error && <p className="image-studio-error">{error}</p>}
            <button className="image-studio-generate" type="button" onClick={generate} disabled={!modelReady || busy || !prompt.trim()}>{busy && modelReady ? "이미지 생성 중…" : "✦ 이미지 생성하기"}</button>
          </> : <div className="image-studio-cloud">
            <b>Google Colab T4 GPU 이미지 생성</b>
            <p>Colab 노트북에서 SD-Turbo 서버를 실행하고 Cloudflare Quick Tunnel로 연결합니다. ngrok 계정이나 인증 토큰은 필요하지 않습니다. 무료 Colab 세션이 종료되면 서버 연결도 끊깁니다.</p>
            <a href="https://colab.research.google.com/github/ttoriy09/HoonBus/blob/feature/firebase-foundation/notebooks/hoonverse-free-colab-image-studio.ipynb" target="_blank" rel="noreferrer">HOONVERSE Colab 이미지 제작실 열기 ↗</a>
            {user?.email === "hanchaeho0914@gmail.com" && <div className="image-studio-worker-setup">
              <b>운영자 서버 연결 설정</b>
              <label>Colab Cloudflare HTTPS 주소<input value={workerUrl} onChange={event => setWorkerUrl(event.target.value)} placeholder="https://xxxx.trycloudflare.com" autoComplete="off"/></label>
              <label>Colab API 키<input type="password" value={workerKey} onChange={event => setWorkerKey(event.target.value)} placeholder="Colab에서 자동 발급된 API 키" autoComplete="new-password"/></label>
              <button type="button" onClick={connectColabWorker} disabled={workerBusy}>{workerBusy ? "등록 중…" : "서버 연결 정보 등록"}</button>
              <button type="button" onClick={checkColabWorker} disabled={workerBusy}>서버 상태 확인</button>
              <small>API 키는 브라우저에 저장하지 않고 인증된 서버 함수로 전달합니다. Cloudflare 임시 주소와 API 키는 Colab 런타임이 재시작되면 바뀌므로 다시 등록해야 합니다.</small>
            </div>}
            {!user && <small>이미지 생성은 훈버스 로그인 후 이용할 수 있습니다.</small>}
            <button className="image-studio-generate" type="button" onClick={generateWithColab} disabled={busy || !user || !prompt.trim()}>{busy ? "Colab GPU 생성 중…" : "✦ Colab에서 이미지 생성"}</button>
            <small className="image-studio-status">{cloudStatus}</small>
            {error && <p className="image-studio-error">{error}</p>}
            <small>현재 Colab 연결은 텍스트→이미지 생성부터 지원합니다. 참고 이미지 편집은 후속 연결 대상입니다.</small>
          </div>}
        </div>

        <div className="image-studio-preview-panel">
          <div className="image-studio-preview-heading"><span>OUTPUT PREVIEW</span><b>생성 결과</b></div>
          {resultUrl ? <div className="image-studio-result"><img src={resultUrl} alt="AI 생성 결과"/><p>{saved ? "이 기기의 브라우저 저장소에 보관했습니다." : "결과를 내려받아 보관해 주세요."}</p><button type="button" onClick={downloadResult}>이미지 저장 ↓</button></div> : <div className="image-studio-empty"><span>✧</span><b>당신의 아이디어가 이미지가 됩니다.</b><p>모델을 준비하고 프롬프트를 입력한 다음 생성 버튼을 눌러 주세요.</p></div>}
          <div className="image-studio-privacy"><b>기기 내 처리 안내</b><p>모델 파일은 최초 실행 시 내려받고 브라우저 캐시에 보관됩니다. 프롬프트와 참고 이미지는 로컬에서 처리되며, 생성 결과는 이 기기의 IndexedDB에 저장됩니다. 브라우저 데이터를 삭제하면 저장된 이미지가 사라질 수 있습니다.</p></div>
        </div>
      </section>
      <footer className="image-studio-footer">HOONVERSE IMAGE STUDIO · OPEN SOURCE · ON-DEVICE INFERENCE</footer>
    </main>
  );
}
