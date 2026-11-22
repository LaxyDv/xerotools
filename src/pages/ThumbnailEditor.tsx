'use client';

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link as RouterLink, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  RotateCcw,
  Type,
  SlidersHorizontal,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL ||
  "https://api.xero-backnode1.de5.net";

interface LocationState {
  thumbnail?: string;
  title?: string;
  video_id?: string;
}

export function ThumbnailEditor() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState) || {};

  const vid = searchParams.get("vid") || state.video_id || "";
  const sourceThumb =
    state.thumbnail ||
    searchParams.get("thumb") ||
    (vid ? `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg` : "");

  const [headline, setHeadline] = useState<string>("");
  const [headlineColor, setHeadlineColor] = useState<string>("#D4FF4D");
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(105);
  const [saturate, setSaturate] = useState<number>(110);
  const [exporting, setExporting] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const [imageReady, setImageReady] = useState<boolean>(false);

  const drawToCanvas = useCallback(
    (img: HTMLImageElement) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = 1280;
      canvas.height = 720;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%)`;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";

      if (headline.trim()) {
        const grad = ctx.createLinearGradient(0, canvas.height * 0.55, 0, canvas.height);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, "rgba(0,0,0,0.82)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, canvas.height * 0.5, canvas.width, canvas.height * 0.5);

        ctx.font = "900 72px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.lineWidth = 14;
        ctx.strokeStyle = "#000000";
        ctx.strokeText(headline.trim(), canvas.width / 2, canvas.height - 52, canvas.width - 120);
        ctx.fillStyle = headlineColor;
        ctx.fillText(headline.trim(), canvas.width / 2, canvas.height - 52, canvas.width - 120);
      }
    },
    [brightness, contrast, saturate, headline, headlineColor]
  );

  useEffect(() => {
    if (!sourceThumb) return;
    let active = true;
    setImageReady(false);
    setLoadError(null);
    loadedImageRef.current = null;

    const encodedSource = encodeURIComponent(sourceThumb);
    const hqFallbackThumb =
      vid && sourceThumb.includes("maxresdefault.jpg")
        ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
        : null;

    const candidateUrls = [
      `${API_BASE}/proxy-thumbnail?url=${encodedSource}`,
      `/api/proxy-thumbnail?url=${encodedSource}`,
      ...(hqFallbackThumb
        ? [
            `${API_BASE}/proxy-thumbnail?url=${encodeURIComponent(hqFallbackThumb)}`,
            `/api/proxy-thumbnail?url=${encodeURIComponent(hqFallbackThumb)}`,
          ]
        : []),
    ];

    const loadWithIndex = (index: number) => {
      if (!active) return;
      if (index >= candidateUrls.length) {
        setLoadError("Unable to load thumbnail into the canvas. Please try again.");
        return;
      }

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!active) return;
        loadedImageRef.current = img;
        setImageReady(true);
        setLoadError(null);
        drawToCanvas(img);
      };
      img.onerror = () => {
        if (!active) return;
        loadWithIndex(index + 1);
      };
      img.src = candidateUrls[index];
    };

    loadWithIndex(0);

    return () => {
      active = false;
    };
  }, [sourceThumb, vid]);

  useEffect(() => {
    const img = loadedImageRef.current;
    if (!img || !imageReady) return;
    drawToCanvas(img);
  }, [imageReady, drawToCanvas]);

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas || !imageReady) return;
    setExporting(true);
    setLoadError(null);
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = dataUrl;
      a.download = `${vid || "thumbnail"}-edited.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      setLoadError("Unable to export image. Please reload the thumbnail via the proxy.");
    } finally {
      setExporting(false);
    }
  };

  const handleResetFilters = () => {
    setHeadline("");
    setHeadlineColor("#D4FF4D");
    setBrightness(100);
    setContrast(105);
    setSaturate(110);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-black">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
          <RouterLink
            to="/tools/thumbnail"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white text-black font-bold text-sm rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all cursor-pointer z-10"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Back to Grabber</span>
          </RouterLink>

          <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
            <Badge>POWERED BY XQD</Badge>
          </div>
        </div>

        <div className="text-center max-w-3xl mx-auto mb-10">
          <h1 className="text-4xl sm:text-5xl font-black text-black tracking-[-0.04em] mb-3">
            Thumbnail{" "}
            <span className="inline-block ml-1 bg-[#D4FF4D] text-black px-3.5 py-0.5 rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              Studio Editor
            </span>
          </h1>
          <p className="text-base text-[#3B3D4D] font-bold">
            {state.title || "Adjust color grading and add bold overlay typography."}
          </p>
        </div>

        <div className="bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 sm:p-10">
          {!sourceThumb ? (
            <div className="text-center py-12 space-y-4">
              <p className="text-lg font-bold text-black">No thumbnail selected yet.</p>
              <RouterLink
                to="/tools/thumbnail"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all"
              >
                Extract a YouTube Thumbnail
              </RouterLink>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-black flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    className={`w-full h-full object-contain block ${
                      imageReady ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  {!imageReady && !loadError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                      <Loader2 className="w-8 h-8 text-[#D4FF4D] animate-spin stroke-[2.5]" />
                      <span className="text-sm font-bold">
                        Loading HD thumbnail into canvas...
                      </span>
                    </div>
                  )}
                  {loadError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white p-6 text-center bg-black">
                      <AlertTriangle className="w-8 h-8 text-[#D4FF4D] stroke-[2.5]" />
                      <span className="text-sm font-bold max-w-sm">{loadError}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="space-y-2">
                  <label className="text-xs font-mono font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Overlay Text</span>
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Add bold thumbnail headline..."
                    className="bg-white border-2 border-black rounded-2xl p-4 w-full text-black font-bold text-sm focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-mono font-bold uppercase tracking-wider text-black">
                    Text Color
                  </label>
                  <div className="flex gap-2">
                    {["#D4FF4D", "#FFFFFF", "#FF7A3D", "#FFB8E0"].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setHeadlineColor(color)}
                        aria-label={`Select text color ${color}`}
                        style={{ backgroundColor: color }}
                        className={`w-10 h-10 rounded-xl border-2 border-black cursor-pointer transition-transform ${
                          headlineColor === color
                            ? "scale-110 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]"
                            : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t-2 border-black">
                  <div className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-black">
                    <SlidersHorizontal className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Color Adjustments</span>
                  </div>

                  <label className="block space-y-1 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Brightness</span>
                      <span className="font-mono tabular-nums">{brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={brightness}
                      onChange={(e) => setBrightness(Number(e.target.value))}
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Contrast</span>
                      <span className="font-mono tabular-nums">{contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={160}
                      value={contrast}
                      onChange={(e) => setContrast(Number(e.target.value))}
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Saturation</span>
                      <span className="font-mono tabular-nums">{saturate}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={180}
                      value={saturate}
                      onChange={(e) => setSaturate(Number(e.target.value))}
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={!imageReady || exporting}
                    className="py-3.5 px-5 bg-[#D4FF4D] text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Export PNG</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="py-3.5 px-5 bg-white text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
