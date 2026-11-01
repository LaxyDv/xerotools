import { useParams, Navigate, Link } from "react-router-dom";
import { TOOLS } from "@/constants";
import { useState } from "react";
import { motion } from "motion/react";
import {
  UploadCloud,
  Link as LinkIcon,
  DownloadCloud,
  Loader2,
  Sparkles,
  ArrowLeft,
  CheckCircle,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

export function ToolPage() {
  const { toolId } = useParams();

  // Match tool by path suffix or id
  const tool = TOOLS.find(
    (t) => t.path.split("/").pop() === toolId || t.id === toolId
  );

  if (!tool) {
    return <Navigate to="/features" replace />;
  }

  const needsUrl = [
    "yt-downloader",
    "multi-downloader",
    "yt-auto-sender",
    "comment-maker",
  ].includes(tool.id);
  const needsFile = ["bg-remover", "upscaler"].includes(tool.id);

  const [inputVal, setInputVal] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [status, setStatus] = useState<"idle" | "processing" | "done">("idle");
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Multi-downloader states
  const [downloadType, setDownloadType] = useState<"video" | "audio" | "info">("video");
  const [currentBackendIndex, setCurrentBackendIndex] = useState<number>(0);
  const [serverFeedbackText, setServerFeedbackText] = useState<string>("");
  const [infoResult, setInfoResult] = useState<any>(null);

  const handleProcess = async () => {
    if (needsUrl && !inputVal) return;
    if (needsFile && !selectedFile && tool.id === "bg-remover") return;

    setStatus("processing");
    setErrorMsg(null);
    setResultUrl(null);

    try {
      if (tool.id === "multi-downloader") {
        const serverNames = [
          "Primary Edge Node (SG-01)",
          "Secondary Fast Node (SG-02)",
          "Tertiary Compute Node (SG-03)",
          "Node 9 (Global Relay)",
          "Node 8 (Fallback West)",
          "Node 7 (Fallback East)",
          "Node 6 (Stream Cache)",
          "Node 5 (Burst Reserve)",
          "Node 4 (Regional Mirror)",
          "Node 3 (Failover 3)",
          "Node 2 (Failover 2)",
          "Base Node (Central Hub)",
        ];

        let blob: Blob | null = null;
        let finalContentType = "";
        let lastNodeError = "";

        for (let i = 0; i < 12; i++) {
          setCurrentBackendIndex(i);
          setServerFeedbackText(
            `Requesting server slot... Checking link eligibility on ${serverNames[i]}`
          );

          try {
            const response = await fetch(
              `/api/multi-download?backendIndex=${i}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  url: inputVal.trim(),
                  type: downloadType,
                }),
              }
            );

            if (response.ok) {
              finalContentType =
                response.headers.get("content-type") || "application/octet-stream";
              blob = await response.blob();
              break;
            } else {
              const errBody = await response.json().catch(() => ({}));
              const errorText =
                errBody.details ||
                errBody.error ||
                `Server returned status ${response.status}`;
              lastNodeError = errorText;
            }
          } catch (err: any) {
            lastNodeError = err.message || "Network timeout or unreachable";
          }
        }

        if (!blob) {
          throw new Error(
            lastNodeError
              ? `All download nodes busy or failed. Last error: ${lastNodeError}`
              : "All download nodes busy or link unavailable. Please ensure your URL is correct and try again."
          );
        }

        if (
          downloadType === "info" ||
          finalContentType.includes("application/json")
        ) {
          const text = await blob.text();
          try {
            const parsed = JSON.parse(text);
            setInfoResult(parsed);
          } catch {
            setInfoResult({ raw: text });
          }
        } else {
          const url = URL.createObjectURL(blob);
          setResultUrl(url);
        }

        setStatus("done");
      } else if (tool.id === "bg-remover" && selectedFile) {
        const formData = new FormData();
        formData.append("image", selectedFile);

        const response = await fetch("/api/remove-bg", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          throw new Error("Failed to remove background. Please try another image.");
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        setResultUrl(url);
        setStatus("done");
      } else {
        // Fallback simulation for offline demos
        await new Promise((res) => setTimeout(res, 2000));
        setStatus("done");
        setResultUrl("https://placehold.co/800x800/png?text=Processed+Result");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An unexpected error occurred during processing.");
      setStatus("idle");
    }
  };

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-8 sm:py-14">
      {/* Back button */}
      <div className="mb-6">
        <Link
          to="/features"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          <span>Back to All Tools</span>
        </Link>
      </div>

      {/* Header */}
      <div className="text-center mb-8 sm:mb-12">
        <Badge className="mb-4">POWERED BY XQD</Badge>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-4">
          {tool.name}
        </h1>
        <p className="text-base sm:text-lg text-[#3B3D4D] max-w-xl mx-auto font-medium">
          {tool.description}
        </p>
      </div>

      {/* Main Container Card */}
      <div className="w-full bg-white rounded-[32px] p-6 sm:p-10 md:p-12 border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] relative">
        {status === "idle" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col gap-6 w-full max-w-xl mx-auto"
          >
            {needsUrl && (
              <div className="space-y-2">
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                  Social Media Link
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="h-5 w-5 text-[#3B3D4D]" />
                  </div>
                  <input
                    type="text"
                    className="block w-full pl-12 pr-4 py-3.5 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-xl text-[#0B0B14] font-medium placeholder-[#3B3D4D]/60 focus:bg-white focus:outline-hidden focus:shadow-[4px_4px_0_#5B3DF5] transition-all"
                    placeholder={
                      tool.id === "multi-downloader"
                        ? "Paste social media (YouTube, TikTok, Instagram, Reddit, X) link..."
                        : "Paste URL here..."
                    }
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                  />
                </div>
              </div>
            )}

            {tool.id === "multi-downloader" && (
              <div className="space-y-2">
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                  Download Format
                </label>
                <div className="grid grid-cols-3 gap-3 p-1.5 bg-[#EEF0F4] rounded-2xl border-2 border-[#0B0B14]">
                  {(["video", "audio", "info"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDownloadType(t)}
                      className={`py-2.5 rounded-xl text-sm font-bold capitalize transition-all cursor-pointer ${
                        downloadType === t
                          ? "bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14]"
                          : "text-[#3B3D4D] hover:text-[#0B0B14]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {needsFile && (
              <label
                className={`flex flex-col items-center justify-center w-full h-52 border-2 border-dashed rounded-2xl cursor-pointer transition-colors p-6 ${
                  selectedFile
                    ? "border-[#5B3DF5] bg-[#5B3DF5]/5"
                    : "border-[#0B0B14] hover:bg-[#EEF0F4]"
                }`}
              >
                <div className="flex flex-col items-center justify-center text-center">
                  <UploadCloud
                    className={`w-10 h-10 mb-3 ${
                      selectedFile ? "text-[#5B3DF5]" : "text-[#0B0B14]"
                    }`}
                  />
                  <p className="text-sm font-bold text-[#0B0B14] mb-1">
                    {selectedFile ? (
                      selectedFile.name
                    ) : (
                      <>
                        <span className="underline">Click to upload</span> or drag
                        and drop
                      </>
                    )}
                  </p>
                  {!selectedFile && (
                    <p className="text-xs font-mono text-[#3B3D4D]">
                      PNG, JPG, WEBP (MAX 10MB)
                    </p>
                  )}
                </div>
                <input
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setSelectedFile(e.target.files[0]);
                    }
                  }}
                />
              </label>
            )}

            {errorMsg && (
              <div className="w-full text-center p-3.5 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-sm font-medium">
                {errorMsg}
              </div>
            )}

            {!needsUrl && !needsFile && (
              <div className="w-full text-center p-8 bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl">
                <p className="text-sm font-medium text-[#3B3D4D] mb-4">
                  Connect your target platform credentials securely.
                </p>
                <button className="px-6 py-2.5 bg-[#0B0B14] text-white font-bold rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#5B3DF5]">
                  Authorize Channel
                </button>
              </div>
            )}

            <button
              onClick={handleProcess}
              disabled={needsUrl && !inputVal}
              className={`w-full py-4 px-6 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 border-2 border-[#0B0B14] transition-all cursor-pointer ${
                needsUrl && !inputVal
                  ? "bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed"
                  : "bg-[#5B3DF5] text-white shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[8px_8px_0px_#0B0B14]"
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span>
                {needsUrl
                  ? "Download Media"
                  : needsFile
                  ? "Process Image"
                  : "Launch Pipeline"}
              </span>
            </button>
          </motion.div>
        )}

        {status === "processing" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-12"
          >
            <Loader2 className="w-12 h-12 text-[#5B3DF5] animate-spin mb-4 stroke-[2.5]" />
            <h3 className="text-2xl font-extrabold text-[#0B0B14] mb-2 tracking-tight">
              {tool.id === "multi-downloader"
                ? "Connecting to High-Speed Nodes..."
                : "Processing..."}
            </h3>

            {tool.id === "multi-downloader" && (
              <div className="w-full max-w-md text-center mt-4">
                <p className="text-sm font-medium text-[#3B3D4D] mb-6 min-h-[40px]">
                  {serverFeedbackText || "Initializing multi-channel failover pipelines..."}
                </p>

                {/* 12-segment progress bar */}
                <div className="flex gap-1.5 justify-center items-center mb-2">
                  {Array.from({ length: 12 }).map((_, i) => {
                    const isPassed = i < currentBackendIndex;
                    const isCurrent = i === currentBackendIndex;
                    return (
                      <div
                        key={i}
                        className={`h-2 flex-1 rounded-full border border-[#0B0B14] transition-all duration-300 ${
                          isPassed
                            ? "bg-red-400"
                            : isCurrent
                            ? "bg-[#C8F751] animate-pulse"
                            : "bg-slate-200"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-[11px] text-[#3B3D4D] font-mono font-bold">
                  <span>Primary Node</span>
                  <span>Node {currentBackendIndex + 1}/12</span>
                  <span>Failover Pool</span>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {status === "done" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center py-8 text-center"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center mb-6 shadow-[4px_4px_0px_#0B0B14]">
              <CheckCircle className="w-8 h-8 text-[#0B0B14] stroke-[2.5]" />
            </div>

            <h3 className="text-3xl font-extrabold text-[#0B0B14] tracking-tight mb-2">
              Ready to Download
            </h3>
            <p className="text-base text-[#3B3D4D] mb-8 max-w-md font-medium">
              Your high-quality file has been processed with zero watermarks and no quality loss.
            </p>

            {infoResult && (
              <div className="w-full max-w-md bg-[#EEF0F4] border-2 border-[#0B0B14] rounded-2xl p-5 text-left mb-6 font-mono text-xs">
                <p className="font-bold mb-1">Title: {infoResult.title || "Media File"}</p>
                {infoResult.duration && <p>Duration: {infoResult.duration}</p>}
                {infoResult.uploader && <p>Uploader: {infoResult.uploader}</p>}
              </div>
            )}

            <div className="flex flex-wrap gap-4 justify-center">
              <button
                onClick={() => {
                  setStatus("idle");
                  setResultUrl(null);
                  setSelectedFile(null);
                  setInfoResult(null);
                }}
                className="px-6 py-3.5 bg-white text-[#0B0B14] font-bold rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer"
              >
                Start Over
              </button>

              {resultUrl && (
                <a
                  href={resultUrl}
                  download={`xero-${Date.now()}.${
                    downloadType === "audio" ? "mp3" : "mp4"
                  }`}
                  className="px-7 py-3.5 bg-[#5B3DF5] text-white font-bold rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all flex items-center gap-2 cursor-pointer"
                >
                  <DownloadCloud className="w-5 h-5 stroke-[2.5]" />
                  <span>Download {downloadType === "audio" ? "Audio (MP3)" : "File"}</span>
                </a>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
