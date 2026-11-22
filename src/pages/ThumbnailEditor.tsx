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
  Sparkles,
  UserRound,
  Smile,
  Upload,
  Plus,
  Pencil,
  Trash2,
  MousePointerClick,
  SquareDashedMousePointer,
  Check,
  X,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

const API_BASE =
  (typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_API_URL : undefined) ||
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL ||
  "https://api.xero-backnode1.de5.net";

interface LocationState {
  thumbnail?: string;
  title?: string;
  video_id?: string;
}

export type BoxTuple = [number, number, number, number];

export interface DetectedStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  capHeight: number;
  weight: string | number;
}

export interface OverlayBox {
  id: string;
  box: BoxTuple;
}

export interface TextLayer {
  id: string;
  text: string;
  /** Center X in natural canvas coordinates */
  x: number;
  /** Center Y in natural canvas coordinates */
  y: number;
  /** Target box width if auto-fitted from an erased box, or undefined for freehand */
  boxWidth?: number;
  fontSize: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  weight: string | number;
  autoFit: boolean;
}

type FontOption = "Anton" | "Impact" | "Archivo Black" | "Bebas Neue";
const FONT_SWATCHES: FontOption[] = ["Anton", "Impact", "Archivo Black", "Bebas Neue"];

const DEFAULT_STYLE: DetectedStyle = {
  fill: "#FFFFFF",
  stroke: "#000000",
  strokeWidth: 8,
  capHeight: 72,
  weight: 700,
};

function buildCanvasFont(weight: string | number, size: number, font: FontOption): string {
  const safeSize = Math.max(10, Math.round(size));
  if (font === "Anton") {
    return `${weight} ${safeSize}px Anton, Impact, "Arial Black", sans-serif`;
  }
  return `${weight} ${safeSize}px "${font}", Anton, Impact, "Arial Black", sans-serif`;
}

function fitFontSizeToBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  boxWidth: number,
  boxHeight: number,
  weight: string | number,
  font: FontOption
): number {
  const trimmed = text.trim() || " ";
  const targetWidth = Math.max(20, boxWidth * 0.94);
  let low = 12;
  let high = Math.max(24, Math.min(400, Math.round(boxHeight * 0.94)));
  let best = low;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    ctx.font = buildCanvasFont(weight, mid, font);
    const measuredWidth = ctx.measureText(trimmed).width;
    if (measuredWidth <= targetWidth) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

async function extractErrorDetail(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    try {
      const parsed = JSON.parse(raw);
      return String(parsed?.detail || parsed?.error || parsed?.message || raw);
    } catch {
      return raw || `Request failed (HTTP ${res.status})`;
    }
  } catch {
    return `Request failed (HTTP ${res.status})`;
  }
}

async function postBackend(endpoint: string, formData: FormData): Promise<Response> {
  try {
    const directRes = await fetch(`${API_BASE}/${endpoint}`, {
      method: "POST",
      body: formData,
    });
    if (directRes.ok || directRes.status === 400 || directRes.status === 422) {
      return directRes;
    }
  } catch {
    // Fallback to local Express proxy
  }

  return fetch(`/api/${endpoint}`, {
    method: "POST",
    body: formData,
  });
}

export interface ThumbnailEditorProps {
  videoId?: string;
}

