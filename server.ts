import dotenv from "dotenv";
dotenv.config();

import express from "express";
import http from "http";
import path from "path";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import dns from "dns";
import axios from "axios";
import FormData from "form-data";

// Force Node to prioritize IPv4 over IPv6 when resolving hostnames,
// resolving getaddrinfo ENOTFOUND issues in sandboxed container runtimes.
dns.setDefaultResultOrder("ipv4first");

// Initialize express app
const app = express();
const PORT = Number(process.env.PORT) || 3000;

function pipeStreamSafely(stream: NodeJS.ReadableStream & { destroy?: () => void }, res: express.Response) {
  stream.on("error", (err) => {
    console.error("[Proxy Stream Error]:", err?.message || err);
    if (!res.headersSent) {
      res.status(502).json({ error: "Upstream stream failed" });
    } else if (!res.writableEnded) {
      res.end();
    }
  });
  res.on("close", () => {
    if (typeof stream.destroy === "function") {
      stream.destroy();
    }
  });
  stream.pipe(res);
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Setup multer for memory storage (for receiving image files)
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// A system to manage multiple Hugging Face API keys
class KeyManager {
  private keys: string[] = [];
  private currentIdx = 0;
  private requestsPerKey: Record<string, number> = {};
  private readonly MAX_REQUESTS_PER_KEY = 25; // Switch after ~25 requests

  constructor() {
    this.refreshKeys();
  }

  private refreshKeys() {
    const keysStr = process.env.HF_API_KEYS || ""; // e.g., "key1,key2,key3"
    this.keys = keysStr.split(",").map(k => k.trim()).filter(Boolean);
    if (this.keys.length > 0) {
      this.keys.forEach(k => {
        if (this.requestsPerKey[k] === undefined) {
          this.requestsPerKey[k] = 0;
        }
      });
    }
  }

  public getKeysCount(): number {
    this.refreshKeys();
    return this.keys.length;
  }

  public getNextKey(): string | null {
    this.refreshKeys();
    if (this.keys.length === 0) return null;

    // Try to find a key that hasn't exceeded the limit
    let attempts = 0;
    while (attempts < this.keys.length) {
      const key = this.keys[this.currentIdx];
      if (this.requestsPerKey[key] < this.MAX_REQUESTS_PER_KEY) {
        return key;
      }
      // If we are here, current key is maxed out. Try next.
      this.currentIdx = (this.currentIdx + 1) % this.keys.length;
      attempts++;
    }

    // If all keys are maxed out, reset all counts and just return the first one
    this.keys.forEach(k => this.requestsPerKey[k] = 0);
    return this.keys[this.currentIdx];
  }

  public recordUsage(key: string) {
    if (this.requestsPerKey[key] !== undefined) {
      this.requestsPerKey[key]++;
      if (this.requestsPerKey[key] >= this.MAX_REQUESTS_PER_KEY) {
        // Move to next key immediately after hitting the limit
        this.currentIdx = (this.currentIdx + 1) % this.keys.length;
      }
    }
  }

  public reportError(key: string) {
    // If a key fails (e.g., rate limit), mark it as maxed out so we rotate
    this.requestsPerKey[key] = this.MAX_REQUESTS_PER_KEY;
    this.currentIdx = (this.currentIdx + 1) % this.keys.length;
  }
}

const keyManager = new KeyManager();

const DEFAULT_BACKENDS = [
  "https://xero-multibackned-03.onrender.com/",
  "https://xero-multibackned-02.onrender.com/",
  "https://xero-multibackned-01.onrender.com/",
  "https://xero-multibackned-9.onrender.com/",
  "https://xero-multibackned-8.onrender.com/",
  "https://xero-multibackned-7.onrender.com/",
  "https://xero-multibackned-6.onrender.com/",
  "https://xero-multibackned-5.onrender.com/",
  "https://xero-multibackned-4.onrender.com/",
  "https://xero-multibackned-3.onrender.com/",
  "https://xero-multibackned-2.onrender.com/",
  "https://xero-multibackned.onrender.com/"
];

function getMultiDownloadBackends(): string[] {
  const envVal = process.env.MULTI_DOWNLOAD_BACKENDS;
  if (envVal) {
    return envVal.split(",").map(url => url.trim()).filter(Boolean);
  }
  return DEFAULT_BACKENDS;
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", backend: "https://api.xero-backnode1.de5.net" });
});

