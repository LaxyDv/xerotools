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
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

import { downloadMedia, triggerBrowserDownload, FASTAPI_BASE_URL } from "../services/api";

interface DownloadHistoryItem {
  id: string;
  url: string;
  type: "video" | "audio" | "info";
  timestamp: string;
  title: string;
}

const SUPPORTED_PLATFORMS = [
  { name: "YouTube", sample: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", color: "#FF0000" },
  { name: "TikTok", sample: "https://www.tiktok.com/@sample/video/1234567890", color: "#00F2FE" },
  { name: "Instagram", sample: "https://www.instagram.com/reel/CxamplePost/", color: "#E1306C" },
  { name: "Reddit", sample: "https://www.reddit.com/r/videos/comments/example/", color: "#FF4500" },
  { name: "X / Twitter", sample: "https://x.com/sample/status/123456789", color: "#0B0B14" },
  { name: "Facebook", sample: "https://www.facebook.com/watch/?v=123456789", color: "#1877F2" },
  { name: "Pinterest", sample: "https://www.pinterest.com/pin/123456789/", color: "#E60023" },
];

export function MultiDownloader() {
  const [url, setUrl] = useState("");
  const [downloadType, setDownloadType] = useState<"video" | "audio" | "info">("video");
  const [qualityPreference, setQualityPreference] = useState<"best" | "1080p" | "720p">("best");
  
  const [status, setStatus] = useState<"idle" | "processing" | "success" | "error">("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const [downloadResult, setDownloadResult] = useState<{
    blob: Blob | null;
    objectUrl: string | null;
    fileName: string;
    contentType: string;
    fileSize?: number;
    info?: any;
  } | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [history, setHistory] = useState<DownloadHistoryItem[]>([]);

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
    setDownloadResult(null);
    setStatusMessage("Connecting to live FastAPI backend at https://api.xero-backnode1.de5.net...");

    try {
      const mediaType = downloadType === "audio" ? "audio" : "video";
      const result = await downloadMedia(targetUrl, mediaType, (msg) => {
        setStatusMessage(msg);
      });

      const objUrl = URL.createObjectURL(result.blob);
      setDownloadResult({
        blob: result.blob,
        objectUrl: objUrl,
        fileName: result.fileName,
        contentType: result.contentType,
        fileSize: result.fileSize,
      });

      // Automatically trigger browser download
      triggerBrowserDownload(result.blob, result.fileName);

      saveToHistory({
        id: String(Date.now()),
        url: targetUrl,
        type: downloadType,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        title: result.fileName,
      });

      setStatus("success");
    } catch (err: any) {
      console.error("Download failed:", err);
      setStatus("error");
      setErrorMessage(
        err.message || "Failed to download media. Please ensure the link is public and supported."
      );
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
                  ? "bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed"
                  : "bg-[#5B3DF5] text-white shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14] active:translate-x-[0px] active:translate-y-[0px] active:shadow-[2px_2px_0px_#0B0B14]"
              }`}
            >
              {status === "processing" ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                  <span>Processing Media via FastAPI...</span>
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
              className="p-5 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#5B3DF5]" />
                  <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                    FastAPI Endpoint
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-[#5B3DF5] bg-white px-2 py-0.5 rounded border border-[#0B0B14]">
                  POST /download
                </span>
              </div>

              {/* Progress bar animation */}
              <div className="w-full bg-slate-200 h-3 rounded-full border border-[#0B0B14] overflow-hidden">
                <div className="h-full bg-[#5B3DF5] animate-pulse w-full" />
              </div>

              <p className="text-sm font-semibold text-[#0B0B14] text-center min-h-[24px]">
                {statusMessage || "Contacting live FastAPI backend..."}
              </p>

              <div className="text-xs font-mono text-center text-[#3B3D4D]">
                Connecting to {FASTAPI_BASE_URL}
              </div>
            </motion.div>
          )}

          {/* Success Download Card */}
          {status === "success" && downloadResult && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-6 bg-[#C8F751]/20 border-2 border-[#0B0B14] rounded-2xl space-y-5"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#C8F751] border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6 text-[#0B0B14] stroke-[2.5]" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#0B0B14] truncate">
                    {downloadResult.fileName}
                  </h3>
                  <p className="text-xs font-mono text-[#3B3D4D]">
                    {downloadResult.contentType} • {downloadResult.fileSize ? `${(downloadResult.fileSize / (1024 * 1024)).toFixed(2)} MB • ` : ""}Downloaded automatically
                  </p>
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-[#0B0B14] text-xs font-mono text-[#0B0B14] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>The file download was triggered in your browser. If it did not start, click Save below.</span>
              </div>

              <div className="flex flex-wrap gap-3">
                {downloadResult.blob && (
                  <button
                    type="button"
                    onClick={() => triggerBrowserDownload(downloadResult.blob!, downloadResult.fileName)}
                    className="flex-1 min-w-[200px] py-3.5 px-6 bg-[#5B3DF5] text-white font-extrabold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all flex items-center justify-center gap-2 cursor-pointer"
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

          {/* Error Message */}
          {status === "error" && errorMessage && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-5 bg-red-100 border-2 border-red-500 rounded-2xl text-red-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 stroke-[2.5]" />
                <h4 className="font-extrabold text-sm">Download Encountered an Error</h4>
              </div>
              <p className="text-xs leading-relaxed font-medium">{errorMessage}</p>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStartDownload}
                  className="px-4 py-2 bg-red-600 text-white font-bold text-xs rounded-xl border-2 border-red-900 shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                >
                  Retry Request
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="px-4 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] cursor-pointer"
                >
                  Try Another Link
                </button>
              </div>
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
