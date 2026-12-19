const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });

const notFound = () => json({ error: "Not found" }, 404);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method !== "GET") {
      return json({ error: "This starter API is read-only. Write routes require authentication and authorization." }, 405);
    }

    if (url.pathname === "/api/health") {
      return json({ service: "HoonBus API", status: "ok", databaseConfigured: Boolean(env.DB) });
    }

    if (!env.DB) {
      return json({ error: "D1 binding DB is not configured yet." }, 503);
    }

    try {
      if (url.pathname === "/api/videos") {
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 24), 1), 50);
        const rows = await env.DB.prepare(
          `SELECT v.id, v.title, v.description, v.category, v.thumbnail_key,
                  v.duration_seconds, v.view_count, v.published_at,
                  c.handle AS channel_handle, c.name AS channel_name
           FROM videos v
           JOIN channels c ON c.id = v.channel_id
           WHERE v.status = 'published' AND v.visibility = 'public'
           ORDER BY v.published_at DESC
           LIMIT ?`
        ).bind(limit).all();
        return json({ items: rows.results || [] });
      }

      const videoMatch = url.pathname.match(/^\/api\/videos\/([a-zA-Z0-9_-]+)$/);
      if (videoMatch) {
        const video = await env.DB.prepare(
          `SELECT v.id, v.title, v.description, v.category, v.thumbnail_key,
                  v.duration_seconds, v.view_count, v.published_at,
                  c.handle AS channel_handle, c.name AS channel_name
           FROM videos v
           JOIN channels c ON c.id = v.channel_id
           WHERE v.id = ? AND v.status = 'published' AND v.visibility = 'public'`
        ).bind(videoMatch[1]).first();

        return video ? json({ video }) : notFound();
      }

      if (url.pathname === "/api/channels") {
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 20), 1), 50);
        const rows = await env.DB.prepare(
          `SELECT c.id, c.handle, c.name, c.description, c.avatar_url,
                  COUNT(v.id) AS published_video_count
           FROM channels c
           LEFT JOIN videos v ON v.channel_id = c.id
             AND v.status = 'published' AND v.visibility = 'public'
           GROUP BY c.id
           ORDER BY c.created_at DESC
           LIMIT ?`
        ).bind(limit).all();
        return json({ items: rows.results || [] });
      }

      return notFound();
    } catch (error) {
      return json({ error: "The request could not be completed." }, 500);
    }
  }
};
