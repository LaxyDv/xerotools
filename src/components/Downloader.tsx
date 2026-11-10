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

export type DownloadStatus = "idle" | "checking" | "downloading" | "merging" | "ready" | "error";

const BASE_URL = "https://api.xero-backnode1.de5.net";

async function postPrepare(formData: FormData) {
  try {
    const res = await fetch(`${BASE_URL}/prepare`, { method: "POST", body: formData });
    if (res.ok) return await res.json();
  } catch {}
  const fallbackRes = await fetch("/api/prepare", { method: "POST", body: formData });
  if (!fallbackRes.ok) throw new Error("Unsupported link");
  return await fallbackRes.json();
}

async function fetchStatus(jobId: string) {
  try {
    const res = await fetch(`${BASE_URL}/status/${jobId}`);
    if (res.ok) return await res.json();
  } catch {}
  const fallbackRes = await fetch(`/api/status/${jobId}`);
  if (!fallbackRes.ok) throw new Error("Failed to fetch status");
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
  const [showVideoPreview, setShowVideoPreview] = useState<boolean>(false);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentJobIdRef = useRef<string | null>(null);

  const startPolling = (targetJobId: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(async () => {
      try {
        const data = await fetchStatus(targetJobId);
        if (currentJobIdRef.current !== targetJobId) return;
        if (typeof data.percent === "number") {
          setProgress(Math.min(100, Math.max(0, data.percent)));
          if (data.status === "merging") setStatus("merging");
          else if (data.percent >= 100 || data.status === "ready") {
            setStatus("ready");
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          } else setStatus("downloading");
        }
      } catch {}
    }, 500);
  };

  // 🚀 THIS IS THE MANUAL FETCH FUNCTION. IT ONLY RUNS WHEN YOU CLICK THE BUTTON!
  const handleFetch = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    setStatus("checking");
    setShowVideoPreview(false);

    try {
      const formData = new FormData();
      formData.append("url", trimmed);
      formData.append("resolution", resolution);
      formData.append("type", type);

      const response = await postPrepare(formData);
      const receivedJobId: string = response.job_id;
      const isCached: boolean = Boolean(response.is_cached);

      setMetadata({ ...response, job_id: receivedJobId, is_cached: isCached });
      setJobId(receivedJobId);
      currentJobIdRef.current = receivedJobId;

      // 🚀 1.5 SECOND DELAY FOR VIDEO PREVIEW
      setTimeout(() => setShowVideoPreview(true), 1500);

      if (isCached) {
        const liveStatus = await fetchStatus(receivedJobId);
        setProgress(liveStatus.percent || 0);
        if (liveStatus.percent >= 100 || liveStatus.status === "ready") setStatus("ready");
        else if (liveStatus.status === "merging") { setStatus("merging"); startPolling(receivedJobId); }
        else { setStatus("downloading"); startPolling(receivedJobId); }
      } else {
        setProgress(0);
        setStatus("downloading");
        startPolling(receivedJobId);
      }
    } catch (err) {
      console.error(err);
      setStatus("error");
    }
  };

  useEffect(() => {
    return () => { if (pollIntervalRef.current) clearInterval(pollIntervalRef.current); };
  }, []);

  const handleDownload = () => {
    if (jobId && status === "ready") window.location.href = `${BASE_URL}/download/${jobId}`;
  };

  const isBusy = status === "checking" || status === "downloading" || status === "merging";
  const isYouTube = (url.includes("youtube.com") || url.includes("youtu.be")) && Boolean(metadata?.video_id);

  return (
    <div className="max-w-md mx-auto p-6 bg-slate-900 rounded-xl shadow-2xl text-white border border-slate-800">
      <h2 className="text-2xl font-bold mb-4 text-center">Multi-Platform Downloader</h2>

      <input
        type="text"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        disabled={isBusy}
        placeholder="Paste YouTube, TikTok, or Instagram link..."
        className="w-full p-3 mb-4 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
      />

      <div className="flex gap-2 mb-4">
        <select
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          disabled={isBusy}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:opacity-50"
        >
          <option value="420">420p</option>
          <option value="720">720p</option>
          <option value="1080">1080p</option>
        </select>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          disabled={isBusy}
          className="flex-1 p-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:opacity-50"
        >
          <option value="video">Video (MP4)</option>
          <option value="audio">Audio (MP3)</option>
        </select>
      </div>

      {/* 🚀 THIS IS THE BUTTON THAT WAS MISSING! */}
      {(status === "idle" || status === "error") && (
        <button
          onClick={handleFetch}
          disabled={!url.trim()}
          className="w-full py-3.5 px-4 rounded-lg font-bold bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all mb-6"
        >
          🚀 Fetch Video
        </button>
      )}

      {metadata && (
        <div className="bg-slate-800 rounded-lg p-4 mb-6 border border-slate-700/60 shadow-lg">
          {metadata.title && <h3 className="font-bold text-base text-white line-clamp-2 mb-2">{metadata.title}</h3>}
          {!showVideoPreview && metadata.thumbnail && (
            <div className="w-full h-44 my-3 rounded-md overflow-hidden bg-black">
              <img src={metadata.thumbnail} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}
          {showVideoPreview && isYouTube && (
            <div className="w-full my-3 rounded-md overflow-hidden bg-black">
              <iframe width="100%" height="200" src={`https://www.youtube.com/embed/${metadata.video_id}?autoplay=1&mute=1&controls=1&loop=1`} frameBorder="0" allow="autoplay; encrypted-media" allowFullScreen />
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-400 mt-2">
            <span>{metadata.uploader || "Creator"}</span>
            <span>{metadata.duration || "Original"}</span>
          </div>
        </div>
      )}

      {status === "checking" && <button disabled className="w-full py-3.5 rounded-lg font-bold bg-slate-700 text-slate-300 animate-pulse cursor-not-allowed">Fetching metadata...</button>}
      {status === "downloading" && progress < 95 && (
        <div className="relative w-full py-3.5 rounded-lg font-bold bg-slate-800 border border-slate-700 overflow-hidden">
          <div className="flex justify-between text-sm px-4"><span>Downloading...</span><span className="font-mono text-blue-400 font-bold">{Number(progress).toFixed(1)}%</span></div>
          <div className="absolute bottom-0 left-0 h-1.5 bg-blue-500 transition-all duration-300 ease-linear" style={{ width: `${progress}%` }} />
        </div>
      )}
      {status === "merging" && (
        <div className="relative w-full py-3.5 rounded-lg font-bold bg-slate-800 border border-yellow-600/50 overflow-hidden">
          <div className="flex justify-between text-sm px-4"><span className="text-yellow-400">⚙️ Merging Audio & Video...</span><span className="font-mono text-yellow-400 font-bold">99.9%</span></div>
          <div className="absolute bottom-0 left-0 h-1.5 bg-yellow-500 animate-pulse" style={{ width: `99.9%` }} />
        </div>
      )}
      {status === "ready" && <button onClick={handleDownload} className="w-full py-3.5 rounded-lg font-bold bg-lime-400 text-black hover:bg-lime-300 animate-pulse transition-all">⬇️ Download Ready ({resolution}p)</button>}
      {status === "error" && <p className="text-red-400 text-center bg-red-900/20 p-3 rounded-lg">Unsupported link or video unavailable.</p>}
    </div>
  );
}

export default Downloader;