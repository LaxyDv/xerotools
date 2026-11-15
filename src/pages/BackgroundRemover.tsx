import { useState, useEffect, useRef, ChangeEvent, DragEvent } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  removeBackground,
  preload,
  Config,
} from "@imgly/background-removal";
import {
  UploadCloud,
  DownloadCloud,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Palette,
  Image as ImageIcon,
  Sparkles,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

const ASSET_CDN_PATH =
  "https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/";

const AUTO_CLEAR_DURATION_MS = 5 * 60 * 1000; // 300,000 ms (5 minutes)

const BG_COLORS = [
  { name: "Transparent", value: "transparent", type: "pattern" },
  { name: "Pure White", value: "#FFFFFF", type: "solid" },
  { name: "Studio Black", value: "#0B0B14", type: "solid" },
  { name: "Acid Lime", value: "#C8F751", type: "solid" },
  { name: "Electric Violet", value: "#5B3DF5", type: "solid" },
  { name: "Warm Orange", value: "#FF7A3D", type: "solid" },
  { name: "Soft Pink", value: "#FFB8E0", type: "solid" },
];

// Shared singleton state so global layout preloading and page mount share the cached session
let activeDevice: "gpu" | "cpu" = "gpu";
let preloadPromise: Promise<void> | null = null;
let engineCached = false;

function getEngineConfig(
  device: "gpu" | "cpu",
  onProgress?: (key: string, current: number, total: number) => void
): Config {
  return {
    publicPath: ASSET_CDN_PATH,
    model: "isnet", // Highest quality full-precision ISNet model for sharp edges
    device,
    debug: false,
    rescale: true,
    output: {
      format: "image/png",
      quality: 1.0,
    },
    ...(onProgress ? { progress: onProgress } : {}),
  };
}

export function preloadBackgroundService(): Promise<void> {
  if (engineCached) return Promise.resolve();
  if (preloadPromise) return preloadPromise;

  preloadPromise = (async () => {
    const startTime = Date.now();
    try {
      const hasWebGPU =
        typeof navigator !== "undefined" && "gpu" in navigator;
      activeDevice = hasWebGPU ? "gpu" : "cpu";
      await preload(getEngineConfig(activeDevice));
    } catch {
      activeDevice = "cpu";
      try {
        await preload(getEngineConfig("cpu"));
      } catch {
        // Retry allowed on demand during upload
      }
    }

    const elapsed = Date.now() - startTime;
    if (elapsed < 1800) {
      await new Promise((resolve) => setTimeout(resolve, 1800 - elapsed));
    }

    engineCached = true;
  })();

  return preloadPromise;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function BackgroundRemover() {
  const [isServerReady, setIsServerReady] = useState<boolean>(engineCached);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState<
    "idle" | "processing" | "success" | "error"
  >("idle");
  const [progress, setProgress] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [activeBg, setActiveBg] = useState(BG_COLORS[0]);

  // 5-Minute Auto-Clear Privacy & Memory Timer
  const [secondsRemaining, setSecondsRemaining] = useState<number>(300);
  const [isPrivacyCleared, setIsPrivacyCleared] = useState<boolean>(false);

  const progressTimerRef = useRef<number | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const originalUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Silent pre-download on mount
  useEffect(() => {
    let mounted = true;
    if (engineCached) {
      setIsServerReady(true);
      return;
    }

    preloadBackgroundService().then(() => {
      if (mounted) {
        setIsServerReady(true);
      }
    });

    return () => {
      mounted = false;
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
      }
    };
  }, []);

  // Track refs and revoke object URLs on unmount or replacement
  useEffect(() => {
    originalUrlRef.current = originalImageUrl;
    return () => {
      if (originalImageUrl) URL.revokeObjectURL(originalImageUrl);
    };
  }, [originalImageUrl]);

  useEffect(() => {
    resultUrlRef.current = resultImageUrl;
    return () => {
      if (resultImageUrl) URL.revokeObjectURL(resultImageUrl);
    };
  }, [resultImageUrl]);

  // 5-minute (300,000 ms) auto-clear countdown & Blob memory revocation
  useEffect(() => {
    if (status !== "success" || !resultImageUrl || isPrivacyCleared) {
      return;
    }

    const expiresAt = Date.now() + AUTO_CLEAR_DURATION_MS;
    setSecondsRemaining(300);

    const clearProcessedImage = () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
      if (originalUrlRef.current) {
        URL.revokeObjectURL(originalUrlRef.current);
        originalUrlRef.current = null;
      }
      setResultImageUrl(null);
      setResultBlob(null);
      setOriginalImageUrl(null);
      setSelectedFile(null);
      setSecondsRemaining(0);
      setIsPrivacyCleared(true);
    };

    const intervalId = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((expiresAt - Date.now()) / 1000)
      );
      setSecondsRemaining(remaining);
      if (remaining <= 0) {
        window.clearInterval(intervalId);
        clearProcessedImage();
      }
    }, 1000);

    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId);
      clearProcessedImage();
    }, AUTO_CLEAR_DURATION_MS);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [status, resultImageUrl, isPrivacyCleared]);

  const validateFile = (file: File): boolean => {
    const allowed = [".png", ".jpg", ".jpeg", ".webp"];
    const nameLower = file.name.toLowerCase();
    const isAllowed =
      allowed.some((ext) => nameLower.endsWith(ext)) ||
      ["image/png", "image/jpeg", "image/webp"].includes(file.type);

    if (!isAllowed) {
      setErrorMessage(
        "Unsupported file format. Please upload a PNG, JPG, or WEBP image."
      );
      setStatus("error");
      return false;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMessage("File size exceeds maximum allowed limit of 20MB.");
      setStatus("error");
      return false;
    }
    return true;
  };

  const processImageFile = async (file: File) => {
    if (!validateFile(file)) return;

    const previewUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setOriginalImageUrl(previewUrl);
    setResultImageUrl(null);
    setResultBlob(null);
    setErrorMessage(null);
    setIsPrivacyCleared(false);
    setSecondsRemaining(300);
    setStatus("processing");
    setProgress(5);

    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
    }

    progressTimerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 92) return prev;
        const step = prev < 45 ? 4 : prev < 75 ? 2 : 1;
        return Math.min(92, prev + step);
      });
    }, 180);

    const handleProgress = (key: string, current: number, total: number) => {
      if (!total) return;
      if (key.startsWith("compute:")) {
        const mapped = Math.round(25 + (current / total) * 70);
        setProgress((prev) => Math.max(prev, Math.min(96, mapped)));
      }
    };

    try {
      let outputBlob: Blob;
      try {
        outputBlob = await removeBackground(
          file,
          getEngineConfig(activeDevice, handleProgress)
        );
      } catch (gpuErr) {
        if (activeDevice === "gpu") {
          activeDevice = "cpu";
          outputBlob = await removeBackground(
            file,
            getEngineConfig("cpu", handleProgress)
          );
        } else {
          throw gpuErr;
        }
      }

      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }

      setProgress(100);
      const outUrl = URL.createObjectURL(outputBlob);
      setResultBlob(outputBlob);
      setResultImageUrl(outUrl);
      setStatus("success");
    } catch {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setStatus("error");
      setErrorMessage(
        "Secure server encountered an issue processing this photo. Please try again with a different image."
      );
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (!isServerReady || status === "processing") return;
    if (e.target.files && e.target.files[0]) {
      processImageFile(e.target.files[0]);
      e.target.value = "";
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isServerReady || status === "processing") return;
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (!isServerReady || status === "processing") return;

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processImageFile(e.dataTransfer.files[0]);
    }
  };

  const handleDownloadPng = () => {
    if (!resultImageUrl || !resultBlob) return;

    const baseName = selectedFile?.name
      ? selectedFile.name.replace(/\.[^/.]+$/, "")
      : "image";
    const downloadName = `${baseName}-no-bg.png`;

    if (activeBg.value === "transparent") {
      const a = document.createElement("a");
      a.href = resultImageUrl;
      a.download = downloadName;
      a.click();
      return;
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      ctx.fillStyle = activeBg.value;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${baseName}-custom-bg.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        },
        "image/png",
        1.0
      );
    };
    img.src = resultImageUrl;
  };

  const handleReset = () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = null;
    }
    setStatus("idle");
    setSelectedFile(null);
    setOriginalImageUrl(null);
    setResultImageUrl(null);
    setResultBlob(null);
    setProgress(0);
    setErrorMessage(null);
    setIsPrivacyCleared(false);
    setSecondsRemaining(300);
    setActiveBg(BG_COLORS[0]);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0B0B14]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Top Navigation */}
        <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer z-10"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Back</span>
          </Link>
          <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
            <Badge>POWERED BY XQD</Badge>
          </div>
        </div>

        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <h1 className="text-4xl sm:text-6xl font-black text-[#0B0B14] tracking-[-0.04em] mb-4">
            Background{" "}
            <span className="bg-[#C8F751] text-[#0B0B14] px-3 py-1 rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] inline-block -rotate-1">
              Remover
            </span>
          </h1>
          <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
            Erase backgrounds in seconds with studio-grade edge precision.
            Transparent high-resolution PNG exports with zero watermarks.
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10">
          {status !== "success" ? (
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Upload Dropzone */}
              <label
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center w-full min-h-[340px] border-2 border-dashed border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] rounded-3xl transition-all p-8 text-center relative ${
                  !isServerReady || status === "processing"
                    ? "bg-[#F8F9FA] opacity-80 cursor-not-allowed"
                    : isDraggingFile
                    ? "border-[#5B3DF5] bg-[#5B3DF5]/10 scale-[1.01] cursor-pointer"
                    : "bg-[#F8F9FA] hover:bg-[#EEF0F4] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] cursor-pointer"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept="image/png,image/jpeg,image/webp,image/jpg"
                  onChange={handleFileUpload}
                  disabled={!isServerReady || status === "processing"}
                />

                {!isServerReady ? (
                  /* STATE 1: Server Warmup */
                  <div className="flex flex-col items-center justify-center space-y-4">
                    <div className="w-16 h-16 rounded-2xl bg-white border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center">
                      <Loader2 className="w-8 h-8 text-[#5B3DF5] animate-spin stroke-[2.5]" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg sm:text-xl font-black text-[#0B0B14]">
                        Please wait 2-4 Sec, server is busy...
                      </h3>
                      <p className="text-sm text-[#3B3D4D] font-medium">
                        Allocating dedicated secure processing node
                      </p>
                    </div>
                  </div>
                ) : originalImageUrl && status === "processing" ? (
                  /* STATE 3 Preview: Processing uploaded image with shimmer */
                  <div className="flex flex-col items-center gap-4 w-full">
                    <div className="relative w-full max-w-xs aspect-square">
                      <div className="w-full h-full rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] relative bg-white">
                        <img
                          src={originalImageUrl}
                          alt="Uploaded preview"
                          className="w-full h-full object-contain"
                        />
                        <div className="absolute inset-0 shine-effect-overlay pointer-events-none z-10" />
                      </div>
                    </div>
                    <p className="font-black text-[#0B0B14] text-sm truncate max-w-full">
                      {selectedFile?.name}
                    </p>
                  </div>
                ) : (
                  /* STATE 2: Ready for upload */
                  <div className="flex flex-col items-center justify-center">
                    <div
                      className={`w-16 h-16 rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center mb-4 transition-all ${
                        isDraggingFile
                          ? "bg-[#5B3DF5] text-white scale-110"
                          : "bg-[#C8F751] text-[#0B0B14]"
                      }`}
                    >
                      <UploadCloud className="w-8 h-8 stroke-[2.5]" />
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-[#0B0B14] mb-1.5">
                      {isDraggingFile
                        ? "Drop your photo right here"
                        : "Drag and drop your photo here"}
                    </h3>
                    <p className="text-sm text-[#3B3D4D] font-medium mb-4">
                      Click to upload an image file for instant background removal
                    </p>
                    <span className="text-xs font-mono font-bold text-[#0B0B14] bg-white px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14]">
                      PNG · JPG · WEBP (MAX 20MB)
                    </span>
                  </div>
                )}
              </label>

              {/* STATE 3: Processing Progress Bar */}
              {status === "processing" && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-5 bg-[#F8F9FA] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] rounded-2xl space-y-3"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0B0B14] stroke-[2.5]" />
                    <p className="text-sm font-black text-[#0B0B14] tabular-nums">
                      Processing on secure server... {progress}%
                    </p>
                  </div>
                  <div className="w-full bg-white h-4 rounded-full border-2 border-[#0B0B14] overflow-hidden p-0.5">
                    <div
                      className="h-full bg-[#C8F751] rounded-full transition-all duration-200 border-r-2 border-[#0B0B14]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </motion.div>
              )}

              {/* Error Banner */}
              {status === "error" && errorMessage && (
                <div className="p-4 bg-red-100 border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] rounded-2xl text-[#0B0B14] text-sm font-bold flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>
          ) : isPrivacyCleared || !resultImageUrl ? (
            /* 5-MINUTE AUTO-CLEAR PRIVACY MESSAGE */
            <div className="max-w-xl mx-auto py-12 text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-[#C8F751] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-8 h-8 text-[#0B0B14] stroke-[2.5]" />
              </div>

              <div className="p-6 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14]">
                <p className="text-lg sm:text-xl font-black text-[#0B0B14]">
                  🔒 Server automatically cleared your image for privacy. Process a new photo.
                </p>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="w-full py-4 px-6 bg-[#C8F751] text-[#0B0B14] font-black text-base rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-5 h-5 stroke-[2.5]" />
                <span>Process a New Photo</span>
              </button>
            </div>
          ) : (
            /* RESULT AREA: Original Left vs Processed Right */
            <div className="space-y-8">
              {/* Top Result Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b-2 border-[#0B0B14]">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#C8F751] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-[#0B0B14] stroke-[2.5]" />
                  </div>
                  <div>
                    <h2 className="font-black text-2xl text-[#0B0B14]">
                      Background Removed
                    </h2>
                    <p className="text-xs font-mono font-bold text-[#3B3D4D]">
                      Full-resolution transparent PNG ready
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 bg-white text-[#0B0B14] font-black text-xs rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                  <span>Upload Another Photo</span>
                </button>
              </div>

              {/* Two-Column Side-by-Side Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {/* LEFT: Original Image */}
                <div className="flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[#0B0B14]">
                      <ImageIcon className="w-4 h-4 text-[#3B3D4D]" />
                      Original Photo
                    </span>
                  </div>
                  <div className="flex-1 min-h-[320px] sm:min-h-[380px] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] bg-[#F8F9FA] overflow-hidden flex items-center justify-center p-3">
                    {originalImageUrl && (
                      <img
                        src={originalImageUrl}
                        alt="Original upload"
                        className="max-h-[360px] w-full h-full object-contain"
                      />
                    )}
                  </div>
                </div>

                {/* RIGHT: Processed PNG with Checkerboard Transparency */}
                <div className="flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-[#0B0B14]">
                      <Sparkles className="w-4 h-4 text-[#5B3DF5]" />
                      Transparent Result
                    </span>
                  </div>
                  <div
                    className="flex-1 min-h-[320px] sm:min-h-[380px] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] overflow-hidden flex items-center justify-center p-3"
                    style={{
                      background:
                        activeBg.value === "transparent"
                          ? "repeating-conic-gradient(#E2E8F0 0% 25%, #FFFFFF 0% 50%) 50% / 22px 22px"
                          : activeBg.value,
                    }}
                  >
                    <img
                      src={resultImageUrl}
                      alt="Processed transparent result"
                      className="max-h-[360px] w-full h-full object-contain"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Backdrop Color Selector */}
              <div className="bg-[#F8F9FA] p-5 rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] space-y-3">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#0B0B14]" />
                  <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                    Background Color
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {BG_COLORS.map((bg) => (
                    <button
                      key={bg.name}
                      type="button"
                      onClick={() => setActiveBg(bg)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center gap-2 ${
                        activeBg.name === bg.name
                          ? "bg-[#C8F751] text-[#0B0B14]"
                          : "bg-white text-[#0B0B14]"
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border-2 border-[#0B0B14]"
                        style={{
                          background:
                            bg.value === "transparent"
                              ? "repeating-conic-gradient(#cbd5e1 0% 25%, #ffffff 0% 50%) 50% / 6px 6px"
                              : bg.value,
                        }}
                      />
                      <span>{bg.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Full-Width Lime Download Button + Auto-Delete Security Countdown */}
              <div className="flex flex-col sm:flex-row items-stretch gap-4">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="flex-1 w-full py-4 px-6 bg-[#C8F751] text-[#0B0B14] font-black text-lg rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center justify-center gap-3"
                >
                  <DownloadCloud className="w-6 h-6 stroke-[2.5]" />
                  <span>Download High-Resolution PNG</span>
                </button>

                <div className="sm:w-auto px-5 py-4 bg-white text-[#0B0B14] font-mono font-bold text-xs rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center gap-2 whitespace-nowrap tabular-nums shrink-0">
                  <Clock className="w-4 h-4 text-[#5B3DF5] stroke-[2.5]" />
                  <span>Auto-deletes in {formatCountdown(secondsRemaining)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}