const FASTAPI_BASE_URL = "https://api.xero-backnode1.de5.net";
const NODE2IMGBG_BASE_URL = "https://api.node2imgbg.de5.net";

// 0. Pre-fetch / prepare endpoint for instant downloads
app.post("/api/prepare", upload.none(), async (req, res) => {
  try {
    const url = req.body?.url;
    const resolution = req.body?.resolution || "1080";
    const type = req.body?.type || "video";

    if (!url) {
      return res.status(400).json({ error: "Missing required parameter 'url'." });
    }

    const form = new FormData();
    form.append("url", String(url).trim());
    form.append("resolution", String(resolution).replace("p", ""));
    form.append("type", String(type));

    const response = await axios.post(`${FASTAPI_BASE_URL}/prepare`, form, {
      headers: form.getHeaders(),
      timeout: 45000,
    });

    res.json(response.data);
  } catch (err: any) {
    if (err.response) {
      const status = err.response.status || 500;
      const data = err.response.data || { error: err.message };
      return res.status(status).json(data);
    }
    const isTimeout = err.code === "ECONNABORTED" || err.code === "ETIMEDOUT";
    const status = isTimeout ? 504 : 502;
    res.status(status).json({
      error: err.message || "Backend server is unreachable",
      isOffline: true,
    });
  }
});

// 0.05 Thumbnail extractor proxy
app.post("/api/thumbnail", upload.none(), async (req, res) => {
  try {
    const url = req.body?.url;
    if (!url) {
      return res.status(400).json({ detail: "Missing required parameter 'url'." });
    }

    const form = new FormData();
    form.append("url", String(url).trim());

    const response = await axios.post(`${FASTAPI_BASE_URL}/thumbnail`, form, {
      headers: form.getHeaders(),
      timeout: 30000,
    });

    res.json(response.data);
  } catch (err: any) {
    if (err.response) {
      const status = err.response.status || 500;
      const data = err.response.data || { detail: err.message };
      return res.status(status).json(data);
    }
    const isTimeout = err.code === "ECONNABORTED" || err.code === "ETIMEDOUT";
    const status = isTimeout ? 504 : 502;
    res.status(status).json({
      detail: err.message || "Thumbnail server is unreachable",
      isOffline: true,
    });
  }
});

// 0.06 Safe public thumbnail image proxy for HD downloads and canvas editing
app.get(["/api/proxy-thumbnail", "/api/thumbnail-image"], async (req, res) => {
  try {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    if (!rawUrl) {
      return res.status(400).json({ error: "Missing url query parameter" });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: "Invalid image URL" });
    }

    if (parsed.protocol !== "https:") {
      return res.status(400).json({ error: "Only HTTPS image URLs are allowed" });
    }

    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      host === "i.ytimg.com" ||
      host.endsWith(".ytimg.com") ||
      host === "img.youtube.com" ||
      host.endsWith(".ggpht.com") ||
      host.endsWith(".googleusercontent.com") ||
      host === "api.xero-backnode1.de5.net";

    if (!isAllowedHost) {
      return res.status(403).json({ error: "Image host is not permitted" });
    }

    const response = await axios.get(parsed.toString(), {
      responseType: "stream",
      timeout: 20000,
    });

    const contentType = response.headers["content-type"]
      ? String(response.headers["content-type"])
      : "image/jpeg";
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 502;
    res.status(status).json({ error: "Failed to fetch thumbnail image" });
  }
});

