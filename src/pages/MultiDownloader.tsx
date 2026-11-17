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
  AlertCircle,
  ServerCrash,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";
import {
  prepareMedia,
  PrepareMediaError,
  extractYouTubeId,
  FASTAPI_BASE_URL,
  PrepareResponse,
} from "../services/api";

type DetectedType = "youtube" | "video" | "image" | null;
type JobState = "idle" | "fetching" | "downloading" | "merging" | "completed" | "error";

function detectUrlType(input: string): DetectedType {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  const looksLikeUrl =
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.includes(".") && trimmed.includes("/");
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isDirectImageFallback, setIsDirectImageFallback] = useState<boolean>(false);
  const [isSavingDownload, setIsSavingDownload] = useState<boolean>(false);
  const [serverStatus, setServerStatus] = useState<"checking" | "online" | "offline">("checking");
  const [isOfflineError, setIsOfflineError] = useState<boolean>(false);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const isBusy = status === "fetching" || status === "downloading" || status === "merging";

  // Check backend health on mount
  const checkServerHealth = async () => {
    setServerStatus("checking");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${FASTAPI_BASE_URL}/`, {
        method: "GET",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok || res.status < 500) {
        setServerStatus("online");
        setIsOfflineError(false);
      } else {
        setServerStatus("offline");
      }
    } catch {
      clearTimeout(timeoutId);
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
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, []);

  // Poll /api/status/{job_id} every 2 seconds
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
        let data: any = null;
        try {
          const proxyRes = await fetch(`/api/status/${targetJobId}`);
          if (proxyRes.ok) {
            data = await proxyRes.json();
          }
        } catch {
          // fallback below
        }

        if (!data) {
          const directRes = await fetch(`${FASTAPI_BASE_URL}/status/${targetJobId}`);
          if (directRes.ok) {
            data = await directRes.json();
          }
        }

        if (!data || !isMounted || activeJobIdRef.current !== targetJobId) {
          return;
        }

        const rawStatus = String(data.status || "").toLowerCase();
        const rawPercent =
          typeof data.percent === "number" ? Math.round(data.percent) : 0;

        if (rawStatus === "failed" || rawStatus === "error") {
          setStatus("error");
          setErrorMessage(data.error || "Download failed on server. Please try another link.");
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          return;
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
        // Keep polling on transient network hiccup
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

    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }

    const currentDetected = detectUrlType(trimmed) || "video";
    setDetectedType(currentDetected);
    setStatus("fetching");
    setProgress(0);
    setJobId(null);
    activeJobIdRef.current = null;
    setErrorMessage(null);
    setIsOfflineError(false);
    setShowPreviewMedia(false);
    setIsDirectImageFallback(false);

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

      const result: PrepareResponse = await prepareMedia(trimmed, resolutionArg, apiType);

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
    } catch (err: any) {
      const errMsg = String(err?.message || "");
      const statusCode =
        err instanceof PrepareMediaError ? err.statusCode : err?.statusCode;
      const isNetworkOrOffline =
        (err instanceof PrepareMediaError && err.isOffline) ||
        err instanceof TypeError ||
        err?.name === "AbortError" ||
        statusCode === 502 ||
        statusCode === 503 ||
        statusCode === 504 ||
        /failed to fetch|err_network|networkerror|network request failed|load failed|502|503|504|servers offline/i.test(
          errMsg
        );

      // Scenario A: Backend is Offline (network error or 502/503/504)
      if (isNetworkOrOffline) {
        if (previewTimerRef.current) {
          clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        setServerStatus("offline");
        setIsOfflineError(true);
        setStatus("error");
        setErrorMessage(
          "⚠️ All MultiDownloader Servers are currently Offline. Please try again after some hours."
        );
        return;
      }

      // Allow direct image URLs to render and convert cleanly if backend 4xx rejects raw image files
      if (
        currentDetected === "image" &&
        (/\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(trimmed) || trimmed.includes("i.redd.it"))
      ) {
        setThumbnailUrl(trimmed);
        setMediaTitle("Image Asset");
        setIsDirectImageFallback(true);
        setProgress(100);
        setStatus("completed");
        return;
      }

      if (previewTimerRef.current) {
        clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      // Scenario B: Backend is Online, but Link is Bad (HTTP 400 / 404)
      setIsOfflineError(false);
      setStatus("error");
      if (statusCode === 400 || statusCode === 404) {
        setErrorMessage("Unsupported link or video unavailable. Retry Fetch.");
      } else {
        setErrorMessage(errMsg || "Unsupported link or video unavailable. Retry Fetch.");
      }
    }
  };

  const handleDownloadReadyClick = async () => {
    if (status !== "completed") return;

    if (isDirectImageFallback && thumbnailUrl) {
      setIsSavingDownload(true);
      try {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image conversion failed"));
          img.src = thumbnailUrl;
        });

        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 1080;
        canvas.height = img.naturalHeight || 1080;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          if (selectedFormat === "JPG" || selectedFormat === "JPEG") {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0);
          const mime =
            selectedFormat === "PNG" ? "image/png" : "image/jpeg";
          const ext = selectedFormat.toLowerCase();
          canvas.toBlob(
            (blob) => {
              if (blob) {
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = blobUrl;
                a.download = `xerotools-image.${ext}`;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                  document.body.removeChild(a);
                  URL.revokeObjectURL(blobUrl);
                }, 1000);
              }
            },
            mime,
            0.95
          );
        }
      } catch {
        const a = document.createElement("a");
        a.href = thumbnailUrl;
        a.download = `xerotools-image.${selectedFormat.toLowerCase()}`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => document.body.removeChild(a), 1000);
      } finally {
        setTimeout(() => setIsSavingDownload(false), 1200);
      }
      return;
    }

    if (!jobId) return;
    setIsSavingDownload(true);
    window.location.href = `${FASTAPI_BASE_URL}/download/${jobId}`;
    setTimeout(() => setIsSavingDownload(false), 3000);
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

  const handleReset = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    activeJobIdRef.current = null;
    setUrl("");
    setDetectedType(null);
    setSelectedFormat("MP4");
    setSelectedQuality("720p");
    setJobId(null);
    setProgress(0);
    setStatus("idle");
    setThumbnailUrl(null);
    setShowPreviewMedia(false);
    setMediaTitle("");
    setMediaUploader("");
    setMediaDuration("");
    setYoutubeVideoId(null);
    setErrorMessage(null);
    setIsOfflineError(false);
    setIsDirectImageFallback(false);
    setIsSavingDownload(false);
  };

  const platformLabel = getPlatformLabel(url, detectedType);
  const showPreviewBox =
    status === "fetching" ||
    status === "downloading" ||
    status === "merging" ||
    status === "completed";

  const playableVideoSrc =
    status === "completed" && jobId && selectedFormat !== "MP3" && !isDirectImageFallback
      ? `/api/download/${jobId}`
      : isDirectVideoFile(url)
      ? url.trim()
      : undefined;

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

        {/* Prominent Neo-Brutalist Offline Warning Card OR Download Form */}
        {serverStatus === "offline" && !isOfflineError ? (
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
            {(status === "idle" || status === "error") && url.trim() && (
              <button
                type="button"
                onClick={handleFetch}
                className="w-full py-4 px-6 rounded-2xl font-black text-lg border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-3 cursor-pointer"
              >
                <Download className="w-5 h-5 stroke-[2.5]" />
                <span>Fetch</span>
              </button>
            )}

            {/* Error State */}
            {status === "error" && errorMessage && (
              <div className="p-5 bg-red-100 border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] rounded-2xl flex items-start gap-3">
                {isOfflineError ? (
                  <ServerCrash className="w-6 h-6 text-red-600 shrink-0 mt-0.5 stroke-[2.5]" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5 stroke-[2.5]" />
                )}
                <div className="flex-1 space-y-3">
                  <p className="text-sm sm:text-base font-black text-[#0B0B14]">
                    {errorMessage}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleFetch}
                      className="px-3.5 py-1.5 bg-white text-[#0B0B14] text-xs font-black rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer"
                    >
                      Retry Fetch
                    </button>
                    {isOfflineError && (
                      <button
                        type="button"
                        onClick={checkServerHealth}
                        className="px-3.5 py-1.5 bg-[#C8F751] text-[#0B0B14] text-xs font-black rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Check Server Status</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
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
                        key={playableVideoSrc || "poster-video"}
                        src={playableVideoSrc}
                        poster={thumbnailUrl || undefined}
                        controls
                        autoPlay={Boolean(playableVideoSrc)}
                        playsInline
                        className="w-full h-full object-contain bg-black"
                      />
                      {!playableVideoSrc && thumbnailUrl && (
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between px-3 py-2 bg-black/80 text-white text-xs font-mono font-bold rounded-xl border border-white/20 pointer-events-none">
                          <span>{platformLabel} Stream</span>
                          <span className="text-[#C8F751]">Buffering playable video...</span>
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
                  /* Completed State: 100%, Green Checkmark, Big Lime Download Ready Button */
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
                      onClick={handleDownloadReadyClick}
                      className="w-full py-4 px-6 rounded-2xl font-black text-lg border-2 border-[#0B0B14] bg-[#C8F751] text-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-70"
                    >
                      {isSavingDownload ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin stroke-[2.5]" />
                          <span>Starting Download...</span>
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