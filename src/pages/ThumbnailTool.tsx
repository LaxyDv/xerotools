'use client';

import React, { useState, useEffect } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import {
  Link as LinkIcon,
  Image as ImageIcon,
  Download,
  SlidersHorizontal,
  Loader2,
  ArrowLeft,
  ClipboardPaste,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL ||
  "https://api.xero-backnode1.de5.net";

export interface ThumbnailApiResponse {
  video_id: string;
  thumbnail: string;
  title: string;
  edit_url: string;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 80) || "youtube-thumbnail"
  );
}

export function ThumbnailTool() {
  const [searchParams] = useSearchParams();
  const [url, setUrl] = useState<string>(() => searchParams.get("url") || "");
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingHd, setDownloadingHd] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ThumbnailApiResponse | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState<boolean>(false);

  useEffect(() => {
    const paramUrl = searchParams.get("url");
    if (paramUrl && !url) {
      setUrl(paramUrl);
    }
  }, [searchParams]);

  const handleGetThumbnail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError("Please paste a valid YouTube video URL.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setImageLoadFailed(false);

    try {
      const formData = new FormData();
      formData.append("url", trimmed);

      let response: Response | null = null;
      let lastErrorMessage = "";

      try {
        response = await fetch(`${API_BASE}/thumbnail`, {
          method: "POST",
          body: formData,
        });
      } catch {
        // Fallback through local Express proxy if direct request is blocked by network/CORS
        try {
          response = await fetch("/api/thumbnail", {
            method: "POST",
            body: formData,
          });
        } catch (proxyErr: unknown) {
          lastErrorMessage =
            proxyErr instanceof Error
              ? proxyErr.message
              : "Unable to reach thumbnail server.";
        }
      }

      if (!response) {
        throw new Error(
          lastErrorMessage || "Could not connect to the Thumbnail service. Please try again."
        );
      }

      if (!response.ok) {
        let detail = "";
        try {
          const text = await response.text();
          try {
            const json = JSON.parse(text);
            detail = String(json?.detail || json?.error || json?.message || text);
          } catch {
            detail = text;
          }
        } catch {
          detail = "";
        }
        throw new Error(
          detail || `Failed to extract thumbnail (HTTP ${response.status}). Check your YouTube URL.`
        );
      }

      const data: ThumbnailApiResponse = await response.json();
      if (!data || !data.thumbnail) {
        throw new Error("Invalid response from server: thumbnail URL missing.");
      }

      setResult({
        video_id: data.video_id || "",
        thumbnail: data.thumbnail,
        title: data.title || "YouTube Video Thumbnail",
        edit_url:
          data.edit_url ||
          `/tools/thumbnail-editor?vid=${encodeURIComponent(data.video_id || "")}`,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while extracting the thumbnail."
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setError(null);
      }
    } catch {
      // Clipboard read not granted
    }
  };

  const handleReset = () => {
    setUrl("");
    setResult(null);
    setError(null);
    setImageLoadFailed(false);
  };

  const handleDownloadHd = async () => {
    if (!result?.thumbnail) return;
    setDownloadingHd(true);
    setError(null);
    const filename = `${sanitizeFilename(result.title || result.video_id || "thumbnail")}-hd.jpg`;
    const encodedThumb = encodeURIComponent(result.thumbnail);

    const triggerBlobDownload = (blob: Blob) => {
      const objectUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1500);
    };

    try {
      let response: Response | null = null;

      try {
        const directProxyRes = await fetch(`${API_BASE}/proxy-thumbnail?url=${encodedThumb}`);
        if (directProxyRes.ok) {
          response = directProxyRes;
        }
      } catch {
        // Fallback to local Express proxy if direct backend call fails
      }

      if (!response) {
        const localProxyRes = await fetch(`/api/proxy-thumbnail?url=${encodedThumb}`);
        if (localProxyRes.ok) {
          response = localProxyRes;
        }
      }

      if (!response || !response.ok) {
        throw new Error("Failed to download HD thumbnail from proxy server.");
      }

      const blob = await response.blob();
      triggerBlobDownload(blob);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to download HD thumbnail right now. Please try again."
      );
    } finally {
      setDownloadingHd(false);
    }
  };

  const resolvedEditUrl =
    result?.edit_url?.trim() ||
    `/tools/thumbnail-editor?vid=${encodeURIComponent(result?.video_id || "")}`;
  const isExternalEditUrl = /^https?:\/\//i.test(resolvedEditUrl);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-black">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Top Bar */}
        <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
          <RouterLink
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white text-black font-bold text-sm rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all cursor-pointer z-10"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Back</span>
          </RouterLink>

          <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
            <Badge>POWERED BY XQD</Badge>
          </div>

          <RouterLink
            to="/tools/multi-downloader"
            className="inline-flex items-center px-3.5 py-2 rounded-2xl border-2 border-black bg-white text-black font-bold text-xs shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all whitespace-nowrap z-10"
          >
            Multi Downloader
          </RouterLink>
        </div>

        {/* Page Heading */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <h1 className="text-4xl sm:text-6xl font-black text-black tracking-[-0.04em] mb-4">
            Thumbnail{" "}
            <span className="inline-block ml-1 bg-[#D4FF4D] text-black px-3.5 py-0.5 rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -rotate-1">
              Grabber & Editor
            </span>
          </h1>
          <p className="text-base sm:text-xl text-[#3B3D4D] font-bold leading-relaxed">
            Extract HD thumbnails from any YouTube video.
          </p>
        </div>

        {/* Main Neo-Brutalist Container */}
        <div className="bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 sm:p-10 mb-12">
          <form onSubmit={handleGetThumbnail} className="max-w-2xl mx-auto space-y-6">
            {/* YouTube URL Input */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="thumbnail-url-input"
                  className="text-xs font-mono font-bold uppercase tracking-wider text-black"
                >
                  YouTube Video URL
                </label>
                <button
                  type="button"
                  onClick={handlePaste}
                  disabled={loading}
                  className="px-3 py-1.5 bg-white text-black font-bold text-xs border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Paste Link</span>
                </button>
              </div>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <LinkIcon className="h-5 w-5 text-black stroke-[2.5]" />
                </div>
                <input
                  id="thumbnail-url-input"
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={loading}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="bg-white border-2 border-black rounded-2xl p-4 pl-12 pr-20 w-full text-black font-bold text-sm sm:text-base placeholder-[#3B3D4D]/60 focus:outline-none focus:ring-2 focus:ring-black transition-all disabled:opacity-60"
                />
                {url && !loading && (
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

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="bg-red-100 border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-4 flex items-start gap-3"
              >
                <AlertTriangle className="w-5 h-5 text-red-700 stroke-[2.5] shrink-0 mt-0.5" />
                <p className="text-sm font-bold text-black leading-snug">{error}</p>
              </div>
            )}

            {/* Get Thumbnail Button */}
            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="w-full py-4 px-6 bg-[#D4FF4D] text-black font-bold text-lg border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                  <span>Extracting HD Thumbnail...</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-5 h-5 stroke-[2.5]" />
                  <span>Get Thumbnail</span>
                </>
              )}
            </button>

            {/* Neo-Brutalist Loading State */}
            {loading && (
              <div className="bg-[#F8F9FA] border-2 border-black rounded-2xl p-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#D4FF4D] border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-black animate-spin stroke-[2.5]" />
                </div>
                <p className="text-base font-bold text-black">
                  Fetching maximum resolution thumbnail...
                </p>
                <p className="text-xs font-mono font-bold text-[#3B3D4D]">
                  Scanning YouTube cover metadata & HD variants
                </p>
              </div>
            )}

            {/* Result UI */}
            {result && !loading && (
              <div className="pt-4 border-t-2 border-black space-y-6">
                {/* Large Bordered Thumbnail Container */}
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-black flex items-center justify-center">
                  {!imageLoadFailed ? (
                    <img
                      src={result.thumbnail}
                      alt={result.title || "Extracted YouTube Thumbnail"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const imgEl = e.currentTarget;
                        const proxySrc = `${API_BASE}/proxy-thumbnail?url=${encodeURIComponent(result.thumbnail)}`;
                        if (!imgEl.dataset.triedProxy) {
                          imgEl.dataset.triedProxy = "true";
                          imgEl.src = proxySrc;
                        } else {
                          setImageLoadFailed(true);
                        }
                      }}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-white p-6 text-center gap-2">
                      <ImageIcon className="w-10 h-10 text-[#D4FF4D] stroke-[2.5]" />
                      <p className="text-sm font-bold">{result.title}</p>
                      <span className="text-xs font-mono text-white/75">
                        Preview unavailable · Use Download HD below
                      </span>
                    </div>
                  )}
                </div>

                {/* Title & Clean Unboxed Metadata */}
                <div className="space-y-1.5">
                  <h2 className="text-xl sm:text-2xl font-black text-black tracking-[-0.03em] leading-snug">
                    {result.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#3B3D4D]">
                    <span>YouTube HD Cover</span>
                    {result.video_id && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">ID: {result.video_id}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Side-by-Side Primary & Secondary Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={handleDownloadHd}
                    disabled={downloadingHd}
                    className="w-full py-4 px-5 bg-[#D4FF4D] text-black font-bold text-base border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                  >
                    {downloadingHd ? (
                      <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                    ) : (
                      <Download className="w-5 h-5 stroke-[2.5]" />
                    )}
                    <span>Download HD</span>
                  </button>

                  {isExternalEditUrl ? (
                    <a
                      href={resolvedEditUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-4 px-5 bg-white text-black font-bold text-base border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-5 h-5 stroke-[2.5]" />
                      <span>Edit Thumbnail</span>
                    </a>
                  ) : (
                    <RouterLink
                      to={resolvedEditUrl}
                      state={{
                        thumbnail: result.thumbnail,
                        title: result.title,
                        video_id: result.video_id,
                      }}
                      className="w-full py-4 px-5 bg-white text-black font-bold text-base border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-5 h-5 stroke-[2.5]" />
                      <span>Edit Thumbnail</span>
                    </RouterLink>
                  )}
                </div>

                {/* Reset Link */}
                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full py-3 px-4 bg-white text-black font-bold text-xs border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                  <span>Grab Another Thumbnail</span>
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