// 0.07 Proxy /segment -> FASTAPI /segment (returns PNG mask)
app.post("/api/segment", upload.none(), async (req, res) => {
  try {
    const form = new FormData();
    if (req.body?.url) form.append("url", String(req.body.url));
    if (req.body?.x !== undefined) form.append("x", String(req.body.x));
    if (req.body?.y !== undefined) form.append("y", String(req.body.y));

    const response = await axios.post(`${FASTAPI_BASE_URL}/segment`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 60000,
    });
    res.setHeader("Content-Type", response.headers["content-type"] ? String(response.headers["content-type"]) : "image/png");
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 502;
    let detail = err.message || "Segmentation failed";
    if (err.response?.data && typeof err.response.data.pipe === "function") {
      try {
        const chunks: any[] = [];
        for await (const chunk of err.response.data) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          const json = JSON.parse(text);
          detail = json.detail || json.error || json.message || text;
        } catch {
          detail = text || detail;
        }
      } catch { /* ignore */ }
    }
    res.status(status).json({ detail });
  }
});

// 0.08 Proxy /swap -> FASTAPI /swap (returns final PNG)
app.post("/api/swap", (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) return res.status(400).json({ detail: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    const replacement = files && files.length > 0 ? files[0] : (req as any).file;
    if (!replacement) {
      return res.status(400).json({ detail: "Missing replacement photo." });
    }

    const form = new FormData();
    if (req.body?.url) form.append("url", String(req.body.url));
    if (req.body?.x !== undefined) form.append("x", String(req.body.x));
    if (req.body?.y !== undefined) form.append("y", String(req.body.y));
    if (req.body?.mode) form.append("mode", String(req.body.mode));
    form.append("replacement", replacement.buffer, {
      filename: replacement.originalname || "replacement.png",
      contentType: replacement.mimetype || "image/png",
    });

    const response = await axios.post(`${FASTAPI_BASE_URL}/swap`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 120000,
    });
    res.setHeader("Content-Type", response.headers["content-type"] ? String(response.headers["content-type"]) : "image/png");
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 502;
    let detail = err.message || "Swap failed";
    if (err.response?.data && typeof err.response.data.pipe === "function") {
      try {
        const chunks: any[] = [];
        for await (const chunk of err.response.data) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          const json = JSON.parse(text);
          detail = json.detail || json.error || json.message || text;
        } catch {
          detail = text || detail;
        }
      } catch { /* ignore */ }
    }
    res.status(status).json({ detail });
  }
});

// 0.09 Proxy /detect-text -> FASTAPI /detect-text
app.post("/api/detect-text", upload.none(), async (req, res) => {
  try {
    const form = new FormData();
    if (req.body?.url) form.append("url", String(req.body.url));

    const response = await axios.post(`${FASTAPI_BASE_URL}/detect-text`, form, {
      headers: form.getHeaders(),
      timeout: 60000,
    });
    res.json(response.data);
  } catch (err: any) {
    const status = err.response?.status || 502;
    const data = err.response?.data || { detail: err.message || "Text detection failed" };
    res.status(status).json(data);
  }
});

// 0.10 Proxy /erase-text -> FASTAPI /erase-text (returns cleaned PNG)
app.post("/api/erase-text", upload.none(), async (req, res) => {
  try {
    const form = new FormData();
    if (req.body?.url) form.append("url", String(req.body.url));
    if (req.body?.boxes) form.append("boxes", String(req.body.boxes));

    const response = await axios.post(`${FASTAPI_BASE_URL}/erase-text`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 90000,
    });
    res.setHeader("Content-Type", response.headers["content-type"] ? String(response.headers["content-type"]) : "image/png");
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 502;
    let detail = err.message || "Erase text failed";
    if (err.response?.data && typeof err.response.data.pipe === "function") {
      try {
        const chunks: any[] = [];
        for await (const chunk of err.response.data) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          const json = JSON.parse(text);
          detail = json.detail || json.error || json.message || text;
        } catch {
          detail = text || detail;
        }
      } catch { /* ignore */ }
    }
    res.status(status).json({ detail });
  }
});

