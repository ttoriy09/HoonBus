import { createRemoteJWKSet, jwtVerify } from "jose";

interface Env {
  AI_VIDEO_BUCKET: R2Bucket;
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGIN: string;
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
      "access-control-allow-methods": "POST, OPTIONS, GET",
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("origin") ?? "";
    if (origin !== env.ALLOWED_ORIGIN) return json({ error: "origin_not_allowed" }, 403, env.ALLOWED_ORIGIN);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": env.ALLOWED_ORIGIN,
          "access-control-allow-methods": "POST, OPTIONS, GET",
          "access-control-allow-headers": "authorization, content-type",
          "access-control-max-age": "86400",
          "vary": "Origin",
        },
      });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/healthz") {
      return json({ ok: true, service: "hoonverse-ai-video-upload" }, 200, env.ALLOWED_ORIGIN);
    }

    if (request.method !== "POST" || url.pathname !== "/uploads") {
      return json({ error: "not_found" }, 404, env.ALLOWED_ORIGIN);
    }

    const uid = await verifyFirebaseUser(request, env);
    if (!uid) return json({ error: "unauthenticated" }, 401, env.ALLOWED_ORIGIN);

    const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const extension = allowedTypes[contentType];
    if (!extension) return json({ error: "unsupported_image_type" }, 415, env.ALLOWED_ORIGIN);

    const declaredSize = Number(request.headers.get("content-length") ?? "0");
    if (!Number.isFinite(declaredSize) || declaredSize <= 0 || declaredSize > MAX_IMAGE_BYTES) {
      return json({ error: "image_too_large_or_missing", maxBytes: MAX_IMAGE_BYTES }, 413, env.ALLOWED_ORIGIN);
    }
    if (!request.body) return json({ error: "empty_body" }, 400, env.ALLOWED_ORIGIN);

    const key = `ai-video-input/${uid}/${crypto.randomUUID()}.${extension}`;
    try {
      await env.AI_VIDEO_BUCKET.put(key, request.body, {
        httpMetadata: { contentType },
        customMetadata: { ownerUid: uid, purpose: "wan22-image-to-video-input" },
      });
      return json({ key, size: declaredSize, contentType }, 201, env.ALLOWED_ORIGIN);
    } catch {
      return json({ error: "r2_upload_failed" }, 503, env.ALLOWED_ORIGIN);
    }
  },
};
