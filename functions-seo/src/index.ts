import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();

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
    const safeWorkId = JSON.stringify(workId).replace(/</g, "\\u003c");
    const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "CreativeWork", name: title, description, genre: category, creator: { "@type": "Organization", name: channelName }, url: canonical, image: candidateImage }).replace(/</g, "\\u003c");
    res.set("Cache-Control", visibility === "public" ? "public, max-age=120, s-maxage=300" : "private, no-store");
    res.set("X-Robots-Tag", robots);
    res.status(200).type("html").send(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><meta name="description" content="${safeDescription}"><meta name="robots" content="${robots}"><link rel="canonical" href="${safeCanonical}"><meta property="og:type" content="article"><meta property="og:site_name" content="훈버스 HOONVERSE"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}"><meta property="og:url" content="${safeCanonical}"><meta property="og:image" content="${safeImage}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${safeTitle}"><meta name="twitter:description" content="${safeDescription}"><meta name="twitter:image" content="${safeImage}"><script type="application/ld+json">${jsonLd}</script></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(category)} · ${escapeHtml(channelName)}</p><p>${escapeHtml(description)}</p><p><a href="/?work=${encodeURIComponent(workId)}">훈버스에서 작품 감상하기</a></p></main><script>(function(){var ua=navigator.userAgent||"";if(!/(bot|crawler|spider|slurp|facebookexternalhit|twitterbot|kakaotalk|discordbot|telegrambot|whatsapp)/i.test(ua)){location.replace("/?work="+encodeURIComponent(${safeWorkId}));}})();</script></body></html>`);
  } catch (error) {
    console.error("workPage failed", error);
    res.status(500).send("작품 정보를 불러오지 못했습니다.");
  }
});

// A live sitemap ensures newly published public works become discoverable without rebuilding the static app.
export const workSitemap = onRequest({ region: "asia-northeast3", timeoutSeconds: 30, memory: "256MiB" }, async (_req, res) => {
  const site = "https://hooniverse-6dc53-22025.web.app";
  const staticPaths = ["/", "/anime/", "/movies/", "/books/", "/music/", "/creator-join/", "/intro/", "/terms/", "/privacy/", "/youth-safety/", "/chatbot/", "/chatbot/about/", "/frame-studio/", "/image-studio/", "/updates/", "/creator-earnings/", "/cherry-wiki/"];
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
