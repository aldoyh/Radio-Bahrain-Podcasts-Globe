import express from "express";
import path from "path";

const PORT = Number(process.env.PORT) || 3000;

const PLAYLISTS_FEED_URL = "https://podcasts.adhari.com/data/playlists.json";
const VIDEOS_FEED_URL = "https://podcasts.adhari.com/data/videos-all.json";
const ALLOWED_THUMBNAIL_HOST = "cloud.adhari.com";
const ALLOWED_THUMBNAIL_PATH_PREFIX = "/audio/newsletter-assets/thumbnails/";

interface PodcastItem {
  id: string;
  type: "playlist" | "video";
  title: string;
  description: string;
  publishedAt: string;
  itemCount?: number;
  thumbnailUrl: string;
}

interface CachedFeeds {
  expiresAt: number;
  playlists: PodcastItem[];
  videos: PodcastItem[];
  all: PodcastItem[];
}

let feedsCache: CachedFeeds | null = null;
const FEED_CACHE_TTL_MS = 5 * 60 * 1000;

function pickBestThumbnailUrl(thumbnails: any): string {
  if (!thumbnails || typeof thumbnails !== "object") return "";
  const candidates = [
    thumbnails?.maxres?.url,
    thumbnails?.high?.url,
    thumbnails?.medium?.url,
    thumbnails?.default?.url,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && isValidThumbnailUrl(candidate)) {
      return candidate;
    }
  }
  return "";
}

function isValidThumbnailUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === ALLOWED_THUMBNAIL_HOST &&
      parsed.pathname.startsWith(ALLOWED_THUMBNAIL_PATH_PREFIX)
    );
  } catch {
    return false;
  }
}

function toProxiedThumbnailUrl(rawUrl: string): string {
  return `/api/thumbnail?url=${encodeURIComponent(rawUrl)}`;
}

async function fetchJsonWithTimeout(url: string): Promise<any> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    throw new Error(`Upstream feed ${url} returned HTTP ${response.status}`);
  }
  return response.json();
}

async function getPodcastFeeds(): Promise<CachedFeeds> {
  const now = Date.now();
  if (feedsCache && feedsCache.expiresAt > now) {
    return feedsCache;
  }

  const [playlistsRaw, videosRaw] = await Promise.all([
    fetchJsonWithTimeout(PLAYLISTS_FEED_URL),
    fetchJsonWithTimeout(VIDEOS_FEED_URL),
  ]);

  const playlists: PodcastItem[] = (Array.isArray(playlistsRaw?.items) ? playlistsRaw.items : [])
    .map((item: any): PodcastItem | null => {
      const originalUrl = pickBestThumbnailUrl(item?.snippet?.thumbnails);
      if (!originalUrl) return null;
      return {
        id: String(item?.id || ""),
        type: "playlist",
        title: String(item?.snippet?.title || "Untitled Playlist").trim(),
        description:
          typeof item?.snippet?.description === "string" ? item.snippet.description.trim() : "",
        publishedAt:
          typeof item?.snippet?.publishedAt === "string" ? item.snippet.publishedAt.trim() : "",
        itemCount: Number(item?.contentDetails?.itemCount || 0) || undefined,
        thumbnailUrl: toProxiedThumbnailUrl(originalUrl),
      };
    })
    .filter((x: PodcastItem | null): x is PodcastItem => x !== null);

  const videos: PodcastItem[] = (Array.isArray(videosRaw?.items) ? videosRaw.items : [])
    .map((item: any): PodcastItem | null => {
      const originalUrl = pickBestThumbnailUrl(item?.snippet?.thumbnails);
      if (!originalUrl) return null;
      const vidId =
        item?.id && typeof item.id === "object" ? item.id.videoId : item?.id;
      return {
        id: String(vidId || ""),
        type: "video",
        title: String(item?.snippet?.title || "Untitled Episode").trim(),
        description:
          typeof item?.snippet?.description === "string" ? item.snippet.description.trim() : "",
        publishedAt:
          typeof item?.snippet?.publishedAt === "string" ? item.snippet.publishedAt.trim() : "",
        thumbnailUrl: toProxiedThumbnailUrl(originalUrl),
      };
    })
    .filter((x: PodcastItem | null): x is PodcastItem => x !== null);

  // Deduplicate combined list by thumbnail URL so the globe has unique artwork per card
  const seenThumbs = new Set<string>();
  const all: PodcastItem[] = [];
  for (const item of [...playlists, ...videos]) {
    if (!seenThumbs.has(item.thumbnailUrl)) {
      seenThumbs.add(item.thumbnailUrl);
      all.push(item);
    }
  }

  const fresh: CachedFeeds = {
    expiresAt: now + FEED_CACHE_TTL_MS,
    playlists,
    videos,
    all,
  };
  feedsCache = fresh;
  return fresh;
}

interface CachedThumbnail {
  buffer: Buffer;
  contentType: string;
}

const MAX_THUMBNAIL_CACHE_ITEMS = 300;
const thumbnailCache = new Map<string, CachedThumbnail>();

async function startServer() {
  const app = express();
  app.set("trust proxy", 2);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/podcasts", async (_req, res) => {
    try {
      const feeds = await getPodcastFeeds();
      res.setHeader("Cache-Control", "public, max-age=120");
      res.json({
        success: true,
        playlists: feeds.playlists,
        videos: feeds.videos,
        all: feeds.all,
      });
    } catch (err) {
      console.error("Failed to fetch podcast feeds:", err);
      res.status(502).json({
        success: false,
        error: "Unable to load podcast feeds.",
      });
    }
  });

  app.get("/api/thumbnail", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    if (!isValidThumbnailUrl(rawUrl)) {
      res.status(400).json({ error: "Invalid thumbnail URL." });
      return;
    }

    const cached = thumbnailCache.get(rawUrl);
    if (cached) {
      thumbnailCache.delete(rawUrl);
      thumbnailCache.set(rawUrl, cached);
      res.setHeader("Content-Type", cached.contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(cached.buffer);
      return;
    }

    try {
      const upstream = await fetch(rawUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).json({ error: "Thumbnail unavailable." });
        return;
      }

      const contentType = upstream.headers.get("content-type") || "image/jpeg";
      if (!contentType.toLowerCase().startsWith("image/")) {
        res.status(415).json({ error: "Unexpected content type." });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (thumbnailCache.size >= MAX_THUMBNAIL_CACHE_ITEMS) {
        const oldestKey = thumbnailCache.keys().next().value;
        if (oldestKey !== undefined) thumbnailCache.delete(oldestKey);
      }
      thumbnailCache.set(rawUrl, { buffer, contentType });

      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(buffer);
    } catch (err) {
      console.error("Thumbnail proxy error:", err);
      res.status(502).json({ error: "Failed to fetch thumbnail." });
    }
  });

  const isProductionRuntime = (): boolean =>
    process.env.NODE_ENV === "production" ||
    Boolean((process.env.K_SERVICE || "").trim()) ||
    Boolean((process.env.APP_URL || "").trim());

  app.use("/api", (_req: any, res: any) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  if (!isProductionRuntime()) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { dotfiles: "ignore" }));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
