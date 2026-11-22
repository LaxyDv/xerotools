'use client';

import React, { useState, useEffect, useRef } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Link,
  Video,
  Music,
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
  Image as ImageIcon,
  X,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";
import { extractYouTubeId, PrepareResponse } from "../services/api";

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL ||
  "https://api.xero-backnode1.de5.net";
const FETCH_TIMEOUT_MS = 15000;

type MediaTypeOption = "video" | "audio";
type JobState = "idle" | "fetching" | "downloading" | "merging" | "ready" | "error";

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

function getPlatformLabel(input: string): string {
  const lower = input.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "YouTube";
  if (lower.includes("tiktok.com")) return "TikTok";
  if (lower.includes("instagram.com")) return "Instagram";
  if (lower.includes("reddit.com") || lower.includes("redd.it")) return "Reddit";
  if (lower.includes("vimeo.com")) return "Vimeo";
  if (lower.includes("twitter.com") || lower.includes("x.com")) return "X / Twitter";
  if (lower.includes("facebook.com") || lower.includes("fb.watch")) return "Facebook";
  return "Web Media";
}

export function MultiDownloader() {
  const [url, setUrl] = useState<string>("");
  const [selectedType, setSelectedType] = useState<MediaTypeOption>("video");
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<JobState>("idle");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);

  const [showPreviewMedia, setShowPreviewMedia] = useState<boolean>(false);
  const [mediaTitle, setMediaTitle] = useState<string>("");
  const [mediaUploader, setMediaUploader] = useState<string>("");
  const [mediaDuration, setMediaDuration] = useState<string>("");
  const [backendFilename, setBackendFilename] = useState<string | null>(null);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const [serverStatus, setServerStatus] = useState<"checking" | "online" | "offline">("checking");
  const [showFriendlyError, setShowFriendlyError] = useState<boolean>(false);
  const [youtubeDisabledMessage, setYoutubeDisabledMessage] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string>(() => generateErrorId());

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const isBusy =
    status === "fetching" ||
    status === "downloading" ||
    status === "merging";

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

        if (typeof data.filename === "string" && data.filename.trim()) {
          setBackendFilename(data.filename.trim());
        }

        const rawStatus = String(data.status || "").toLowerCase();
        const rawPercent =
          typeof data.percent === "number" ? Math.round(data.percent) : 0;

        if (rawStatus === "failed" || rawStatus === "error") {
          throw new Error("Processing failed");
        }

        // ONLY show "Download Ready" at 100% when backend status == "ready"
        if (rawStatus === "ready") {
          setProgress(100);
          setStatus("ready");
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          return;
        }

        // Merging lock: hold at 99% until backend status == "ready"
        if (rawStatus === "merging" || rawStatus === "processing" || rawPercent >= 99) {
          setStatus("merging");
          setProgress(99);
          return;
        }

        // Active download: keep under 99% while downloading
        setStatus("downloading");
        setProgress(Math.min(98, Math.max(0, rawPercent)));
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

  const handleFetch = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    clearTimers();

    setShowFriendlyError(false);
    setYoutubeDisabledMessage(null);
    setStatus("fetching");
    setProgress(0);
    setJobId(null);
    setBackendFilename(null);
    activeJobIdRef.current = null;
    setShowPreviewMedia(false);

    const ytId = extractYouTubeId(trimmed);
    setYoutubeVideoId(ytId);

    // Immediately show thumbnail preview
    if (ytId) {
      setThumbnailUrl(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
    } else {
      setThumbnailUrl(null);
    }

    // Exactly 1.5 seconds later, swap thumbnail for playable preview
    previewTimerRef.current = setTimeout(() => {
      setShowPreviewMedia(true);
    }, 1500);

    try {
      const formData = new FormData();
      formData.append("url", trimmed);
      formData.append("type", selectedType);

      const response = await fetchWithTimeout(
        `${API_BASE}/prepare`,
        {
          method: "POST",
          body: formData,
        },
        FETCH_TIMEOUT_MS
      );

      if (!response.ok) {
        if (response.status === 400) {
          let errorDetail = "";
          try {
            const rawText = await response.text();
            try {
              const parsed = JSON.parse(rawText);
              errorDetail = String(parsed?.detail || parsed?.error || parsed?.message || rawText);
            } catch {
              errorDetail = rawText;
            }
          } catch {
            errorDetail = "";
          }

          if (/youtube|disabled|thumbnail/i.test(errorDetail)) {
            clearTimers();
            activeJobIdRef.current = null;
            setJobId(null);
            setBackendFilename(null);
            setProgress(0);
            setStatus("idle");
            setShowPreviewMedia(false);
            setThumbnailUrl(null);
            setYoutubeVideoId(null);
            setYoutubeDisabledMessage(
              "⚠️ YouTube downloads are disabled. Head over to the Thumbnail Tool to grab the cover art!"
            );
            return;
          }
        }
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

  const handleTypeSelect = (type: MediaTypeOption) => {
    if (isBusy) return;
    setSelectedType(type);
    if (status === "ready") {
      clearTimers();
      activeJobIdRef.current = null;
      setJobId(null);
      setBackendFilename(null);
      setProgress(0);
      setStatus("idle");
      setShowPreviewMedia(false);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setYoutubeDisabledMessage(null);
        if (status === "ready") {
          setStatus("idle");
          setJobId(null);
          setBackendFilename(null);
          setProgress(0);
        }
      }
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
    setYoutubeDisabledMessage(null);
    setJobId(null);
    setBackendFilename(null);
    setProgress(0);
    setStatus("idle");
    setThumbnailUrl(null);
    setShowPreviewMedia(false);
    setMediaTitle("");
    setMediaUploader("");
    setMediaDuration("");
    setYoutubeVideoId(null);
  };

  const handleReset = () => {
    clearTimers();
    activeJobIdRef.current = null;
    setUrl("");
    setSelectedType("video");
    setShowFriendlyError(false);
    setYoutubeDisabledMessage(null);
    setJobId(null);
    setBackendFilename(null);
    setProgress(0);
    setStatus("idle");
    setThumbnailUrl(null);
    setShowPreviewMedia(false);
    setMediaTitle("");
    setMediaUploader("");
    setMediaDuration("");
    setYoutubeVideoId(null);
  };

  const platformLabel = getPlatformLabel(url);
  const showPreviewBox =
    !showFriendlyError &&
    (status === "fetching" ||
      status === "downloading" ||
      status === "merging" ||
      status === "ready");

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
            Paste any YouTube, Instagram, TikTok, Vimeo, or Reddit link for instant Video or Audio downloads.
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
            className="bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 sm:p-10 mb-12"
          >
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Large URL Input */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-mono font-bold uppercase tracking-wider text-black">
                    Media URL
                  </label>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    disabled={isBusy}
                    className="px-3 py-1.5 bg-white text-black text-xs font-bold rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Paste Link</span>
                  </button>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Link className="h-5 w-5 text-black stroke-[2.5]" />
                  </div>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setYoutubeDisabledMessage(null);
                      if (status === "ready") {
                        setStatus("idle");
                        setJobId(null);
                        setBackendFilename(null);
                        setProgress(0);
                      }
                    }}
                    disabled={isBusy}
                    placeholder="Paste Instagram, TikTok, Vimeo, or Reddit URL..."
                    className="bg-white border-2 border-black rounded-2xl p-4 pl-12 pr-20 w-full text-black font-bold text-sm sm:text-base placeholder-[#3B3D4D]/60 focus:outline-none focus:ring-2 focus:ring-black transition-all disabled:opacity-60"
                  />
                  {url && !isBusy && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="absolute inset-y-0 right-3 my-auto h-8 px-3 bg-white text-black text-xs font-bold rounded-xl border-2 border-black hover:bg-[#F8F9FA] cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Neo-Brutalist Alert when backend rejects YouTube with 400 */}
              {youtubeDisabledMessage && (
                <div
                  role="alert"
                  className="bg-[#FFF4B8] border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-black stroke-[2.5] shrink-0 mt-0.5" />
                    <p className="text-sm sm:text-base font-bold text-black leading-snug">
                      {youtubeDisabledMessage}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <RouterLink
                      to={
                        url.trim()
                          ? `/tools/thumbnail?url=${encodeURIComponent(url.trim())}`
                          : "/tools/thumbnail"
                      }
                      className="px-4 py-2.5 bg-[#D4FF4D] text-black font-bold text-xs sm:text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-4 h-4 stroke-[2.5]" />
                      <span>Thumbnail Tool</span>
                    </RouterLink>
                    <button
                      type="button"
                      onClick={() => setYoutubeDisabledMessage(null)}
                      aria-label="Dismiss alert"
                      className="p-2.5 bg-white text-black font-bold border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all cursor-pointer"
                    >
                      <X className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              )}

              {/* Simple Two-Button Toggle: Video / Audio (Default = Video) */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTypeSelect("video")}
                  className={`py-3.5 px-4 rounded-2xl font-bold text-base border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 ${
                    selectedType === "video"
                      ? "bg-[#D4FF4D] text-black"
                      : "bg-white text-black"
                  }`}
                >
                  <Video className="w-5 h-5 stroke-[2.5]" />
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTypeSelect("audio")}
                  className={`py-3.5 px-4 rounded-2xl font-bold text-base border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 ${
                    selectedType === "audio"
                      ? "bg-[#D4FF4D] text-black"
                      : "bg-white text-black"
                  }`}
                >
                  <Music className="w-5 h-5 stroke-[2.5]" />
                  <span>Audio</span>
                </button>
              </div>

              {/* Big Primary Fetch Button */}
              {status === "idle" && url.trim() && (
                <button
                  type="button"
                  onClick={handleFetch}
                  className="w-full py-4 px-6 bg-[#D4FF4D] text-black font-bold text-lg border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 cursor-pointer"
                >
                  <Download className="w-5 h-5 stroke-[2.5]" />
                  <span>Fetch</span>
                </button>
              )}

              {/* Live Preview Box (1.5s thumbnail -> YouTube embed for Video, thumbnail + lime badge for Audio) */}
              {showPreviewBox && (
                <div className="space-y-5">
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] bg-[#0B0B14] flex items-center justify-center">
                    {selectedType === "audio" ? (
                      /* Audio Mode: Static Thumbnail Only + Lime Badge (No iframe, No <audio> player) */
                      <div className="relative w-full h-full flex items-center justify-center bg-[#0B0B14]">
                        {thumbnailUrl ? (
                          <img
                            src={thumbnailUrl}
                            alt={mediaTitle || "Audio thumbnail"}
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
                        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] text-xs font-black">
                          <span>🎵 Audio Mode</span>
                        </div>
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs font-mono font-bold text-white pointer-events-none">
                          <span>{platformLabel}</span>
                          <span className="text-[#C8F751]">Audio Extraction</span>
                        </div>
                      </div>
                    ) : showPreviewMedia && youtubeVideoId ? (
                      /* Video Mode (>= 1.5s): YouTube Iframe Embed Only */
                      <iframe
                        src={`https://www.youtube.com/embed/${youtubeVideoId}?autoplay=1&rel=0&modestbranding=1`}
                        title={mediaTitle || "Video Preview"}
                        allow="autoplay; encrypted-media"
                        allowFullScreen
                        className="w-full h-full border-0 block"
                      />
                    ) : (
                      /* Immediate Thumbnail Stage (0s -> 1.5s, or non-YouTube fallback without raw <video>) */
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
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs font-mono font-bold text-white pointer-events-none">
                          <span>{platformLabel}</span>
                          <span className="text-[#C8F751]">
                            {!showPreviewMedia ? "Starting live player..." : "Video Preview"}
                          </span>
                        </div>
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
                        <span>{selectedType === "audio" ? "Audio" : "Video"}</span>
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

                  {/* Progress Bar & Status Polling */}
                  {status !== "ready" ? (
                    <div className="p-5 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Loader2 className="w-5 h-5 animate-spin text-[#0B0B14] stroke-[2.5]" />
                          <span className="text-sm sm:text-base font-black text-[#0B0B14] tabular-nums">
                            {status === "fetching"
                              ? "Preparing download stream..."
                              : status === "merging"
                              ? "Merging... 99%"
                              : `Downloading... ${progress}%`}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#3B3D4D] tabular-nums">
                          {status === "merging" ? "99%" : `${progress}%`}
                        </span>
                      </div>

                      <div className="w-full bg-white h-4 rounded-full border-2 border-[#0B0B14] overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full transition-all duration-300 border-r-2 border-[#0B0B14] ${
                            status === "merging" ? "bg-[#FF7A3D]" : "bg-[#C8F751]"
                          }`}
                          style={{
                            width: `${status === "merging" ? 99 : Math.min(98, progress)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    /* Ready State: 100%, Green Checkmark, Native Browser Download Link */
                    <div className="space-y-4">
                      <div className="p-4 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
                            <span className="text-sm sm:text-base font-black text-[#0B0B14]">
                              File ready to download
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

                      {status === "ready" && jobId && (
                        <a
                          href={`${API_BASE}/download/${jobId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={backendFilename || ""}
                          className="w-full py-4 px-6 bg-[#D4FF4D] text-black font-bold text-lg border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 cursor-pointer"
                        >
                          <Download className="w-6 h-6 stroke-[2.5]" />
                          <span>Download Ready</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Secondary Actions */}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="flex-1 py-3 px-4 bg-white text-black font-bold text-xs rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2 cursor-pointer"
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
                      className="flex-1 py-3 px-4 bg-white text-black font-bold text-xs rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2 cursor-pointer"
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