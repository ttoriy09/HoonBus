/**
 * HOONVERSE YouTube Data API proxy
 *
 * Deploy as a Web App that executes as the owner. Keep YOUTUBE_API_KEY in
 * Script Properties; never put it in this file or the website.
 *
 * Public endpoint protections:
 * - hard daily request cap (including cache misses)
 * - short cache for identical searches
 * - fixed result count ceiling and video-only search
 * - YouTube API key is never returned
 *
 * Note: A public Apps Script Web App can still be called by outsiders.
 * The daily cap limits YouTube API usage, but cannot guarantee zero abuse.
 */

const CONFIG = Object.freeze({
  DAILY_SEARCH_LIMIT: 40,
  CACHE_SECONDS: 900,
  MAX_RESULTS: 10,
  API_URL: "https://www.googleapis.com/youtube/v3/search"
});

function doGet(e) {
  try {
    const query = String((e && e.parameter && e.parameter.q) || "").trim();
    if (!query || query.length > 100) {
      return output_(e, { ok: false, error: "invalid_query", message: "검색어는 1~100자여야 합니다." });
    }

    const maxResults = Math.min(
      CONFIG.MAX_RESULTS,
      Math.max(1, Number((e.parameter && e.parameter.maxResults) || 8) || 8)
    );
    const pageToken = String((e.parameter && e.parameter.pageToken) || "").slice(0, 200);
    const cacheKey = digest_([query.toLowerCase(), maxResults, pageToken].join("|"));
    const cache = CacheService.getScriptCache();
    const cached = cache.get(cacheKey);
    if (cached) {
      return output_(e, JSON.parse(cached));
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const today = Utilities.formatDate(new Date(), "Etc/UTC", "yyyyMMdd");
      const props = PropertiesService.getScriptProperties();
      const counterKey = "YT_SEARCH_COUNT_" + today;
      const count = Number(props.getProperty(counterKey) || "0");
      if (count >= CONFIG.DAILY_SEARCH_LIMIT) {
        return output_(e, { ok: false, error: "daily_limit", message: "오늘의 훈버스 YouTube 검색 한도에 도달했습니다." });
      }
      props.setProperty(counterKey, String(count + 1));
    } finally {
      lock.releaseLock();
    }

    const apiKey = PropertiesService.getScriptProperties().getProperty("YOUTUBE_API_KEY");
    if (!apiKey) {
      return output_(e, { ok: false, error: "not_configured", message: "운영자가 YouTube API 키를 설정해야 합니다." });
    }

    const params = {
      part: "snippet",
      q: query,
      type: "video",
      maxResults: String(maxResults),
      safeSearch: "moderate",
      order: "relevance",
      key: apiKey
    };
    if (pageToken) params.pageToken = pageToken;

    const url = CONFIG.API_URL + "?" + Object.keys(params)
      .map(k => encodeURIComponent(k) + "=" + encodeURIComponent(params[k]))
      .join("&");

    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const status = response.getResponseCode();
    const body = JSON.parse(response.getContentText() || "{}");
    if (status < 200 || status >= 300) {
      const reason = body && body.error && body.error.errors && body.error.errors[0]
        ? body.error.errors[0].reason : "youtube_api_error";
      return output_(e, { ok: false, error: reason, message: "YouTube 검색 요청을 처리하지 못했습니다." });
    }

    const result = {
      ok: true,
      items: (body.items || []).map(item => ({
        videoId: item.id && item.id.videoId ? item.id.videoId : "",
        title: item.snippet && item.snippet.title ? item.snippet.title : "",
        description: item.snippet && item.snippet.description ? item.snippet.description : "",
        channelTitle: item.snippet && item.snippet.channelTitle ? item.snippet.channelTitle : "",
        publishedAt: item.snippet && item.snippet.publishedAt ? item.snippet.publishedAt : "",
        thumbnail: item.snippet && item.snippet.thumbnails && item.snippet.thumbnails.medium
          ? item.snippet.thumbnails.medium.url : ""
      })).filter(item => item.videoId),
      nextPageToken: body.nextPageToken || null
    };
    cache.put(cacheKey, JSON.stringify(result), CONFIG.CACHE_SECONDS);
    return output_(e, result);
  } catch (err) {
    return output_(e, { ok: false, error: "proxy_error", message: "검색 중 오류가 발생했습니다." });
  }
}

function digest_(value) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value)
  ).replace(/=+$/g, "");
}

function output_(e, value) {
  const json = JSON.stringify(value);
  // Apps Script ContentService may redirect cross-origin responses. JSONP
  // allows the static HOONVERSE site to load results without exposing the key.
  const callback = String((e && e.parameter && e.parameter.callback) || "");
  if (callback) {
    if (!/^[A-Za-z_$][0-9A-Za-z_$\.]{0,80}$/.test(callback)) {
      return ContentService.createTextOutput("/* invalid callback */")
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
