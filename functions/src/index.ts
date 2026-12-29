import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

initializeApp();
const db = getFirestore();

export const changePasswordSecurely = onCall(
  { region: "asia-northeast3" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const uid = request.auth.uid;
    const authTime = Number(request.auth.token.auth_time ?? 0);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!authTime || nowSeconds - authTime > 300) {
      throw new HttpsError("failed-precondition", "비밀번호 변경 전 현재 비밀번호로 다시 인증해 주세요.");
    }

    const password = request.data?.newPassword;
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      throw new HttpsError("invalid-argument", "새 비밀번호는 12~128자로 설정해 주세요.");
    }

    const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const ref = db.collection("passwordChangeLimits").doc(uid);
    const reservation = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : undefined;
      const count = data?.day === day ? Number(data.count ?? 0) : 0;
      if (count >= 3) throw new HttpsError("resource-exhausted", "하루 비밀번호 변경 한도(3회)를 초과했습니다. 다음 날 다시 시도해 주세요.");
      const nextCount = count + 1;
      tx.set(ref, { day, count: nextCount, updatedAt: FieldValue.serverTimestamp() });
      return nextCount;
    });

    try {
      await getAuth().updateUser(uid, { password });
      return { success: true, changedToday: reservation, remainingToday: 3 - reservation };
    } catch (error) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data()?.day === day && snap.data()?.count === reservation) {
          if (reservation === 1) tx.delete(ref);
          else tx.update(ref, { count: reservation - 1, updatedAt: FieldValue.serverTimestamp() });
        }
      });
      throw new HttpsError("internal", "비밀번호 변경을 완료하지 못했습니다. 다시 인증한 뒤 시도해 주세요.");
    }
  }
);


const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

type GeminiPart = { text?: string; inlineData?: { mimeType: string; data: string } };

async function runOpenSourceJson(prompt: string, frames: string[] = []): Promise<Record<string, unknown>> {
  const endpoint = process.env.OPEN_SOURCE_AI_ENDPOINT?.trim();
  if (!endpoint) throw new Error("open-source-ai-endpoint-not-configured");
  const modelName = process.env.OPEN_SOURCE_AI_MODEL?.trim() || "Qwen/Qwen2.5-VL-7B-Instruct";
  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  frames.forEach((data) => content.push({
    type: "image_url",
    image_url: { url: `data:image/jpeg;base64,${data}` }
  }));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: "user", content: frames.length ? content : prompt }],
      temperature: 0.1
    })
  });
  if (!response.ok) throw new Error(`open-source-ai-http-${response.status}`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }> };
  const message = payload.choices?.[0]?.message?.content;
  const raw = Array.isArray(message) ? message.map((part) => part.text ?? "").join("\\n") : message;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("open-source-ai-empty-response");
  const cleaned = raw.trim().replace(/^```(?:json)?\\s*/i, "").replace(/\\s*```$/, "");
  try { return JSON.parse(cleaned) as Record<string, unknown>; }
  catch { throw new Error("open-source-ai-invalid-json"); }
}

async function runGeminiJson(prompt: string, frames: string[] = []): Promise<Record<string, unknown>> {
  try {
    const apiKey = GEMINI_API_KEY.value();
    if (!apiKey) throw new Error("gemini-api-key-not-configured");
    const parts: GeminiPart[] = [{ text: prompt }, ...frames.map((data) => ({ inlineData: { mimeType: "image/jpeg", data } }))];
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
      })
    });
    if (!response.ok) throw new Error(`gemini-http-${response.status}`);
    const payload = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const raw = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    if (!raw.trim()) throw new Error("gemini-empty-response");
    try { return JSON.parse(raw) as Record<string, unknown>; }
    catch { throw new Error("gemini-invalid-json"); }
  } catch (primaryError) {
    try {
      return await runOpenSourceJson(prompt, frames);
    } catch (fallbackError) {
      const primaryCode = primaryError instanceof Error ? primaryError.message : "unknown";
      const fallbackCode = fallbackError instanceof Error ? fallbackError.message : "unknown";
      throw new HttpsError("unavailable", `AI 제공자에 연결할 수 없습니다. Gemini: ${primaryCode}; 오픈소스 대체 모델: ${fallbackCode}`);
    }
  }
}

