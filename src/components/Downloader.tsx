import React, { useState, useEffect, useRef } from "react";

export interface VideoMetadata {
  title?: string;
  uploader?: string;
  duration?: string;
  video_id?: string;
  thumbnail?: string;
  is_cached?: boolean;
}

export type DownloadStatus = "idle" | "checking" | "downloading" | "ready" | "error";

const BASE_URL = "https://api.xero-backnode1.de5.net";

/**
 * Robust fetch helper to call FastAPI endpoint with server-proxy fallback
 */
async function postPrepare(formData: FormData) {
  try {
    const res = await fetch(`${BASE_URL}/prepare`, {
      method: "POST",
      body: formData,
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // If direct fetch encounters CORS or network constraints, fallback to server proxy
  }

  const fallbackRes = await fetch("/api/prepare", {
    method: "POST",
    body: formData,
  });

  if (!fallbackRes.ok) {
    const err = await fallbackRes.json().catch(() => ({}));
    throw new Error(err.detail || err.error || "Unsupported link or video unavailable.");
  }
  return await fallbackRes.json();
}

async function fetchStatus(jobId: string) {
  try {
    const res = await fetch(`${BASE_URL}/status/${jobId}`);
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback to proxy
  }

  const fallbackRes = await fetch(`/api/status/${jobId}`);
  if (!fallbackRes.ok) {
    throw new Error("Failed to fetch live job status.");
  }
  return await fallbackRes.json();
}

/**
 * Production-ready Downloader functional component with Smart Resume caching,
 * real-time progress polling (800ms), YouTube autoplay embed preview,
 * and dark-themed Tailwind CSS styling.
 */
export function Downloader() {
  // 1. STATE MANAGEMENT
  const [url, setUrl] = useState<string>("");
  const [resolution, setResolution] = useState<string>("720");
  const [type, setType] = useState<string>("video");
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<DownloadStatus>("idle");
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);

  // Poll interval ref to manage and clear the polling interval cleanly
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Synchronous ref to prevent stale closures and rapid clicking race conditions
  const currentJobIdRef = useRef<string | null>(null);
  const prepareRequestIdRef = useRef<number>(0);

  // 2. CORE LOGIC & API ENDPOINTS

  /**
   * Starts ultra-smooth polling every 800ms
   */
  const startPolling = (targetJobId: string) => {
    // Clear any existing interval
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    pollIntervalRef.current = setInterval(async () => {
      try {
        const data = await fetchStatus(targetJobId);

        // Check if still polling for the active job
        if (currentJobIdRef.current !== targetJobId) return;

        if (typeof data.percent === "number") {
          const rounded = Math.min(100, Math.max(0, Math.round(data.percent)));
          setProgress(rounded);

          if (rounded >= 100 || data.status === "ready") {
            setStatus("ready");
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
          }
        } else if (data.status === "ready") {
          setProgress(100);
          setStatus("ready");
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
        }
      } catch {
        // Continue polling on transient errors
      }
    }, 800);
  };

  /**
   * Handle preparing the video with Smart Resume logic
   */
  const handlePrepare = async (targetUrl: string, targetResolution: string, targetType: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setStatus("idle");
      setJobId(null);
      currentJobIdRef.current = null;
      setMetadata(null);
      setProgress(0);
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    const requestId = ++prepareRequestIdRef.current;
    setStatus("checking");

    try {
      const formData = new FormData();
      formData.append("url", trimmed);
      formData.append("resolution", targetResolution.replace("p", ""));
      formData.append("type", targetType);

      const response = await postPrepare(formData);

      if (requestId !== prepareRequestIdRef.current) return;

      const receivedJobId: string = response.job_id;
      const isCached: boolean = Boolean(response.is_cached);

      const meta: VideoMetadata = {
        title: response.title,
        uploader: response.uploader,
        duration: response.duration,
        video_id: response.video_id,
        thumbnail: response.thumbnail,
        is_cached: isCached,
      };

      setMetadata(meta);
      setJobId(receivedJobId);
      currentJobIdRef.current = receivedJobId;

      if (isCached) {
        // 🚀 INSTANT REAL-TIME FETCH: Immediately fetch live percentage right now
        try {
          const liveStatus = await fetchStatus(receivedJobId);
          if (requestId !== prepareRequestIdRef.current) return;

          const livePercent =
            typeof liveStatus.percent === "number"
              ? Math.min(100, Math.max(0, Math.round(liveStatus.percent)))
              : 0;

          // Crucial: DO NOT reset progress to 0 when cached
          setProgress(livePercent);

          if (livePercent >= 100 || liveStatus.status === "ready") {
            setStatus("ready");
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
          } else {
            setStatus("downloading");
            startPolling(receivedJobId);
          }
        } catch {
          // If status fetch encounters transient issue, continue polling
          setStatus("downloading");
          startPolling(receivedJobId);
        }
      } else {
        // If is_cached is false: new download
        setProgress(0);
        setStatus("downloading");
        startPolling(receivedJobId);
      }
    } catch (err: any) {
      if (requestId !== prepareRequestIdRef.current) return;
      console.error("Prepare error:", err);
      setStatus("error");
    }
  };

  // Debounced Trigger: 600ms debounce whenever url, resolution, or type changes
  useEffect(() => {
    const trimmed = url.trim();
    if (!trimmed) {
      setStatus("idle");
      setJobId(null);
      currentJobIdRef.current = null;
      setMetadata(null);
      setProgress(0);
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    const timer = setTimeout(() => {
      handlePrepare(trimmed, resolution, type);
    }, 600);

    return () => clearTimeout(timer);
  }, [url, resolution, type]);

  // Cleanup: clear polling interval on component unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  /**
   * Handle triggering download when ready
   */
  const handleDownload = () => {
    if (jobId && status === "ready") {
      window.location.href = `${BASE_URL}/download/${jobId}`;
    }
  };

  const isYouTube =
    (url.includes("youtube.com") || url.includes("youtu.be")) && Boolean(metadata?.video_id);

  return (
    <div className="max-w-md mx-auto p-6 bg-slate-900 rounded-xl shadow-2xl text-white">
      {/* Title */}
      <h2 className="text-2xl font-bold mb-4 text-center">Multi-Platform Downloader</h2>

      {/* URL Input */}
      <input
        type="text"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="Paste YouTube, TikTok, or Instagram link..."
        className="w-full p-3 mb-4 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400 text-sm"
      />

      {/* Dropdowns for Resolution and Type */}
      <div className="flex gap-2 mb-4">
        <select
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
        >
          <option value="720">720p</option>
          <option value="1080">1080p</option>
          <option value="1440">1440p</option>
        </select>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
        >
          <option value="video">Video (MP4)</option>
          <option value="audio">Audio (MP3)</option>
        </select>
      </div>

      {/* Metadata Card */}
      {metadata && (
        <div className="bg-slate-800 rounded-lg p-4 mb-6 border border-slate-700/60 shadow-lg">
          {metadata.title && (
            <h3 className="font-bold text-base text-white line-clamp-2 mb-2 leading-snug">
              {metadata.title}
            </h3>
          )}

          {/* YouTube Embed Player */}
          {isYouTube && metadata.video_id && status !== "checking" && (
            <div className="w-full my-3 rounded-md overflow-hidden bg-black shadow-md">
              <iframe
                width="100%"
                height="200"
                src={`https://www.youtube.com/embed/${metadata.video_id}?autoplay=1&mute=1&controls=1&loop=1`}
                frameBorder="0"
                allow="autoplay; encrypted-media"
                allowFullScreen
                className="w-full rounded-md block"
                title={metadata.title || "Video Preview"}
              />
            </div>
          )}

          {/* Non-YouTube Thumbnail Preview */}
          {!isYouTube && metadata.thumbnail && (
            <div className="w-full h-44 my-3 rounded-md overflow-hidden bg-black relative group">
              <img
                src={metadata.thumbnail}
                alt={metadata.title || "Preview"}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-400 mt-2 font-medium">
            <span>{metadata.uploader || "Creator"}</span>
            <span>{metadata.duration || "Original Stream"}</span>
          </div>
        </div>
      )}

      {/* Dynamic Progress Button & States */}
      <div>
        {status === "checking" && (
          <button
            type="button"
            disabled
            className="w-full py-3.5 px-4 rounded-lg font-bold bg-slate-700 text-slate-300 animate-pulse text-center cursor-not-allowed text-sm"
          >
            Checking cache &amp; live status...
          </button>
        )}

        {status === "downloading" && progress < 100 && (
          <div className="relative w-full py-3.5 px-4 rounded-lg font-bold bg-slate-800 border border-slate-700 text-white overflow-hidden shadow-inner">
            <div className="flex items-center justify-between text-sm">
              <span>Downloading...</span>
              <span className="font-mono text-blue-400 font-extrabold">{progress}%</span>
            </div>
            {/* Smooth blue progress bar at absolute bottom */}
            <div
              className="absolute bottom-0 left-0 h-1.5 bg-blue-500 transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {status === "ready" && (
          <button
            type="button"
            onClick={handleDownload}
            className="w-full py-3.5 px-4 rounded-lg font-bold bg-lime-400 text-black text-center cursor-pointer hover:bg-lime-300 hover:scale-[1.02] active:scale-[0.99] animate-pulse shadow-[0_0_20px_rgba(163,230,53,0.5)] transition-all duration-200 text-sm"
          >
            ⬇️ Download Ready ({resolution}p)
          </button>
        )}

        {status === "error" && (
          <div className="space-y-3">
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-4 rounded-lg font-bold bg-slate-800 text-slate-500 border border-slate-700 text-center cursor-not-allowed text-sm"
            >
              Download Unavailable
            </button>
            <p className="text-red-400 text-sm text-center font-medium">
              Unsupported link or video unavailable.
            </p>
          </div>
        )}

        {status === "idle" && (
          <button
            type="button"
            disabled
            className="w-full py-3.5 px-4 rounded-lg font-bold bg-slate-800 text-slate-500 border border-slate-700 text-center cursor-not-allowed text-sm"
          >
            Paste a link to start
          </button>
        )}
      </div>
    </div>
  );
}

export default Downloader;
