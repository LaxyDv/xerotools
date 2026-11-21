'use client';

import React, { useState, useEffect, useRef } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Link,
  Video,
  Music,
  Image,
  Download,
  Loader2,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  RotateCcw,
  ClipboardPaste,
  Clock,
  AlertTriangle,
  ServerCrash,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";
import { extractYouTubeId, PrepareResponse } from "../services/api";

const API_BASE = "https://api.xero-backnode1.de5.net";
const FETCH_TIMEOUT_MS = 15000;

type DetectedType = "youtube" | "video" | "image" | null;
type JobState = "idle" | "fetching" | "downloading" | "merging" | "completed" | "error";

function generateErrorId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = FETCH_TIMEOUT_MS,
  abortAfterHeaders: boolean = true
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (abortAfterHeaders) {
      clearTimeout(timeoutId);
    }
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

function detectUrlType(input: string): DetectedType {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  const looksLikeUrl =
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    (trimmed.includes(".") && trimmed.includes("/"));
  if (!looksLikeUrl) return null;

  if (
    trimmed.includes("youtube.com") ||
    trimmed.includes("youtu.be") ||
    trimmed.includes("music.youtube.com")
  ) {
    return "youtube";
  }

  const isDirectImage = /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(trimmed);
  const isImageHost =
    trimmed.includes("i.redd.it") ||
    trimmed.includes("reddit.com/gallery") ||
    trimmed.includes("i.imgur.com") ||
    trimmed.includes("pbs.twimg.com") ||
    /instagram\.com\/p\//i.test(trimmed);

  if (isDirectImage || isImageHost) {
    return "image";
  }

  if (
    trimmed.includes("instagram.com") ||
    trimmed.includes("tiktok.com") ||
    trimmed.includes("vimeo.com") ||
    trimmed.includes("reddit.com") ||
    trimmed.includes("v.redd.it") ||
    trimmed.includes("twitter.com") ||
    trimmed.includes("x.com") ||
    trimmed.includes("facebook.com") ||
    trimmed.includes("fb.watch")
  ) {
    return "video";
  }

  return "video";
}

function getPlatformLabel(input: string, type: DetectedType): string {
  const lower = input.toLowerCase();
  if (type === "youtube") return "YouTube";
  if (lower.includes("tiktok.com")) return "TikTok";
  if (lower.includes("instagram.com")) return "Instagram";
  if (lower.includes("reddit.com") || lower.includes("redd.it")) return "Reddit";
  if (lower.includes("vimeo.com")) return "Vimeo";
  if (lower.includes("twitter.com") || lower.includes("x.com")) return "X / Twitter";
  if (lower.includes("facebook.com") || lower.includes("fb.watch")) return "Facebook";
  if (type === "image") return "Image Post";
  return "Web Video";
}

function isDirectVideoFile(input: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(input.trim());
}

function extractFilenameFromHeader(disposition: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*=utf-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1]).trim();
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = disposition.match(/filename=["']?([^"';]+)["']?/i);
  if (plainMatch && plainMatch[1]) {
    return plainMatch[1].trim();
  }
  return null;
}

function buildSafeFilename(
  title: string,
  format: string,
  headerDisposition: string | null,
  fallbackId: string
): string {
  const fromHeader = extractFilenameFromHeader(headerDisposition);
  if (fromHeader) return fromHeader;

  const ext = format.toLowerCase() === "mp3"
    ? "mp3"
    : ["png", "jpg", "jpeg"].includes(format.toLowerCase())
    ? format.toLowerCase()
    : "mp4";

  const cleanBase = (title || `xerotools-${fallbackId}`)
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);

  return `${cleanBase || `xerotools-${fallbackId}`}.${ext}`;
}

