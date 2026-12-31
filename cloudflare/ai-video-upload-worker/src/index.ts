import { createRemoteJWKSet, jwtVerify } from "jose";

interface Env {
  AI_VIDEO_BUCKET: R2Bucket;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_WEB_API_KEY: string;
  ALLOWED_ORIGIN: string;
  DOWNLOAD_SIGNING_SECRET: string;
}

const firebaseKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function json(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS, GET, HEAD",
      "access-control-allow-headers": "authorization, content-type",
      "vary": "Origin",
    },
  });
}

async function verifyFirebaseUser(request: Request, env: Env): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
    });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

function toBase64Url(bytes: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signDownload(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function streamR2Video(request: Request, env: Env, key: string, cacheControl: string): Promise<Response> {
  const rangeHeaders = request.headers.has("if-range") ? undefined : request.headers;
  let object;
  try {
    object = await env.AI_VIDEO_BUCKET.get(key, { range: rangeHeaders });
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("(10039)")) {
      const head = await env.AI_VIDEO_BUCKET.head(key);
      if (!head) return json({ error: "video_not_found" }, 404, env.ALLOWED_ORIGIN);
      return new Response("Range Not Satisfiable", {
        status: 416,
        headers: {
          "content-range": `bytes */${head.size}`,
          "access-control-allow-origin": env.ALLOWED_ORIGIN,
          "vary": "Origin",
        },
      });
    }
    return json({ error: "video_read_failed" }, 503, env.ALLOWED_ORIGIN);
  }
  if (!object || !("body" in object)) return json({ error: "video_not_found" }, 404, env.ALLOWED_ORIGIN);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("content-type", "video/mp4");
  headers.set("content-length", String(object.range?.length ?? object.size));
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", cacheControl);
  headers.set("access-control-allow-origin", env.ALLOWED_ORIGIN);
  headers.set("vary", "Origin");
  headers.set("etag", object.httpEtag);

  const range = object.range;
  if (range && "offset" in range && typeof range.offset === "number"
      && typeof range.length === "number" && range.length > 0 && range.length < object.size) {
    const end = range.offset + range.length - 1;
    headers.set("content-range", `bytes ${range.offset}-${end}/${object.size}`);
    return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
  }
  return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("origin") ?? "";
    const isSignedRead = request.method === "GET" || request.method === "HEAD";
    if ((origin && origin !== env.ALLOWED_ORIGIN) || (!origin && !isSignedRead)) {
      return json({ error: "origin_not_allowed" }, 403, env.ALLOWED_ORIGIN);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": env.ALLOWED_ORIGIN,
          "access-control-allow-methods": "POST, OPTIONS, GET, HEAD",
          "access-control-allow-headers": "authorization, content-type",
          "access-control-max-age": "86400",
          "vary": "Origin",
        },
      });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/healthz") {
      return json({ ok: true, service: "hoonverse-ai-video-storage" }, 200, env.ALLOWED_ORIGIN);
    }

    if (request.method === "POST" && url.pathname === "/uploads") {
      const uid = await verifyFirebaseUser(request, env);
      if (!uid) return json({ error: "unauthenticated" }, 401, env.ALLOWED_ORIGIN);

      const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      const extension = allowedTypes[contentType];
      if (!extension) return json({ error: "unsupported_image_type" }, 415, env.ALLOWED_ORIGIN);
      const declaredSize = Number(request.headers.get("content-length") ?? "0");
      if (declaredSize > MAX_IMAGE_BYTES) return json({ error: "image_too_large", maxBytes: MAX_IMAGE_BYTES }, 413, env.ALLOWED_ORIGIN);
      if (!request.body) return json({ error: "empty_body" }, 400, env.ALLOWED_ORIGIN);

      try {
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength <= 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
          return json({ error: "image_too_large_or_missing", maxBytes: MAX_IMAGE_BYTES }, 413, env.ALLOWED_ORIGIN);
        }
        const key = `ai-video-input/${uid}/${crypto.randomUUID()}.${extension}`;
        await env.AI_VIDEO_BUCKET.put(key, bytes, {
          httpMetadata: { contentType },
          customMetadata: { ownerUid: uid, purpose: "wan22-image-to-video-input" },
        });
        return json({ key, size: bytes.byteLength, contentType }, 201, env.ALLOWED_ORIGIN);
      } catch {
        return json({ error: "r2_upload_failed" }, 503, env.ALLOWED_ORIGIN);
      }
    }

    if (request.method === "POST" && url.pathname === "/download-url") {
      const uid = await verifyFirebaseUser(request, env);
      if (!uid) return json({ error: "unauthenticated" }, 401, env.ALLOWED_ORIGIN);
      const body = await request.json().catch(() => null) as { key?: string } | null;
      const key = body?.key ?? "";
      const prefix = `ai-video-output/${uid}/`;
      if (!key.startsWith(prefix) || !/^ai-video-output\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.mp4$/.test(key)) {
        return json({ error: "invalid_output_key" }, 400, env.ALLOWED_ORIGIN);
      }
      const expires = Math.floor(Date.now() / 1000) + 900;
      const message = `${key}.${expires}`;
      const signature = await signDownload(env.DOWNLOAD_SIGNING_SECRET, message);
      const path = key.replace("ai-video-output/", "/outputs/");
      return json({ url: `${url.origin}${path}?expires=${expires}&sig=${signature}`, expiresIn: 900 }, 200, env.ALLOWED_ORIGIN);
    }

    if ((request.method === "GET" || request.method === "HEAD") && (url.pathname.startsWith("/public/works/") || url.pathname.startsWith("/public/shorts/"))) {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[2])) {
        return json({ error: "not_found" }, 404, env.ALLOWED_ORIGIN);
      }
      const kind = parts[1];
      const documentId = parts[2];
      const collectionName = kind === "works" ? "works" : "shorts";
      try {
        const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${collectionName}/${documentId}?key=${env.FIREBASE_WEB_API_KEY}`;
        const documentResponse = await fetch(firestoreUrl);
        if (!documentResponse.ok) return json({ error: "not_published" }, 404, env.ALLOWED_ORIGIN);
        const document = await documentResponse.json() as { fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> };
        const fields = document.fields ?? {};
        const isPublic = kind === "works"
          ? fields.published?.booleanValue === true && fields.visibility?.stringValue === "public" && fields.moderationStatus?.stringValue === "approved"
          : fields.moderationStatus?.stringValue === "approved";
        const outputKey = fields.aiVideoOutputKey?.stringValue ?? "";
        if (!isPublic || !outputKey.startsWith("ai-video-output/")) {
          return json({ error: "not_published" }, 404, env.ALLOWED_ORIGIN);
        }
        return streamR2Video(request, env, outputKey, "public, max-age=300");
      } catch {
        return json({ error: "video_lookup_failed" }, 503, env.ALLOWED_ORIGIN);
      }
    }

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/outputs/")) {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length !== 3) return json({ error: "not_found" }, 404, env.ALLOWED_ORIGIN);
      const [, uid, filename] = parts;
      const jobId = filename.replace(/\.mp4$/i, "");
      if (!/^[A-Za-z0-9_-]+$/.test(uid) || !/^[A-Za-z0-9_-]+$/.test(jobId) || !filename.endsWith(".mp4")) {
        return json({ error: "not_found" }, 404, env.ALLOWED_ORIGIN);
      }
      const expires = Number(url.searchParams.get("expires") ?? "0");
      const signature = url.searchParams.get("sig") ?? "";
      const key = `ai-video-output/${uid}/${filename}`;
      if (!Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000) || expires > Math.floor(Date.now() / 1000) + 901) {
        return json({ error: "download_link_expired" }, 403, env.ALLOWED_ORIGIN);
      }
      const expected = await signDownload(env.DOWNLOAD_SIGNING_SECRET, `${key}.${expires}`);
      if (!constantTimeEqual(signature, expected)) return json({ error: "invalid_signature" }, 403, env.ALLOWED_ORIGIN);
      return streamR2Video(request, env, key, "private, no-store");
    }

    return json({ error: "not_found" }, 404, env.ALLOWED_ORIGIN);
  },
};
