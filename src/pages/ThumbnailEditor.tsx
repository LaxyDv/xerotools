'use client';

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link as RouterLink, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Undo2,
  RotateCcw,
  Plus,
  Send,
  Download,
  Loader2,
  AlertTriangle,
  X,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Scissors,
  Pencil,
} from "lucide-react";

const API_BASE =
  (typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_API_URL : undefined) ||
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL ||
  "https://api.xero-backnode1.de5.net";

const GEMINI_STORAGE_KEY = "gemini_key";

export type EditorMode = "remove" | "edit";

export interface SelectedObject {
  name: string;
  bbox: [number, number, number, number];
}

export interface ChatMessage {
  id: string;
  role: "ai" | "user";
  text: string;
  pending?: boolean;
}

export interface AdjustmentsState {
  brightness: number;
  contrast: number;
  saturation: number;
}

interface LocationState {
  thumbnail?: string;
  title?: string;
  video_id?: string;
}

export interface ThumbnailEditorProps {
  videoId?: string;
}

function getStoredGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(GEMINI_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function isNonEmptyKey(key: string): boolean {
  return key.trim().length > 0;
}

interface TestKeyResult {
  testedKey: string;
  valid: boolean;
  reason?: string;
  vision?: string;
  image?: string;
  nano_banana?: boolean;
  model_count?: number;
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

async function postBackendEndpoint(
  endpoint: string,
  formData: FormData,
  geminiKey: string
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (geminiKey.trim()) {
    headers["x-gemini-key"] = geminiKey.trim();
  }

  try {
    const directRes = await fetch(`${API_BASE}/${endpoint}`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (
      directRes.ok ||
      directRes.status === 400 ||
      directRes.status === 401 ||
      directRes.status === 422
    ) {
      return directRes;
    }
  } catch {
    // Fallback through same-origin Express proxy if direct request fails
  }

  return fetch(`/api/${endpoint}`, {
    method: "POST",
    headers,
    body: formData,
  });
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
  const videoTitle = state.title || searchParams.get("title") || (vid ? `Video ${vid}` : "Untitled Thumbnail");

  const initialThumbnail = sourceThumb
    ? `${API_BASE}/proxy-thumbnail?url=${encodeURIComponent(sourceThumb)}`
    : "";
  const fallbackThumbnail = sourceThumb
    ? `/api/proxy-thumbnail?url=${encodeURIComponent(sourceThumb)}`
    : "";

  // Core Required State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      role: "ai",
      text: "Click any object on the thumbnail in Remove object mode to target it, or tell me what text or object to change.",
    },
  ]);
  const [selectedObject, setSelectedObject] = useState<SelectedObject | null>(null);
  const [mode, setMode] = useState<EditorMode>("remove");
  const [currentImage, setCurrentImage] = useState<string>(initialThumbnail);
  const [history, setHistory] = useState<string[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentsState>({
    brightness: 100,
    contrast: 100,
    saturation: 100,
  });

  // Natural dimensions & UI states
  const [naturalDims, setNaturalDims] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });
  const [imageLoaded, setImageLoaded] = useState<boolean>(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [identifying, setIdentifying] = useState<boolean>(false);
  const [editing, setEditing] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);

  // Gemini Key Settings Modal
  const [geminiKey, setGeminiKey] = useState<string>(() => getStoredGeminiKey());
  const [draftGeminiKey, setDraftGeminiKey] = useState<string>(() => getStoredGeminiKey());
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keySavedBanner, setKeySavedBanner] = useState<boolean>(false);
  const [testingKey, setTestingKey] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<TestKeyResult | null>(null);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(null);

  // Red Neo-Brutalist Error Toast
  const [toastError, setToastError] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastError(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastError(null), 6000);
  }, []);

  useEffect(() => {
    if (initialThumbnail) {
      setCurrentImage(initialThumbnail);
      setImageLoaded(false);
      setImageError(null);
      setSelectedObject(null);
      setHistory([]);
    }
  }, [initialThumbnail]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const runKeyTest = useCallback(async (keyToTest: string) => {
    const trimmed = keyToTest.trim();
    if (!trimmed) {
      setTestResult({
        testedKey: "",
        valid: false,
        reason: "Enter a Gemini API Key first.",
      });
      return;
    }

    setTestingKey(true);
    try {
      let res: Response | null = null;
      try {
        const directRes = await fetch(`${API_BASE}/test-key`, {
          method: "POST",
          headers: { "x-gemini-key": trimmed },
        });
        if (directRes.ok || directRes.status === 400 || directRes.status === 401 || directRes.status === 422) {
          res = directRes;
        }
      } catch {
        // Fallback to local Express proxy
      }

      if (!res) {
        res = await fetch("/api/test-key", {
          method: "POST",
          headers: { "x-gemini-key": trimmed },
        });
      }

      const data = await res.json().catch(() => null);
      if (!data || typeof data.valid !== "boolean") {
        setTestResult({
          testedKey: trimmed,
          valid: false,
          reason: `Unexpected response (HTTP ${res.status})`,
        });
        setVerifiedKey((prev) => (prev === trimmed ? null : prev));
        return;
      }

      const nextResult: TestKeyResult = {
        testedKey: trimmed,
        valid: Boolean(data.valid),
        reason: data.reason,
        vision: data.vision,
        image: data.image,
        nano_banana: data.nano_banana,
        model_count: data.model_count,
      };
      setTestResult(nextResult);

      if (nextResult.valid) {
        setVerifiedKey(trimmed);
      } else {
        setVerifiedKey((prev) => (prev === trimmed ? null : prev));
      }
    } catch (err: unknown) {
      setTestResult({
        testedKey: trimmed,
        valid: false,
        reason: err instanceof Error ? err.message : "Connection test failed",
      });
      setVerifiedKey((prev) => (prev === trimmed ? null : prev));
    } finally {
      setTestingKey(false);
    }
  }, []);

  // Auto-run test on mount if a saved key already exists in localStorage
  useEffect(() => {
    const stored = getStoredGeminiKey().trim();
    if (stored) {
      runKeyTest(stored);
    }
  }, [runKeyTest]);

  // Auto-run test when modal opens if a key is already saved in localStorage
  useEffect(() => {
    if (!settingsOpen) return;
    const stored = getStoredGeminiKey().trim();
    if (stored) {
      setDraftGeminiKey(stored);
      runKeyTest(stored);
    } else {
      setTestResult(null);
    }
  }, [settingsOpen, runKeyTest]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftGeminiKey.trim();
    if (!isNonEmptyKey(trimmed)) {
      setKeyError("Gemini API Key cannot be empty.");
      return;
    }
    try {
      localStorage.setItem(GEMINI_STORAGE_KEY, trimmed);
    } catch {
      setKeyError("Unable to save key in localStorage.");
      return;
    }
    setKeyError(null);
    setGeminiKey(trimmed);
    setDraftGeminiKey(trimmed);
    setKeySavedBanner(true);
    setTimeout(() => {
      setKeySavedBanner(false);
      setSettingsOpen(false);
    }, 600);
  };

  const handleClearKey = () => {
    try {
      localStorage.removeItem(GEMINI_STORAGE_KEY);
    } catch {
      // ignore
    }
    setGeminiKey("");
    setDraftGeminiKey("");
    setKeyError(null);
    setTestResult(null);
    setVerifiedKey(null);
  };

  // Canvas Click -> Calculate natural X/Y & call POST /identify-click in 'remove' mode
  const handleCanvasClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (mode !== "remove" || !imageLoaded || identifying || editing || !sourceThumb) return;

    const imgEl = imgRef.current;
    if (!imgEl) return;

    const rect = imgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const natW = imgEl.naturalWidth || naturalDims.width || 1280;
    const natH = imgEl.naturalHeight || naturalDims.height || 720;

    const x = Math.max(0, Math.min(natW, Math.round(((e.clientX - rect.left) / rect.width) * natW)));
    const y = Math.max(0, Math.min(natH, Math.round(((e.clientY - rect.top) / rect.height) * natH)));

    const latestKey = getStoredGeminiKey().trim();
    setGeminiKey(latestKey);
    if (!isNonEmptyKey(latestKey) || verifiedKey !== latestKey) {
      showToast("Test your Gemini key first.");
      setDraftGeminiKey(latestKey);
      setSettingsOpen(true);
      return;
    }

    setIdentifying(true);
    try {
      const formData = new FormData();
      formData.append("image_url", sourceThumb);
      formData.append("x", String(x));
      formData.append("y", String(y));

      const res = await postBackendEndpoint("identify-click", formData, latestKey);
      if (!res.ok) {
        const errMsg = await extractErrorDetail(res);
        showToast(errMsg);
        return;
      }

      const data = await res.json();
      const detectedName = String(data?.name || "selected object").trim();
      const rawBox = Array.isArray(data?.bbox) && data.bbox.length === 4 ? data.bbox : null;

      const bbox: [number, number, number, number] = rawBox
        ? [Number(rawBox[0]), Number(rawBox[1]), Number(rawBox[2]), Number(rawBox[3])]
        : [Math.max(0, x - 90), Math.max(0, y - 60), 180, 120];

      setSelectedObject({ name: detectedName, bbox });
      setChatInput(`Remove the ${detectedName}`);
      chatInputRef.current?.focus();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not identify object at click.");
    } finally {
      setIdentifying(false);
    }
  };

  // Send Message -> Call POST /ai-edit with image_url, prompt, mode & x-gemini-key
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const promptText = chatInput.trim();
    if (!promptText || editing || !sourceThumb) return;

    const latestKey = getStoredGeminiKey().trim();
    setGeminiKey(latestKey);
    if (!isNonEmptyKey(latestKey) || verifiedKey !== latestKey) {
      showToast("Test your Gemini key first.");
      setDraftGeminiKey(latestKey);
      setSettingsOpen(true);
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: promptText,
    };
    const pendingId = `ai-pending-${Date.now()}`;
    const pendingMsg: ChatMessage = {
      id: pendingId,
      role: "ai",
      text: "Working on it...",
      pending: true,
    };

    setMessages((prev) => [...prev, userMsg, pendingMsg]);
    setChatInput("");
    setEditing(true);

    try {
      const formData = new FormData();
      formData.append("image_url", sourceThumb);
      formData.append("prompt", promptText);
      const apiMode = mode === "edit" ? "edit_text" : "remove";
      formData.append("mode", apiMode);
      if (attachedFile) {
        formData.append("replacement", attachedFile);
      }

      const res = await postBackendEndpoint("ai-edit", formData, latestKey);
      if (!res.ok) {
        const errMsg = await extractErrorDetail(res);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? { ...m, pending: false, text: `Error: ${errMsg}` }
              : m
          )
        );
        showToast(errMsg);
        return;
      }

      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(nextUrl);

      setHistory((prev) => [...prev, currentImage]);
      setCurrentImage(nextUrl);
      setSelectedObject(null);
      setAttachedFile(null);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? { ...m, pending: false, text: "Done! Updated the thumbnail on the canvas." }
            : m
        )
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to apply AI edit.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId ? { ...m, pending: false, text: `Error: ${msg}` } : m
        )
      );
      showToast(msg);
    } finally {
      setEditing(false);
    }
  };

  // Undo & Reset
  const handleUndo = () => {
    if (history.length === 0) return;
    const prevImage = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setCurrentImage(prevImage);
    setSelectedObject(null);
  };

  const handleReset = () => {
    setCurrentImage(initialThumbnail);
    setHistory([]);
    setSelectedObject(null);
    setAttachedFile(null);
    setAdjustments({ brightness: 100, contrast: 100, saturation: 100 });
  };

  // Quick Action buttons
  const handleQuickAction = (action: "remove" | "edit" | "swap") => {
    if (action === "remove") {
      setMode("remove");
      setChatInput(selectedObject ? `Remove the ${selectedObject.name}` : "Remove the ");
    } else if (action === "edit") {
      setMode("edit");
      setChatInput('Change text "" to ""');
    } else {
      setMode("remove");
      setChatInput("Swap the face with ");
    }
    chatInputRef.current?.focus();
  };

  // Footer Download button: flatten CSS filter adjustments onto canvas and export PNG
  const handleDownload = () => {
    const imgEl = imgRef.current;
    if (!imgEl || !imageLoaded) return;

    setDownloading(true);
    try {
      const exportCanvas = document.createElement("canvas");
      const natW = imgEl.naturalWidth || naturalDims.width || 1280;
      const natH = imgEl.naturalHeight || naturalDims.height || 720;
      exportCanvas.width = natW;
      exportCanvas.height = natH;

      const ctx = exportCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.filter = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%)`;
      ctx.drawImage(imgEl, 0, 0, natW, natH);
      ctx.filter = "none";

      exportCanvas.toBlob((blob) => {
        if (!blob) {
          showToast("Failed to export PNG.");
          setDownloading(false);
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
        setDownloading(false);
      }, "image/png");
    } catch {
      setDownloading(false);
      showToast("Unable to export image. Please try again.");
    }
  };

  const hasValidKey = isNonEmptyKey(geminiKey);
  const isSavedKeyVerified = Boolean(geminiKey.trim() && verifiedKey === geminiKey.trim());
  const actionDisabledTooltip = isSavedKeyVerified ? undefined : "Test your Gemini key first";
  const filterStyle = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%)`;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-black font-sans">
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

      {/* Gemini API Key Settings Modal */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gemini-key-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="gemini-key-modal-title"
                  className="text-xl font-black text-black flex items-center gap-2"
                >
                  <KeyRound className="w-5 h-5 stroke-[2.5]" />
                  <span>Gemini API Key</span>
                </h2>
                <p className="text-xs font-bold text-[#3B3D4D] mt-1">
                  Saved locally in your browser and sent via x-gemini-key header.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="p-1.5 bg-white text-black border-2 border-black rounded-xl hover:bg-[#F8F9FA] cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <form onSubmit={handleSaveKey} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="gemini-key-field"
                  className="block text-xs font-bold uppercase tracking-wider text-black"
                >
                  Gemini API Key
                </label>
                <div className="relative">
                  <input
                    id="gemini-key-field"
                    type={showKey ? "text" : "password"}
                    autoComplete="off"
                    value={draftGeminiKey}
                    onChange={(e) => {
                      setDraftGeminiKey(e.target.value);
                      if (keyError) setKeyError(null);
                    }}
                    placeholder="Paste your Gemini API key..."
                    className="bg-white border-2 border-black rounded-xl p-3 pr-11 w-full focus:outline-none focus:ring-2 focus:ring-black font-bold text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? "Hide key" : "Show key"}
                    className="absolute inset-y-0 right-2 my-auto h-8 w-8 flex items-center justify-center rounded-lg text-black hover:bg-[#F8F9FA] cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="w-4 h-4 stroke-[2.5]" />
                    ) : (
                      <Eye className="w-4 h-4 stroke-[2.5]" />
                    )}
                  </button>
                </div>
                {keyError && <p className="text-xs font-bold text-red-600">{keyError}</p>}

                {/* Live Key Test Status Pill */}
                {testingKey && (
                  <div className="inline-flex items-center gap-1.5 bg-[#F8F9FA] text-black text-xs font-bold border-2 border-black rounded-full px-3 py-1 mt-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin stroke-[2.5]" />
                    <span>Testing connection...</span>
                  </div>
                )}
                {!testingKey && testResult && (
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold border-2 border-black rounded-full px-3 py-1 mt-1 ${
                      testResult.valid
                        ? "bg-emerald-200 text-black"
                        : "bg-red-200 text-red-900"
                    }`}
                  >
                    {testResult.valid ? (
                      <span>
                        ✓ Valid — {testResult.vision || "Gemini"}{" "}
                        {testResult.nano_banana ? "+ 🍌 Nano Banana" : "+ ✂️ local erase"}
                      </span>
                    ) : (
                      <span>✗ {testResult.reason || "Invalid key"}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all px-4 py-2.5 text-sm cursor-pointer"
                >
                  Clear
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => runKeyTest(draftGeminiKey)}
                    disabled={testingKey || !draftGeminiKey.trim()}
                    className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all px-4 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span>⚡ Test Connection</span>
                  </button>
                  <button
                    type="submit"
                    className="bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>{keySavedBanner ? "Saved!" : "Save Key"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* 1. Header: Back to Grabber (left) | Thumbnail Studio Editor (center) | Video Title (right, truncated) */}
        <header className="grid grid-cols-1 md:grid-cols-12 items-center gap-4">
          <div className="md:col-span-3 flex justify-start">
            <RouterLink
              to="/tools/thumbnail"
              className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all px-4 py-2.5 text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
              <span>Back to Grabber</span>
            </RouterLink>
          </div>

          <div className="md:col-span-6 text-center">
            <h1 className="text-2xl sm:text-4xl font-black text-black tracking-[-0.03em] leading-tight">
              Thumbnail{" "}
              <span className="inline-block bg-[#D4FF4D] text-black px-3 py-0.5 rounded-xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                Studio Editor
              </span>
            </h1>
          </div>

          <div className="md:col-span-3 flex md:justify-end">
            <p
              title={videoTitle}
              className="text-sm font-bold text-[#3B3D4D] truncate max-w-full md:max-w-[260px]"
            >
              {videoTitle}
            </p>
          </div>
        </header>

        {!sourceThumb ? (
          <div className="bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 text-center py-14 space-y-4">
            <p className="text-lg font-bold text-black">No thumbnail selected yet.</p>
            <RouterLink
              to="/tools/thumbnail"
              className="bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] inline-flex items-center gap-2 px-6 py-3"
            >
              Extract a YouTube Thumbnail
            </RouterLink>
          </div>
        ) : (
          <>
            {/* 2. Main Grid: 2 columns on desktop, 1 on mobile */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Column: Canvas & Tools */}
              <div className="lg:col-span-7 bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 flex flex-col gap-5">
                {/* Top Toolbar: 4 buttons in a row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode("remove")}
                    disabled={!isSavedKeyVerified}
                    title={actionDisabledTooltip}
                    className={`px-3 py-2.5 text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      mode === "remove"
                        ? "bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px]"
                        : "bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
                    }`}
                  >
                    <Scissors className="w-4 h-4 stroke-[2.5]" />
                    <span>Remove object</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode("edit");
                      setSelectedObject(null);
                    }}
                    disabled={!isSavedKeyVerified}
                    title={actionDisabledTooltip}
                    className={`px-3 py-2.5 text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      mode === "edit"
                        ? "bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px]"
                        : "bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
                    }`}
                  >
                    <Pencil className="w-4 h-4 stroke-[2.5]" />
                    <span>Edit text</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0 || editing}
                    className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all px-3 py-2.5 text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                  >
                    <Undo2 className="w-4 h-4 stroke-[2.5]" />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={editing}
                    className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all px-3 py-2.5 text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                  >
                    <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Canvas Area: aspect-video */}
                <div
                  onClick={handleCanvasClick}
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-black select-none ${
                    mode === "remove" ? "cursor-crosshair" : "cursor-default"
                  }`}
                >
                  <img
                    ref={imgRef}
                    src={currentImage}
                    alt={videoTitle}
                    crossOrigin="anonymous"
                    referrerPolicy="no-referrer"
                    style={{ filter: filterStyle }}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      setNaturalDims({
                        width: el.naturalWidth || 1280,
                        height: el.naturalHeight || 720,
                      });
                      setImageLoaded(true);
                      setImageError(null);
                    }}
                    onError={() => {
                      if (
                        currentImage === initialThumbnail &&
                        fallbackThumbnail &&
                        currentImage !== fallbackThumbnail
                      ) {
                        setCurrentImage(fallbackThumbnail);
                      } else {
                        setImageError("Unable to load thumbnail image.");
                      }
                    }}
                    className={`w-full h-full object-contain block ${
                      imageLoaded ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  {/* Selected Object Lime-Green Dashed Bounding Box */}
                  {imageLoaded && selectedObject && (
                    <div
                      style={{
                        left: `${(selectedObject.bbox[0] / naturalDims.width) * 100}%`,
                        top: `${(selectedObject.bbox[1] / naturalDims.height) * 100}%`,
                        width: `${(selectedObject.bbox[2] / naturalDims.width) * 100}%`,
                        height: `${(selectedObject.bbox[3] / naturalDims.height) * 100}%`,
                      }}
                      className="absolute border-4 border-dashed border-[#D4FF4D] bg-[#D4FF4D]/15 pointer-events-none z-20"
                    >
                      <span className="absolute -top-7 left-0 bg-[#D4FF4D] text-black text-xs font-bold px-2 py-0.5 rounded-lg border-2 border-black whitespace-nowrap">
                        {selectedObject.name}
                      </span>
                    </div>
                  )}

                  {/* Loading Base Image */}
                  {!imageLoaded && !imageError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/80">
                      <Loader2 className="w-8 h-8 text-[#D4FF4D] animate-spin stroke-[2.5]" />
                      <span className="text-sm font-bold">Loading thumbnail...</span>
                    </div>
                  )}

                  {/* Identifying / Editing Indicator */}
                  {(identifying || editing) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/55 z-30">
                      <div className="bg-[#D4FF4D] text-black border-2 border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] px-5 py-3 flex items-center gap-2.5">
                        <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                        <span className="text-sm font-bold">
                          {identifying ? "Identifying clicked object..." : "Applying AI edit..."}
                        </span>
                      </div>
                    </div>
                  )}

                  {imageError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white p-6 text-center bg-black">
                      <AlertTriangle className="w-8 h-8 text-red-400 stroke-[2.5]" />
                      <span className="text-sm font-bold">{imageError}</span>
                    </div>
                  )}
                </div>

                {/* Color Adjustments: 3 Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                  <label className="block space-y-1.5 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Brightness</span>
                      <span className="font-mono tabular-nums">{adjustments.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={160}
                      value={adjustments.brightness}
                      onChange={(e) =>
                        setAdjustments((prev) => ({
                          ...prev,
                          brightness: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Contrast</span>
                      <span className="font-mono tabular-nums">{adjustments.contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={160}
                      value={adjustments.contrast}
                      onChange={(e) =>
                        setAdjustments((prev) => ({
                          ...prev,
                          contrast: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Saturation</span>
                      <span className="font-mono tabular-nums">{adjustments.saturation}%</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={180}
                      value={adjustments.saturation}
                      onChange={(e) =>
                        setAdjustments((prev) => ({
                          ...prev,
                          saturation: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-black cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Right Column: Chat Interface */}
              <div className="lg:col-span-5 bg-white border-2 border-black rounded-3xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6 flex flex-col justify-between min-h-[520px]">
                {/* Chat Header with bottom border */}
                <div className="flex items-center justify-between gap-2 pb-4 border-b-2 border-black">
                  <h2 className="text-xl font-black text-black">Chat</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftGeminiKey(geminiKey);
                      setKeyError(null);
                      setSettingsOpen(true);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold border-2 border-black rounded-xl shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      hasValidKey ? "bg-[#D4FF4D] text-black" : "bg-white text-black"
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{hasValidKey ? "Gemini Connected" : "Set Gemini Key"}</span>
                  </button>
                </div>

                {/* Scrollable Message History */}
                <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[340px]">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] text-sm ${
                          msg.role === "user"
                            ? "bg-[#D4FF4D] border-2 border-black rounded-2xl rounded-tr-none shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-3 font-medium"
                            : "bg-white border-2 border-black rounded-2xl rounded-tl-none shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-4 py-3 font-medium"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          {msg.pending && <Loader2 className="w-3.5 h-3.5 animate-spin stroke-[2.5]" />}
                          <span>{msg.text}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Actions + Input Area */}
                <div className="pt-3 border-t-2 border-black space-y-3">
                  {/* Quick Actions Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickAction("remove")}
                      disabled={!isSavedKeyVerified}
                      title={actionDisabledTooltip}
                      className="bg-white text-black font-bold text-xs border-2 border-black rounded-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all px-3 py-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Remove object
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAction("edit")}
                      disabled={!isSavedKeyVerified}
                      title={actionDisabledTooltip}
                      className="bg-white text-black font-bold text-xs border-2 border-black rounded-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all px-3 py-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Change text
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAction("swap")}
                      disabled={!isSavedKeyVerified}
                      title={actionDisabledTooltip}
                      className="bg-white text-black font-bold text-xs border-2 border-black rounded-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all px-3 py-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Swap face
                    </button>
                  </div>

                  {/* Selected Object Chip ABOVE Input */}
                  {selectedObject && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-2 bg-[#D4FF4D] text-black text-xs font-bold border-2 border-black rounded-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] px-3 py-1.5">
                        <span>Selected • {selectedObject.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedObject(null)}
                          aria-label="Clear selected object"
                          className="p-0.5 rounded-md hover:bg-black hover:text-white transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  )}

                  {attachedFile && (
                    <div className="inline-flex items-center gap-2 bg-[#F8F9FA] text-black text-xs font-bold border-2 border-black rounded-xl px-3 py-1">
                      <span className="truncate max-w-[200px]">Attached: {attachedFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachedFile(null)}
                        aria-label="Remove attached file"
                        className="cursor-pointer hover:text-red-600"
                      >
                        <X className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  )}

                  {/* Flex row: [+] button, text input, [Send] button */}
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach reference image"
                      title="Attach image"
                      className="bg-white text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all p-3 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>

                    <input
                      ref={chatInputRef}
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Tell me what to change..."
                      className="bg-white border-2 border-black rounded-xl p-3 w-full focus:outline-none focus:ring-2 focus:ring-black font-bold text-sm"
                    />

                    <button
                      type="submit"
                      disabled={editing || !chatInput.trim() || !imageLoaded || !isSavedKeyVerified}
                      title={actionDisabledTooltip}
                      className="bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] px-4 py-3 text-sm inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {editing ? (
                        <Loader2 className="w-4 h-4 animate-spin stroke-[2.5]" />
                      ) : (
                        <Send className="w-4 h-4 stroke-[2.5]" />
                      )}
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* 3. Footer: Massive Full-Width Download Button */}
            <footer>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!imageLoaded || downloading}
                className="w-full py-5 px-6 text-lg bg-[#D4FF4D] text-black font-bold border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:translate-x-[4px] active:translate-y-[4px] flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 className="w-6 h-6 animate-spin stroke-[2.5]" />
                ) : (
                  <Download className="w-6 h-6 stroke-[2.5]" />
                )}
                <span>Download</span>
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
