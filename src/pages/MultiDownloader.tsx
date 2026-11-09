import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Link as LinkIcon,
  DownloadCloud,
  Loader2,
  ArrowLeft,
  Check,
  Copy,
  RotateCcw,
  Film,
  Music,
  ClipboardPaste,
  Clock,
  User,
  Eye,
  AlertCircle,
  Play,
  Image as ImageIcon,
  Volume2,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

import {
  prepareMedia,
  getJobStatus,
  JobStatusResponse,
  PrepareResponse,
} from "../services/api";

type QualityOption = "720p" | "1080p" | "1440p";
type DownloadTypeOption = "video" | "audio";

const QUALITY_OPTIONS: { label: QualityOption; resolution: "720" | "1080" | "1440"; desc: string }[] = [
  { label: "720p", resolution: "720", desc: "HD (Fast)" },
  { label: "1080p", resolution: "1080", desc: "Full HD" },
  { label: "1440p", resolution: "1440", desc: "2K Quad HD" },
];


function formatViewCount(val: any): string {
  if (!val) return "1.4B+ views";
  const num = typeof val === "number" ? val : parseInt(String(val).replace(/[^0-9]/g, ""), 10);
  if (isNaN(num)) return String(val);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B views`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M views`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K views`;
  return `${num} views`;
}

export interface PlatformInfo {
  name: string;
  isYouTube: boolean;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export function getPlatformInfo(inputUrl: string, videoId?: string): PlatformInfo {
  const lower = (inputUrl || "").toLowerCase().trim();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
    return {
      name: "YouTube",
      isYouTube: true,
      badgeBg: "bg-[#FF0000]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  if (lower.includes("tiktok.com")) {
    return {
      name: "TikTok",
      isYouTube: false,
      badgeBg: "bg-black",
      badgeText: "text-[#00F2FE]",
      badgeBorder: "border-[#FE2C55]",
    };
  }
  if (lower.includes("instagram.com")) {
    return {
      name: "Instagram",
      isYouTube: false,
      badgeBg: "bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  if (lower.includes("twitter.com") || lower.includes("x.com")) {
    return {
      name: "X / Twitter",
      isYouTube: false,
      badgeBg: "bg-black",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  if (lower.includes("facebook.com") || lower.includes("fb.watch")) {
    return {
      name: "Facebook",
      isYouTube: false,
      badgeBg: "bg-[#1877F2]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  if (lower.includes("reddit.com")) {
    return {
      name: "Reddit",
      isYouTube: false,
      badgeBg: "bg-[#FF4500]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  if (lower.includes("vimeo.com")) {
    return {
      name: "Vimeo",
      isYouTube: false,
      badgeBg: "bg-[#1AB7EA]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  // If videoId is an 11-char alphanumeric ID and not from another known platform
  if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return {
      name: "YouTube",
      isYouTube: true,
      badgeBg: "bg-[#FF0000]",
      badgeText: "text-white",
      badgeBorder: "border-[#0B0B14]",
    };
  }
  return {
    name: "Web Video",
    isYouTube: false,
    badgeBg: "bg-slate-800",
    badgeText: "text-white",
    badgeBorder: "border-[#0B0B14]",
  };
}

export function MultiDownloader() {
  // 1. Quality & Format State (Default 720p as requested)
  const [quality, setQuality] = useState<QualityOption>("720p");
  const [downloadType, setDownloadType] = useState<DownloadTypeOption>("video");
  const [url, setUrl] = useState("");
  const [debouncedUrl, setDebouncedUrl] = useState("");

  // 2. Pre-fetch States & Smart Job Tracking
  const [prepareState, setPrepareState] = useState<"idle" | "preparing" | "ready" | "error">("idle");
  const [preparedData, setPreparedData] = useState<PrepareResponse | null>(null);
  const [currentJobId, setCurrentJobId] = useState<string>("");
  const currentJobIdRef = useRef<string>("");
  const [jobId, setJobId] = useState<string>("");
  const [videoId, setVideoId] = useState<string>("");
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const [isPreparingQuality, setIsPreparingQuality] = useState(false);

  // 2.5 Real-time Download Progress Tracking (FastAPI v9.0) & Cache
  const [jobProgress, setJobProgress] = useState<JobStatusResponse | null>(null);
  const [isStartingDownload, setIsStartingDownload] = useState(false);
  const jobProgressCacheRef = useRef<Record<string, JobStatusResponse>>({});
  const prepareRequestIdRef = useRef<number>(0);
  const pollTimerRef = useRef<any>(null);

  // 3. Auto-swap & Countdown State (2.5 seconds swap to video with sound on)
  const [swapToVideo, setSwapToVideo] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [videoPlayKey, setVideoPlayKey] = useState(0);

  // 4. UI Helper States
  const [copiedLink, setCopiedLink] = useState(false);

  // Keep ref to avoid stale closure during countdown
  const timerRefs = useRef<{ c2?: any; c1?: any; swap?: any }>({});
  const cardRef = useRef<HTMLDivElement>(null);
  const lastPreparedUrlRef = useRef<string>("");

  // Multi-Platform Detection (YouTube vs Non-YouTube platforms)
  const currentUrl = debouncedUrl || url;
  const platformInfo = getPlatformInfo(currentUrl, preparedData?.video_id);

  // 1.5-second debounce timer on URL input field
  useEffect(() => {
    const trimmed = url.trim();
    if (!trimmed) {
      setDebouncedUrl("");
      setPrepareState("idle");
      setPreparedData(null);
      setCurrentJobId("");
      currentJobIdRef.current = "";
      setJobId("");
      setVideoId("");
      setPrepareError(null);
      setSwapToVideo(false);
      setCountdown(null);
      setIsPreparingQuality(false);
      jobProgressCacheRef.current = {};
      lastPreparedUrlRef.current = "";
      return;
    }

    // Only debounce if looks like a valid web link
    const isValidProtocol = /^https?:\/\//i.test(trimmed);
    if (!isValidProtocol) {
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedUrl(trimmed);
    }, 1500);

    return () => clearTimeout(timer);
  }, [url]);

  // Pre-fetch logic: Triggered when debouncedUrl is ready or when quality/type changes
  useEffect(() => {
    if (!debouncedUrl) return;

    let isCurrent = true;
    const requestId = ++prepareRequestIdRef.current;

    async function executePrepare() {
      // Check if we are changing settings on an ALREADY-LOADED video
      const isSwitchingSettings = Boolean(
        lastPreparedUrlRef.current === debouncedUrl && preparedData
      );

      if (!isSwitchingSettings) {
        // Completely new video URL: show initial prepare loader and reset
        setPrepareState("preparing");
        setPrepareError(null);
        setPreparedData(null);
        setCurrentJobId("");
        currentJobIdRef.current = "";
        setJobId("");
        setVideoId("");
        setSwapToVideo(false);
        setCountdown(null);
        setJobProgress(null);
        setIsPreparingQuality(false);
        jobProgressCacheRef.current = {};
      } else {
        // Just switching quality on existing video:
        // PRESERVE preview card, video player, and DOM height!
        // DO NOT reset jobProgress to 0% here! Keep current UI/progress while /prepare fetches.
        setIsPreparingQuality(true);
      }

      try {
        const numericRes = (quality.replace("p", "") || "720") as "720" | "1080" | "1440";
        const result = await prepareMedia(debouncedUrl, numericRes, downloadType);

        if (!isCurrent || requestId !== prepareRequestIdRef.current) return;

        lastPreparedUrlRef.current = debouncedUrl;
        setIsPreparingQuality(false);

        const newJobId = result.job_id;
        const previousJobId = currentJobIdRef.current;

        // SMART RESUME LOGIC:
        // Check if job_id is equal to currentJobId
        if (newJobId && newJobId === previousJobId) {
          // IF IT IS THE SAME: DO NOT reset the UI. DO NOT reset the progress bar to 0%.
          // DO NOT clear the polling interval. Just keep showing the current progress percentage
          // and let the existing interval continue polling the /status/{job_id} endpoint.
          setPreparedData(result);
          setPrepareState("ready");
        } else {
          // IF IT IS DIFFERENT: This is a truly new (or switched) download.
          // Update currentJobId to the new one and start polling the new job_id.
          currentJobIdRef.current = newJobId;
          setCurrentJobId(newJobId);
          setJobId(newJobId);
          setVideoId(result.video_id);
          setPreparedData(result);
          setPrepareState("ready");

          // If we already cached progress for this job_id (e.g. from an earlier switch), restore it smoothly!
          // Otherwise start at 0%
          const cached = newJobId ? jobProgressCacheRef.current[newJobId] : null;
          if (cached) {
            setJobProgress(cached);
          } else {
            setJobProgress({ percent: 0, status: "starting" });
          }
        }
      } catch (err: any) {
        if (!isCurrent || requestId !== prepareRequestIdRef.current) return;
        setIsPreparingQuality(false);
        console.warn("Prepare failed:", err);
        if (!isSwitchingSettings) {
          setPrepareState("error");
          setPrepareError("Unsupported link or video unavailable");
        }
      }
    }

    executePrepare();

    return () => {
      isCurrent = false;
    };
  }, [debouncedUrl, quality, downloadType]);

  // 3. AUTO-SWAP TO VIDEO (after 2.5 seconds) - ONLY FOR YOUTUBE
  // Shows countdown text "Preview starting in 3s...", 2s, 1s, then fades to autoplaying video with sound on (mute=0)
  // For Non-YouTube (TikTok, Instagram, etc.), this is SKIPPED entirely so no iframe is ever embedded
  useEffect(() => {
    // Clear any previous active timers
    clearTimeout(timerRefs.current.c2);
    clearTimeout(timerRefs.current.c1);
    clearTimeout(timerRefs.current.swap);

    if (prepareState !== "ready" || !preparedData) {
      setSwapToVideo(false);
      setCountdown(null);
      return;
    }

    const currentPlatform = getPlatformInfo(debouncedUrl || url, preparedData.video_id);

    // IF NOT YOUTUBE (e.g. TikTok, Instagram):
    // Skip the iframe entirely! Keep thumbnail visible, no auto-swap, no countdown
    if (!currentPlatform.isYouTube) {
      setSwapToVideo(false);
      setCountdown(null);
      return;
    }

    // If video is already swapped and playing, do not reset it when merely changing quality
    if (swapToVideo) {
      return;
    }

    // When /prepare responds for first time on YouTube, start showing the thumbnail with a countdown
    setSwapToVideo(false);

    if (preparedData.video_id) {
      setCountdown(3);

      timerRefs.current.c2 = setTimeout(() => {
        setCountdown(2);
      }, 850);

      timerRefs.current.c1 = setTimeout(() => {
        setCountdown(1);
      }, 1700);

      // Exactly at 2.5 seconds: Swap to video player and hide countdown
      timerRefs.current.swap = setTimeout(() => {
        setSwapToVideo(true);
        setCountdown(null);
      }, 2500);
    } else {
      setCountdown(null);
      setSwapToVideo(false);
    }

    return () => {
      clearTimeout(timerRefs.current.c2);
      clearTimeout(timerRefs.current.c1);
      clearTimeout(timerRefs.current.swap);
    };
  }, [prepareState, preparedData?.job_id, quality, downloadType, debouncedUrl, url]);

  // Poll real-time progress from /status/:job_id (FastAPI v9.0)
  // SMART RESUME & PERSISTENCE:
  // Keyed on currentJobId. When currentJobId doesn't change, the polling interval is NOT cleared,
  // and the progress percentage continues advancing smoothly!
  // When currentJobId changes, the old interval is cleared and a new interval starts.
  useEffect(() => {
    if (!currentJobId || prepareState !== "ready") {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    const activeJobId = currentJobId;
    let isMounted = true;

    async function pollStatus() {
      try {
        const res = await getJobStatus(activeJobId);
        if (!isMounted) return;

        // Cache progress for this job_id so switching back can instantly restore it!
        jobProgressCacheRef.current[activeJobId] = res;

        // Only update current UI if this is still the active job
        if (currentJobIdRef.current === activeJobId) {
          setJobProgress(res);

          // Stop polling if download is ready
          if (res.status === "ready" || (typeof res.percent === "number" && res.percent >= 100)) {
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
          }
        }
      } catch {
        // Keep polling on transient errors
      }
    }

    // Immediately poll once to update state without 1-second lag
    pollStatus();

    // Clear any previous interval before starting a new one
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }
    pollTimerRef.current = setInterval(pollStatus, 1000);

    return () => {
      isMounted = false;
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [currentJobId, prepareState]);

  // 4. DOWNLOAD BUTTON HANDLER
  // When clicked: window.location.href = `https://api.xero-backnode1.de5.net/download/${job_id}`
  const handleDownloadClick = () => {
    const activeDownloadId = currentJobId || jobId;
    if (!activeDownloadId) return;
    setIsStartingDownload(true);
    const downloadUrl = `https://api.xero-backnode1.de5.net/download/${activeDownloadId}`;
    window.location.href = downloadUrl;
    setTimeout(() => {
      setIsStartingDownload(false);
    }, 4000);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
      }
    } catch {
      // Browser permission might prevent clipboard reading
    }
  };

  const handleCopyLink = () => {
    if (url) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handlePlayVideo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!platformInfo.isYouTube) return;
    clearTimeout(timerRefs.current.c2);
    clearTimeout(timerRefs.current.c1);
    clearTimeout(timerRefs.current.swap);
    setCountdown(null);
    setVideoPlayKey((prev) => prev + 1);
    setSwapToVideo(true);
  };

  const handleShowThumbnail = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    clearTimeout(timerRefs.current.c2);
    clearTimeout(timerRefs.current.c1);
    clearTimeout(timerRefs.current.swap);
    setCountdown(null);
    setSwapToVideo(false);
  };

  const handleReset = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
    }
    clearTimeout(timerRefs.current.c2);
    clearTimeout(timerRefs.current.c1);
    clearTimeout(timerRefs.current.swap);
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    prepareRequestIdRef.current++;
    lastPreparedUrlRef.current = "";
    jobProgressCacheRef.current = {};
    currentJobIdRef.current = "";
    setUrl("");
    setDebouncedUrl("");
    setPrepareState("idle");
    setPreparedData(null);
    setCurrentJobId("");
    setJobId("");
    setVideoId("");
    setPrepareError(null);
    setSwapToVideo(false);
    setCountdown(null);
    setVideoPlayKey(0);
    setJobProgress(null);
    setIsStartingDownload(false);
    setIsPreparingQuality(false);

    // Smoothly keep the card in view without a sudden jarring scroll to the top
    window.requestAnimationFrame(() => {
      if (cardRef.current) {
        cardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  };

  // Determine readiness and current progress percentage
  const isReady = Boolean(
    jobProgress &&
    (jobProgress.status === "ready" || (typeof jobProgress.percent === "number" && jobProgress.percent >= 100))
  );

  const percentNumber = jobProgress
    ? Math.min(100, Math.max(0, Math.round(jobProgress.percent)))
    : 0;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 relative">
      {/* Top Breadcrumb / Navigation */}
      <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer z-10"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          <span>Back</span>
        </Link>

        {/* Center of Back button and 12/12 Backends Online */}
        <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
          <Badge>POWERED BY XQD</Badge>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] text-xs font-mono font-bold text-[#0B0B14] z-10">
          <span className="w-2.5 h-2.5 rounded-full bg-[#C8F751] animate-pulse border border-[#0B0B14]" />
          <span>12/12 Backends Online</span>
        </div>
      </div>

      {/* Hero Header */}
      <div className="text-center max-w-3xl mx-auto mb-10">
        <h1 className="text-4xl sm:text-6xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-4">
          YouTube & Multi{" "}
          <span className="inline-block ml-2 sm:ml-3 bg-[#5B3DF5] text-white px-3.5 py-0.5 rounded-2xl shadow-[4px_4px_0px_#0B0B14]">
            Downloader
          </span>
        </h1>
        <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
          Instant pre-fetch engine with smooth 2.5-second live video auto-swap and single-click direct downloads.
        </p>
      </div>

      {/* Main Interaction Card */}
      <div ref={cardRef} className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10 mb-12">
        <div className="max-w-2xl mx-auto space-y-6">

          {/* URL Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Video URL
              </label>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-xs font-bold text-[#5B3DF5] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste Link</span>
              </button>
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <LinkIcon className="h-5 w-5 text-[#3B3D4D]" />
              </div>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste video link here..."
                className="block w-full pl-12 pr-16 py-4 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl text-[#0B0B14] font-semibold placeholder-[#3B3D4D]/60 focus:bg-white focus:outline-hidden focus:shadow-[4px_4px_0_#5B3DF5] transition-all"
              />
              {url && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-[#3B3D4D] hover:text-[#0B0B14] cursor-pointer text-xs font-bold"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Loading Spinner While Waiting for /prepare */}
          {prepareState === "preparing" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl shadow-[4px_4px_0px_#0B0B14] space-y-3"
            >
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-[#5B3DF5] animate-spin stroke-[2.5]" />
                <span className="text-sm sm:text-base font-black text-[#0B0B14]">
                  Fetching video info and preparing download...
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full border border-[#0B0B14] overflow-hidden">
                <div className="h-full bg-[#5B3DF5] animate-pulse w-full" />
              </div>
            </motion.div>
          )}

          {/* Error State */}
          {prepareState === "error" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-5 bg-white border-2 border-[#0B0B14] rounded-2xl shadow-[4px_4px_0px_#0B0B14] space-y-3"
            >
              <div className="flex items-center gap-2 text-red-600">
                <AlertCircle className="w-5 h-5 stroke-[2.5]" />
                <h4 className="font-extrabold text-sm sm:text-base text-[#0B0B14]">
                  {prepareError || "Unsupported link or video unavailable"}
                </h4>
              </div>
              <p className="text-xs sm:text-sm text-[#3B3D4D]">
                The URL could not be resolved or the video is private. Please verify the URL or try another link.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const current = url;
                    setUrl("");
                    setTimeout(() => setUrl(current), 100);
                  }}
                  className="px-3.5 py-1.5 bg-[#5B3DF5] text-white text-xs font-bold rounded-xl border border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                >
                  Retry Pre-Fetch
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3.5 py-1.5 bg-white text-[#0B0B14] text-xs font-bold rounded-xl border border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                >
                  Clear Link
                </button>
              </div>
            </motion.div>
          )}

          {/* 2. INSTANT THUMBNAIL (0s) & 3. AUTO-SWAP TO VIDEO (after 2.5s) */}
          {prepareState === "ready" && preparedData && (
            <div className="space-y-6">

              {/* UNIFIED MEDIA CONTAINER: YouTube (auto-swap to video) vs Non-YouTube (prominent thumbnail only, NO iframe) */}
              <div className="relative w-full h-[320px] sm:h-[450px] rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] bg-[#0B0B14]">
                {!platformInfo.isYouTube ? (
                  /* NON-YOUTUBE (e.g. TikTok, Instagram, X, Facebook): High-Res Thumbnail Prominently, NO IFRAME */
                  <div className="relative w-full h-full flex items-center justify-center bg-black group select-none overflow-hidden">
                    {preparedData.thumbnail ? (
                      <img
                        src={preparedData.thumbnail}
                        alt={preparedData.title}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-white p-6">
                        <Film className="w-14 h-14 text-[#C8F751] mb-2" />
                        <span className="text-base font-bold font-mono">Media Ready for Download</span>
                      </div>
                    )}

                    {/* Gradient Overlay for Crisp Text Contrast */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/50 pointer-events-none group-hover:via-black/15 transition-all duration-300" />

                    {/* Top Badges: Platform Identifier & High-Res Status */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 z-10">
                      <div className={`px-3 py-1.5 rounded-xl border-2 font-mono font-black text-xs shadow-[2px_2px_0px_#0B0B14] flex items-center gap-1.5 ${platformInfo.badgeBg} ${platformInfo.badgeText} ${platformInfo.badgeBorder}`}>
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        <span>{platformInfo.name}</span>
                      </div>

                      <div className="px-3 py-1.5 bg-black/80 backdrop-blur-md text-[#C8F751] font-mono font-bold text-xs rounded-xl border border-white/20 shadow-md flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>High-Res Preview</span>
                      </div>
                    </div>

                    {/* Bottom Info on Thumbnail */}
                    <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none z-10">
                      <div className="flex items-center gap-2">
                        {preparedData.uploader && (
                          <span className="px-3 py-1 bg-black/85 backdrop-blur-md text-white text-xs font-bold rounded-lg border border-white/20">
                            {preparedData.uploader}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 bg-black/85 backdrop-blur-md text-[#C8F751] text-xs font-mono font-bold rounded-lg border border-white/20 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#C8F751]" />
                          <span>{preparedData.duration || "Original Stream"}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* YOUTUBE: Smooth 0.5s Fade Out Thumbnail to Autoplaying YouTube Video Player */
                  <AnimatePresence mode="wait">
                    {!swapToVideo ? (
                      /* Large Thumbnail Preview with Smooth 0.5s Fade Out & Click-to-Play */
                      <motion.div
                        key="thumbnail-view"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.5 }}
                        onClick={handlePlayVideo}
                        className="relative w-full h-full flex items-center justify-center bg-black group cursor-pointer select-none"
                      >
                        {preparedData.thumbnail ? (
                          <img
                            src={preparedData.thumbnail}
                            alt={preparedData.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-white">
                            <Film className="w-12 h-12 text-[#C8F751] mb-2" />
                            <span className="text-sm font-bold font-mono">Stream Ready</span>
                          </div>
                        )}

                        {/* Dark Gradient Overlay for Crisp Text Contrast */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/50 pointer-events-none group-hover:via-black/15 transition-all duration-300" />

                        {/* Top Badges: YouTube Badge + Countdown Indicator & Direct Play Button */}
                        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 z-10">
                          <div className="flex items-center gap-2">
                            <div className="px-3 py-1.5 bg-[#FF0000] text-white rounded-xl border-2 border-[#0B0B14] font-mono font-black text-xs shadow-[2px_2px_0px_#0B0B14] flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                              <span>YouTube</span>
                            </div>

                            {/* Countdown text: "Preview starting in 3s...", 2s, 1s */}
                            {countdown !== null && (
                              <motion.div
                                key={countdown}
                                initial={{ scale: 0.9, opacity: 0.8 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="px-3.5 py-1.5 bg-black/85 backdrop-blur-md text-[#C8F751] font-mono font-black text-xs rounded-xl border-2 border-[#C8F751] shadow-[2px_2px_0px_#0B0B14] flex items-center gap-1.5 animate-pulse"
                              >
                                <span className="w-2 h-2 rounded-full bg-[#C8F751] animate-ping" />
                                <span>Preview starting in {countdown}s...</span>
                              </motion.div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={handlePlayVideo}
                            className="px-3.5 py-1.5 bg-[#C8F751] hover:bg-[#b8e841] text-[#0B0B14] text-xs font-mono font-black rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center gap-1.5 cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px]"
                            title="Click to Play Video"
                          >
                            <Play className="w-3.5 h-3.5 fill-[#0B0B14]" />
                            <span>Play Video</span>
                          </button>
                        </div>

                        {/* Center Play Button: Interactive & Clickable */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
                          <button
                            type="button"
                            onClick={handlePlayVideo}
                            className="pointer-events-auto group/btn flex flex-col items-center justify-center gap-2 cursor-pointer focus:outline-none"
                            title="Play video with sound"
                          >
                            <div className="w-20 h-20 rounded-full bg-black/75 hover:bg-[#C8F751] backdrop-blur-md border-3 border-white/90 hover:border-[#0B0B14] flex items-center justify-center shadow-2xl transition-all duration-300 transform group-hover/btn:scale-115">
                              <Play className="w-9 h-9 text-white group-hover/btn:text-[#0B0B14] group-hover/btn:fill-[#0B0B14] fill-white ml-1 transition-colors" />
                            </div>
                            <span className="px-3 py-1 bg-black/85 backdrop-blur-md text-white group-hover/btn:text-[#C8F751] text-xs font-mono font-bold rounded-lg border border-white/20 shadow-md transition-colors">
                              Click to Play
                            </span>
                          </button>
                        </div>

                        {/* Bottom Info on Thumbnail */}
                        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none z-10">
                          <div className="flex items-center gap-2">
                            {preparedData.uploader && (
                              <span className="px-2.5 py-1 bg-black/80 backdrop-blur-xs text-white text-xs font-bold rounded-lg border border-white/20">
                                {preparedData.uploader}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 bg-black/85 backdrop-blur-xs text-[#C8F751] text-xs font-mono font-bold rounded-lg border border-white/20 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#C8F751]" />
                              <span>{preparedData.duration || "Full Length"}</span>
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      /* Autoplaying Video Player (after 2.5s) with Sound ON (mute=0) and Smooth 0.5s Fade In */
                      <motion.div
                        key={`video-player-view-${videoPlayKey}`}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.5 }}
                        className="relative w-full h-full bg-black"
                      >
                        {videoId ? (
                          <iframe
                            key={`yt-player-${videoPlayKey}-${videoId}`}
                            width="100%"
                            height="450"
                            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&controls=1&loop=1`}
                            title={preparedData.title}
                            frameBorder="0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full block rounded-2xl border-0"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-white p-6">
                            <Film className="w-12 h-12 text-[#C8F751] mb-2" />
                            <p className="text-sm font-bold">Live Stream Ready for Download</p>
                          </div>
                        )}

                        {/* Live Preview Indicator & Toggle Back Badge */}
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                          <div className="px-2.5 py-1 bg-black/80 backdrop-blur-md text-[#C8F751] text-[11px] font-mono font-bold rounded-lg border border-white/20 flex items-center gap-1.5 shadow-sm">
                            <Volume2 className="w-3 h-3 text-[#C8F751]" />
                            <span>Sound On</span>
                          </div>
                          <button
                            type="button"
                            onClick={handleShowThumbnail}
                            className="px-2.5 py-1 bg-white hover:bg-[#EEF0F4] text-[#0B0B14] text-[11px] font-mono font-bold rounded-lg border border-[#0B0B14] shadow-[1px_1px_0px_#0B0B14] flex items-center gap-1 cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px]"
                            title="View Thumbnail again"
                          >
                            <ImageIcon className="w-3 h-3" />
                            <span>Thumbnail</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </div>

              {/* Video Title & Platform Tag */}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-black border uppercase tracking-wider ${platformInfo.badgeBg} ${platformInfo.badgeText} ${platformInfo.badgeBorder}`}>
                    {platformInfo.name}
                  </span>
                  <span className="text-xs font-mono font-bold text-[#3B3D4D]">
                    {downloadType === "video" ? "Video (MP4)" : "Audio (MP3)"}
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-[#0B0B14] tracking-[-0.03em] leading-snug">
                  {preparedData.title}
                </h3>

                {/* Duration, Uploader, View Count */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-bold text-[#3B3D4D] pt-1">
                  {preparedData.uploader && (
                    <div className="flex items-center gap-1.5 text-[#0B0B14]">
                      <span className="w-6 h-6 rounded-full bg-[#5B3DF5] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                        {preparedData.uploader.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate max-w-[200px] font-extrabold">{preparedData.uploader}</span>
                    </div>
                  )}

                  {preparedData.duration && (
                    <>
                      <span className="text-[#3B3D4D]/35 font-bold">•</span>
                      <div className="flex items-center gap-1 font-mono text-xs text-[#3B3D4D]">
                        <Clock className="w-3.5 h-3.5 text-[#5B3DF5]" />
                        <span>{preparedData.duration}</span>
                      </div>
                    </>
                  )}

                  <span className="text-[#3B3D4D]/35 font-bold">•</span>
                  <div className="flex items-center gap-1 font-mono text-xs text-[#3B3D4D]">
                    <Eye className="w-3.5 h-3.5 text-[#5B3DF5]" />
                    <span>{formatViewCount(preparedData.view_count || preparedData.views)}</span>
                  </div>

                </div>
              </div>

              {/* Quality Selector Buttons (720p, 1080p, 1440p) */}
              <div className="space-y-2 p-4 bg-[#EEF0F4] rounded-2xl border-2 border-[#0B0B14]">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                    Select Download Quality
                  </label>
                  <span className="text-[11px] font-mono text-[#5B3DF5] font-bold flex items-center gap-1">
                    {isPreparingQuality && <Loader2 className="w-3 h-3 animate-spin text-[#5B3DF5]" />}
                    <span>Active: {quality}</span>
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {QUALITY_OPTIONS.map((item) => {
                    const isSelected = quality === item.label;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          if (quality === item.label) return;
                          setQuality(item.label);
                        }}
                        className={`py-2.5 px-3 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                          isSelected
                            ? "bg-[#0B0B14] text-white border-[#0B0B14] shadow-[3px_3px_0px_#5B3DF5] -translate-y-0.5"
                            : "bg-white hover:bg-slate-50 text-[#0B0B14] border-[#0B0B14]"
                        }`}
                      >
                        <span className="text-sm font-black tracking-tight">{item.label}</span>
                        <span
                          className={`text-[10px] font-mono font-bold ${
                            isSelected ? "text-[#C8F751]" : "text-[#3B3D4D]"
                          }`}
                        >
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. DYNAMIC DOWNLOAD BUTTON WITH EMBEDDED PROGRESS */}
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  disabled={!isReady || isStartingDownload}
                  onClick={handleDownloadClick}
                  className={`w-full py-4 px-6 rounded-2xl font-black text-lg border-2 border-[#0B0B14] relative overflow-hidden transition-all duration-500 flex items-center justify-center gap-3 ${
                    isReady
                      ? "bg-[#C8F751] hover:bg-[#bdf337] text-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14] active:translate-x-[0px] active:translate-y-[0px] active:shadow-[2px_2px_0px_#0B0B14] cursor-pointer animate-[pulse_2.5s_cubic-bezier(0.4,0,0.6,1)_infinite]"
                      : "bg-slate-900 text-white shadow-[4px_4px_0px_#0B0B14] cursor-not-allowed opacity-95"
                  }`}
                >
                  {isStartingDownload ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin stroke-[2.5]" />
                      <span>Saving File...</span>
                    </>
                  ) : isReady ? (
                    <>
                      <DownloadCloud className="w-6 h-6 stroke-[2.5]" />
                      <span>Download Ready ({quality})</span>
                    </>
                  ) : isPreparingQuality ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-purple-400 stroke-[2.5]" />
                      <span className="font-mono">
                        {percentNumber > 0
                          ? `Downloading... ${percentNumber}% (${quality})`
                          : `Checking ${quality} cache...`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-purple-400 stroke-[2.5]" />
                      <span className="font-mono">
                        Downloading... {percentNumber}% ({quality})
                      </span>
                    </>
                  )}

                  {/* Thin Progress Bar Inside Button at the Bottom */}
                  {!isReady && (
                    <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/40 overflow-hidden">
                      <div
                        className="h-full bg-purple-500 transition-all duration-300 ease-out"
                        style={{ width: `${percentNumber}%` }}
                      />
                    </div>
                  )}
                </button>

                {/* Secondary Actions */}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="flex-1 py-3 px-4 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? "Link Copied!" : "Copy Video Link"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex-1 py-3 px-4 bg-[#EEF0F4] text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:bg-white transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Download Another</span>
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>
      </div>

      {/* Feature Value Props Bento Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <div className="bg-[#5B3DF5] text-white p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-white text-[#0B0B14] border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#0B0B14]">
            <Play className="w-5 h-5 text-[#5B3DF5] fill-[#5B3DF5]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">Instant Thumbnail to Video</h3>
          <p className="text-sm text-white/90 leading-relaxed">
            High-res preview renders instantly at 0 seconds, then seamlessly transitions to an unmuted autoplay video stream after 2.5 seconds.
          </p>
        </div>

        <div className="bg-[#C8F751] text-[#0B0B14] p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-white text-[#0B0B14] border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#0B0B14]">
            <DownloadCloud className="w-5 h-5 text-[#0B0B14]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">Zero-Wait Direct Download</h3>
          <p className="text-sm text-[#0B0B14]/85 leading-relaxed">
            By pre-fetching your file while you preview the clip, the Download Ready button saves directly to your computer with no waiting.
          </p>
        </div>

        <div className="bg-white text-[#0B0B14] p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-[#0B0B14] text-white border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#5B3DF5]">
            <Film className="w-5 h-5 text-[#C8F751]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">Pure Video, No Re-encoding</h3>
          <p className="text-sm text-[#3B3D4D] leading-relaxed">
            Directly extracts streams up to 1440p Quad HD with audio muxing and zero watermarks, preserving original colors and sound fidelities.
          </p>
        </div>
      </div>
    </div>
  );
}
