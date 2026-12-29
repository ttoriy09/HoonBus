"use client";
import { useRef, useState } from "react";
import Link from "next/link";
const MODEL_URL = "https://huggingface.co/edgetools/rife/resolve/main/rife49.onnx";
type OrtSession = { inputNames: string[]; outputNames: string[]; run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: Float32Array; dims: number[] }>>; release?: () => Promise<void> };
type OrtModule = { InferenceSession: { create: (url: string, options: { executionProviders: string[]; graphOptimizationLevel?: string }) => Promise<OrtSession> }; Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown };
type Prepared = { tensor: unknown; width: number; height: number; paddedWidth: number; paddedHeight: number };
async function prepareImage(file: File, ort: OrtModule): Promise<Prepared> {
 const bitmap = await createImageBitmap(file); const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
 const width = Math.max(32, Math.round(bitmap.width * scale)); const height = Math.max(32, Math.round(bitmap.height * scale));
 const paddedWidth = Math.ceil(width / 32) * 32; const paddedHeight = Math.ceil(height / 32) * 32;
 const canvas = document.createElement("canvas"); canvas.width = paddedWidth; canvas.height = paddedHeight;
 const context = canvas.getContext("2d"); if (!context) throw new Error("이미지 처리용 캔버스를 만들 수 없습니다.");
 context.fillStyle = "black"; context.fillRect(0, 0, paddedWidth, paddedHeight); context.drawImage(bitmap, 0, 0, width, height); bitmap.close();
 const pixels = context.getImageData(0, 0, paddedWidth, paddedHeight).data; const plane = paddedWidth * paddedHeight; const data = new Float32Array(plane * 3);
 for (let i = 0; i < plane; i++) { data[i] = pixels[i * 4] / 255; data[plane + i] = pixels[i * 4 + 1] / 255; data[plane * 2 + i] = pixels[i * 4 + 2] / 255; }
 return { tensor: new ort.Tensor("float32", data, [1, 3, paddedHeight, paddedWidth]), width, height, paddedWidth, paddedHeight };
}
function outputToCanvas(data: Float32Array, width: number, height: number, paddedWidth: number, paddedHeight: number) {
 const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; const context = canvas.getContext("2d");
 if (!context) throw new Error("결과 프레임을 표시할 수 없습니다.");
 const pixels = context.createImageData(width, height); const plane = paddedWidth * paddedHeight;
 for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const source = y * paddedWidth + x; const target = (y * width + x) * 4;
  pixels.data[target] = Math.max(0, Math.min(255, Math.round(data[source] * 255)));
  pixels.data[target + 1] = Math.max(0, Math.min(255, Math.round(data[plane + source] * 255)));
  pixels.data[target + 2] = Math.max(0, Math.min(255, Math.round(data[plane * 2 + source] * 255))); pixels.data[target + 3] = 255;
 }
 context.putImageData(pixels, 0, 0); return canvas;
}
function preparedCanvas(prepared: Prepared) {
 const canvas = document.createElement("canvas"); canvas.width = prepared.width; canvas.height = prepared.height;
 const ctx = canvas.getContext("2d"); if (!ctx) return canvas;
 const data = (prepared.tensor as { data?: Float32Array }).data; if (!data) return canvas;
 const plane = prepared.paddedWidth * prepared.paddedHeight; const image = ctx.createImageData(prepared.width, prepared.height);
 for (let y = 0; y < prepared.height; y++) for (let x = 0; x < prepared.width; x++) { const src = y * prepared.paddedWidth + x; const dst = (y * prepared.width + x) * 4;
  image.data[dst] = data[src] * 255; image.data[dst + 1] = data[plane + src] * 255; image.data[dst + 2] = data[plane * 2 + src] * 255; image.data[dst + 3] = 255;
 }
 ctx.putImageData(image, 0, 0); return canvas;
}
export default function FrameStudioPage() {
 const startRef = useRef<HTMLInputElement>(null); const endRef = useRef<HTMLInputElement>(null); const canvasRef = useRef<HTMLCanvasElement>(null);
 const [startFile, setStartFile] = useState<File | null>(null); const [endFile, setEndFile] = useState<File | null>(null);
 const [startPreview, setStartPreview] = useState(""); const [endPreview, setEndPreview] = useState("");
 const [status, setStatus] = useState("두 장의 이미지를 선택한 뒤 AI 모델을 실행하세요."); const [progress, setProgress] = useState(0);
 const [busy, setBusy] = useState(false); const [modelReady, setModelReady] = useState(false); const [backend, setBackend] = useState("");
 const [videoUrl, setVideoUrl] = useState(""); const [error, setError] = useState(""); const [frameCount, setFrameCount] = useState(7); const [savedNotice, setSavedNotice] = useState("");
 const sessionRef = useRef<OrtSession | null>(null); const ortRef = useRef<OrtModule | null>(null);
 function chooseFile(which: "start" | "end", file?: File) {
  if (!file) return; if (!file.type.startsWith("image/")) { setError("JPG, PNG, WEBP 등 이미지 파일을 선택해 주세요."); return; }
  if (file.size > 15 * 1024 * 1024) { setError("이미지 한 장은 15MB 이하로 선택해 주세요."); return; }
  const url = URL.createObjectURL(file);
  if (which === "start") { if (startPreview) URL.revokeObjectURL(startPreview); setStartFile(file); setStartPreview(url); }
  else { if (endPreview) URL.revokeObjectURL(endPreview); setEndFile(file); setEndPreview(url); }
  setError(""); setVideoUrl("");
 }
 async function loadModel() {
  if (modelReady || busy) return; setBusy(true); setError(""); setStatus("기기에서 안정적인 WASM CPU 실행 환경을 준비하고 있습니다…");
  try {
   const wasm = await import("onnxruntime-web");
   (wasm.env as unknown as { wasm: { numThreads: number } }).wasm.numThreads = 1;
   const session = await wasm.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
   ortRef.current = wasm as unknown as OrtModule; sessionRef.current = session as unknown as OrtSession; setBackend("WASM CPU · 기기 내 실행");
   setModelReady(true); setStatus("RIFE 모델 준비 완료 · 사용자 기기의 CPU에서 실행합니다. GPUBuffer 오류를 피하기 위해 WebGPU를 기본 사용하지 않습니다.");
  } catch (cause) { setError("기기에서 모델을 불러오지 못했습니다. 네트워크·저장 공간·브라우저 호환성을 확인해 주세요. " + (cause instanceof Error ? cause.message : String(cause))); setStatus("모델 준비 실패"); }
  finally { setBusy(false); }
 }
 async function saveBlobLocally(blob: Blob) {
  await new Promise<void>((resolve, reject) => {
   const request = indexedDB.open("caebot-local-creative-assets", 1);
   request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains("videos")) db.createObjectStore("videos", { keyPath: "id" }); };
   request.onerror = () => reject(request.error ?? new Error("기기 저장소를 열 수 없습니다."));
   request.onsuccess = () => {
    const db = request.result; const tx = db.transaction("videos", "readwrite");
    tx.objectStore("videos").put({ id: "video-" + Date.now(), name: "caebot-interpolated.webm", type: blob.type, size: blob.size, createdAt: Date.now(), blob });
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("기기 저장소에 저장하지 못했습니다.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("기기 저장 작업이 취소되었습니다.")); };
   };
  });
 }
 async function runDeviceSelfTest() {
  if (!sessionRef.current || !ortRef.current || busy) return;
  setBusy(true); setError(""); setProgress(0); setStatus("기기 자체 테스트: 테스트 프레임을 생성하고 모델 추론을 확인합니다…");
  try {
   const model = sessionRef.current; const ort = ortRef.current; const width = 512; const height = 512; const plane = width * height;
   const first = new Float32Array(plane * 3); const second = new Float32Array(plane * 3);
   for (let i = 0; i < plane; i++) { first[i] = 0.15; first[plane+i] = 0.3; first[plane*2+i] = 0.55; second[i] = 0.55; second[plane+i] = 0.3; second[plane*2+i] = 0.15; }
   const input0 = model.inputNames.find((n) => n.toLowerCase().includes("img0")) ?? model.inputNames[0];
   const input1 = model.inputNames.find((n) => n.toLowerCase().includes("img1")) ?? model.inputNames[1];
   const timeName = model.inputNames.find((n) => n.toLowerCase().includes("time")) ?? model.inputNames[2];
   const result = await model.run({ [input0]: new ort.Tensor("float32", first, [1,3,height,width]), [input1]: new ort.Tensor("float32", second, [1,3,height,width]), [timeName]: new ort.Tensor("float32", new Float32Array([0.5]), [1]) });
   const output = result[model.outputNames[0]];
   if (!output?.data || !output.dims?.length) throw new Error("모델 출력 텐서가 비어 있습니다.");
   const outputLength = output.data.length; if (!outputLength) throw new Error("중간 프레임 데이터가 생성되지 않았습니다.");
   setProgress(100); setStatus("기기 자체 테스트 통과 · 모델 추론 및 출력 텐서 확인 완료 · " + outputLength.toLocaleString() + "개 값");
  } catch (cause) {
   const message = cause instanceof Error ? cause.message : String(cause);
   setError("기기 자체 테스트 실패: " + message + " · WebGPU mapAsync 오류를 피하도록 CPU 실행 중인지 확인해 주세요.");
   setStatus("자체 테스트 실패");
  } finally { setBusy(false); }
 }
 async function generateVideo() {
  if (!startFile || !endFile || !sessionRef.current || !ortRef.current || busy) return;
  setBusy(true); setError(""); setProgress(0); setVideoUrl("");
  try {
   setStatus("두 이미지를 기기 메모리에 불러오고 있습니다…");
   const [a, b] = await Promise.all([prepareImage(startFile, ortRef.current), prepareImage(endFile, ortRef.current)]);
   if (a.paddedWidth !== b.paddedWidth || a.paddedHeight !== b.paddedHeight) throw new Error("두 이미지의 비율과 크기를 맞추는 중 문제가 발생했습니다. 비슷한 비율의 이미지를 사용해 주세요.");
   const model = sessionRef.current; const ort = ortRef.current; const outputFrames: HTMLCanvasElement[] = [];
   const input0 = model.inputNames.find((n) => n.toLowerCase().includes("img0")) ?? model.inputNames[0];
   const input1 = model.inputNames.find((n) => n.toLowerCase().includes("img1")) ?? model.inputNames[1];
   const timeName = model.inputNames.find((n) => n.toLowerCase().includes("time")) ?? model.inputNames[2]; const outputName = model.outputNames[0];
   for (let i = 1; i <= frameCount; i++) {
    setStatus("AI 중간 프레임 생성 중 · " + i + " / " + frameCount);
    const result = await model.run({ [input0]: a.tensor, [input1]: b.tensor, [timeName]: new ort.Tensor("float32", new Float32Array([i / (frameCount + 1)]), [1]) });
    const output = result[outputName]; if (!output?.data) throw new Error("RIFE 모델 출력 프레임을 찾을 수 없습니다.");
    outputFrames.push(outputToCanvas(output.data, a.width, a.height, a.paddedWidth, a.paddedHeight)); setProgress(Math.round(i / frameCount * 70));
   }
   const canvas = canvasRef.current; if (!canvas) throw new Error("영상 캔버스를 찾을 수 없습니다.");
   canvas.width = a.width; canvas.height = a.height; const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("영상 캔버스를 초기화할 수 없습니다.");
   if (!("MediaRecorder" in window) || !canvas.captureStream) throw new Error("이 브라우저는 WebM 영상 녹화를 지원하지 않습니다.");
   const stream = canvas.captureStream(12); const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
   const recorder = new MediaRecorder(stream, { mimeType: mime }); const chunks: BlobPart[] = [];
   const stopped = new Promise<Blob>((resolve, reject) => { recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); }; recorder.onerror = () => reject(new Error("브라우저 영상 인코딩에 실패했습니다.")); recorder.onstop = () => resolve(new Blob(chunks, { type: mime })); });
   recorder.start(); const frames = [preparedCanvas(a), ...outputFrames, preparedCanvas(b)];
   for (let i = 0; i < frames.length; i++) { ctx.drawImage(frames[i], 0, 0, a.width, a.height); await new Promise((resolve) => window.setTimeout(resolve, 100)); setProgress(70 + Math.round((i + 1) / frames.length * 30)); }
   recorder.stop(); const blob = await stopped; stream.getTracks().forEach((track) => track.stop()); if (!blob.size) throw new Error("생성된 영상 파일이 비어 있습니다.");
   const url = URL.createObjectURL(blob); setVideoUrl(url); setStatus("영상 생성 완료 · 기기 저장소에 보관 중입니다…"); try { await saveBlobLocally(blob); setSavedNotice("생성한 WebM 파일을 이 기기의 브라우저 저장소에 보관했습니다. 다운로드 링크로 별도 파일 저장도 가능합니다."); setStatus("영상 생성 및 기기 저장소 보관 완료 · WebM"); } catch (storageError) { setSavedNotice("영상 생성은 완료됐지만 브라우저 저장소 보관에 실패했습니다. 아래 다운로드 버튼으로 파일을 저장해 주세요. " + (storageError instanceof Error ? storageError.message : String(storageError))); setStatus("영상 생성 완료 · 다운로드로 저장해 주세요."); }
  } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setStatus("영상 생성에 실패했습니다."); }
  finally { setBusy(false); }
 }
 return <main className="caebot-page caebot-frame-page">
  <header className="caebot-header"><Link href="/" className="caebot-back">← 훈버스로 나가기</Link><div className="caebot-brand-lockup"><span className="caebot-brand-mark">▧</span><div><span className="caebot-eyebrow">LOCAL AI VIDEO TOOL</span><h1>FRAME TO VIDEO <small>이미지 보간 작업실</small></h1><p>두 장의 이미지 사이를 AI 중간 프레임으로 연결합니다.</p></div></div><nav className="caebot-service-nav"><Link href="/chatbot/">캐봇 채팅</Link><Link href="/updates/">업데이트 로그</Link><Link href="/">훈버스 홈 ↗</Link></nav></header>
  <section className="caebot-frame-content">
   <div className="caebot-frame-intro"><span className="caebot-eyebrow">RIFE 4.9 · ONNX RUNTIME WEB</span><h2>시작과 끝을 정하면,<br/><em>중간 움직임은 AI가 채웁니다.</em></h2><p>두 이미지의 인물·배경·구도가 서로 가까울수록 자연스러운 결과를 얻기 쉽습니다. 모든 프레임 추론과 영상 인코딩은 현재 브라우저에서 실행됩니다.</p></div>
   <div className="caebot-frame-upload-grid">
    <button className="caebot-frame-upload" onClick={() => startRef.current?.click()}><span>01 · START FRAME</span>{startPreview ? <img src={startPreview} alt="시작 프레임 미리보기"/> : <b>＋ 시작 이미지 선택</b>}<small>{startFile?.name ?? "JPG · PNG · WEBP / 최대 15MB"}</small></button>
    <button className="caebot-frame-upload" onClick={() => endRef.current?.click()}><span>02 · END FRAME</span>{endPreview ? <img src={endPreview} alt="끝 프레임 미리보기"/> : <b>＋ 끝 이미지 선택</b>}<small>{endFile?.name ?? "JPG · PNG · WEBP / 최대 15MB"}</small></button>
    <input ref={startRef} hidden type="file" accept="image/*" onChange={(e) => chooseFile("start", e.target.files?.[0])}/><input ref={endRef} hidden type="file" accept="image/*" onChange={(e) => chooseFile("end", e.target.files?.[0])}/>
   </div>
   <div className="caebot-frame-controls"><label>중간 프레임 수<select value={frameCount} onChange={(e) => setFrameCount(Number(e.target.value))} disabled={busy}><option value={3}>3개 · 빠른 테스트</option><option value={7}>7개 · 기본</option><option value={15}>15개 · 부드러운 연결</option></select></label><button className="caebot-start" onClick={loadModel} disabled={busy || modelReady}>{busy ? "준비 중…" : modelReady ? "RIFE 모델 준비 완료" : "기기에서 RIFE 모델 불러오기"}</button><button className="caebot-start" onClick={runDeviceSelfTest} disabled={!modelReady || busy}>기기 자체 테스트</button><button className="caebot-generate" onClick={generateVideo} disabled={!modelReady || !startFile || !endFile || busy}>{busy ? "AI 처리 중…" : "✦ 중간 프레임 생성 및 영상 만들기"}</button></div>
   <div className="caebot-frame-status"><div className="caebot-progress"><span style={{ width: progress + "%" }}/></div><p>{status}</p><small>{backend ? "실행 환경: " + backend : "안정성을 위해 WASM CPU 사용 · 사용자 기기에서만 추론"}</small>{error && <p className="caebot-error">{error}</p>}</div>
   <div className="caebot-frame-result"><h3>생성된 영상</h3>{videoUrl ? <><video controls playsInline src={videoUrl}/><a className="caebot-start" href={videoUrl} download="caebot-interpolated.webm">영상 파일 다운로드 ↓</a>{savedNotice && <p>{savedNotice}</p>}</> : <p>AI 처리가 완료되면 이곳에서 미리보기와 WebM 저장 링크가 표시됩니다.</p>}</div>
   <canvas ref={canvasRef} className="caebot-hidden-canvas"/>
   <div className="caebot-frame-notice"><b>기기 내 처리 안내</b><p>RIFE 모델 파일은 최초 실행 시 Hugging Face에서 내려받습니다. 이미지와 생성 프레임은 서비스 서버로 전송하지 않습니다. 고해상도 이미지나 메모리가 적은 기기에서는 속도가 느리거나 실행이 중단될 수 있습니다. 현재 출력은 영상·음성 없는 WebM이며 오디오는 포함하지 않습니다.</p><p>생성 영상은 IndexedDB 기기 저장소에 보관됩니다. 브라우저 데이터 삭제 또는 저장공간 정리 시 함께 삭제될 수 있으므로 중요한 결과물은 다운로드해 별도 보관하세요.</p><p>모델 출처: <a href="https://huggingface.co/edgetools/rife" target="_blank" rel="noreferrer">RIFE 4.9 ONNX · MIT 라이선스</a></p></div>
  </section><footer className="caebot-footer">CAEBOT Frame Studio · 모든 처리는 사용자 기기에서 실행됩니다.</footer>
 </main>;
}
