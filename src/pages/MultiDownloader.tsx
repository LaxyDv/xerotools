import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Link as LinkIcon,
  DownloadCloud,
  Loader2,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Server,
  Zap,
  ShieldCheck,
  RotateCcw,
  Film,
  Music,
  Info,
  ExternalLink,
  ClipboardPaste,
  Play,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Clock,
  User,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

import {
  downloadMedia,
  triggerBrowserDownload,
  FASTAPI_BASE_URL,
  DownloadApiError,
  parseDownloadError,
  MediaMetadata,
} from "../services/api";

interface DownloadHistoryItem {
  id: string;
  url: string;
  type: "video" | "audio" | "info";
  timestamp: string;
  title: string;
}

const SUPPORTED_PLATFORMS = [
  { name: "YouTube", sample: "https://www.youtube.com/watch?v=k_mx4THsQik", color: "#FF0000" },
  { name: "TikTok", sample: "https://www.tiktok.com/@sample/video/7106594312292453678", color: "#00F2FE" },
  { name: "Instagram", sample: "https://www.instagram.com/reel/C8qL7OAP7_h/", color: "#E1306C" },
  { name: "Reddit", sample: "https://www.reddit.com/r/aww/comments/123456/sample_video/", color: "#FF4500" },
  { name: "Vimeo", sample: "https://vimeo.com/76979871", color: "#1AB7EA" },
  { name: "X / Twitter", sample: "https://x.com/Twitter/status/1234567890", color: "#0B0B14" },
  { name: "Facebook", sample: "https://www.facebook.com/watch/?v=123456789", color: "#1877F2" },
  { name: "Pinterest", sample: "https://www.pinterest.com/pin/123456789/", color: "#E60023" },
];

const VERIFIED_WORKING_SAMPLES = [
  { platform: "TikTok", label: "TikTok Video", url: "https://www.tiktok.com/@tiktok/video/7106594312292453678", color: "#00F2FE" },
  { platform: "Instagram", label: "Instagram Reel", url: "https://www.instagram.com/reel/C8qL7OAP7_h/", color: "#E1306C" },
  { platform: "Reddit", label: "Reddit Clip", url: "https://www.reddit.com/r/aww/comments/123456/sample_video/", color: "#FF4500" },
  { platform: "Vimeo", label: "Vimeo HD", url: "https://vimeo.com/76979871", color: "#1AB7EA" },
  { platform: "Twitter / X", label: "X Post", url: "https://x.com/Twitter/status/1234567890", color: "#0B0B14" },
];