function validateFrames(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 8 || !value.every((item) => typeof item === "string" && item.length > 100 && item.length < 1_400_000)) {
    throw new HttpsError("invalid-argument", "분석할 영상 장면 후보 2~8개가 필요합니다.");
  }
  if (value.reduce((total, item) => total + (item as string).length, 0) > 6_500_000) {
    throw new HttpsError("invalid-argument", "장면 이미지 총 용량이 너무 큽니다.");
  }
  return value as string[];
}

export const chooseThumbnailFrame = onCall(
  { region: "asia-northeast3", secrets: [GEMINI_API_KEY], timeoutSeconds: 120, memory: "1GiB" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const title = typeof request.data?.title === "string" ? request.data.title.slice(0, 80) : "";
    const frames = validateFrames(request.data?.frames);
    const result = await runGeminiJson(
      `You are selecting a representative thumbnail for a creator's video. Choose the clearest, most informative, visually appealing frame that represents the whole video and avoids text artifacts or awkward crops. Return JSON only: {"index": integer, "reason": string}. The index is zero-based and must be within the supplied image order. Video title: ${title}`,
      frames
    );
    const index = Number(result.index);
    if (!Number.isInteger(index) || index < 0 || index >= frames.length) throw new HttpsError("internal", "AI가 유효한 장면 번호를 반환하지 않았습니다.");
    return { index, reason: String(result.reason ?? "대표 장면으로 적합한 프레임을 선택했습니다.").slice(0, 240) };
  }
);

export const reviewCreatorUpload = onCall(
  { region: "asia-northeast3", secrets: [GEMINI_API_KEY], timeoutSeconds: 120, memory: "1GiB" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const title = typeof request.data?.title === "string" ? request.data.title.slice(0, 80) : "";
    const description = typeof request.data?.description === "string" ? request.data.description.slice(0, 500) : "";
    const category = typeof request.data?.category === "string" ? request.data.category.slice(0, 30) : "unknown";
    const frames = Array.isArray(request.data?.frames) && request.data.frames.length ? validateFrames(request.data.frames) : [];
    if (!title.trim()) throw new HttpsError("invalid-argument", "작품 제목이 필요합니다.");
    const result = await runGeminiJson(
      `You are a preliminary safety and platform-policy screening assistant for a Korean creator platform. Check the supplied title, description and optional video frames for apparent sexual content involving minors, graphic violence, self-harm promotion, harassment, hate, dangerous wrongdoing, scams, or other clearly harmful content. Do NOT claim to determine copyright ownership or legal infringement. Return JSON only: {"decision":"approve|manual_review|reject","reason": string, "categories": string[]}. Use manual_review for uncertainty, possible third-party copyrighted characters/music/logos, or ambiguous cases. Use reject only for clearly severe policy violations. Work title: ${title}\nCategory: ${category}\nDescription: ${description}`,
      frames
    );
    const allowed = ["approve", "manual_review", "reject"];
    const decision = String(result.decision ?? "manual_review");
    return {
      decision: allowed.includes(decision) ? decision : "manual_review",
      reason: String(result.reason ?? "운영자 확인이 필요합니다.").slice(0, 500),
      categories: Array.isArray(result.categories) ? result.categories.slice(0, 8).map((item) => String(item).slice(0, 40)) : [],
      copyrightNote: "AI 사전 점검은 저작권 소유권이나 침해 여부를 확정하지 않습니다."
    };
  }
);