// 0.105 Proxy /test-key -> FASTAPI /test-key
app.post("/api/test-key", async (req, res) => {
  try {
    const forwardHeaders: Record<string, string> = {};
    const geminiKey = req.headers["x-gemini-key"];
    if (typeof geminiKey === "string" && geminiKey.trim()) {
      forwardHeaders["x-gemini-key"] = geminiKey.trim();
    }

    const response = await axios.post(`${FASTAPI_BASE_URL}/test-key`, null, {
      headers: forwardHeaders,
      timeout: 20000,
    });
    res.json(response.data);
  } catch (err: any) {
    const status = err.response?.status || 502;
    const data = err.response?.data || {
      valid: false,
      reason: err.message || "Unable to verify Gemini key",
    };
    res.status(status).json(data);
  }
});

// 0.11 Proxy /identify-click -> FASTAPI /identify-click
app.post("/api/identify-click", upload.none(), async (req, res) => {
  try {
    const imageUrl = req.body?.image_url || req.body?.url;
    const x = req.body?.x;
    const y = req.body?.y;

    if (!imageUrl || typeof imageUrl !== "string") {
      return res.status(400).json({ detail: "Missing required 'image_url' parameter." });
    }
    try {
      const parsed = new URL(imageUrl.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return res.status(400).json({ detail: "Invalid image_url protocol." });
      }
    } catch {
      return res.status(400).json({ detail: "Invalid image_url format." });
    }

    const form = new FormData();
    form.append("image_url", imageUrl.trim());
    if (x !== undefined) form.append("x", String(Math.round(Number(x))));
    if (y !== undefined) form.append("y", String(Math.round(Number(y))));

    const forwardHeaders: Record<string, string> = { ...form.getHeaders() };
    const geminiKey = req.headers["x-gemini-key"];
    if (typeof geminiKey === "string" && geminiKey.trim()) {
      forwardHeaders["x-gemini-key"] = geminiKey.trim();
    }

    const response = await axios.post(`${FASTAPI_BASE_URL}/identify-click`, form, {
      headers: forwardHeaders,
      timeout: 45000,
    });
    res.json(response.data);
  } catch (err: any) {
    const status = err.response?.status || 502;
    const data = err.response?.data || { detail: err.message || "Click identification failed" };
    res.status(status).json(data);
  }
});

// 0.12 Proxy /ai-edit (and /ai-command) -> FASTAPI /ai-edit with BYOK headers
app.post(["/api/ai-edit", "/api/ai-command"], (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) return res.status(400).json({ detail: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const rawMode = req.body?.mode ? String(req.body.mode).trim() : "";
    const mode = rawMode === "edit" ? "edit_text" : rawMode;
    const allowedModes = new Set(["remove", "edit_text", "swap"]);
    if (!allowedModes.has(mode)) {
      return res.status(400).json({ detail: "Invalid or missing edit mode. Expected 'remove', 'edit_text', or 'swap'." });
    }

    const imageUrl = req.body?.image_url || req.body?.url;
    if (!imageUrl || typeof imageUrl !== "string") {
      return res.status(400).json({ detail: "Missing required 'image_url' parameter." });
    }

    try {
      const parsed = new URL(imageUrl.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return res.status(400).json({ detail: "Invalid image_url protocol." });
      }
    } catch {
      return res.status(400).json({ detail: "Invalid image_url format." });
    }

    const form = new FormData();
    form.append("image_url", imageUrl.trim());
    form.append("url", imageUrl.trim());
    form.append("mode", mode);
    if (req.body?.prompt !== undefined) form.append("prompt", String(req.body.prompt));
    if (req.body?.new_text !== undefined) form.append("new_text", String(req.body.new_text));
    if (req.body?.x !== undefined) form.append("x", String(req.body.x));
    if (req.body?.y !== undefined) form.append("y", String(req.body.y));

    const files = req.files as Express.Multer.File[] | undefined;
    const replacement = files && files.length > 0 ? files[0] : (req as any).file;
    if (replacement) {
      form.append("replacement", replacement.buffer, {
        filename: replacement.originalname || "selfie.png",
        contentType: replacement.mimetype || "image/png",
      });
    }

    const forwardHeaders: Record<string, string> = { ...form.getHeaders() };
    const byokHeaderNames = [
      "x-gemini-key",
      "x-openrouter-key",
      "x-replicate-key",
      "x-huggingface-key",
    ] as const;

    for (const h of byokHeaderNames) {
      const val = req.headers[h];
      if (typeof val === "string" && val.trim()) {
        forwardHeaders[h] = val.trim();
      }
    }

    const response = await axios.post(`${FASTAPI_BASE_URL}/ai-edit`, form, {
      headers: forwardHeaders,
      responseType: "stream",
      timeout: 120000,
    });

    const contentType = response.headers["content-type"]
      ? String(response.headers["content-type"])
      : "image/png";
    res.setHeader("Content-Type", contentType);
    if (response.headers["x-text-box"]) {
      res.setHeader("X-Text-Box", String(response.headers["x-text-box"]));
    }
    if (response.headers["x-text-style"]) {
      res.setHeader("X-Text-Style", String(response.headers["x-text-style"]));
    }
    res.setHeader("Access-Control-Expose-Headers", "X-Text-Box, X-Text-Style");
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 502;
    let detail = err.message || "AI edit failed";
    if (err.response?.data && typeof err.response.data.pipe === "function") {
      try {
        const chunks: any[] = [];
        for await (const chunk of err.response.data) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          const json = JSON.parse(text);
          detail = json.detail || json.error || json.message || text;
        } catch {
          detail = text || detail;
        }
      } catch { /* ignore */ }
    }
    res.status(status).json({ detail });
  }
});

