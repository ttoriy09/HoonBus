import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();
const OWNER_EMAIL = "hanchaeho0914@gmail.com";
const CONFIG_REF = db.collection("systemConfig").doc("colabImageWorker");

function requireUser(request: any) {
  if (!request.auth) throw new HttpsError("unauthenticated", "훈버스 로그인이 필요합니다.");
  return request.auth;
}
function requireOwner(request: any) {
  const auth = requireUser(request);
  if (String(auth.token.email ?? "").toLowerCase() !== OWNER_EMAIL) throw new HttpsError("permission-denied", "이미지 서버 설정은 훈버스 소유자만 변경할 수 있습니다.");
  return auth;
}
function normalizeEndpoint(value: unknown): string {
  if (typeof value !== "string" || value.length > 300) throw new HttpsError("invalid-argument", "서버 주소가 올바르지 않습니다.");
  let parsed: URL;
  try { parsed = new URL(value.trim()); } catch { throw new HttpsError("invalid-argument", "HTTPS 서버 주소를 입력해 주세요."); }
  const host = parsed.hostname.toLowerCase();
  const allowed = ["trycloudflare.com", "ngrok-free.app", "ngrok.app", "ngrok.io"];
  if (parsed.protocol !== "https:" || !allowed.some((domain) => host === domain || host.endsWith("." + domain))) throw new HttpsError("invalid-argument", "HTTPS Cloudflare Quick Tunnel 또는 ngrok 주소만 등록할 수 있습니다.");
  return parsed.origin.replace(/\/$/, "");
}

export const registerColabImageWorker = onCall({ region: "asia-northeast3", maxInstances: 2 }, async (request) => {
  const owner = requireOwner(request);
  const endpoint = normalizeEndpoint(request.data?.endpoint);
  const apiKey = request.data?.apiKey;
  if (typeof apiKey !== "string" || apiKey.trim().length < 24 || apiKey.length > 256) throw new HttpsError("invalid-argument", "API 키는 24자 이상 256자 이하여야 합니다.");
  await CONFIG_REF.set({ endpoint, apiKey: apiKey.trim(), enabled: true, updatedAt: FieldValue.serverTimestamp(), updatedBy: owner.uid });
  return { success: true };
});

export const generateImageOnColab = onCall({ region: "asia-northeast3", timeoutSeconds: 240, memory: "1GiB", maxInstances: 3 }, async (request) => {
  const auth = requireUser(request);
  const prompt = typeof request.data?.prompt === "string" ? request.data.prompt.trim() : "";
  const width = Number(request.data?.width ?? 512);
  const height = Number(request.data?.height ?? 512);
  if (prompt.length < 3 || prompt.length > 1200) throw new HttpsError("invalid-argument", "이미지 설명은 3~1,200자로 입력해 주세요.");
  if (width !== 512 || height !== 512) throw new HttpsError("invalid-argument", "현재 이미지 크기는 512×512만 지원합니다.");
  const blocked = ["sexual", "porn", "nude", "explicit", "자위", "성행위", "노골적 성", "아동 성착취"];
  if (blocked.some((term) => prompt.toLowerCase().includes(term))) throw new HttpsError("invalid-argument", "이 요청은 이미지 제작 정책에 따라 처리할 수 없습니다.");
  const config = await CONFIG_REF.get();
  if (!config.exists || config.data()?.enabled !== true) throw new HttpsError("unavailable", "Colab 이미지 서버가 아직 등록되지 않았습니다.");
  const { endpoint, apiKey } = config.data() as { endpoint: string; apiKey: string };
  const limitRef = db.collection("imageGenerationLimits").doc(auth.uid);
  const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(limitRef);
    const count = snap.exists && snap.data()?.day === day ? Number(snap.data()?.count ?? 0) : 0;
    if (count >= 20) throw new HttpsError("resource-exhausted", "하루 이미지 생성 요청 한도(20회)에 도달했습니다.");
    tx.set(limitRef, { day, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
  });
  try {
    const response = await fetch(endpoint + "/generate", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + apiKey }, body: JSON.stringify({ prompt, width, height }), signal: AbortSignal.timeout(210000) });
    if (!response.ok) throw new Error("worker-http-" + response.status);
    const payload = await response.json() as { image?: unknown; mime_type?: unknown; model?: unknown };
    if (typeof payload.image !== "string" || payload.image.length < 100 || payload.image.length > 12000000) throw new Error("worker-invalid-image");
    return { image: payload.image, mimeType: payload.mime_type === "image/png" ? "image/png" : "image/png", model: typeof payload.model === "string" ? payload.model.slice(0, 100) : "SD-Turbo" };
  } catch (error) {
    const code = error instanceof Error ? error.message : "worker-error";
    throw new HttpsError("unavailable", "Colab 서버에 연결하지 못했습니다. Colab 셀과 ngrok 세션을 확인해 주세요. (" + code.slice(0, 80) + ")");
  }
});

export const checkColabImageWorker = onCall({ region: "asia-northeast3", timeoutSeconds: 15 }, async (request) => {
  requireUser(request);
  const config = await CONFIG_REF.get();
  if (!config.exists || config.data()?.enabled !== true) return { online: false, configured: false };
  const { endpoint, apiKey } = config.data() as { endpoint: string; apiKey: string };
  try {
    const response = await fetch(endpoint + "/health", { headers: { authorization: "Bearer " + apiKey }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return { online: false, configured: true };
    const health = await response.json() as { model?: unknown; gpu?: unknown };
    return { online: true, configured: true, model: typeof health.model === "string" ? health.model : "SD-Turbo", gpu: health.gpu === true };
  } catch { return { online: false, configured: true }; }
});