// Public, crawlable work detail pages. Firebase Hosting rewrites /work/** here.
export const workPage = onRequest({ region: "asia-northeast3", timeoutSeconds: 30, memory: "256MiB" }, async (req, res) => {
  const rawId = req.path.split("/").filter(Boolean)[1] ?? "";
  let workId = "";
  try { workId = decodeURIComponent(rawId); } catch { res.status(400).send("잘못된 작품 주소입니다."); return; }
  if (!workId || workId.length > 150 || workId.includes("/")) { res.status(404).send("작품을 찾을 수 없습니다."); return; }
  const escapeHtml = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
  try {
    const snap = await db.collection("works").doc(workId).get();
    if (!snap.exists) { res.status(404).send("작품을 찾을 수 없습니다."); return; }
    const work = snap.data() ?? {};
    const visibility = String(work.visibility ?? "private");
    if (work.published !== true || !["public", "unlisted"].includes(visibility)) { res.status(404).send("공개된 작품이 아닙니다."); return; }
    const title = String(work.title ?? "훈버스 작품").slice(0, 120);
    const description = String(work.description ?? "훈버스에서 창작 작품을 만나보세요.").slice(0, 500);
    const channelName = String(work.channelName ?? "훈버스 크리에이터").slice(0, 80);
    const categoryNames: Record<string, string> = { anime: "창작 애니메이션", movie: "창작 영화", book: "PDF 도서", music: "창작 음악", short: "숏카 영상" };
    const category = categoryNames[String(work.category)] ?? "창작 작품";
    const canonical = "https://hooniverse-6dc53-22025.web.app/work/" + encodeURIComponent(workId) + "/";
    const candidateImage = typeof work.thumbnailURL === "string" && work.thumbnailURL.startsWith("https://") ? work.thumbnailURL : "https://hooniverse-6dc53-22025.web.app/og-image.svg";
    const robots = visibility === "public" ? "index,follow,max-image-preview:large" : "noindex,nofollow";
    const safeTitle = escapeHtml(title + " | 훈버스 HOONVERSE");
    const safeDescription = escapeHtml(description || (channelName + " 채널의 " + category));
    const safeCanonical = escapeHtml(canonical);
    const safeImage = escapeHtml(candidateImage);
    const safeWorkId = JSON.stringify(workId).replace(/</g, "\\\\u003c");
    const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "CreativeWork", name: title, description, genre: category, creator: { "@type": "Organization", name: channelName }, url: canonical, image: candidateImage }).replace(/</g, "\\\\u003c");
    res.set("Cache-Control", visibility === "public" ? "public, max-age=120, s-maxage=300" : "private, no-store");
    res.set("X-Robots-Tag", robots);
    res.status(200).type("html").send(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><meta name="description" content="${safeDescription}"><meta name="robots" content="${robots}"><link rel="canonical" href="${safeCanonical}"><meta property="og:type" content="article"><meta property="og:site_name" content="훈버스 HOONVERSE"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}"><meta property="og:url" content="${safeCanonical}"><meta property="og:image" content="${safeImage}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${safeTitle}"><meta name="twitter:description" content="${safeDescription}"><meta name="twitter:image" content="${safeImage}"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "CreativeWork", name: title, description, genre: category, creator: { "@type": "Organization", name: channelName }, url: canonical, image: candidateImage })}</script></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(category)} · ${escapeHtml(channelName)}</p><p>${escapeHtml(description)}</p><p><a href="/?work=${encodeURIComponent(workId)}">훈버스에서 작품 감상하기</a></p></main><script>(function(){var ua=navigator.userAgent||"";if(!/(bot|crawler|spider|slurp|facebookexternalhit|twitterbot|kakaotalk|discordbot|telegrambot|whatsapp)/i.test(ua)){location.replace("/?work="+encodeURIComponent(${safeWorkId}));}})();</script></body></html>`);
  } catch (error) {
    console.error("workPage failed", error);
    res.status(500).send("작품 정보를 불러오지 못했습니다.");
  }
});

// A live sitemap ensures newly published public works become discoverable without rebuilding the static app.
export const workSitemap = onRequest({ region: "asia-northeast3", timeoutSeconds: 30, memory: "256MiB" }, async (_req, res) => {
  const site = "https://hooniverse-6dc53-22025.web.app";
  const staticPaths = ["/", "/intro/", "/terms/", "/privacy/", "/youth-safety/", "/chatbot/", "/chatbot/about/", "/frame-studio/", "/image-studio/", "/updates/", "/creator-earnings/", "/cherry-wiki/"];
  const xmlEscape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
  try {
    const snap = await db.collection("works").where("published", "==", true).where("visibility", "==", "public").limit(5000).get();
    const entries = staticPaths.map((path) => ({ loc: site + path, lastmod: new Date().toISOString() }));
    snap.docs.forEach((item) => {
      const data = item.data();
      const stamp = data.updatedAt?.toDate?.() ?? data.createdAt?.toDate?.();
      entries.push({ loc: site + "/work/" + encodeURIComponent(item.id) + "/", lastmod: stamp instanceof Date && !Number.isNaN(stamp.getTime()) ? stamp.toISOString() : new Date().toISOString() });
    });
    const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map((entry) => `<url><loc>${xmlEscape(entry.loc)}</loc><lastmod>${entry.lastmod}</lastmod></url>`).join("")}</urlset>`;
    res.set("Cache-Control", "public, max-age=300, s-maxage=300").type("application/xml").status(200).send(body);
  } catch (error) {
    console.error("workSitemap failed", error);
    res.status(500).type("text/plain").send("Sitemap generation failed");
  }
});