// 0.1 Download prepared job endpoint
app.get("/api/download/:jobId", async (req, res) => {
  try {
    const jobId = req.params.jobId;
    if (!jobId) {
      return res.status(400).json({ error: "Missing jobId." });
    }

    const response = await axios.get(`${FASTAPI_BASE_URL}/download/${jobId}`, {
      responseType: "stream",
      timeout: 180000,
    });

    const contentType = response.headers["content-type"] ? String(response.headers["content-type"]) : "video/mp4";
    res.setHeader("Content-Type", contentType);
    if (response.headers["content-disposition"]) {
      res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
    }
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || (err.code === "ECONNABORTED" ? 408 : 500);
    res.status(status).json({
      status,
      error: status === 408 ? "Almost ready... please wait a few seconds" : err.message,
    });
  }
});

// 0.2 Real-time progress status endpoint for v9.0
app.get("/api/status/:jobId", async (req, res) => {
  try {
    const jobId = req.params.jobId;
    if (!jobId) {
      return res.status(400).json({ error: "Missing jobId." });
    }

    const response = await axios.get(`${FASTAPI_BASE_URL}/status/${jobId}`, {
      timeout: 15000,
    });

    res.json(response.data);
  } catch (err: any) {
    const status = err.response?.status || 500;
    const data = err.response?.data || { error: err.message };
    res.status(status).json(data);
  }
});

// 1. Multi Downloader proxy to live FastAPI backend with fallback & error inspection
app.post("/api/download", upload.none(), async (req, res) => {
  try {
    const url = req.body?.url;
    const type = req.body?.type || "video";
    const cookies = req.body?.cookies;

    if (!url) {
      return res.status(400).json({ detail: "Missing required parameter 'url'." });
    }

    const trimmedUrl = String(url).trim();
    const form = new FormData();
    form.append("url", trimmedUrl);
    form.append("type", type);
    if (cookies) {
      form.append("cookies", String(cookies).trim());
    }

    const response = await axios.post(`${FASTAPI_BASE_URL}/download`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 180000, // 3 minutes timeout for larger videos
    });

    const contentType = response.headers["content-type"] ? String(response.headers["content-type"]) : "video/mp4";
    res.setHeader("Content-Type", contentType);
    if (response.headers["content-disposition"]) {
      res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
    }

    // Forward video metadata headers sent by backend
    const metaHeaders = [
      "x-video-title",
      "x-video-thumbnail",
      "x-video-duration",
      "x-video-uploader"
    ];
    for (const headerName of metaHeaders) {
      if (response.headers[headerName]) {
        res.setHeader(headerName, String(response.headers[headerName]));
      }
    }
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Disposition, Content-Type, X-Video-Title, X-Video-Thumbnail, X-Video-Duration, X-Video-Uploader"
    );

    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || (err.code === "ECONNABORTED" ? 504 : 500);
    let detail = err.message;
    if (err.response?.data) {
      try {
        if (typeof err.response.data.pipe === "function") {
          const chunks: any[] = [];
          for await (const chunk of err.response.data) chunks.push(chunk);
          detail = Buffer.concat(chunks).toString("utf8");
        } else {
          detail = err.response.data.toString();
        }
      } catch {
        detail = err.message;
      }
    }

    // Unpack nested JSON strings if present (e.g. {"detail":"..."})
    let parsedDetail = detail;
    try {
      const parsed = JSON.parse(detail);
      if (parsed && typeof parsed === "object") {
        parsedDetail = parsed.detail || parsed.error || parsed.message || detail;
      }
    } catch {
      // not JSON
    }

    const isBotCheck = /sign in to confirm you(?:’|')re not a bot|bot detection|--cookies-from-browser|--cookies/i.test(parsedDetail);
    const isAgeRestricted = /sign in to confirm your age|age-restricted/i.test(parsedDetail);

    res.status(status).json({
      detail: parsedDetail,
      rawDetail: detail,
      statusCode: status,
      isBotCheck,
      isAgeRestricted,
      source: "fastapi-proxy"
    });
  }
});