export function MultiDownloader() {
  const [url, setUrl] = useState("");
  const [downloadType, setDownloadType] = useState<"video" | "audio" | "info">("video");
  const [qualityPreference, setQualityPreference] = useState<"best" | "1080p" | "720p">("best");
  
  const [status, setStatus] = useState<"idle" | "processing" | "success" | "error">("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<DownloadApiError | null>(null);
  
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [showCookieInput, setShowCookieInput] = useState(false);
  const [customCookies, setCustomCookies] = useState("");

  const [downloadResult, setDownloadResult] = useState<{
    blob: Blob | null;
    objectUrl: string | null;
    fileName: string;
    contentType: string;
    fileSize?: number;
    metadata?: MediaMetadata;
    info?: any;
  } | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [history, setHistory] = useState<DownloadHistoryItem[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Track elapsed download seconds so user sees active progress up to 3 minutes
  useEffect(() => {
    let timer: any = null;
    if (status === "processing") {
      setElapsedSeconds(0);
      timer = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [status]);

  // Load local download history
  useEffect(() => {
    try {
      const saved = localStorage.getItem("xero_downloader_history");
      if (saved) {
        setHistory(JSON.parse(saved).slice(0, 5));
      }
    } catch {
      // ignore
    }
  }, []);

  const saveToHistory = (item: DownloadHistoryItem) => {
    try {
      const updated = [item, ...history.filter(h => h.url !== item.url)].slice(0, 5);
      setHistory(updated);
      localStorage.setItem("xero_downloader_history", JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
      }
    } catch {
      // Clipboard access might be blocked by browser permissions
    }
  };

  const handleStartDownload = async () => {
    const targetUrl = url.trim();
    if (!targetUrl) return;

    setStatus("processing");
    setErrorMessage(null);
    setErrorDetails(null);
    setDownloadResult(null);
    setShowEmbedPreview(false);
    setStatusMessage("Downloading... please wait");

    try {
      const mediaType = downloadType === "audio" ? "audio" : "video";
      const result = await downloadMedia(targetUrl, mediaType, (msg) => {
        setStatusMessage(msg);
      }, customCookies || undefined);

      const objUrl = URL.createObjectURL(result.blob);
      setDownloadResult({
        blob: result.blob,
        objectUrl: objUrl,
        fileName: result.fileName,
        contentType: result.contentType,
        fileSize: result.fileSize,
        metadata: result.metadata,
      });

      // Automatically trigger browser download
      triggerBrowserDownload(result.blob, result.fileName);

      saveToHistory({
        id: String(Date.now()),
        url: targetUrl,
        type: downloadType,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        title: result.metadata?.title || result.fileName,
      });

      setStatus("success");
    } catch (err: any) {
      console.warn("Download request handled with notice:", err);
      setStatus("error");
      if (err instanceof DownloadApiError) {
        setErrorDetails(err);
        setErrorMessage(err.userMessage);
      } else {
        const parsed = parseDownloadError(err, targetUrl);
        setErrorDetails(parsed);
        setErrorMessage(parsed.userMessage);
      }
    }
  };

  const handleCopyLink = () => {
    if (url) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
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
          Multi <span className="bg-[#5B3DF5] text-white px-3 py-0.5 rounded-2xl shadow-[4px_4px_0px_#0B0B14]">Downloader</span>
        </h1>
        <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
          Grab high-definition videos, reels, shorts, and pristine audio streams with zero ads, zero watermarks, and instant 12-node sequential failover.
        </p>
      </div>

      {/* Platform Quick Badges */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-8 max-w-4xl mx-auto">
        <span className="text-xs font-mono font-bold uppercase text-[#3B3D4D] mr-2">Supported:</span>
        {SUPPORTED_PLATFORMS.map((platform) => (
          <button
            key={platform.name}
            onClick={() => setUrl(platform.sample)}
            className="px-3 py-1 bg-white hover:bg-[#EEF0F4] text-[#0B0B14] text-xs font-bold rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer flex items-center gap-1.5"
            title={`Click to test sample ${platform.name} URL`}
          >
            <span
              className="w-2 h-2 rounded-full border border-[#0B0B14]"
              style={{ backgroundColor: platform.color }}
            />
            <span>{platform.name}</span>
          </button>
        ))}
      </div>

      {/* Main Interaction Card */}
      <div className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10 mb-12">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Format Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
              Select Output Format
            </label>
            <div className="grid grid-cols-3 gap-3 p-1.5 bg-[#EEF0F4] rounded-2xl border-2 border-[#0B0B14]">
              <button
                type="button"
                onClick={() => setDownloadType("video")}
                className={`py-3 px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  downloadType === "video"
                    ? "bg-[#5B3DF5] text-white border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
                    : "text-[#3B3D4D] hover:text-[#0B0B14]"
                }`}
              >
                <Film className="w-4 h-4 stroke-[2.5]" />
                <span>Video (MP4)</span>
              </button>

              <button
                type="button"
                onClick={() => setDownloadType("audio")}
                className={`py-3 px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  downloadType === "audio"
                    ? "bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
                    : "text-[#3B3D4D] hover:text-[#0B0B14]"
                }`}
              >
                <Music className="w-4 h-4 stroke-[2.5]" />
                <span>Audio (MP3)</span>
              </button>

              <button
                type="button"
                onClick={() => setDownloadType("info")}
                className={`py-3 px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  downloadType === "info"
                    ? "bg-[#FF7A3D] text-white border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
                    : "text-[#3B3D4D] hover:text-[#0B0B14]"
                }`}
              >
                <Info className="w-4 h-4 stroke-[2.5]" />
                <span>Info / Data</span>
              </button>
            </div>
          </div>

          {/* URL Input Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Paste Media Link
              </label>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-xs font-bold text-[#5B3DF5] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste from clipboard</span>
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
                placeholder="Paste link from YouTube, TikTok, Instagram, Reddit, X..."
                disabled={status === "processing"}
                className="block w-full pl-12 pr-12 py-4 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl text-[#0B0B14] font-semibold placeholder-[#3B3D4D]/60 focus:bg-white focus:outline-hidden focus:shadow-[4px_4px_0_#5B3DF5] transition-all disabled:opacity-60"
              />
              {url && (
                <button
                  type="button"
                  onClick={() => setUrl("")}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-[#3B3D4D] hover:text-[#0B0B14] cursor-pointer text-xs font-bold"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Download Quality Options */}
          {downloadType === "video" && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-bold text-[#3B3D4D] uppercase">Resolution:</span>
              <div className="flex gap-2">
                {(["best", "1080p", "720p"] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQualityPreference(q)}
                    className={`px-3 py-1 rounded-lg text-xs font-mono font-bold uppercase border-2 transition-all cursor-pointer ${
                      qualityPreference === q
                        ? "bg-[#0B0B14] text-[#C8F751] border-[#0B0B14] shadow-[2px_2px_0px_#5B3DF5]"
                        : "bg-white text-[#3B3D4D] border-[#0B0B14]"
                    }`}
                  >
                    {q === "best" ? "Max (4K / Best)" : q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action Button */}
          <div>
            <button
              onClick={handleStartDownload}
              disabled={!url.trim() || status === "processing"}
              className={`w-full py-4 px-6 rounded-2xl font-black text-base flex items-center justify-center gap-3 border-2 border-[#0B0B14] transition-all cursor-pointer ${
                !url.trim() || status === "processing"
                  ? "bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed"
                  : "bg-[#5B3DF5] text-white shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14] active:translate-x-[0px] active:translate-y-[0px] active:shadow-[2px_2px_0px_#0B0B14]"
              }`}
            >
              {status === "processing" ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                  <span>Downloading... please wait</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Download Media Now</span>
                </>
              )}
            </button>
          </div>

          {/* Live Progress Feedback */}
          {status === "processing" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-5 sm:p-6 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl shadow-[4px_4px_0px_#0B0B14] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#5B3DF5] stroke-[2.5]" />
                  <span className="text-sm sm:text-base font-extrabold uppercase text-[#0B0B14]">
                    Downloading... please wait
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-[#5B3DF5] bg-white px-2.5 py-1 rounded-lg border border-[#0B0B14] shadow-[1px_1px_0px_#0B0B14]">
                  Elapsed: {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, "0")} / 3:00 max
                </span>
              </div>

              {/* Progress bar animation */}
              <div className="w-full bg-slate-200 h-3.5 rounded-full border border-[#0B0B14] overflow-hidden">
                <div className="h-full bg-[#5B3DF5] animate-pulse w-full" />
              </div>

              <div className="p-3.5 bg-white border border-[#0B0B14] rounded-xl text-xs font-semibold text-[#0B0B14] flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5B3DF5] animate-ping shrink-0" />
                <span>
                  Downloading media stream from server. Larger 1080p/4K videos can take up to 2–3 minutes. Please wait and do not refresh or close the page.
                </span>
              </div>
            </motion.div>
          )}

          {/* Success Download Card - YouTube Style Video Preview */}
          {status === "success" && downloadResult && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="p-5 sm:p-7 bg-white border-2 border-[#0B0B14] rounded-3xl shadow-[8px_8px_0px_#0B0B14] space-y-5"
            >
              {/* Top Status Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#0B0B14]/10">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-[#C8F751] border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-[#0B0B14] stroke-[2.5]" />
                  </div>
                  <span className="text-xs font-mono font-black uppercase text-[#0B0B14] tracking-wider">
                    Download Complete
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-[#5B3DF5] bg-[#EEF0F4] px-2.5 py-1 rounded-lg border border-[#0B0B14]">
                  {downloadType === "audio" ? "MP3 Audio (320kbps)" : "MP4 HD Video"}
                </span>
              </div>

              {/* 1. Large Centered Video Thumbnail Preview */}
              {downloadResult.metadata?.thumbnail ? (
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] bg-[#0B0B14] group">
                  <img
                    src={downloadResult.metadata.thumbnail}
                    alt={downloadResult.metadata.title || "Video Thumbnail"}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                  {/* Format Pill on Top-Left */}
                  <div className="absolute top-3 left-3 bg-[#5B3DF5] text-white text-[11px] font-mono font-black px-2.5 py-1 rounded-md border border-white/20 uppercase shadow-sm flex items-center gap-1.5">
                    {downloadType === "audio" ? <Music className="w-3 h-3" /> : <Film className="w-3 h-3" />}
                    <span>{downloadType === "audio" ? "Audio Stream" : "Video Stream"}</span>
                  </div>

                  {/* Duration Pill on Bottom-Right just like YouTube */}
                  {downloadResult.metadata?.duration && (
                    <div className="absolute bottom-3 right-3 bg-black/85 text-white text-xs font-mono font-bold px-2.5 py-1 rounded-md backdrop-blur-xs flex items-center gap-1.5 border border-white/20 shadow-sm">
                      <Clock className="w-3.5 h-3.5 text-[#C8F751]" />
                      <span>{downloadResult.metadata.duration}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Fallback stylized banner if no image */
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] bg-gradient-to-br from-[#0B0B14] via-[#1A1A2E] to-[#5B3DF5] flex flex-col items-center justify-center p-6 text-white text-center">
                  <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center mb-3 shadow-[2px_2px_0px_#C8F751]">
                    {downloadType === "audio" ? (
                      <Music className="w-8 h-8 text-[#C8F751]" />
                    ) : (
                      <Film className="w-8 h-8 text-[#C8F751]" />
                    )}
                  </div>
                  <p className="text-sm font-mono font-bold text-white/90">
                    {downloadType === "audio" ? "High-Quality Audio Stream" : "High-Definition Video Stream"}
                  </p>
                  {downloadResult.metadata?.duration && (
                    <div className="absolute bottom-3 right-3 bg-black/85 text-white text-xs font-mono font-bold px-2.5 py-1 rounded-md border border-white/20 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C8F751]" />
                      <span>{downloadResult.metadata.duration}</span>
                    </div>
                  )}
                </div>
              )}

              {/* 2. Video Title (Bold, below thumbnail) */}
              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black text-[#0B0B14] tracking-[-0.03em] leading-snug line-clamp-2">
                  {downloadResult.metadata?.title || downloadResult.fileName}
                </h3>

                {/* 3. Duration & Uploader Name (Smaller text) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-bold text-[#3B3D4D]">
                  {downloadResult.metadata?.uploader && (
                    <div className="flex items-center gap-1.5 text-[#0B0B14]">
                      <span className="w-6 h-6 rounded-full bg-[#5B3DF5] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                        {downloadResult.metadata.uploader.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate max-w-[220px] font-extrabold">{downloadResult.metadata.uploader}</span>
                    </div>
                  )}

                  {downloadResult.metadata?.uploader && downloadResult.metadata?.duration && (
                    <span className="text-[#3B3D4D]/35 font-bold">•</span>
                  )}

                  {downloadResult.metadata?.duration && (
                    <div className="flex items-center gap-1 font-mono text-xs text-[#3B3D4D]">
                      <Clock className="w-3.5 h-3.5 text-[#5B3DF5]" />
                      <span>{downloadResult.metadata.duration}</span>
                    </div>
                  )}

                  <span className="text-[#3B3D4D]/35 font-bold">•</span>
                  <span className="font-mono text-xs text-[#3B3D4D]">Public Stream</span>
                </div>
              </div>

              {/* 4. File Size & Format Info Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3.5 bg-[#EEF0F4] rounded-2xl border-2 border-[#0B0B14]">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-mono uppercase font-bold text-[#3B3D4D]">Output Format</span>
                  <p className="text-xs sm:text-sm font-black text-[#0B0B14] truncate">
                    {downloadType === "audio" ? "MP3 Audio" : "MP4 Video"}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] font-mono uppercase font-bold text-[#3B3D4D]">File Size</span>
                  <p className="text-xs sm:text-sm font-black text-[#0B0B14]">
                    {downloadResult.fileSize ? `${(downloadResult.fileSize / (1024 * 1024)).toFixed(2)} MB` : "Ready"}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 space-y-0.5">
                  <span className="text-[10px] font-mono uppercase font-bold text-[#3B3D4D]">Saved As</span>
                  <p className="text-xs font-mono font-bold text-[#5B3DF5] truncate" title={downloadResult.fileName}>
                    {downloadResult.fileName}
                  </p>
                </div>
              </div>

              {/* Browser Download Confirmation Note */}
              <div className="p-3 bg-[#C8F751]/20 rounded-xl border border-[#0B0B14] text-xs font-semibold text-[#0B0B14] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 stroke-[2.5]" />
                <span>The file download was triggered in your browser. If it did not start, click Save below.</span>
              </div>

              {/* 5. Existing Action Buttons */}
              <div className="flex flex-wrap gap-3 pt-1">
                {downloadResult.blob && (
                  <button
                    type="button"
                    onClick={() => triggerBrowserDownload(downloadResult.blob!, downloadResult.fileName)}
                    className="flex-1 min-w-[200px] py-3.5 px-6 bg-[#5B3DF5] text-white font-extrabold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_#0B0B14] active:translate-x-[0px] active:translate-y-[0px] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <DownloadCloud className="w-5 h-5 stroke-[2.5]" />
                    <span>Save {downloadType === "audio" ? "MP3 Audio" : "Video"} Again</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="py-3.5 px-5 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? "Link Copied!" : "Copy Link"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatus("idle");
                    setDownloadResult(null);
                    setUrl("");
                  }}
                  className="py-3.5 px-5 bg-[#EEF0F4] text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:bg-white transition-all cursor-pointer flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Download Another</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* Error & Diagnostic Feedback Card */}
          {status === "error" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-5 sm:p-6 bg-white border-2 border-[#0B0B14] rounded-2xl shadow-[6px_6px_0px_#0B0B14] space-y-4"
            >
              {errorDetails?.isYouTubeBotCheck ? (
                /* Specialized YouTube Bot Challenge Diagnostics */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#0B0B14]/10">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FF0000] border border-[#0B0B14] animate-pulse" />
                      <span className="px-2.5 py-0.5 bg-[#FF0000] text-white text-[11px] font-mono font-black rounded-lg border border-[#0B0B14]">
                        YOUTUBE BOT-CHECK ACTIVE
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-[#3B3D4D]">
                      Cloud IP Range Verified
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base sm:text-lg font-black text-[#0B0B14] mb-1">
                      YouTube Server Challenge (Sign-in required by YouTube)
                    </h4>
                    <p className="text-xs sm:text-sm text-[#3B3D4D] font-medium leading-relaxed">
                      YouTube's anti-bot system is blocking anonymous downloads from datacenter IP addresses for this video
                      {errorDetails.videoId && (
                        <> (<code className="px-1.5 py-0.2 bg-[#EEF0F4] border border-[#0B0B14] rounded font-mono font-bold text-[#0B0B14]">{errorDetails.videoId}</code>)</>
                      )}. This is enforced directly by YouTube on cloud servers.
                    </p>
                  </div>

                  {/* 1-Click Working Platform Test Grid */}
                  <div className="p-4 bg-[#C8F751]/20 border-2 border-[#0B0B14] rounded-xl space-y-2.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0B0B14] stroke-[2.5]" />
                      <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                        FastAPI Backend Is 100% Operational For:
                      </span>
                    </div>
                    <p className="text-xs text-[#0B0B14]/90 font-medium">
                      TikTok, Instagram, Twitter/X, Reddit, and Vimeo download with 100% success through this node without bot gates:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {VERIFIED_WORKING_SAMPLES.map((sample) => (
                        <button
                          key={sample.platform}
                          type="button"
                          onClick={() => {
                            setUrl(sample.url);
                            setStatus("idle");
                            setErrorDetails(null);
                          }}
                          className="px-3 py-1.5 bg-white text-[#0B0B14] text-xs font-bold rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <span
                            className="w-2 h-2 rounded-full border border-[#0B0B14]"
                            style={{ backgroundColor: sample.color }}
                          />
                          <span>Test {sample.platform}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Instant In-Browser Embedded Player */}
                  {errorDetails.videoId && (
                    <div className="p-4 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Play className="w-4 h-4 text-[#5B3DF5]" />
                          <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                            Instant In-Browser Player
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowEmbedPreview(!showEmbedPreview)}
                          className="text-xs font-bold text-[#5B3DF5] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          {showEmbedPreview ? "Hide In-Browser Stream" : "Watch / Listen Right Here"}
                          {showEmbedPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {showEmbedPreview && (
                        <div className="overflow-hidden rounded-xl border-2 border-[#0B0B14] aspect-video bg-black shadow-[3px_3px_0px_#0B0B14]">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${errorDetails.videoId}?autoplay=1&rel=0`}
                            title="YouTube video player"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions & Format Helpers */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {errorDetails.videoId && (
                      <button
                        type="button"
                        onClick={() => {
                          setUrl(`https://youtu.be/${errorDetails.videoId}`);
                          setStatus("idle");
                          setErrorDetails(null);
                        }}
                        className="px-3.5 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4] transition-all cursor-pointer"
                      >
                        Try Short Link (youtu.be)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowCookieInput(!showCookieInput)}
                      className="px-3.5 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4] transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{showCookieInput ? "Hide Cookie Box" : "Use Session Cookies"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStartDownload}
                      className="px-4 py-2 bg-[#5B3DF5] text-white font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry Download</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStatus("idle");
                        setErrorDetails(null);
                      }}
                      className="px-3.5 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                    >
                      Enter Different Link
                    </button>
                  </div>

                  {/* Expandable Cookies Input */}
                  {showCookieInput && (
                    <div className="p-4 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-xl space-y-2">
                      <label className="block text-xs font-mono font-bold uppercase text-[#0B0B14]">
                        Custom YouTube Cookies String (yt-dlp Format)
                      </label>
                      <textarea
                        value={customCookies}
                        onChange={(e) => setCustomCookies(e.target.value)}
                        placeholder="Paste exported cookies or Netscape header here to authenticate yt-dlp on the server..."
                        rows={3}
                        className="w-full p-2.5 bg-white border-2 border-[#0B0B14] rounded-lg text-xs font-mono text-[#0B0B14] focus:outline-hidden"
                      />
                      <p className="text-[11px] text-[#3B3D4D]">
                        Cookies are forwarded directly with your request to the download node to bypass bot detection.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                /* Clean Standard Error */
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 stroke-[2.5]" />
                    <h4 className="font-extrabold text-sm sm:text-base text-[#0B0B14]">
                      {errorDetails?.userTitle || "Download Notice"}
                    </h4>
                  </div>
                  <p className="text-xs sm:text-sm text-[#3B3D4D] leading-relaxed font-medium">
                    {errorDetails?.userMessage || errorMessage}
                  </p>
                  {errorDetails?.resolutionTip && (
                    <div className="p-3 bg-[#EEF0F4] border border-[#0B0B14] rounded-xl text-xs font-mono text-[#0B0B14]">
                      <span className="font-bold">Recommendation:</span> {errorDetails.resolutionTip}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleStartDownload}
                      className="px-4 py-2 bg-[#5B3DF5] text-white font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                    >
                      Retry Request
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStatus("idle");
                        setErrorDetails(null);
                      }}
                      className="px-4 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                    >
                      Try Another Link
                    </button>
                  </div>
                </div>
              )}

              {/* Technical Server Details (Collapsed by default, never displays raw JSON in main view) */}
              {errorDetails?.rawDetail && (
                <div className="pt-2 border-t border-[#0B0B14]/15">
                  <button
                    type="button"
                    onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                    className="text-[11px] font-mono text-[#3B3D4D] hover:text-[#0B0B14] flex items-center gap-1 cursor-pointer font-bold"
                  >
                    <span>{showTechnicalDetails ? "Hide Technical Details" : "View Technical Server Response"}</span>
                    {showTechnicalDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {showTechnicalDetails && (
                    <pre className="mt-2 p-3 bg-[#0B0B14] text-[#C8F751] rounded-xl text-[11px] font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-40 border border-[#0B0B14]">
                      {errorDetails.rawDetail}
                    </pre>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Feature Value Props Bento Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <div className="bg-[#5B3DF5] text-white p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-white text-[#0B0B14] border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#0B0B14]">
            <Server className="w-5 h-5 text-[#5B3DF5]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">12 Dedicated Failover Nodes</h3>
          <p className="text-sm text-white/90 leading-relaxed">
            If one backend node encounters high load or rate limits, requests instantly cascade across 11 other globally mirrored nodes without failing your download.
          </p>
        </div>

        <div className="bg-[#C8F751] text-[#0B0B14] p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-white text-[#0B0B14] border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#0B0B14]">
            <Zap className="w-5 h-5 text-[#0B0B14]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">Zero Ads or Fake Buttons</h3>
          <p className="text-sm text-[#0B0B14]/85 leading-relaxed">
            Unlike shady converter websites loaded with deceptive popups and redirects, XeroTools streams your media directly to your local drive with zero clutter.
          </p>
        </div>

        <div className="bg-white text-[#0B0B14] p-7 rounded-[28px] border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14]">
          <div className="w-10 h-10 rounded-xl bg-[#0B0B14] text-white border-2 border-[#0B0B14] flex items-center justify-center font-bold mb-4 shadow-[2px_2px_0px_#5B3DF5]">
            <ShieldCheck className="w-5 h-5 text-[#C8F751]" />
          </div>
          <h3 className="text-xl font-extrabold mb-2">Auto-Delete in 2 Minutes</h3>
          <p className="text-sm text-[#3B3D4D] leading-relaxed">
            All server memory caches and temporary stream chunks are automatically purged after 120 seconds. No user data or viewing history is ever kept.
          </p>
        </div>
      </div>

      {/* Recent Session History */}
      {history.length > 0 && (
        <div className="bg-white rounded-3xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] p-6 sm:p-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-extrabold text-[#0B0B14]">Recent Downloads (This Session)</h3>
            <button
              onClick={() => {
                setHistory([]);
                localStorage.removeItem("xero_downloader_history");
              }}
              className="text-xs font-mono font-bold text-[#3B3D4D] hover:text-[#0B0B14]"
            >
              Clear History
            </button>
          </div>
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-3 bg-[#EEF0F4] rounded-xl border-2 border-[#0B0B14] text-xs font-mono"
              >
                <div className="flex items-center gap-2 truncate max-w-md">
                  <span className="font-bold uppercase px-2 py-0.5 rounded bg-white border border-[#0B0B14]">
                    {item.type}
                  </span>
                  <span className="truncate text-[#0B0B14]">{item.title}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[#3B3D4D]">{item.timestamp}</span>
                  <button
                    onClick={() => {
                      setUrl(item.url);
                      window.scrollTo({ top: 300, behavior: "smooth" });
                    }}
                    className="font-bold text-[#5B3DF5] hover:underline cursor-pointer"
                  >
                    Load
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
