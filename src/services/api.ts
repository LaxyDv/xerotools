/**
 * XeroTools Live Backend Service
 * Connected to live FastAPI backend at https://api.xero-backnode1.de5.net
 */

export const FASTAPI_BASE_URL = "https://api.xero-backnode1.de5.net";

export interface MediaMetadata {
  title?: string;
  thumbnail?: string;
  duration?: string;
  uploader?: string;
}

export interface DownloadResponse {
  blob: Blob;
  fileName: string;
  contentType: string;
  fileSize: number;
  metadata?: MediaMetadata;
}

export interface ImageProcessResponse {
  blob: Blob;
  url: string;
  fileName: string;
  fileSize: number;
}

export interface PrepareResponse {
  job_id: string;
  title: string;
  thumbnail: string;
  duration: string;
  uploader: string;
  video_id: string;
  is_cached?: boolean;
  view_count?: string | number;
  views?: string | number;
}

export function getJobDownloadUrl(jobId: string): string {
  return `${FASTAPI_BASE_URL}/download/${jobId}`;
}

export function triggerDirectJobDownload(jobId: string, filename?: string): void {
  const directUrl = `${FASTAPI_BASE_URL}/download/${jobId}`;
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = directUrl;
  if (filename) a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) {
      document.body.removeChild(a);
    }
  }, 1000);
}

export async function prepareMedia(
  url: string,
  resolution: "420" | "720" | "1080" | "1440" | string = "1080",
  type: "video" | "audio" = "video"
): Promise<PrepareResponse> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    throw new Error("Please enter a valid URL.");
  }

  const numericRes = resolution.replace(/[^0-9]/g, "") || "1080";
  const formData = new FormData();
  formData.append("url", cleanUrl);
  formData.append("resolution", numericRes);
  formData.append("type", type);

  // 1. Direct call to https://api.xero-backnode1.de5.net/prepare
  try {
    const directRes = await fetch(`${FASTAPI_BASE_URL}/prepare`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      const data: PrepareResponse = await directRes.json();
      return data;
    }
  } catch {
    // If browser CORS or network fails, fallback to server proxy
  }

  // 2. Server proxy fallback
  const proxyRes = await fetch("/api/prepare", {
    method: "POST",
    body: formData,
  });

  if (!proxyRes.ok) {
    const errData = await proxyRes.json().catch(() => ({}));
    throw new Error(errData.detail || errData.error || "Unsupported link or video unavailable");
  }

  const data: PrepareResponse = await proxyRes.json();
  return data;
}

export interface JobStatusResponse {
  status: "starting" | "downloading" | "processing" | "ready" | "failed";
  percent: number;
  speed?: string;
  filename?: string;
  error?: string;
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  try {
    const directRes = await fetch(`${FASTAPI_BASE_URL}/status/${jobId}`);
    if (directRes.ok) {
      return await directRes.json();
    }
  } catch {
    // fallback
  }

  const proxyRes = await fetch(`/api/status/${jobId}`);
  if (proxyRes.ok) {
    return await proxyRes.json();
  }

  throw new Error("Unable to check status");
}

export async function probeJobReady(jobId: string): Promise<{ ready: boolean; status: number; percent?: number; speed?: string; filename?: string }> {
  // First attempt fast lightweight status check via /status/:jobId
  try {
    const jobStatus = await getJobStatus(jobId);
    if (jobStatus.status === "ready" || jobStatus.percent >= 100) {
      return { ready: true, status: 200, percent: 100, filename: jobStatus.filename };
    }
    return { ready: false, status: 408, percent: jobStatus.percent, speed: jobStatus.speed };
  } catch {
    // Fallback to checking download response header
  }

  try {
    const res = await fetch(`${FASTAPI_BASE_URL}/download/${jobId}`, {
      method: "GET",
    });
    const status = res.status;
    if (res.body && typeof res.body.cancel === "function") {
      res.body.cancel().catch(() => {});
    }
    return { ready: status === 200, status };
  } catch {
    try {
      const res = await fetch(`/api/download/${jobId}`);
      const status = res.status;
      if (res.body && typeof res.body.cancel === "function") {
        res.body.cancel().catch(() => {});
      }
      return { ready: status === 200, status };
    } catch {
      return { ready: false, status: 500 };
    }
  }
}

/**
 * Helper to trigger automatic file download in the browser
 */
export function triggerBrowserDownload(blob: Blob, fileName: string = "video.mp4"): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Extracts filename from Content-Disposition header if available
 */
function extractFilename(dispositionHeader: string | null, fallback: string): string {
  if (!dispositionHeader) return fallback;
  
  // Try filename*=utf-8''... (RFC 5987)
  const utf8Match = dispositionHeader.match(/filename\*=utf-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }

  // Try filename="xyz" or filename=xyz
  const match = dispositionHeader.match(/filename=["']?([^"';]+)["']?/i);
  if (match && match[1]) {
    return match[1].trim();
  }

  return fallback;
}