// 2. Background Remover proxy to https://api.node2imgbg.de5.net/remove-bg
app.post("/api/remove-bg", (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) return res.status(400).json({ detail: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    const file = files && files.length > 0 ? files[0] : (req as any).file;

    if (!file) {
      return res.status(400).json({ detail: "No image file provided. Please provide a 'file' parameter." });
    }

    const form = new FormData();
    form.append("file", file.buffer, {
      filename: file.originalname || "image.png",
      contentType: file.mimetype || "image/png",
    });

    const response = await axios.post(`${NODE2IMGBG_BASE_URL}/remove-bg`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 120000,
    });

    const contentType = response.headers["content-type"] ? String(response.headers["content-type"]) : "image/png";
    res.setHeader("Content-Type", contentType);
    if (response.headers["content-disposition"]) {
      res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
    }
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 500;
    let detail = err.message;
    if (err.response?.data) {
      try {
        if (typeof err.response.data.pipe === "function") {
          const chunks: any[] = [];
          for await (const chunk of err.response.data) chunks.push(chunk);
          detail = Buffer.concat(chunks).toString("utf8");
        } else {
          detail = err.response.data.toString();
        }
      } catch {
        detail = err.message;
      }
    }
    res.status(status).json({ detail });
  }
});

// 3. Resolution Upscaler proxy to https://api.node2imgbg.de5.net/upscale
app.post("/api/upscale", (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) return res.status(400).json({ detail: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    const file = files && files.length > 0 ? files[0] : (req as any).file;

    if (!file) {
      return res.status(400).json({ detail: "No image file provided. Please provide a 'file' parameter." });
    }

    const targetResolution = req.body?.target_resolution || "1080p";
    const form = new FormData();
    form.append("file", file.buffer, {
      filename: file.originalname || "image.png",
      contentType: file.mimetype || "image/jpeg",
    });
    form.append("target_resolution", String(targetResolution));

    const response = await axios.post(`${NODE2IMGBG_BASE_URL}/upscale`, form, {
      headers: form.getHeaders(),
      responseType: "stream",
      timeout: 120000,
    });

    const contentType = response.headers["content-type"] ? String(response.headers["content-type"]) : "image/jpeg";
    res.setHeader("Content-Type", contentType);
    if (response.headers["content-disposition"]) {
      res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
    }
    pipeStreamSafely(response.data, res);
  } catch (err: any) {
    const status = err.response?.status || 500;
    let detail = err.message;
    if (err.response?.data) {
      try {
        if (typeof err.response.data.pipe === "function") {
          const chunks: any[] = [];
          for await (const chunk of err.response.data) chunks.push(chunk);
          detail = Buffer.concat(chunks).toString("utf8");
        } else {
          detail = err.response.data.toString();
        }
      } catch {
        detail = err.message;
      }
    }
    res.status(status).json({ detail });
  }
});