export function ThumbnailEditor({ videoId }: ThumbnailEditorProps = {}) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState) || {};

  const vid = videoId || searchParams.get("vid") || state.video_id || "";
  const sourceThumb =
    state.thumbnail ||
    searchParams.get("thumb") ||
    (vid ? `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg` : "");

  const proxiedThumbUrl = sourceThumb
    ? `${API_BASE}/proxy-thumbnail?url=${encodeURIComponent(sourceThumb)}`
    : "";

  // Base Canvas & Mask Canvas refs
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const [imageReady, setImageReady] = useState<boolean>(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });

  // Adjustments & Fonts
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(105);
  const [saturate, setSaturate] = useState<number>(110);
  const [activeFont, setActiveFont] = useState<FontOption>("Anton");
  const [exporting, setExporting] = useState<boolean>(false);

  // Toast Error (Red Neo-Brutalist Toast for 400s & API errors)
  const [toastError, setToastError] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastError(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastError(null), 6000);
  }, []);

  // Interaction mode: Click to Segment OR Drag Manual Select Area
  const [interactionMode, setInteractionMode] = useState<"segment" | "select-area">("segment");

  // Person / Face Segmentation & Swap State
  const [selectedPoint, setSelectedPoint] = useState<{ x: number; y: number } | null>(null);
  const [segmenting, setSegmenting] = useState<boolean>(false);
  const [hasMask, setHasMask] = useState<boolean>(false);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [swapping, setSwapping] = useState<boolean>(false);
  const [swapResultUrl, setSwapResultUrl] = useState<string | null>(null);

  // Smart Text Detection / Erase / Edit State
  const [detectingText, setDetectingText] = useState<boolean>(false);
  const [detectedStyle, setDetectedStyle] = useState<DetectedStyle>(DEFAULT_STYLE);
  const [overlayBoxes, setOverlayBoxes] = useState<OverlayBox[]>([]);
  const [activeBoxId, setActiveBoxId] = useState<string | null>(null);
  const [erasedBoxes, setErasedBoxes] = useState<BoxTuple[]>([]);
  const [erasingBoxId, setErasingBoxId] = useState<string | null>(null);
  const [zeroBoxesDetected, setZeroBoxesDetected] = useState<boolean>(false);

  // Inline Edit Input State (over an erased box)
  const [inlineEditBox, setInlineEditBox] = useState<{
    id: string;
    box: BoxTuple;
    value: string;
  } | null>(null);

  // Draggable & Resizable Text Layers
  const [textLayers, setTextLayers] = useState<TextLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);

  // Manual Area Drag Box State
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Drag/Resize active layer ref
  const layerInteractionRef = useRef<{
    type: "move" | "resize";
    layerId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origFontSize: number;
    origBoxWidth?: number;
  } | null>(null);

  const registerObjectUrl = (url: string) => {
    objectUrlsRef.current.push(url);
    return url;
  };

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load base image via /proxy-thumbnail with crossOrigin="anonymous"
  const loadImageOntoBase = useCallback(
    (src: string, fallbackSrc?: string) => {
      let active = true;
      setImageReady(false);
      setImageError(null);

      const img = new Image();
      img.crossOrigin = "anonymous";

      img.onload = () => {
        if (!active) return;
        loadedImageRef.current = img;
        setCanvasDims({
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 720,
        });
        setImageError(null);
        setImageReady(true);
      };

      img.onerror = () => {
        if (!active) return;
        if (fallbackSrc) {
          const fallbackImg = new Image();
          fallbackImg.crossOrigin = "anonymous";
          fallbackImg.onload = () => {
            if (!active) return;
            loadedImageRef.current = fallbackImg;
            setCanvasDims({
              width: fallbackImg.naturalWidth || 1280,
              height: fallbackImg.naturalHeight || 720,
            });
            setImageError(null);
            setImageReady(true);
          };
          fallbackImg.onerror = () => {
            if (!active) return;
            setImageError("Unable to load thumbnail via proxy. Please verify the video URL.");
          };
          fallbackImg.src = fallbackSrc;
        } else {
          setImageError("Unable to load thumbnail image.");
        }
      };

      img.src = src;
      return () => {
        active = false;
      };
    },
    []
  );

  // Initial load: Base image + Feature A (/detect-text)
  useEffect(() => {
    if (!sourceThumb || !proxiedThumbUrl) return;

    const encodedUrl = encodeURIComponent(sourceThumb);
    const cleanupLoad = loadImageOntoBase(
      proxiedThumbUrl,
      `/api/proxy-thumbnail?url=${encodedUrl}`
    );

    let active = true;
    const runDetectText = async () => {
      setDetectingText(true);
      setZeroBoxesDetected(false);
      try {
        const formData = new FormData();
        formData.append("url", sourceThumb);
        const res = await postBackend("detect-text", formData);
        if (!active) return;

        if (!res.ok) {
          const errMsg = await extractErrorDetail(res);
          if (res.status === 400) showToast(errMsg);
          setOverlayBoxes([]);
          setZeroBoxesDetected(true);
          return;
        }

        const data = await res.json();
        const rawBoxes: BoxTuple[] = Array.isArray(data?.boxes) ? data.boxes : [];
        if (data?.style && typeof data.style === "object") {
          setDetectedStyle({
            fill: data.style.fill || DEFAULT_STYLE.fill,
            stroke: data.style.stroke || DEFAULT_STYLE.stroke,
            strokeWidth:
              typeof data.style.strokeWidth === "number"
                ? data.style.strokeWidth
                : DEFAULT_STYLE.strokeWidth,
            capHeight:
              typeof data.style.capHeight === "number"
                ? data.style.capHeight
                : DEFAULT_STYLE.capHeight,
            weight: data.style.weight || DEFAULT_STYLE.weight,
          });
        }

        const mapped = rawBoxes
          .filter((b) => Array.isArray(b) && b.length === 4)
          .map((box, idx) => ({
            id: `box-${Date.now()}-${idx}`,
            box: [Number(box[0]), Number(box[1]), Number(box[2]), Number(box[3])] as BoxTuple,
          }));

        setOverlayBoxes(mapped);
        setZeroBoxesDetected(mapped.length === 0);
      } catch {
        if (active) {
          setOverlayBoxes([]);
          setZeroBoxesDetected(true);
        }
      } finally {
        if (active) setDetectingText(false);
      }
    };

    runDetectText();
    return () => {
      active = false;
      cleanupLoad();
    };
  }, [sourceThumb, proxiedThumbUrl, loadImageOntoBase, showToast]);

  // Draw Base Canvas (Image + Filters + All Text Layers)
  const renderCanvas = useCallback(
    (targetCanvas?: HTMLCanvasElement | null) => {
      const canvas = targetCanvas || baseCanvasRef.current;
      const img = loadedImageRef.current;
      if (!canvas || !img || !imageReady) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const natW = img.naturalWidth || canvasDims.width || 1280;
      const natH = img.naturalHeight || canvasDims.height || 720;
      if (canvas.width !== natW) canvas.width = natW;
      if (canvas.height !== natH) canvas.height = natH;

      ctx.clearRect(0, 0, natW, natH);
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%)`;
      ctx.drawImage(img, 0, 0, natW, natH);
      ctx.filter = "none";

      // Draw all text layers directly onto the canvas
      for (const layer of textLayers) {
        if (!layer.text.trim()) continue;
        let size = layer.fontSize;
        if (layer.autoFit && layer.boxWidth) {
          size = fitFontSizeToBox(
            ctx,
            layer.text,
            layer.boxWidth,
            layer.fontSize * 1.15,
            layer.weight,
            activeFont
          );
        }

        ctx.save();
        ctx.font = buildCanvasFont(layer.weight, size, activeFont);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;

        if (layer.strokeWidth > 0) {
          ctx.strokeStyle = layer.stroke;
          ctx.lineWidth = layer.strokeWidth;
          ctx.strokeText(layer.text, layer.x, layer.y);
        }
        ctx.fillStyle = layer.fill;
        ctx.fillText(layer.text, layer.x, layer.y);
        ctx.restore();
      }
    },
    [imageReady, canvasDims, brightness, contrast, saturate, textLayers, activeFont]
  );

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Ensure Google Font load triggers clean canvas repaint
  useEffect(() => {
    let active = true;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts
        .load(`700 48px "${activeFont}"`)
        .then(() => {
          if (active) renderCanvas();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [activeFont, renderCanvas]);

  // Helper: Convert client pointer event to natural canvas coordinates
  const getScaledCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.round(((clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((clientY - rect.top) / rect.height) * canvas.height);
    return {
      x: Math.max(0, Math.min(canvas.width, x)),
      y: Math.max(0, Math.min(canvas.height, y)),
    };
  };

  // Clear lime mask overlay
  const clearMaskOverlay = useCallback(() => {
    const maskCanvas = maskCanvasRef.current;
    if (maskCanvas) {
      const ctx = maskCanvas.getContext("2d");
      ctx?.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    }
    setHasMask(false);
    setSelectedPoint(null);
  }, []);

  // Draw translucent LIME-GREEN highlight onto maskCanvasRef from returned mask PNG
  const drawMaskHighlight = useCallback((maskBlobUrl: string) => {
    const maskCanvas = maskCanvasRef.current;
    const baseCanvas = baseCanvasRef.current;
    if (!maskCanvas || !baseCanvas) return;

    const maskImg = new Image();
    maskImg.crossOrigin = "anonymous";
    maskImg.onload = () => {
      maskCanvas.width = baseCanvas.width;
      maskCanvas.height = baseCanvas.height;
      const ctx = maskCanvas.getContext("2d");
      if (!ctx) return;

      // Render into offscreen canvas to convert white mask (whether black/white or alpha PNG) into translucent lime-green
      const offscreen = document.createElement("canvas");
      offscreen.width = baseCanvas.width;
      offscreen.height = baseCanvas.height;
      const offCtx = offscreen.getContext("2d");
      if (!offCtx) return;

      offCtx.clearRect(0, 0, offscreen.width, offscreen.height);
      offCtx.drawImage(maskImg, 0, 0, offscreen.width, offscreen.height);

      const imageData = offCtx.getImageData(0, 0, offscreen.width, offscreen.height);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
        const alphaFactor = data[i + 3] / 255;
        const maskStrength = (lum / 255) * alphaFactor;
        if (maskStrength > 0.15) {
          data[i] = 212;     // #D4FF4D R
          data[i + 1] = 255; // #D4FF4D G
          data[i + 2] = 77;  // #D4FF4D B
          data[i + 3] = Math.round(maskStrength * 145);
        } else {
          data[i + 3] = 0;
        }
      }
      offCtx.putImageData(imageData, 0, 0);

      ctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      ctx.save();
      ctx.drawImage(offscreen, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "rgba(212, 255, 77, 0.58)";
      ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
      ctx.restore();
      // Re-draw crisp tinted mask over it so alpha gradients stay smooth
      ctx.drawImage(offscreen, 0, 0);
      setHasMask(true);
    };
    maskImg.src = maskBlobUrl;
  }, []);

  // Call /segment on click
  const handleCanvasClickSegment = async (pt: { x: number; y: number }) => {
    if (!sourceThumb || segmenting) return;
    setSelectedPoint(pt);
    setSegmenting(true);

    try {
      const formData = new FormData();
      formData.append("url", sourceThumb);
      formData.append("x", String(pt.x));
      formData.append("y", String(pt.y));

      const res = await postBackend("segment", formData);
      if (!res.ok) {
        const errMsg = await extractErrorDetail(res);
        showToast(errMsg);
        clearMaskOverlay();
        return;
      }

      const blob = await res.blob();
      const maskUrl = registerObjectUrl(URL.createObjectURL(blob));
      drawMaskHighlight(maskUrl);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to segment selection.");
    } finally {
      setSegmenting(false);
    }
  };

  // Mouse handlers on canvas stage for Segment Click OR Manual Select Area drag
  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (inlineEditBox || !imageReady) return;
    // Ignore clicks originating inside overlay buttons/text layers
    if ((e.target as HTMLElement).closest("[data-overlay-interactive='true']")) return;

    setSelectedLayerId(null);
    setEditingLayerId(null);
    setActiveBoxId(null);

    const pt = getScaledCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (interactionMode === "select-area") {
      setDragStart(pt);
      setDragCurrent(pt);
    } else {
      handleCanvasClickSegment(pt);
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (layerInteractionRef.current && baseCanvasRef.current) {
      const info = layerInteractionRef.current;
      const rect = baseCanvasRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scaleX = baseCanvasRef.current.width / rect.width;
      const scaleY = baseCanvasRef.current.height / rect.height;
      const dx = (e.clientX - info.startClientX) * scaleX;
      const dy = (e.clientY - info.startClientY) * scaleY;

      setTextLayers((prev) =>
        prev.map((layer) => {
          if (layer.id !== info.layerId) return layer;
          if (info.type === "move") {
            return {
              ...layer,
              x: Math.round(info.origX + dx),
              y: Math.round(info.origY + dy),
            };
          } else {
            const newSize = Math.max(16, Math.min(280, Math.round(info.origFontSize + dy * 0.7)));
            const ratio = newSize / Math.max(12, info.origFontSize);
            return {
              ...layer,
              fontSize: newSize,
              autoFit: false,
              boxWidth: info.origBoxWidth ? Math.round(info.origBoxWidth * ratio) : undefined,
            };
          }
        })
      );
      return;
    }

    if (interactionMode === "select-area" && dragStart) {
      const pt = getScaledCoords(e.clientX, e.clientY);
      if (pt) setDragCurrent(pt);
    }
  };

  const handleStageMouseUp = () => {
    if (layerInteractionRef.current) {
      layerInteractionRef.current = null;
      return;
    }

    if (interactionMode === "select-area" && dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);

      setDragStart(null);
      setDragCurrent(null);

      if (w >= 16 && h >= 12) {
        setOverlayBoxes((prev) => [
          ...prev,
          { id: `manual-${Date.now()}`, box: [x, y, w, h] },
        ]);
        setInteractionMode("segment");
      }
    }
  };

  // Call /swap ("person" or "face")
  const handleSwap = async (mode: "person" | "face") => {
    if (!sourceThumb) return;
    if (!selectedPoint) {
      showToast("Click on a person or face inside the thumbnail first.");
      return;
    }
    if (!replacementFile) {
      showToast("Please upload your replacement photo first.");
      return;
    }

    setSwapping(true);
    try {
      const formData = new FormData();
      formData.append("url", sourceThumb);
      formData.append("x", String(selectedPoint.x));
      formData.append("y", String(selectedPoint.y));
      formData.append("mode", mode);
      formData.append("replacement", replacementFile);

      const res = await postBackend("swap", formData);
      if (!res.ok) {
        const errMsg = await extractErrorDetail(res);
        showToast(errMsg);
        return;
      }

      const blob = await res.blob();
      const resultUrl = registerObjectUrl(URL.createObjectURL(blob));
      setSwapResultUrl(resultUrl);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to swap subject.");
    } finally {
      setSwapping(false);
    }
  };

  const handleDownloadSwapResult = async () => {
    if (!swapResultUrl) return;
    try {
      const res = await fetch(swapResultUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = url;
      a.download = `${vid || "thumbnail"}-swapped.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      showToast("Unable to download swapped image.");
    }
  };

  const handleStartOverSwap = () => {
    setSwapResultUrl(null);
    clearMaskOverlay();
  };

  // Erase call shared by Delete and Edit
  const callEraseText = async (box: BoxTuple): Promise<boolean> => {
    if (!sourceThumb) return false;
    const nextBoxes = [...erasedBoxes, box];

    const formData = new FormData();
    formData.append("url", sourceThumb);
    formData.append("boxes", JSON.stringify(nextBoxes));

    const res = await postBackend("erase-text", formData);
    if (!res.ok) {
      const errMsg = await extractErrorDetail(res);
      showToast(errMsg);
      return false;
    }

    const blob = await res.blob();
    const cleanedUrl = registerObjectUrl(URL.createObjectURL(blob));
    setErasedBoxes(nextBoxes);
    loadImageOntoBase(cleanedUrl);
    return true;
  };

  // Delete overlay box
  const handleDeleteBox = async (item: OverlayBox) => {
    setErasingBoxId(item.id);
    try {
      const ok = await callEraseText(item.box);
      if (ok) {
        setOverlayBoxes((prev) => prev.filter((b) => b.id !== item.id));
        setActiveBoxId((prev) => (prev === item.id ? null : prev));
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to erase text.");
    } finally {
      setErasingBoxId(null);
    }
  };

  // Edit overlay box (erase first -> show inline input)
  const handleStartEditBox = async (item: OverlayBox) => {
    setErasingBoxId(item.id);
    try {
      const ok = await callEraseText(item.box);
      if (ok) {
        setOverlayBoxes((prev) => prev.filter((b) => b.id !== item.id));
        setActiveBoxId((prev) => (prev === item.id ? null : prev));
        setInlineEditBox({
          id: item.id,
          box: item.box,
          value: "",
        });
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to prepare text edit.");
    } finally {
      setErasingBoxId(null);
    }
  };

  const handleConfirmInlineEdit = () => {
    if (!inlineEditBox) return;
    const text = inlineEditBox.value.trim();
    const [bx, by, bw, bh] = inlineEditBox.box;
    setInlineEditBox(null);

    if (!text) return;

    // Auto-fit font size via binary search against canvas context
    const canvas = baseCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    const fittedSize = ctx
      ? fitFontSizeToBox(ctx, text, bw, bh, detectedStyle.weight, activeFont)
      : Math.max(24, Math.round(bh * 0.72));

    const newLayer: TextLayer = {
      id: `layer-${Date.now()}`,
      text,
      x: Math.round(bx + bw / 2),
      y: Math.round(by + bh / 2),
      boxWidth: bw,
      fontSize: fittedSize,
      fill: detectedStyle.fill,
      stroke: detectedStyle.stroke,
      strokeWidth: detectedStyle.strokeWidth,
      weight: detectedStyle.weight,
      autoFit: true,
    };

    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  // Feature D: Add draggable text layer inheriting detected style
  const handleAddTextLayer = () => {
    const newLayer: TextLayer = {
      id: `layer-${Date.now()}`,
      text: "NEW HEADLINE",
      x: Math.round(canvasDims.width / 2),
      y: Math.round(canvasDims.height / 2),
      fontSize: Math.max(36, Math.round(detectedStyle.capHeight || 72)),
      fill: detectedStyle.fill,
      stroke: detectedStyle.stroke,
      strokeWidth: detectedStyle.strokeWidth,
      weight: detectedStyle.weight,
      autoFit: false,
    };
    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  // Feature F: Export PNG (flatten base image + filters + text overlays -> blob download)
  const handleExport = () => {
    if (!loadedImageRef.current || !imageReady) return;
    setExporting(true);
    try {
      const exportCanvas = document.createElement("canvas");
      renderCanvas(exportCanvas);
      exportCanvas.toBlob((blob) => {
        if (!blob) {
          showToast("Failed to export PNG.");
          setExporting(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.download = `${vid || "thumbnail"}-edited.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        setExporting(false);
      }, "image/png");
    } catch {
      setExporting(false);
      showToast("Failed to export PNG.");
    }
  };

  const handleResetAll = () => {
    setBrightness(100);
    setContrast(105);
    setSaturate(110);
    setActiveFont("Anton");
    setTextLayers([]);
    setInlineEditBox(null);
    setSelectedLayerId(null);
    setEditingLayerId(null);
    setActiveBoxId(null);
    setErasedBoxes([]);
    setSwapResultUrl(null);
    clearMaskOverlay();
    if (proxiedThumbUrl && sourceThumb) {
      loadImageOntoBase(
        proxiedThumbUrl,
        `/api/proxy-thumbnail?url=${encodeURIComponent(sourceThumb)}`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-black">
      {/* Red Neo-Brutalist Error Toast */}
      {toastError && (
        <div
          role="alert"
          className="fixed top-6 right-6 z-50 max-w-md bg-red-600 text-white border-2 border-black rounded-2xl shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-white stroke-[2.5] shrink-0 mt-0.5" />
          <p className="text-sm font-bold leading-snug flex-1">{toastError}</p>
          <button
            type="button"
            onClick={() => setToastError(null)}
            aria-label="Close error notification"
            className="p-1 bg-black text-white rounded-lg cursor-pointer hover:opacity-80"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      )}

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Top Bar */}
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

        {/* Heading */}
        <div className="text-center max-w-3xl mx-auto mb-8">
          <h1 className="text-4xl sm:text-5xl font-black text-black tracking-[-0.04em] mb-3">
            Thumbnail{" "}
            <span className="inline-block ml-1 bg-[#D4FF4D] text-black px-3.5 py-0.5 rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              Studio Editor
            </span>
          </h1>
          <p className="text-base text-[#3B3D4D] font-bold">
            {state.title ||
              "Click any person or face to swap, edit or erase detected text, and style typography."}
          </p>
        </div>

        <div className="bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6">
          {!sourceThumb ? (
            <div className="text-center py-12 space-y-4">
              <p className="text-lg font-bold text-black">No thumbnail selected yet.</p>
              <RouterLink
                to="/tools/thumbnail"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px]"
              >
                Extract a YouTube Thumbnail
              </RouterLink>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Interactive Layered Canvas */}
              <div className="lg:col-span-7 space-y-4">
                {/* Canvas Action Mode Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInteractionMode("segment")}
                      className={`px-3.5 py-2 text-xs font-bold rounded-2xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                        interactionMode === "segment"
                          ? "bg-[#D4FF4D] text-black"
                          : "bg-white text-black hover:translate-x-0.5 hover:translate-y-0.5"
                      }`}
                    >
                      <MousePointerClick className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Click Person / Face</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInteractionMode("select-area")}
                      className={`px-3.5 py-2 text-xs font-bold rounded-2xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                        interactionMode === "select-area"
                          ? "bg-[#D4FF4D] text-black"
                          : "bg-white text-black hover:translate-x-0.5 hover:translate-y-0.5"
                      }`}
                    >
                      <SquareDashedMousePointer className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Select Area</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddTextLayer}
                      className="px-3.5 py-2 text-xs font-bold rounded-2xl border-2 border-black bg-[#D4FF4D] text-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all active:translate-x-[3px] active:translate-y-[3px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Add Text</span>
                    </button>
                  </div>

                  {hasMask && (
                    <button
                      type="button"
                      onClick={clearMaskOverlay}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border-2 border-black bg-white text-black hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>

                {/* Notice when 0 text boxes detected */}
                {zeroBoxesDetected && !detectingText && overlayBoxes.length === 0 && (
                  <div className="bg-[#F8F9FA] border-2 border-black rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span>No embedded text detected automatically. Use Select Area to highlight text manually.</span>
                    <button
                      type="button"
                      onClick={() => setInteractionMode("select-area")}
                      className="px-3 py-1 bg-[#D4FF4D] text-black border-2 border-black rounded-xl cursor-pointer"
                    >
                      Use Select Area
                    </button>
                  </div>
                )}

                {/* Canvas Container */}
                <div
                  ref={canvasStageRef}
                  onMouseDown={handleStageMouseDown}
                  onMouseMove={handleStageMouseMove}
                  onMouseUp={handleStageMouseUp}
                  onMouseLeave={handleStageMouseUp}
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-black select-none ${
                    interactionMode === "select-area" ? "cursor-crosshair" : "cursor-pointer"
                  }`}
                >
                  {/* Layer 1: Base Image + Filters + Rendered Text */}
                  <canvas
                    ref={baseCanvasRef}
                    className={`w-full h-full object-contain block ${
                      imageReady ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  {/* Layer 2: Translucent Lime-Green Mask Highlight */}
                  <canvas
                    ref={maskCanvasRef}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />

                  {/* Layer 3: Detected / Manual Dashed Lime Text Box Overlays */}
                  {imageReady &&
                    overlayBoxes.map((item) => {
                      const [bx, by, bw, bh] = item.box;
                      const leftPct = (bx / canvasDims.width) * 100;
                      const topPct = (by / canvasDims.height) * 100;
                      const widthPct = (bw / canvasDims.width) * 100;
                      const heightPct = (bh / canvasDims.height) * 100;
                      const isErasingThis = erasingBoxId === item.id;
                      const isActiveBox = activeBoxId === item.id;

                      return (
                        <div
                          key={item.id}
                          data-overlay-interactive="true"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveBoxId((prev) => (prev === item.id ? null : item.id));
                          }}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                          }}
                          className={`group absolute border-2 border-dashed border-[#D4FF4D] transition-colors z-10 cursor-pointer ${
                            isActiveBox || isErasingThis
                              ? "bg-[#D4FF4D]/25 ring-2 ring-black"
                              : "bg-[#D4FF4D]/10 hover:bg-[#D4FF4D]/20"
                          }`}
                        >
                          {isErasingThis && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-[1px]">
                              <Loader2 className="w-5 h-5 text-[#D4FF4D] animate-spin stroke-[2.5]" />
                            </div>
                          )}

                          <div
                            className={`transition-opacity absolute -top-11 left-0 flex items-center gap-1.5 bg-white text-black px-2 py-1 rounded-xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] whitespace-nowrap z-20 ${
                              isActiveBox || isErasingThis
                                ? "opacity-100 pointer-events-auto"
                                : "opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto"
                            }`}
                          >
                            {isErasingThis ? (
                              <span className="text-[11px] font-bold inline-flex items-center gap-1 px-1.5 py-0.5">
                                <Loader2 className="w-3.5 h-3.5 animate-spin stroke-[2.5]" />
                                <span>Erasing...</span>
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEditBox(item);
                                  }}
                                  className="text-xs font-bold bg-[#D4FF4D] text-black border-2 border-black rounded-lg px-2 py-0.5 inline-flex items-center gap-1 cursor-pointer hover:translate-x-[1px] hover:translate-y-[1px] transition-transform"
                                >
                                  <Pencil className="w-3 h-3 stroke-[2.5]" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteBox(item);
                                  }}
                                  className="text-xs font-bold bg-red-600 text-white border-2 border-black rounded-lg px-2 py-0.5 inline-flex items-center gap-1 cursor-pointer hover:translate-x-[1px] hover:translate-y-[1px] transition-transform"
                                >
                                  <Trash2 className="w-3 h-3 stroke-[2.5]" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {/* Inline Input Positioned Directly Over Erased Box */}
                  {inlineEditBox && (
                    <div
                      data-overlay-interactive="true"
                      onMouseDown={(e) => e.stopPropagation()}
                      style={{
                        left: `${(inlineEditBox.box[0] / canvasDims.width) * 100}%`,
                        top: `${(inlineEditBox.box[1] / canvasDims.height) * 100}%`,
                        width: `${Math.max(26, (inlineEditBox.box[2] / canvasDims.width) * 100)}%`,
                        minHeight: `${Math.max(11, (inlineEditBox.box[3] / canvasDims.height) * 100)}%`,
                      }}
                      className="absolute z-30 flex items-center gap-1.5 p-1.5 bg-white border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={inlineEditBox.value}
                        onChange={(e) =>
                          setInlineEditBox((prev) =>
                            prev ? { ...prev, value: e.target.value } : null
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleConfirmInlineEdit();
                          } else if (e.key === "Escape") {
                            setInlineEditBox(null);
                          }
                        }}
                        placeholder="Type new text..."
                        className="bg-white border-2 border-black rounded-xl px-3 py-1.5 w-full text-xs sm:text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmInlineEdit}
                        className="px-3 py-1.5 bg-[#D4FF4D] text-black font-bold text-xs border-2 border-black rounded-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none transition-all cursor-pointer shrink-0 inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Apply</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineEditBox(null)}
                        aria-label="Cancel inline edit"
                        className="p-1.5 bg-white text-black border-2 border-black rounded-xl cursor-pointer shrink-0 hover:bg-[#F8F9FA]"
                      >
                        <X className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  )}

                  {/* Draggable & Resizable Text Layer Handles (Feature D) */}
                  {imageReady &&
                    textLayers.map((layer) => {
                      const leftPct = (layer.x / canvasDims.width) * 100;
                      const topPct = (layer.y / canvasDims.height) * 100;
                      const estW = layer.boxWidth || Math.max(180, layer.text.length * layer.fontSize * 0.55);
                      const estH = layer.fontSize * 1.25;
                      const widthPct = Math.min(95, (estW / canvasDims.width) * 100);
                      const heightPct = Math.min(80, (estH / canvasDims.height) * 100);
                      const isSelected = selectedLayerId === layer.id;
                      const isEditingThis = editingLayerId === layer.id;

                      return (
                        <div
                          key={layer.id}
                          data-overlay-interactive="true"
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                            transform: "translate(-50%, -50%)",
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setSelectedLayerId(layer.id);
                            if (isEditingThis) return;
                            layerInteractionRef.current = {
                              type: "move",
                              layerId: layer.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: layer.x,
                              origY: layer.y,
                              origFontSize: layer.fontSize,
                              origBoxWidth: layer.boxWidth,
                            };
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingLayerId(layer.id);
                          }}
                          className={`absolute z-20 cursor-move rounded-lg transition-colors ${
                            isSelected
                              ? "border-2 border-[#D4FF4D] bg-white/5"
                              : "border border-transparent hover:border-[#D4FF4D]/70"
                          }`}
                        >
                          {isSelected && !isEditingThis && (
                            <button
                              type="button"
                              aria-label="Remove text layer"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setTextLayers((prev) => prev.filter((l) => l.id !== layer.id));
                                setSelectedLayerId(null);
                              }}
                              className="absolute -top-3 -right-3 w-6 h-6 rounded-full bg-red-600 text-white border-2 border-black flex items-center justify-center cursor-pointer z-30"
                            >
                              <X className="w-3 h-3 stroke-[3]" />
                            </button>
                          )}

                          {isEditingThis && (
                            <input
                              type="text"
                              autoFocus
                              value={layer.text}
                              onMouseDown={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const val = e.target.value;
                                setTextLayers((prev) =>
                                  prev.map((l) => (l.id === layer.id ? { ...l, text: val } : l))
                                );
                              }}
                              onBlur={() => setEditingLayerId(null)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "Escape") {
                                  setEditingLayerId(null);
                                }
                              }}
                              className="w-full h-full px-2 bg-white text-black font-bold text-xs sm:text-sm border-2 border-black rounded-lg text-center focus:outline-none"
                            />
                          )}

                          {isSelected && !isEditingThis && (
                            <div
                              title="Drag to resize text"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                layerInteractionRef.current = {
                                  type: "resize",
                                  layerId: layer.id,
                                  startClientX: e.clientX,
                                  startClientY: e.clientY,
                                  origX: layer.x,
                                  origY: layer.y,
                                  origFontSize: layer.fontSize,
                                  origBoxWidth: layer.boxWidth,
                                };
                              }}
                              className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#D4FF4D] border-2 border-black rounded-sm cursor-nwse-resize z-30"
                            />
                          )}
                        </div>
                      );
                    })}

                  {/* Manual Select Area Drag Preview Box */}
                  {interactionMode === "select-area" && dragStart && dragCurrent && (
                    <div
                      style={{
                        left: `${(Math.min(dragStart.x, dragCurrent.x) / canvasDims.width) * 100}%`,
                        top: `${(Math.min(dragStart.y, dragCurrent.y) / canvasDims.height) * 100}%`,
                        width: `${(Math.abs(dragCurrent.x - dragStart.x) / canvasDims.width) * 100}%`,
                        height: `${(Math.abs(dragCurrent.y - dragStart.y) / canvasDims.height) * 100}%`,
                      }}
                      className="absolute border-2 border-dashed border-[#D4FF4D] bg-[#D4FF4D]/25 pointer-events-none z-30"
                    />
                  )}

                  {/* Loading / Segmentation / Error Overlays */}
                  {!imageReady && !imageError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white p-6 text-center bg-black/80">
                      <Loader2 className="w-8 h-8 text-[#D4FF4D] animate-spin stroke-[2.5]" />
                      <span className="text-sm font-bold">Loading HD canvas via proxy...</span>
                    </div>
                  )}

                  {(segmenting || detectingText) && imageReady && (
                    <div className="absolute bottom-3 left-3 px-3 py-1.5 bg-black/90 text-[#D4FF4D] border-2 border-[#D4FF4D] rounded-xl text-xs font-bold inline-flex items-center gap-2 pointer-events-none z-40">
                      <Loader2 className="w-3.5 h-3.5 animate-spin stroke-[2.5]" />
                      <span>
                        {segmenting ? "Selecting subject..." : "Scanning thumbnail text..."}
                      </span>
                    </div>
                  )}

                  {imageError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white p-6 text-center bg-black">
                      <AlertTriangle className="w-8 h-8 text-red-400 stroke-[2.5]" />
                      <span className="text-sm font-bold">{imageError}</span>
                    </div>
                  )}
                </div>

                {/* Swap Result Showcase (when /swap succeeds) */}
                {swapResultUrl && (
                  <div className="bg-[#F8F9FA] border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black uppercase tracking-wider text-black">
                        Swapped Thumbnail Result
                      </h3>
                      <span className="text-xs font-mono font-bold text-[#3B3D4D]">PNG Ready</span>
                    </div>
                    <div className="w-full aspect-video rounded-xl overflow-hidden border-2 border-black bg-black">
                      <img
                        src={swapResultUrl}
                        alt="Swapped thumbnail result"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={handleDownloadSwapResult}
                        className="py-3 px-4 bg-[#D4FF4D] text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4 stroke-[2.5]" />
                        <span>Download Result</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!swapResultUrl) return;
                          loadImageOntoBase(swapResultUrl);
                          clearMaskOverlay();
                          setSwapResultUrl(null);
                        }}
                        className="py-3 px-4 bg-white text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                        <span>Use on Canvas</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleStartOverSwap}
                        className="py-3 px-4 bg-white text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                        <span>Start Over</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: AI Swap, Font Swatches & Color Adjustments */}
              <div className="lg:col-span-5 space-y-6">
                {/* 1. AI Person / Face Swap Panel */}
                <div className="bg-[#F8F9FA] border-2 border-black rounded-2xl p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-black">
                      <Sparkles className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>AI Person & Face Swap</span>
                    </div>
                    {selectedPoint && (
                      <span className="text-[11px] font-mono font-bold text-black tabular-nums">
                        ({selectedPoint.x}, {selectedPoint.y})
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-bold text-[#3B3D4D] leading-relaxed">
                    1. Click a person or face on the thumbnail to highlight it in lime-green. 2. Upload your photo and choose swap mode.
                  </p>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-black inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Upload your photo</span>
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setReplacementFile(file);
                      }}
                      className="bg-white border-2 border-black rounded-xl p-3 w-full text-xs font-bold text-black focus:outline-none focus:ring-2 focus:ring-black file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-2 file:border-black file:bg-[#D4FF4D] file:text-black file:font-bold file:cursor-pointer cursor-pointer"
                    />
                  </label>

                  {swapping ? (
                    <div className="w-full py-4 px-4 bg-[#D4FF4D] text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex items-center justify-center gap-2.5">
                      <Loader2 className="w-4 h-4 animate-spin stroke-[2.5]" />
                      <span>Cutting you out & matching shape...</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleSwap("person")}
                        disabled={!imageReady}
                        className="py-3 px-4 bg-[#D4FF4D] text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <UserRound className="w-4 h-4 stroke-[2.5]" />
                        <span>Replace Person</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwap("face")}
                        disabled={!imageReady}
                        className="py-3 px-4 bg-white text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Smile className="w-4 h-4 stroke-[2.5]" />
                        <span>Swap Face Only</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Font Swatches (Applies to ALL text layers) */}
                <div className="space-y-2.5 pt-2 border-t-2 border-black">
                  <label className="text-xs font-mono font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Font Style (All Text Layers)</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {FONT_SWATCHES.map((fontName) => (
                      <button
                        key={fontName}
                        type="button"
                        onClick={() => setActiveFont(fontName)}
                        style={{ fontFamily: `"${fontName}", sans-serif` }}
                        className={`py-2.5 px-3 text-sm font-bold rounded-2xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all cursor-pointer truncate ${
                          activeFont === fontName
                            ? "bg-[#D4FF4D] text-black"
                            : "bg-white text-black"
                        }`}
                      >
                        {fontName}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Brightness / Contrast / Saturation Sliders */}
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

                {/* 4. Download Result & Reset */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={!imageReady || exporting}
                    className="py-3.5 px-5 bg-[#D4FF4D] text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {exporting ? (
                      <Loader2 className="w-4 h-4 animate-spin stroke-[2.5]" />
                    ) : (
                      <Download className="w-4 h-4 stroke-[2.5]" />
                    )}
                    <span>Download Result</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="py-3.5 px-5 bg-white text-black font-bold text-sm border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] flex items-center justify-center gap-2 cursor-pointer"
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