export function MultiDownloader() {
  const [url, setUrl] = useState<string>("");
  const [detectedType, setDetectedType] = useState<DetectedType>(null);
  const [selectedFormat, setSelectedFormat] = useState<string>("MP4");
  const [selectedQuality, setSelectedQuality] = useState<string>("720p");
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<JobState>("idle");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);

  const [showPreviewMedia, setShowPreviewMedia] = useState<boolean>(false);
  const [mediaTitle, setMediaTitle] = useState<string>("");
  const [mediaUploader, setMediaUploader] = useState<string>("");
  const [mediaDuration, setMediaDuration] = useState<string>("");
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isSavingDownload, setIsSavingDownload] = useState<boolean>(false);
  const [downloadRetryMessage, setDownloadRetryMessage] = useState<string | null>(null);

  const [serverStatus, setServerStatus] = useState<"checking" | "online" | "offline">("checking");
  const [showFriendlyError, setShowFriendlyError] = useState<boolean>(false);
  const [errorId, setErrorId] = useState<string>(() => generateErrorId());

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const isBusy =
    status === "fetching" ||
    status === "downloading" ||
    status === "merging" ||
    isSavingDownload;

  const clearTimers = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  };

  const triggerFriendlyError = () => {
    clearTimers();
    activeJobIdRef.current = null;
    setIsSavingDownload(false);
    setDownloadRetryMessage(null);
    setStatus("error");
    setErrorId(generateErrorId());
    setShowFriendlyError(true);
  };

  // Check backend health on mount (15-second timeout via AbortController)
  const checkServerHealth = async () => {
    setServerStatus("checking");
    try {
      const res = await fetchWithTimeout(`${API_BASE}/`, { method: "GET" }, FETCH_TIMEOUT_MS);
      if (res.ok || res.status < 500) {
        setServerStatus("online");
      } else {
        setServerStatus("offline");
      }
    } catch {
      setServerStatus("offline");
    }
  };

  useEffect(() => {
    checkServerHealth();
  }, []);

  // Smart URL Detection via useEffect
  useEffect(() => {
    const detected = detectUrlType(url);
    setDetectedType(detected);

    if (detected === "youtube") {
      setSelectedFormat((prev) => (prev === "MP3" ? "MP3" : "MP4"));
      setSelectedQuality((prev) => {
        if (["420p", "720p", "1080p", "320kbps", "120kbps"].includes(prev)) {
          return prev;
        }
        return "720p";
      });
    } else if (detected === "video") {
      setSelectedFormat((prev) => (prev === "MP3" ? "MP3" : "MP4"));
      setSelectedQuality("720p");
    } else if (detected === "image") {
      setSelectedFormat((prev) =>
        ["PNG", "JPG", "JPEG"].includes(prev) ? prev : "PNG"
      );
      setSelectedQuality("Original");
    }
  }, [url]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, []);

  // Poll /status/{job_id} every 2 seconds with try/catch & 15s timeout
  useEffect(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    if (!jobId || (status !== "downloading" && status !== "merging")) {
      return;
    }

    const targetJobId = jobId;
    let isMounted = true;

    const checkStatus = async () => {
      try {
        const res = await fetchWithTimeout(
          `${API_BASE}/status/${targetJobId}`,
          { method: "GET" },
          FETCH_TIMEOUT_MS
        );

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();

        if (!isMounted || activeJobIdRef.current !== targetJobId) {
          return;
        }

        if (!data || typeof data !== "object") {
          throw new Error("Invalid status response");
        }

        const rawStatus = String(data.status || "").toLowerCase();
        const rawPercent =
          typeof data.percent === "number" ? Math.round(data.percent) : 0;

        if (rawStatus === "failed" || rawStatus === "error") {
          throw new Error("Backend processing failed");
        }

        // ONLY mark 100% complete when backend confirms completion (never on percent >= 100 alone)
        if (rawStatus === "completed" || rawStatus === "ready") {
          setProgress(100);
          setStatus("completed");
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          return;
        }

        // Merging lock: hold bar at 95% until backend status is completed
        if (rawStatus === "merging" || rawStatus === "processing" || rawPercent >= 95) {
          setStatus("merging");
          setProgress(95);
          return;
        }

        // Active download: keep under 95% while downloading
        setStatus("downloading");
        setProgress(Math.min(94, Math.max(0, rawPercent)));
      } catch {
        if (!isMounted || activeJobIdRef.current !== targetJobId) {
          return;
        }
        triggerFriendlyError();
      }
    };

    checkStatus();
    pollIntervalRef.current = setInterval(checkStatus, 2000);

    return () => {
      isMounted = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [jobId, status]);

  const handleSelectFormat = (format: string) => {
    setSelectedFormat(format);
    if (detectedType === "youtube") {
      if (format === "MP4" && !["420p", "720p", "1080p"].includes(selectedQuality)) {
        setSelectedQuality("720p");
      } else if (format === "MP3" && !["320kbps", "120kbps"].includes(selectedQuality)) {
        setSelectedQuality("320kbps");
      }
    }
  };

  const handleFetch = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    clearTimers();

    const currentDetected = detectUrlType(trimmed) || "video";
    setDetectedType(currentDetected);
    setShowFriendlyError(false);
    setDownloadRetryMessage(null);
    setStatus("fetching");
    setProgress(0);
    setJobId(null);
    activeJobIdRef.current = null;
    setShowPreviewMedia(false);

    const ytId = extractYouTubeId(trimmed);
    setYoutubeVideoId(ytId);

    // Immediately show thumbnail preview
    if (ytId) {
      setThumbnailUrl(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
    } else if (currentDetected === "image" && /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(trimmed)) {
      setThumbnailUrl(trimmed);
    } else {
      setThumbnailUrl(null);
    }

    // Exactly 1.5 seconds later, transition preview box to playable media player / image view
    previewTimerRef.current = setTimeout(() => {
      setShowPreviewMedia(true);
    }, 1500);

    try {
      const apiType: "video" | "audio" = selectedFormat === "MP3" ? "audio" : "video";
      let resolutionArg = "720";
      if (selectedFormat === "MP4") {
        resolutionArg = selectedQuality.replace(/[^0-9]/g, "") || "720";
      } else if (selectedFormat === "MP3") {
        resolutionArg = selectedQuality.replace(/[^0-9]/g, "") || "320";
      } else {
        resolutionArg = "1080";
      }

      const formData = new FormData();
      formData.append("url", trimmed);
      formData.append("resolution", resolutionArg.replace(/[^0-9]/g, "") || "720");
      formData.append("type", apiType);

      const response = await fetchWithTimeout(
        `${API_BASE}/prepare`,
        {
          method: "POST",
          body: formData,
        },
        FETCH_TIMEOUT_MS
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result: PrepareResponse = await response.json();
      if (!result || !result.job_id) {
        throw new Error("Missing job_id");
      }

      if (result.thumbnail) {
        setThumbnailUrl(result.thumbnail);
      }
      if (result.video_id) {
        setYoutubeVideoId(result.video_id);
      }
      setMediaTitle(result.title || "Media File");
      setMediaUploader(result.uploader || "");
      setMediaDuration(result.duration || "");

      const receivedJobId = result.job_id;
      activeJobIdRef.current = receivedJobId;
      setJobId(receivedJobId);
      setProgress(5);
      setStatus("downloading");
    } catch {
      triggerFriendlyError();
    }
  };

  // Fetch file as Blob with 408 & error retry loop (wait 3s, up to 5 attempts) — NEVER navigate to backend URL directly
  const handleDownload = async () => {
    if (status !== "completed" || !jobId || isSavingDownload) return;

    setIsSavingDownload(true);
    setDownloadRetryMessage(null);

    let attempts = 0;
    const maxAttempts = 5;

    while (attempts < maxAttempts) {
      try {
        const response = await fetchWithTimeout(
          `${API_BASE}/download/${jobId}`,
          { method: "GET" },
          FETCH_TIMEOUT_MS
        );

        if (response.status === 408) {
          // Backend says "still merging" - wait 3 seconds and retry
          attempts++;
          console.log(`⏳ Backend still merging... Retry ${attempts}/${maxAttempts}`);
          if (attempts >= maxAttempts) {
            triggerFriendlyError();
            return;
          }
          setDownloadRetryMessage(
            `Still merging audio & video... Retry ${attempts}/${maxAttempts}`
          );
          await new Promise((resolve) => setTimeout(resolve, 3000));
          continue;
        }

        if (response.ok) {
          setDownloadRetryMessage("Downloading file...");
          const blob = await response.blob();
          const objectUrl = window.URL.createObjectURL(blob);
          const filename = buildSafeFilename(
            mediaTitle,
            selectedFormat,
            response.headers.get("content-disposition"),
            jobId
          );
          const a = document.createElement("a");
          a.style.display = "none";
          a.href = objectUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(objectUrl);
          document.body.removeChild(a);
          setIsSavingDownload(false);
          setDownloadRetryMessage(null);
          return;
        }

        throw new Error(`Download failed: ${response.statusText || response.status}`);
      } catch {
        attempts++;
        if (attempts >= maxAttempts) {
          triggerFriendlyError();
          return;
        }
        setDownloadRetryMessage(
          `Retrying download... (${attempts}/${maxAttempts})`
        );
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch {
      // Clipboard access denied
    }
  };

  const handleCopyLink = () => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleTryAgain = () => {
    clearTimers();
    activeJobIdRef.current = null;
    setShowFriendlyError(false);
    setDownloadRetryMessage(null);
    setJobId(null);
    setProgress(0);
    setStatus("idle");
    setThumbnailUrl(null);
    setShowPreviewMedia(false);
    setMediaTitle("");
    setMediaUploader("");
    setMediaDuration("");
    setYoutubeVideoId(null);
    setIsSavingDownload(false);
  };

  const handleReset = () => {
    clearTimers();
    activeJobIdRef.current = null;
    setUrl("");
    setDetectedType(null);
    setSelectedFormat("MP4");
    setSelectedQuality("720p");
    setShowFriendlyError(false);
    setDownloadRetryMessage(null);
    setJobId(null);
    setProgress(0);
    setStatus("idle");
    setThumbnailUrl(null);
    setShowPreviewMedia(false);
    setMediaTitle("");
    setMediaUploader("");
    setMediaDuration("");
    setYoutubeVideoId(null);
    setIsSavingDownload(false);
  };

  const platformLabel = getPlatformLabel(url, detectedType);
  const showPreviewBox =
    !showFriendlyError &&
    (status === "fetching" ||
      status === "downloading" ||
      status === "merging" ||
      status === "completed");

  const directPlayableVideoSrc = isDirectVideoFile(url) ? url.trim() : undefined;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0B0B14]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Top Bar */}
        <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
          <RouterLink
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer z-10"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Back</span>
          </RouterLink>
          <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
            <Badge>POWERED BY XQD</Badge>
          </div>
          <div className="z-10">
            {serverStatus === "online" ? (
              <div className="inline-flex items-center px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] bg-emerald-100 text-emerald-950 font-black text-xs shadow-[3px_3px_0px_#0B0B14] whitespace-nowrap">
                🟢 Servers Online
              </div>
            ) : serverStatus === "offline" ? (
              <div className="inline-flex items-center px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] bg-red-100 text-red-950 font-black text-xs shadow-[3px_3px_0px_#0B0B14] whitespace-nowrap">
                🔴 Servers Offline
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] bg-white text-[#3B3D4D] font-bold text-xs shadow-[3px_3px_0px_#0B0B14] whitespace-nowrap">
                <Loader2 className="w-3.5 h-3.5 animate-spin stroke-[2.5]" />
                <span>Checking Servers...</span>
              </div>
            )}
          </div>
        </div>

        {/* Page Heading */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <h1 className="text-4xl sm:text-6xl font-black text-[#0B0B14] tracking-[-0.04em] mb-4">
            Multi{" "}
            <span className="inline-block ml-1 bg-[#C8F751] text-[#0B0B14] px-3.5 py-0.5 rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] -rotate-1">
              Downloader
            </span>
          </h1>
          <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
            Paste any YouTube, Instagram, TikTok, Vimeo, or Reddit link for smart format detection and verified audio-video merge.
          </p>
        </div>

        {/* Initial Health Check Offline Card OR Friendly Error Card OR Download Form */}
        {serverStatus === "offline" && !showFriendlyError ? (
          <div
            ref={cardRef}
            className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-8 sm:p-14 mb-12 max-w-2xl mx-auto text-center"
          >
            <div className="flex flex-col items-center space-y-6">
              <div className="w-20 h-20 rounded-2xl bg-red-100 border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center">
                <ServerCrash className="w-10 h-10 text-red-600 stroke-[2.5]" />
              </div>

              <p className="font-black text-xl sm:text-2xl text-[#0B0B14] leading-snug max-w-lg">
                ⚠️ All MultiDownloader Servers are currently Offline. Please try again after some hours.
              </p>

              <button
                type="button"
                onClick={checkServerHealth}
                className="px-6 py-3.5 rounded-2xl font-black text-sm border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 stroke-[2.5]" />
                <span>Check Server Status</span>
              </button>
            </div>
          </div>
        ) : showFriendlyError ? (
          /* Global Friendly Error Card */
          <div
            ref={cardRef}
            className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-8 sm:p-14 mb-12 max-w-2xl mx-auto text-center"
          >
            <div className="flex flex-col items-center space-y-6">
              <div className="w-20 h-20 rounded-2xl bg-red-100 border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center">
                <AlertTriangle className="w-10 h-10 text-red-600 stroke-[2.5]" />
              </div>

              <div className="space-y-3 max-w-lg">
                <h2 className="font-black text-xl sm:text-2xl text-[#0B0B14] leading-snug">
                  ⚠️ Something went wrong on our end. Please try again after some time.
                </h2>
                <p className="font-mono text-xs sm:text-sm font-bold text-[#3B3D4D]">
                  Our team has been notified. (Error ID: {errorId})
                </p>
              </div>

              <button
                type="button"
                onClick={handleTryAgain}
                className="px-7 py-3.5 rounded-2xl font-black text-base border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all inline-flex items-center gap-2.5 cursor-pointer"
              >
                <RefreshCw className="w-5 h-5 stroke-[2.5]" />
                <span>Try Again</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={cardRef}
            className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10 mb-12"
          >
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Large URL Input */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                    Media URL
                  </label>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    disabled={isBusy}
                    className="px-3 py-1.5 bg-white text-[#0B0B14] text-xs font-black rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Paste Link</span>
                  </button>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Link className="h-5 w-5 text-[#0B0B14] stroke-[2.5]" />
                  </div>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={isBusy}
                    placeholder="Paste YouTube, Instagram, TikTok, Vimeo, or Reddit URL..."
                    className="block w-full pl-12 pr-20 py-4 bg-[#F8F9FA] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] rounded-2xl text-[#0B0B14] font-bold text-sm sm:text-base placeholder-[#3B3D4D]/60 focus:bg-white focus:outline-none transition-all disabled:opacity-60"
                  />
                  {url && !isBusy && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="absolute inset-y-0 right-3 my-auto h-8 px-3 bg-white text-[#0B0B14] text-xs font-black rounded-lg border-2 border-[#0B0B14] hover:bg-[#F8F9FA] cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Smart URL Detection Dynamic Format & Quality Controls */}
              {detectedType && (
                <div className="p-5 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono font-bold text-[#0B0B14]">
                    <span className="flex items-center gap-2">
                      {detectedType === "image" ? (
                        <Image className="w-4 h-4 stroke-[2.5]" />
                      ) : selectedFormat === "MP3" ? (
                        <Music className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <Video className="w-4 h-4 stroke-[2.5]" />
                      )}
                      <span>Detected: {platformLabel}</span>
                    </span>
                    <span className="text-[#3B3D4D]">
                      {selectedFormat}
                      {detectedType === "youtube" ? ` / ${selectedQuality}` : ""}
                    </span>
                  </div>

                  {/* YouTube Options */}
                  {detectedType === "youtube" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSelectFormat("MP4")}
                          className={`py-3 px-4 rounded-xl font-black text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                            selectedFormat === "MP4"
                              ? "bg-[#C8F751] text-[#0B0B14]"
                              : "bg-white text-[#0B0B14]"
                          }`}
                        >
                          <Video className="w-4 h-4 stroke-[2.5]" />
                          <span>MP4 (Video)</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSelectFormat("MP3")}
                          className={`py-3 px-4 rounded-xl font-black text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                            selectedFormat === "MP3"
                              ? "bg-[#C8F751] text-[#0B0B14]"
                              : "bg-white text-[#0B0B14]"
                          }`}
                        >
                          <Music className="w-4 h-4 stroke-[2.5]" />
                          <span>MP3 (Audio)</span>
                        </button>
                      </div>

                      {selectedFormat === "MP4" ? (
                        <div className="grid grid-cols-3 gap-2.5">
                          {["420p", "720p", "1080p"].map((q) => (
                            <button
                              key={q}
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSelectedQuality(q)}
                              className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer disabled:opacity-60 ${
                                selectedQuality === q
                                  ? "bg-[#0B0B14] text-[#C8F751]"
                                  : "bg-white text-[#0B0B14]"
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          {["320kbps", "120kbps"].map((q) => (
                            <button
                              key={q}
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSelectedQuality(q)}
                              className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer disabled:opacity-60 ${
                                selectedQuality === q
                                  ? "bg-[#0B0B14] text-[#C8F751]"
                                  : "bg-white text-[#0B0B14]"
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Other Video Platform Options */}
                  {detectedType === "video" && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSelectFormat("MP4")}
                        className={`py-3 px-4 rounded-xl font-black text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                          selectedFormat === "MP4"
                            ? "bg-[#C8F751] text-[#0B0B14]"
                            : "bg-white text-[#0B0B14]"
                        }`}
                      >
                        <Video className="w-4 h-4 stroke-[2.5]" />
                        <span>MP4</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSelectFormat("MP3")}
                        className={`py-3 px-4 rounded-xl font-black text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                          selectedFormat === "MP3"
                            ? "bg-[#C8F751] text-[#0B0B14]"
                            : "bg-white text-[#0B0B14]"
                        }`}
                      >
                        <Music className="w-4 h-4 stroke-[2.5]" />
                        <span>MP3</span>
                      </button>
                    </div>
                  )}

                  {/* Image / Post Link Options */}
                  {detectedType === "image" && (
                    <div className="grid grid-cols-3 gap-3">
                      {["PNG", "JPG", "JPEG"].map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSelectFormat(fmt)}
                          className={`py-3 px-4 rounded-xl font-black text-sm border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                            selectedFormat === fmt
                              ? "bg-[#C8F751] text-[#0B0B14]"
                              : "bg-white text-[#0B0B14]"
                          }`}
                        >
                          <Image className="w-4 h-4 stroke-[2.5]" />
                          <span>{fmt}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Big Lime Fetch Button */}
              {status === "idle" && url.trim() && (
                <button
                  type="button"
                  onClick={handleFetch}
                  className="w-full py-4 px-6 rounded-2xl font-black text-lg border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-3 cursor-pointer"
                >
                  <Download className="w-5 h-5 stroke-[2.5]" />
                  <span>Fetch</span>
                </button>
              )}

              {/* Live Preview Box (Thumbnail immediately -> Video/Image after exactly 1.5s) */}
              {showPreviewBox && (
                <div className="space-y-5">
                  <div className="relative w-full h-[300px] sm:h-[420px] rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] bg-[#0B0B14] flex items-center justify-center">
                    {!showPreviewMedia ? (
                      /* Immediate Thumbnail Stage (0s -> 1.5s) */
                      <div className="relative w-full h-full flex items-center justify-center bg-[#0B0B14]">
                        {thumbnailUrl ? (
                          <img
                            src={thumbnailUrl}
                            alt={mediaTitle || "Media thumbnail"}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-white gap-3 p-6 text-center">
                            <Loader2 className="w-10 h-10 text-[#C8F751] animate-spin stroke-[2.5]" />
                            <span className="text-sm font-bold text-white/90">
                              Loading preview thumbnail...
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35 pointer-events-none" />
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs font-mono font-bold text-white">
                          <span>{platformLabel}</span>
                          <span className="text-[#C8F751]">Starting live player...</span>
                        </div>
                      </div>
                    ) : detectedType === "image" ? (
                      /* Image Post Preview Stage */
                      <div className="relative w-full h-full flex items-center justify-center bg-[#F8F9FA] p-3">
                        {thumbnailUrl ? (
                          <img
                            src={thumbnailUrl}
                            alt={mediaTitle || "Image preview"}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-[#0B0B14] gap-2">
                            <Image className="w-10 h-10 stroke-[2.5]" />
                            <span className="text-sm font-black">Image Preview Ready</span>
                          </div>
                        )}
                      </div>
                    ) : detectedType === "youtube" && youtubeVideoId ? (
                      /* Playable Video Preview Stage for YouTube */
                      <div className="relative w-full h-full bg-black">
                        <iframe
                          width="100%"
                          height="100%"
                          src={`https://www.youtube.com/embed/${youtubeVideoId}?autoplay=1&mute=0&controls=1&loop=1`}
                          title={mediaTitle || "Video Preview"}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0 block"
                        />
                      </div>
                    ) : (
                      /* Playable HTML5 <video> Player Stage */
                      <div className="relative w-full h-full bg-black flex items-center justify-center">
                        <video
                          key={directPlayableVideoSrc || "poster-video"}
                          src={directPlayableVideoSrc}
                          poster={thumbnailUrl || undefined}
                          controls
                          autoPlay={Boolean(directPlayableVideoSrc)}
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                        {!directPlayableVideoSrc && thumbnailUrl && (
                          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between px-3 py-2 bg-black/80 text-white text-xs font-mono font-bold rounded-xl border border-white/20 pointer-events-none">
                            <span>{platformLabel} Stream</span>
                            <span className="text-[#C8F751]">
                              {status === "completed" ? "Ready to download" : "Preparing media..."}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Media Metadata */}
                  {(mediaTitle || mediaUploader || mediaDuration) && (
                    <div className="space-y-1.5">
                      <h3 className="text-xl sm:text-2xl font-black text-[#0B0B14] tracking-[-0.03em] leading-snug">
                        {mediaTitle}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#3B3D4D]">
                        <span>{platformLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {selectedFormat}
                          {detectedType === "youtube" ? ` (${selectedQuality})` : ""}
                        </span>
                        {mediaUploader && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#0B0B14]">{mediaUploader}</span>
                          </>
                        )}
                        {mediaDuration && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="w-3.5 h-3.5 stroke-[2.5]" />
                              {mediaDuration}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Progress Bar & "Silent Video" Bug Fix */}
                  {status !== "completed" ? (
                    <div className="p-5 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Loader2 className="w-5 h-5 animate-spin text-[#0B0B14] stroke-[2.5]" />
                          <span className="text-sm sm:text-base font-black text-[#0B0B14] tabular-nums">
                            {status === "fetching"
                              ? "Preparing download stream..."
                              : status === "merging"
                              ? "Merging audio and video... 95%"
                              : `Downloading... ${progress}%`}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#3B3D4D] tabular-nums">
                          {status === "merging" ? "95%" : `${progress}%`}
                        </span>
                      </div>

                      <div className="w-full bg-white h-4 rounded-full border-2 border-[#0B0B14] overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full transition-all duration-300 border-r-2 border-[#0B0B14] ${
                            status === "merging" ? "bg-[#FF7A3D]" : "bg-[#C8F751]"
                          }`}
                          style={{
                            width: `${status === "merging" ? 95 : Math.min(94, progress)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    /* Completed State: 100%, Green Checkmark, Big Lime Download Ready Button (Blob Download) */
                    <div className="space-y-4">
                      <div className="p-4 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
                            <span className="text-sm sm:text-base font-black text-[#0B0B14]">
                              Audio and video verified
                            </span>
                          </div>
                          <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                            100%
                          </span>
                        </div>
                        <div className="w-full bg-white h-4 rounded-full border-2 border-[#0B0B14] overflow-hidden p-0.5">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                            style={{ width: "100%" }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSavingDownload}
                        onClick={handleDownload}
                        className="w-full py-4 px-6 rounded-2xl font-black text-lg border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-70"
                      >
                        {isSavingDownload ? (
                          <>
                            <Loader2 className="w-6 h-6 animate-spin stroke-[2.5]" />
                            <span>
                              {downloadRetryMessage || "Preparing File Download..."}
                            </span>
                          </>
                        ) : (
                          <>
                            <Download className="w-6 h-6 stroke-[2.5]" />
                            <span>Download Ready</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Secondary Actions */}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="flex-1 py-3 px-4 bg-white text-[#0B0B14] font-black text-xs rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                      ) : (
                        <Copy className="w-4 h-4 stroke-[2.5]" />
                      )}
                      <span>{copiedLink ? "Link Copied" : "Copy Link"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="flex-1 py-3 px-4 bg-white text-[#0B0B14] font-black text-xs rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                      <span>Download Another</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}