// 4. Newspaper Match Cut Viral Effect Proxy
app.post("/api/viral/newspaper-match", upload.any(), async (req, res) => {
  try {
    const form = new FormData();
    Object.keys(req.body || {}).forEach((key) => {
      form.append(key, String(req.body[key]));
    });

    const response = await axios.post(`${NODE2IMGBG_BASE_URL}/api/viral/newspaper-match`, form, {
      headers: form.getHeaders(),
      timeout: 120000,
    });

    res.json(response.data);
  } catch (err: any) {
    // If backend returns video binary or json
    if (err.response?.data) {
      const status = err.response.status || 500;
      return res.status(status).send(err.response.data);
    }
    res.status(500).json({ error: err.message || "Failed to process Newspaper Match Cut" });
  }
});

// 5. Flight Map Viral Effect Proxy
app.post("/api/viral/flight-map", upload.any(), async (req, res) => {
  try {
    const form = new FormData();
    Object.keys(req.body || {}).forEach((key) => {
      form.append(key, String(req.body[key]));
    });

    const response = await axios.post(`${NODE2IMGBG_BASE_URL}/api/viral/flight-map`, form, {
      headers: form.getHeaders(),
      timeout: 120000,
    });

    res.json(response.data);
  } catch (err: any) {
    if (err.response?.data) {
      const status = err.response.status || 500;
      return res.status(status).send(err.response.data);
    }
    res.status(500).json({ error: err.message || "Failed to process Flight Map" });
  }
});

// The endpoint for multi social media downloader with 12 sequential failovers & client-driven reporting
app.post("/api/multi-download", async (req, res) => {
  try {
    const { url, type } = req.body;
    if (!url) {
      return res.status(400).json({ error: "Missing required parameter 'url'." });
    }

    const rawIndex = req.body.index !== undefined ? req.body.index : req.query.backendIndex;
    const index = rawIndex !== undefined && rawIndex !== null ? parseInt(String(rawIndex), 10) : undefined;
    const trimmedUrl = String(url).trim();
    const backends = getMultiDownloadBackends();
    const downloadType = type || "video";

    // If a specific index is requested, try ONLY that backend URL.
    // This allows the client-side to do step-by-step progress/failover reporting!
    if (typeof index === "number" && !isNaN(index) && index >= 0 && index < backends.length) {
      const targetBackend = backends[index];
      console.log(`[MultiDownloader] Client-driven attempt on index ${index}: ${targetBackend}`);
      
      try {
        const response = await axios.post(`${targetBackend.replace(/\/$/, "")}/download`, {
          url: trimmedUrl,
          type: downloadType
        }, {
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
          },
          timeout: 60000, // 60 seconds timeout
          responseType: "stream"
        });

        // Set content headers from backend response
        const contentType = String(response.headers["content-type"] || "application/octet-stream");
        res.setHeader("Content-Type", contentType);
        
        if (response.headers["content-disposition"]) {
          res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
        } else {
          const extension = downloadType === "audio" ? "mp3" : "mp4";
          res.setHeader("Content-Disposition", `attachment; filename="download.${extension}"`);
        }

        // Pipe the stream to response
        pipeStreamSafely(response.data, res);
        return;
      } catch (err: any) {
        let errDetails = err.message;
        if (err.response && err.response.data && typeof err.response.data.on === "function") {
          try {
            const chunks: any[] = [];
            for await (const chunk of err.response.data) {
              chunks.push(chunk);
            }
            const buffer = Buffer.concat(chunks);
            const text = buffer.toString("utf8");
            errDetails = text || err.message;
          } catch (e) {
            console.error("[MultiDownloader] Failed to read error stream:", e);
          }
        }
        console.error(`[MultiDownloader] Client-driven index ${index} failed:`, err.response?.status, errDetails);
        const errStatus = err.response?.status || 502;
        return res.status(errStatus).json({ 
          error: `Backend index ${index} failed.`, 
          details: errDetails,
          backendIndex: index
        });
      }
    }

    // Server-side failover loop fallback (if index is not provided)
    let lastError: any = null;
    for (let i = 0; i < backends.length; i++) {
      const backendUrl = backends[i];
      console.log(`[MultiDownloader] Server-driven attempt ${i + 1}/${backends.length}: ${backendUrl}`);
      try {
        const response = await axios.post(`${backendUrl.replace(/\/$/, "")}/download`, {
          url: trimmedUrl,
          type: downloadType
        }, {
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
          },
          timeout: 60000,
          responseType: "stream"
        });

        if (response.status === 200) {
          console.log(`[MultiDownloader] Server-driven attempt ${i + 1} Succeeded!`);
          const contentType = String(response.headers["content-type"] || "application/octet-stream");
          res.setHeader("Content-Type", contentType);
          if (response.headers["content-disposition"]) {
            res.setHeader("Content-Disposition", String(response.headers["content-disposition"]));
          } else {
            const extension = downloadType === "audio" ? "mp3" : "mp4";
            res.setHeader("Content-Disposition", `attachment; filename="download.${extension}"`);
          }
          pipeStreamSafely(response.data, res);
          return;
        }
      } catch (err: any) {
        console.warn(`[MultiDownloader] Server-driven attempt ${i + 1} failed: ${err.message}`);
        lastError = err;
      }
    }

    // All failed
    return res.status(503).json({
      error: "All servers busy/unavailable",
      details: lastError?.message || "All 12 attempts returned error or timed out."
    });

  } catch (error: any) {
    console.error("[MultiDownloader] Server error:", error);
    return res.status(500).json({ error: "Internal Server Error", details: error.message });
  }
});