export class DownloadApiError extends Error {
  public isYouTubeBotCheck: boolean;
  public isAgeRestricted: boolean;
  public isRateLimited: boolean;
  public isPrivateOrRemoved: boolean;
  public rawDetail: string;
  public userTitle: string;
  public userMessage: string;
  public videoId?: string;
  public platform?: string;
  public resolutionTip?: string;

  constructor(message: string, info: {
    isYouTubeBotCheck?: boolean;
    isAgeRestricted?: boolean;
    isRateLimited?: boolean;
    isPrivateOrRemoved?: boolean;
    rawDetail?: string;
    userTitle?: string;
    userMessage?: string;
    videoId?: string;
    platform?: string;
    resolutionTip?: string;
  }) {
    super(message);
    this.name = "DownloadApiError";
    this.isYouTubeBotCheck = !!info.isYouTubeBotCheck;
    this.isAgeRestricted = !!info.isAgeRestricted;
    this.isRateLimited = !!info.isRateLimited;
    this.isPrivateOrRemoved = !!info.isPrivateOrRemoved;
    this.rawDetail = info.rawDetail || message;
    this.userTitle = info.userTitle || "Download Error";
    this.userMessage = info.userMessage || message;
    this.videoId = info.videoId;
    this.platform = info.platform;
    this.resolutionTip = info.resolutionTip;
  }
}

/**
 * Extracts YouTube 11-character video ID from a URL or yt-dlp error text
 */
export function extractYouTubeId(urlOrText: string): string | null {
  if (!urlOrText) return null;
  const ytdlpMatch = urlOrText.match(/\[youtube\]\s+([a-zA-Z0-9_-]{11}):/);
  if (ytdlpMatch && ytdlpMatch[1]) return ytdlpMatch[1];

  const watchMatch = urlOrText.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch && watchMatch[1]) return watchMatch[1];

  const shortMatch = urlOrText.match(/(?:youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  if (shortMatch && shortMatch[1]) return shortMatch[1];

  const embedMatch = urlOrText.match(/embed\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch && embedMatch[1]) return embedMatch[1];

  return null;
}

/**
 * Parses raw server errors, extracting nested JSON strings and identifying platform-specific barriers
 */
export function parseDownloadError(raw: any, targetUrl?: string, statusCode?: number): DownloadApiError {
  let text = "";
  if (typeof raw === "string") {
    text = raw;
  } else if (raw && typeof raw === "object") {
    text = raw.detail || raw.error || raw.message || JSON.stringify(raw);
  }

  // Unpack nested JSON strings if present (e.g. {"detail":"..."})
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      text = parsed.detail || parsed.error || parsed.message || text;
    }
  } catch {
    // not a JSON string
  }

  const is403or500 = statusCode === 403 || statusCode === 500 || /403|500/i.test(text);
  const isYouTubeBotCheck = /sign in to confirm you(?:’|')re not a bot|bot detection|--cookies-from-browser|--cookies/i.test(text);
  const isAgeRestricted = /sign in to confirm your age|age-restricted|confirm your age/i.test(text);
  const isPrivateOrRemoved = /private video|video unavailable|this video has been removed|login required/i.test(text);
  const isRateLimited = /too many requests|rate limit|http 429|429/i.test(text);
  const isTimedOut = /timed out|timeout|aborterror|abort/i.test(text);

  const videoId = extractYouTubeId(text) || (targetUrl ? extractYouTubeId(targetUrl) : null);
  const isYouTube = isYouTubeBotCheck || isAgeRestricted || /youtube|youtu\.be/i.test(targetUrl || "") || /\[youtube\]/i.test(text);

  let userTitle = "Download Error";
  let userMessage = text;
  let resolutionTip = "";

  // User requirement:
  // "If the backend returns a 403 or 500 error, display a user-friendly error message (like 'Video unavailable or blocked. Please try another link.')."
  if (is403or500 || isYouTubeBotCheck || isPrivateOrRemoved || isAgeRestricted) {
    userTitle = "Video Unavailable or Blocked";
    userMessage = "Video unavailable or blocked. Please try another link.";
    resolutionTip = isYouTubeBotCheck
      ? "YouTube occasionally restricts datacenter servers for specific links. Try downloading from TikTok, Instagram, Twitter/X, Reddit, Vimeo, or test another YouTube video."
      : "Please ensure the video link is public, accessible, and not age-restricted.";
  } else if (isTimedOut) {
    userTitle = "Download Timed Out";
    userMessage = "The request timed out after 3 minutes. The video may be exceptionally long or large.";
    resolutionTip = "Try selecting audio-only (MP3) or testing a shorter clip.";
  } else if (isRateLimited) {
    userTitle = "Too Many Requests (Rate Limited)";
    userMessage = "The host server or media platform is temporarily throttling requests. Please wait a moment.";
    resolutionTip = "Please pause for a few seconds and try downloading again.";
  } else {
    // Clean yt-dlp technical prefixes like "Download failed: ERROR: [youtube] "
    userMessage = text
      .replace(/^Download failed:\s*/i, "")
      .replace(/^ERROR:\s*\[[^\]]+\]\s*/i, "")
      .replace(/https?:\/\/github\.com\/[^\s]+/gi, "")
      .trim() || "Video unavailable or blocked. Please try another link.";
  }

  return new DownloadApiError(userMessage, {
    isYouTubeBotCheck,
    isAgeRestricted,
    isRateLimited,
    isPrivateOrRemoved,
    rawDetail: text,
    userTitle,
    userMessage,
    videoId: videoId || undefined,
    platform: isYouTube ? "YouTube" : undefined,
    resolutionTip,
  });
}

