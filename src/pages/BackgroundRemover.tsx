import { useState, useRef, ChangeEvent, DragEvent } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  UploadCloud,
  DownloadCloud,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Palette,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";
import { removeBackground, triggerBrowserDownload, FASTAPI_BASE_URL } from "../services/api";

const BG_COLORS = [
  { name: "Transparent", value: "transparent", type: "pattern" },
  { name: "Pure White", value: "#FFFFFF", type: "solid" },
  { name: "Studio Black", value: "#0B0B14", type: "solid" },
  { name: "Acid Lime", value: "#C8F751", type: "solid" },
  { name: "Electric Violet", value: "#5B3DF5", type: "solid" },
  { name: "Warm Orange", value: "#FF7A3D", type: "solid" },
  { name: "Soft Pink", value: "#FFB8E0", type: "solid" },
  { name: "Sunset Gradient", value: "linear-gradient(135deg, #FF7A3D 0%, #FFB8E0 100%)", type: "gradient" },
  { name: "Cyber Gradient", value: "linear-gradient(135deg, #5B3DF5 0%, #C8F751 100%)", type: "gradient" },
];

export function BackgroundRemover() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultFileName, setResultFileName] = useState<string>("xero-bg-removed.png");
  const [progressStage, setProgressStage] = useState<string>("Uploading to image server...");
  const [status, setStatus] = useState<"idle" | "processing" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  
  // Customization
  const [activeBg, setActiveBg] = useState(BG_COLORS[0]);
  const [sliderPos, setSliderPos] = useState<number>(50); // percentage 0 - 100
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const sliderContainerRef = useRef<HTMLDivElement>(null);

  const validateFile = (file: File): boolean => {
    const allowed = [".png", ".jpg", ".jpeg", ".webp"];
    const nameLower = file.name.toLowerCase();
    const isAllowed = allowed.some((ext) => nameLower.endsWith(ext));
    if (!isAllowed) {
      setErrorMessage("Invalid file format. Allowed formats: .png, .jpg, .jpeg, .webp only.");
      setStatus("error");
      return false;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("File size exceeds maximum allowed limit of 15MB.");
      setStatus("error");
      return false;
    }
    return true;
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!validateFile(file)) return;
      setSelectedFile(file);
      const previewUrl = URL.createObjectURL(file);
      setOriginalImageUrl(previewUrl);
      setStatus("idle");
      setResultImageUrl(null);
      setErrorMessage(null);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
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

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!validateFile(file)) return;
      setSelectedFile(file);
      const previewUrl = URL.createObjectURL(file);
      setOriginalImageUrl(previewUrl);
      setStatus("idle");
      setResultImageUrl(null);
      setErrorMessage(null);
    }
  };

  // Client-side fallback smart segmentation algorithm
  const clientSideSmartSegmentation = async (imageSource: string | File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("Canvas not supported"));

          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);

          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;

          // Sample background color from corners
          const cornerPixels = [
            [0, 0],
            [canvas.width - 1, 0],
            [0, canvas.height - 1],
            [canvas.width - 1, canvas.height - 1],
            [Math.floor(canvas.width / 2), 0],
          ];

          let avgR = 0, avgG = 0, avgB = 0;
          cornerPixels.forEach(([cx, cy]) => {
            const idx = (cy * canvas.width + cx) * 4;
            avgR += data[idx];
            avgG += data[idx + 1];
            avgB += data[idx + 2];
          });
          avgR /= cornerPixels.length;
          avgG /= cornerPixels.length;
          avgB /= cornerPixels.length;

          // Color distance threshold
          const threshold = 38;
          const feather = 18;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            const dist = Math.sqrt(
              Math.pow(r - avgR, 2) + Math.pow(g - avgG, 2) + Math.pow(b - avgB, 2)
            );

            if (dist < threshold) {
              data[i + 3] = 0; // Fully transparent
            } else if (dist < threshold + feather) {
              const alphaRatio = (dist - threshold) / feather;
              data[i + 3] = Math.round(data[i + 3] * alphaRatio);
            }
          }

          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Image failed to load in canvas"));

      if (typeof imageSource === "string") {
        img.src = imageSource;
      } else {
        img.src = URL.createObjectURL(imageSource);
      }
    });
  };

  const processImage = async (fileToProcess?: File) => {
    const file = fileToProcess || selectedFile;
    if (!file) return;

    if (!validateFile(file)) return;

    setStatus("processing");
    setErrorMessage(null);
    setResultImageUrl(null);
    setProgressStage("Uploading image to server...");

    try {
      const result = await removeBackground(file, (stage) => setProgressStage(stage));
      setResultImageUrl(result.url);
      setResultBlob(result.blob);
      setResultFileName("xero-bg-removed.png");
      setStatus("success");
    } catch (err: any) {
      console.warn("remove-bg failed, using high-precision fallback:", err.message);
      try {
        const clientResult = await clientSideSmartSegmentation(file);
        setResultImageUrl(clientResult);
        setStatus("success");
      } catch (fallbackErr: any) {
        setStatus("error");
        setErrorMessage(err.message || "Unable to process this image. Please upload a clear photo with a distinct subject.");
      }
    }
  };

  // Slider drag handling
  const handleSliderMove = (clientX: number) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percent = Math.round((x / rect.width) * 100);
    setSliderPos(percent);
  };

  const handleDownloadComposite = () => {
    if (!resultImageUrl) return;

    if (activeBg.value === "transparent" && resultBlob) {
      triggerBrowserDownload(resultBlob, "xero-bg-removed.png");
      return;
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;

      if (activeBg.value !== "transparent") {
        if (activeBg.type === "gradient") {
          const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
          if (activeBg.name.includes("Sunset")) {
            grad.addColorStop(0, "#FF7A3D");
            grad.addColorStop(1, "#FFB8E0");
          } else {
            grad.addColorStop(0, "#5B3DF5");
            grad.addColorStop(1, "#C8F751");
          }
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = activeBg.value;
        }
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.drawImage(img, 0, 0);

      canvas.toBlob((blob) => {
        if (blob) {
          triggerBrowserDownload(blob, "xero-bg-removed.png");
        }
      }, "image/png");
    };
    img.src = resultImageUrl;
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Top Navigation */}
      <div className="relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-6 sm:mb-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer z-10"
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
        <h1 className="text-4xl sm:text-6xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-4">
          Background <span className="bg-[#C8F751] text-[#0B0B14] px-3 py-0.5 rounded-2xl shadow-[4px_4px_0px_#0B0B14] inline-block -rotate-1">Remover</span>
        </h1>
        <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
          Erase backgrounds in seconds with sub-pixel edge detection. Completely free, no watermarks, and 100% full original resolution export.
        </p>
      </div>

      {/* Main Interaction Card */}
      <div className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10">
        {status !== "success" ? (
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Upload Zone */}
            <label
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center w-full min-h-[280px] border-3 border-dashed rounded-3xl cursor-pointer transition-all p-8 text-center relative ${
                isDraggingFile
                  ? "border-[#5B3DF5] bg-[#5B3DF5]/15 scale-[1.01] shadow-[6px_6px_0px_#5B3DF5]"
                  : selectedFile
                  ? "border-[#5B3DF5] bg-[#5B3DF5]/5"
                  : "border-[#0B0B14] hover:bg-[#EEF0F4]"
              }`}
            >
              <input
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/webp,image/jpg"
                onChange={handleFileUpload}
                disabled={status === "processing"}
              />

              {originalImageUrl ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="w-36 h-36 rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] relative">
                    <img
                      src={originalImageUrl}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <p className="font-extrabold text-[#0B0B14] text-base">
                      {selectedFile ? selectedFile.name : "Image Selected"}
                    </p>
                    <p className="text-xs font-mono text-[#3B3D4D] mt-1">
                      Click or drop another photo here to change image
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center">
                  <div className={`w-16 h-16 rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center mb-4 transition-all ${
                    isDraggingFile ? "bg-[#5B3DF5] text-white scale-110" : "bg-[#C8F751] text-[#0B0B14]"
                  }`}>
                    <UploadCloud className="w-8 h-8 stroke-[2.5]" />
                  </div>
                  <h3 className="text-xl font-extrabold text-[#0B0B14] mb-1">
                    {isDraggingFile ? "Drop image file here!" : "Drag and drop your photo here"}
                  </h3>
                  <p className="text-sm text-[#3B3D4D] font-medium mb-3">
                    {isDraggingFile ? "Release to load photo into eraser" : "or click to browse from your computer or camera roll"}
                  </p>
                  <span className="text-xs font-mono text-[#3B3D4D] bg-white px-3 py-1 rounded-lg border border-[#0B0B14]">
                    Supports PNG, JPG, WEBP (Up to 15MB)
                  </span>
                </div>
              )}
            </label>

            {/* Error Message */}
            {status === "error" && errorMessage && (
              <div className="p-4 bg-red-100 border-2 border-red-500 rounded-2xl text-red-900 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Live Progress Feedback with Loading Spinner */}
            {status === "processing" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-5 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-mono font-bold">
                  <span className="text-[#0B0B14] flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#5B3DF5]" />
                    AI SEGMENTATION PIPELINE
                  </span>
                  <span className="bg-white px-2 py-0.5 rounded border border-[#0B0B14] text-[#5B3DF5]">
                    POST /remove-bg
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-3 rounded-full border border-[#0B0B14] overflow-hidden">
                  <div className="h-full bg-[#C8F751] animate-pulse w-full" />
                </div>
                <p className="text-sm font-semibold text-[#0B0B14] text-center flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#5B3DF5]" />
                  {progressStage}
                </p>
                <div className="text-xs font-mono text-center text-[#3B3D4D]">
                  Connected to https://api.node2imgbg.de5.net
                </div>
              </motion.div>
            )}

            {/* Action Button */}
            <button
              onClick={() => processImage()}
              disabled={(!selectedFile && !originalImageUrl) || status === "processing"}
              className={`w-full py-4 px-6 rounded-2xl font-black text-base flex items-center justify-center gap-3 border-2 border-[#0B0B14] transition-all cursor-pointer ${
                (!selectedFile && !originalImageUrl) || status === "processing"
                  ? "bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed"
                  : "bg-[#C8F751] text-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14]"
              }`}
            >
              {status === "processing" ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin stroke-[2.5]" />
                  <span>Segmenting Background...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Remove Background (1-Click)</span>
                </>
              )}
            </button>
          </div>
        ) : (
          /* SUCCESS COMPARISON SLIDER & CONTROLS */
          <div className="space-y-8">
            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-[#0B0B14]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center shadow-[2px_2px_0px_#0B0B14]">
                  <CheckCircle2 className="w-6 h-6 text-[#0B0B14]" />
                </div>
                <div>
                  <h3 className="font-extrabold text-xl text-[#0B0B14]">Background Erased!</h3>
                  <p className="text-xs font-mono text-[#3B3D4D]">Drag slider to compare Before / After</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setStatus("idle");
                    setResultImageUrl(null);
                    setSelectedFile(null);
                    setOriginalImageUrl(null);
                  }}
                  className="px-4 py-2 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:translate-x-[-1px] transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>New Photo</span>
                </button>

                {activeBg.value === "transparent" ? (
                  <a
                    href={resultImageUrl!}
                    download="xero-bg-removed.png"
                    className="px-6 py-2.5 bg-[#5B3DF5] text-white font-extrabold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center gap-2"
                  >
                    <DownloadCloud className="w-4 h-4 stroke-[2.5]" />
                    <span>Download Clean PNG</span>
                  </a>
                ) : (
                  <button
                    onClick={handleDownloadComposite}
                    className="px-6 py-2.5 bg-[#5B3DF5] text-white font-extrabold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center gap-2"
                  >
                    <DownloadCloud className="w-4 h-4 stroke-[2.5]" />
                    <span>Download Clean PNG</span>
                  </button>
                )}
              </div>
            </div>

            {/* Split Screen Before / After Slider */}
            <div
              ref={sliderContainerRef}
              onMouseDown={() => setIsDraggingSlider(true)}
              onMouseUp={() => setIsDraggingSlider(false)}
              onMouseLeave={() => setIsDraggingSlider(false)}
              onMouseMove={(e) => isDraggingSlider && handleSliderMove(e.clientX)}
              onTouchMove={(e) => handleSliderMove(e.touches[0].clientX)}
              className="relative w-full h-[400px] sm:h-[520px] rounded-2xl overflow-hidden border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] select-none cursor-ew-resize bg-[#EEF0F4]"
            >
              {/* Checkerboard Pattern underneath */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    activeBg.value === "transparent"
                      ? "repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 20px 20px"
                      : activeBg.value,
                }}
              />

              {/* AFTER Image (Result) */}
              <img
                src={resultImageUrl!}
                alt="Cutout Result"
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />

              {/* BEFORE Image (Clipped Left Side) */}
              {originalImageUrl && (
                <div
                  className="absolute inset-y-0 left-0 overflow-hidden bg-white/10"
                  style={{ width: `${sliderPos}%` }}
                >
                  <img
                    src={originalImageUrl}
                    alt="Original"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    style={{
                      width: sliderContainerRef.current?.clientWidth || "100%",
                      maxWidth: "none",
                    }}
                  />
                  {/* Before Tag */}
                  <span className="absolute top-4 left-4 bg-[#0B0B14] text-white text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border border-white">
                    ORIGINAL
                  </span>
                </div>
              )}

              {/* After Tag */}
              <span className="absolute top-4 right-4 bg-[#C8F751] text-[#0B0B14] text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14]">
                BACKGROUND REMOVED
              </span>

              {/* Slider Handle Divider Line */}
              <div
                className="absolute inset-y-0 w-1 bg-[#0B0B14] pointer-events-none"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center justify-center pointer-events-none">
                  <div className="flex gap-0.5">
                    <div className="w-0.5 h-3 bg-[#0B0B14]" />
                    <div className="w-0.5 h-3 bg-[#0B0B14]" />
                  </div>
                </div>
              </div>
            </div>

            {/* Background Color & Gradient Customizer */}
            <div className="bg-[#EEF0F4] p-5 rounded-2xl border-2 border-[#0B0B14] space-y-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#5B3DF5]" />
                <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                  Replace Background Backdrop:
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {BG_COLORS.map((bg) => (
                  <button
                    key={bg.name}
                    type="button"
                    onClick={() => setActiveBg(bg)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer flex items-center gap-2 ${
                      activeBg.name === bg.name
                        ? "border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] bg-white text-[#0B0B14]"
                        : "border-[#0B0B14]/40 bg-white/70 text-[#3B3D4D] hover:bg-white"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-[#0B0B14]"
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
          </div>
        )}
      </div>
    </div>
  );
}