// The endpoint for background removal (maintains secure server-side execution with key rotation + retry fallback)
app.post("/api/remove-bg", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image file provided" });
    }

    const maxAttempts = Math.max(1, keyManager.getKeysCount());
    let lastError: any = null;

    // Try rotating keys if any calls fail due to limits or server errors
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const hfKey = keyManager.getNextKey();
      if (!hfKey) {
        return res.status(500).json({ error: "HF_API_KEYS not configured on server" });
      }

      keyManager.recordUsage(hfKey);

      // Bria AI's RMBG-1.4 model via HF Inference API
      const MODEL_URL = "https://api-inference.huggingface.co/models/briaai/RMBG-1.4"; // High-quality HD background removal Model
      
      try {
        const response = await axios.post(MODEL_URL, req.file.buffer, {
          headers: {
            "Authorization": `Bearer ${hfKey}`,
            "Content-Type": req.file.mimetype,
            // Ensure that HF knows we're waiting for completion if pipeline is loading
            "x-wait-for-model": "true", 
          },
          responseType: "arraybuffer",
          timeout: 45000 // 45 seconds timeout for high-res images
        });

        // The output is an image buffer
        const imageBuffer = Buffer.from(response.data);

        // Set correct headers for image response
        res.setHeader("Content-Type", "image/png");
        res.setHeader("Content-Disposition", "attachment; filename=\"bg-removed.png\"");
        return res.send(imageBuffer);

      } catch (error: any) {
        lastError = error;
        const status = error.response?.status;
        const errMsg = error.response?.data
          ? Buffer.from(error.response.data).toString()
          : error.message;

        console.error(`HF Key [${hfKey.substring(0, 8)}...] failed:`, status, errMsg);
        
        // Report error/limit reached to Key Manager so we bypass it immediately next time
        keyManager.reportError(hfKey);
      }
    }

    // All configured keys failed
    const finalStatus = lastError.response?.status || 500;
    const finalErrMsg = lastError.response?.data 
      ? Buffer.from(lastError.response.data).toString()
      : lastError.message;

    return res.status(finalStatus).json({ 
      error: `Hugging Face API request failed across all keys.`,
      details: finalErrMsg 
    });

  } catch (error: any) {
    console.error("Internal Server Error processing image:", error);
    res.status(500).json({ error: "Internal Server Error", details: error.message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.on("error", (err) => {
    console.error("HTTP server error:", err);
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Promise Rejection:", reason);
});

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