const DOWNLOAD_TIMEOUT_MS = 180000; // 180000 ms (3 minutes)

/**
 * Creates an AbortSignal with a specified timeout (default 180,000 ms = 3 minutes)
 */
function createTimeoutController(timeoutMs: number = DOWNLOAD_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Download timed out after ${timeoutMs / 1000} seconds.`));
  }, timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

/**
 * ENDPOINT 1: Multi Downloader
 * POST https://api.xero-backnode1.de5.net/download
 * Accepts FormData with:
 *   - url (string, required): The YouTube/social media URL
 *   - type (string, optional): "video" or "audio" (default: "video")
 *   - cookies (string, optional)
 * Returns: file download (MP4 for video, MP3 for audio)
 * Timeout: 180000 milliseconds (3 minutes)
 */
export async function downloadMedia(
  url: string,
  type: "video" | "audio" = "video",
  onProgress?: (message: string) => void,
  cookies?: string
): Promise<DownloadResponse> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    throw new DownloadApiError("Please enter a valid media link.", {
      userTitle: "Missing Media URL",
      userMessage: "Please enter or paste a valid video or audio link.",
    });
  }

  onProgress?.("Downloading... please wait");

  const formData = new FormData();
  formData.append("url", cleanUrl);
  formData.append("type", type);
  if (cookies) {
    formData.append("cookies", cookies.trim());
  }

  let response: Response | null = null;
  let lastErrorRaw: any = "";
  let lastStatusCode: number | undefined = undefined;

  // 1. Primary Attempt: Direct POST to https://api.xero-backnode1.de5.net/download with 180000ms timeout
  const directTimeout = createTimeoutController(DOWNLOAD_TIMEOUT_MS);
  try {
    onProgress?.("Downloading... please wait");
    const directRes = await fetch(`${FASTAPI_BASE_URL}/download`, {
      method: "POST",
      body: formData,
      signal: directTimeout.signal,
    });

    directTimeout.cleanup();

    if (directRes.ok) {
      response = directRes;
    } else {
      lastStatusCode = directRes.status;
      const errText = await directRes.text().catch(() => "");
      lastErrorRaw = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    directTimeout.cleanup();
    // In browsers, network timeouts or cross-origin restrictions can raise "Failed to fetch" / CORS errors
    lastErrorRaw = err.message || "Failed to fetch";
  }

  // 2. Seamless fallback: Proxy tunnel through local server route with 180000ms timeout
  // This bypasses browser CORS / mixed-content blocks when calling cross-origin directly
  if (!response) {
    const proxyTimeout = createTimeoutController(DOWNLOAD_TIMEOUT_MS);
    try {
      onProgress?.("Downloading... please wait");
      const proxyRes = await fetch("/api/download", {
        method: "POST",
        body: formData,
        signal: proxyTimeout.signal,
      });

      proxyTimeout.cleanup();

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        lastStatusCode = proxyRes.status;
        const errJson = await proxyRes.json().catch(() => ({}));
        if (errJson.statusCode) lastStatusCode = errJson.statusCode;
        lastErrorRaw = errJson.detail || errJson.rawDetail || errJson.error || lastErrorRaw || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      proxyTimeout.cleanup();
      lastErrorRaw = err.message || lastErrorRaw;
    }
  }

  if (!response || !response.ok) {
    throw parseDownloadError(lastErrorRaw, cleanUrl, lastStatusCode);
  }

  onProgress?.("Downloading... please wait");
  
  // Proper blob handling: Ensure response is treated as a 'blob'
  const blob = await response.blob();
  const contentType = response.headers.get("content-type") || (type === "audio" ? "audio/mpeg" : "video/mp4");
  
  // Fallback filename as requested: "video.mp4" or "audio.mp3"
  const defaultFallback = type === "audio" ? "audio.mp3" : "video.mp4";
  const rawFileName = extractFilename(response.headers.get("content-disposition"), defaultFallback);
  const fileName = rawFileName && rawFileName.includes(".") ? rawFileName : defaultFallback;

  // Helper to safely decode header strings
  const decodeHeader = (val: string | null): string | undefined => {
    if (!val) return undefined;
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    try {
      return decodeURIComponent(trimmed);
    } catch {
      return trimmed;
    }
  };

  const rawTitle = decodeHeader(response.headers.get("x-video-title"));
  let rawThumbnail = decodeHeader(response.headers.get("x-video-thumbnail"));
  const rawDuration = decodeHeader(response.headers.get("x-video-duration"));
  const rawUploader = decodeHeader(response.headers.get("x-video-uploader"));

  // Fallback YouTube thumbnail if header is missing
  if (!rawThumbnail) {
    const ytId = extractYouTubeId(cleanUrl);
    if (ytId) {
      rawThumbnail = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    }
  }

  const cleanTitle = rawTitle || (rawFileName && rawFileName !== defaultFallback ? rawFileName.replace(/\.[^/.]+$/, "") : undefined);

  const metadata: MediaMetadata = {
    title: cleanTitle,
    thumbnail: rawThumbnail,
    duration: rawDuration,
    uploader: rawUploader,
  };

  return {
    blob,
    fileName,
    contentType,
    fileSize: blob.size,
    metadata,
  };
}

/**
 * ENDPOINT 2: Background Remover
 * POST https://api.xero-backnode1.de5.net/remove-bg
 * Accepts FormData with:
 *   - file (File, required)
 * Returns: PNG image with background removed
 */
export async function removeBackground(
  file: File,
  onProgress?: (message: string) => void
): Promise<ImageProcessResponse> {
  if (!file) {
    throw new Error("Please select an image file to process.");
  }

  onProgress?.("Uploading image to FastAPI server...");

  const formData = new FormData();
  formData.append("file", file);

  let response: Response | null = null;
  let lastError = "";

  // 1. Direct call to live FastAPI backend
  try {
    onProgress?.("AI model segmenting background...");
    const directRes = await fetch(`${FASTAPI_BASE_URL}/remove-bg`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      response = directRes;
    } else {
      const errText = await directRes.text().catch(() => "");
      lastError = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    lastError = err.message || "Direct connection failed";
  }

  // 2. Fallback via proxy route
  if (!response) {
    try {
      onProgress?.("Routing through server proxy tunnel...");
      const proxyRes = await fetch("/api/remove-bg", {
        method: "POST",
        body: formData,
      });

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        const errJson = await proxyRes.json().catch(() => ({}));
        lastError = errJson.detail || errJson.error || lastError || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      lastError = err.message || lastError;
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Background removal failed. Please try a different image.");
  }

  onProgress?.("Rendering transparent PNG output...");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || "image";
  const fileName = `${baseName}-xero-nobg.png`;

  return {
    blob,
    url,
    fileName,
    fileSize: blob.size,
  };
}

/**
 * ENDPOINT 3: Resolution Upscaler
 * POST https://api.xero-backnode1.de5.net/upscale
 * Accepts FormData with:
 *   - file (File, required)
 *   - target_width (integer, optional, default: 1920)
 * Returns: Upscaled JPEG image
 */
export async function upscaleImage(
  file: File,
  targetWidth: number = 1920,
  onProgress?: (message: string) => void
): Promise<ImageProcessResponse> {
  if (!file) {
    throw new Error("Please select an image file to upscale.");
  }

  onProgress?.(`Uploading image (Target Width: ${targetWidth}px)...`);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("target_width", targetWidth.toString());

  let response: Response | null = null;
  let lastError = "";

  // 1. Direct call to live FastAPI backend
  try {
    onProgress?.(`Super-Resolution neural upscale to ${targetWidth}px...`);
    const directRes = await fetch(`${FASTAPI_BASE_URL}/upscale`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      response = directRes;
    } else {
      const errText = await directRes.text().catch(() => "");
      lastError = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    lastError = err.message || "Direct connection failed";
  }

  // 2. Fallback via proxy route
  if (!response) {
    try {
      onProgress?.("Routing through server proxy tunnel...");
      const proxyRes = await fetch("/api/upscale", {
        method: "POST",
        body: formData,
      });

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        const errJson = await proxyRes.json().catch(() => ({}));
        lastError = errJson.detail || errJson.error || lastError || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      lastError = err.message || lastError;
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Upscaling failed. Please verify the image file format.");
  }

  onProgress?.("Finalizing upscaled image output...");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || "image";
  const fileName = `${baseName}-xero-upscaled-${targetWidth}w.jpg`;

  return {
    blob,
    url,
    fileName,
    fileSize: blob.size,
  };
}
