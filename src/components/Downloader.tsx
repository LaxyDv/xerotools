import React, { useState, useEffect, useRef } from "react";

export interface VideoMetadata {
  title?: string;
  uploader?: string;
  duration?: string;
  video_id?: string;
  thumbnail?: string;
  is_cached?: boolean;
  job_id?: string;
}

// 🚀 Added "merging" to explicitly track the ffmpeg combine step
export type DownloadStatus = "idle" | "checking" | "downloading" | "merging" | "ready" | "error";

const BASE_URL = "https://api.xero-backnode1.de5.net";

async function postPrepare(formData: FormData) {
  try {
    const res = await fetch(`${BASE_URL}/prepare`, {
      method: "POST",
      body: formData,
    });
    if (res.ok) return await res.json();
  } catch {
    // Fallback to proxy if needed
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
    if (res.ok) return await res.json();
  } catch {
    // Fallback to proxy
  }

  const fallbackRes = await fetch(`/api/status/${jobId}`);
  if (!fallbackRes.ok) throw new Error("Failed to fetch live job status.");
  return await fallbackRes.json();
}

export function Downloader() {
  const [url, setUrl] = useState<string>("");
  const [resolution, setResolution] = useState<string>("720");
  const [type, setType] = useState<string>("video");
  
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<DownloadStatus>("idle");
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  
  // 🚀 Controls the 1.5s delay for the video preview
  const [showVideoPreview, setShowVideoPreview] = useState<boolean>(false);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentJobIdRef = useRef<string | null>(null);

  const startPolling = (targetJobId: string) => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    pollIntervalRef.current = setInterval(async () => {
      try {
        const data = await fetchStatus(targetJobId);

        if (currentJobIdRef.current !== targetJobId) return;

        if (typeof data.percent === "number") {
          const exactPercent = Math.min(100, Math.max(0, data.percent));
          setProgress(exactPercent);

          // 🚀 EXPLICIT MERGE CHECK
          if (data.status === "merging") {
            setStatus("merging");
          } else if (exactPercent >= 100 || data.status === "ready") {
            setStatus("ready");
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
          } else {
            setStatus("downloading");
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
    }, 500);
  };

  // 🚀 MANUAL FETCH TRIGGER (Replaces auto-debounce)
  const handleFetch = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    setStatus("checking");
    setShowVideoPreview(false); // Reset preview on new fetch

    try {
      const formData = new FormData();
      formData.append("url", trimmed);
      formData.append("resolution", resolution);
      formData.append("type", type);

      const response = await postPrepare(formData);
      const receivedJobId: string = response.job_id;
      const isCached: boolean = Boolean(response.is_cached);

      const meta: VideoMetadata = {
        job_id: receivedJobId,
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

      // 🚀 1.5 SECOND DELAY FOR VIDEO PREVIEW
      setTimeout(() => {
        setShowVideoPreview(true);
      }, 1500);

      if (isCached) {
        const liveStatus = await fetchStatus(receivedJobId);
        setProgress(liveStatus.percent || 0);
        if (liveStatus.percent >= 100 || liveStatus.status === "ready") {
          setStatus("ready");
        } else if (liveStatus.status === "merging") {
          setStatus("merging");
          startPolling(receivedJobId);
        } else {
          setStatus("downloading");
          startPolling(receivedJobId);
        }
      } else {
        setProgress(0);
        setStatus("downloading");
        startPolling(receivedJobId);
      }
    } catch (err: any) {
      console.error("Prepare error:", err);
      setStatus("error");
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  const handleDownload = () => {
    if (jobId && status === "ready") {
      window.location.href = `${BASE_URL}/download/${jobId}`;
    }
  };

  // 🚀 Lock inputs while the system is working
  const isBusy = status === "checking" || status === "downloading" || status === "merging";
  const isYouTube = (url.includes("youtube.com") || url.includes("youtu.be")) && Boolean(metadata?.video_id);

  return (
    <div className="max-w-md mx-auto p-6 bg-slate-900 rounded-xl shadow-2xl text-white border border-slate-800">
      <h2 className="text-2xl font-bold mb-4 text-center">Multi-Platform Downloader</h2>

      {/* URL Input - Disabled while busy */}
      <input
        type="text"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        disabled={isBusy}
        placeholder="Paste YouTube, TikTok, or Instagram link..."
        className="w-full p-3 mb-4 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400 text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      />

      {/* Dropdowns - Disabled while busy */}
      <div className="flex gap-2 mb-4">
        <select
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          disabled={isBusy}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          <option value="420">420p</option>
          <option value="720">720p</option>
          <option value="1080">1080p</option>
        </select>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          disabled={isBusy}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          <option value="video">Video (MP4)</option>
          <option value="audio">Audio (MP3)</option>
        </select>
      </div>

      {/* 🚀 MANUAL FETCH BUTTON (Only shows when idle or error) */}
      {(status === "idle" || status === "error") && (
        <button
          onClick={handleFetch}
          disabled={!url.trim()}
          className="w-full py-3.5 px-4 rounded-lg font-bold bg-blue-600 text-white text-center cursor-pointer hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all mb-6"
        >
          🚀 Fetch Video
        </button>
      )}

      {/* Metadata Card */}
      {metadata && (
        <div className="bg-slate-800 rounded-lg p-4 mb-6 border border-slate-700/60 shadow-lg">
          {metadata.title && (
            <h3 className="font-bold text-base text-white line-clamp-2 mb-2 leading-snug">
              {metadata.title}
            </h3>
          )}

          {/* 🚀 THUMBNAIL (Shows immediately) */}
          {!showVideoPreview && metadata.thumbnail && (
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

          {/* 🚀 VIDEO PREVIEW (Shows after 1.5 seconds) */}
          {showVideoPreview && isYouTube && (
            <div className="w-full my-3 rounded-md overflow-hidden bg-black shadow-md transition-all duration-500">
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

          <div className="flex items-center justify-between text-xs text-slate-400 mt-2 font-medium">
            <span>{metadata.uploader || "Creator"}</span>
            <span>{metadata.duration || "Original Stream"}</span>
          </div>
        </div>
      )}

      {/* 🚀 DYNAMIC STATUS / PROGRESS BAR */}
      {status === "checking" && (
        <button disabled className="w-full py-3.5 px-4 rounded-lg font-bold bg-slate-700 text-slate-300 animate-pulse text-center cursor-not-allowed text-sm">
          Fetching metadata...
        </button>
      )}

      {status === "downloading" && progress < 95 && (
        <div className="relative w-full py-3.5 px-4 rounded-lg font-bold bg-slate-800 border border-slate-700 text-white overflow-hidden shadow-inner">
          <div className="flex items-center justify-between text-sm">
            <span>Downloading...</span>
            <span className="font-mono text-blue-400 font-extrabold">{Number(progress).toFixed(1)}%</span>
          </div>
          <div
            className="absolute bottom-0 left-0 h-1.5 bg-blue-500 transition-all duration-300 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* 🚀 MERGING STATE: Explicitly tells the user audio & video are combining */}
      {status === "merging" && (
        <div className="relative w-full py-3.5 px-4 rounded-lg font-bold bg-slate-800 border border-yellow-600/50 text-white overflow-hidden shadow-inner">
          <div className="flex items-center justify-between text-sm">
            <span className="text-yellow-400">⚙️ Merging Audio & Video...</span>
            <span className="font-mono text-yellow-400 font-extrabold">99.9%</span>
          </div>
          <div
            className="absolute bottom-0 left-0 h-1.5 bg-yellow-500 transition-all duration-300 ease-linear animate-pulse"
            style={{ width: `99.9%` }}
          />
        </div>
      )}

      {/* 🚀 READY STATE: ONLY triggers when merge is 100% complete and .temp file is gone */}
      {status === "ready" && (
        <button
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
          <p className="text-red-400 text-sm text-center font-medium bg-red-900/20 p-3 rounded-lg">
            Unsupported link or video unavailable.
          </p>
        </div>
      )}
    </div>
  );
}

export default Downloader;