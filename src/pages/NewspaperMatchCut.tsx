import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Sparkles,
  Shuffle,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  RotateCcw,
  DownloadCloud,
  Loader2,
  CheckCircle2,
  Palette,
  Volume2,
  Maximize2,
  Sliders,
  Newspaper,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

const QUICK_CHIPS = ["Plot twist", "Breaking news", "Main character"];

const HIGHLIGHT_COLORS = [
  { name: "Yellow", hex: "#facc15" },
  { name: "Green", hex: "#22c55e" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Orange", hex: "#f97316" },
  { name: "Blue", hex: "#3b82f6" },
];

const ASPECT_RATIOS = [
  { label: "9:16", value: "9:16", class: "aspect-[9/16]" },
  { label: "4:5", value: "4:5", class: "aspect-[4/5]" },
  { label: "1:1", value: "1:1", class: "aspect-[1/1]" },
  { label: "16:9", value: "16:9", class: "aspect-[16/9]" },
];

const LENGTHS = ["2s", "3s", "4s", "6s"];
const SOUNDS = ["Paper", "Shutter", "Click", "Pop", "Whoosh", "None"];

export function NewspaperMatchCut() {
  const [text, setText] = useState<string>("BREAKING: UNBELIEVABLE PLOT TWIST");
  const [highlightColor, setHighlightColor] = useState<string>("#facc15");
  const [customColor, setCustomColor] = useState<string>("#a855f7");
  const [isCustomColorActive, setIsCustomColorActive] = useState<boolean>(false);
  const [aspectRatio, setAspectRatio] = useState<string>("9:16");
  const [length, setLength] = useState<string>("3s");
  const [sound, setSound] = useState<string>("Paper");

  // Advanced settings
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1.0);
  const [wordSize, setWordSize] = useState<number>(28);
  const [edgeBlur, setEdgeBlur] = useState<number>(4);

  // Video & export status
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportStage, setExportStage] = useState<string>("");
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);

  // Canvas Live Preview simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frameCount = 0;
    const render = () => {
      frameCount++;
      const w = canvas.width;
      const h = canvas.height;

      // Vintage Newspaper background
      ctx.fillStyle = "#0B0B14";
      ctx.fillRect(0, 0, w, h);

      // Newspaper texture background lines
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(16, 16, w - 32, h - 32);

      // Newspaper header border
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      // Header text
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("DAILY CHRONICLE • EDITION 2026", w / 2, 42);

      // Line separator
      ctx.beginPath();
      ctx.moveTo(32, 50);
      ctx.lineTo(w - 32, 50);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Main Headline Box
      const activeColor = isCustomColorActive ? customColor : highlightColor;

      // Draw highlighted word backdrop animation
      const animOffset = Math.sin(frameCount * 0.05 * speed) * 8;
      ctx.fillStyle = activeColor;
      ctx.globalAlpha = 0.85;
      const highlightWidth = Math.min(w - 64, (text.length || 10) * 9 + 20);
      ctx.fillRect(w / 2 - highlightWidth / 2, h / 2 - 24 + animOffset, highlightWidth, 40);
      ctx.globalAlpha = 1.0;

      // Draw Headline text
      ctx.fillStyle = "#0B0B14";
      ctx.font = `black ${Math.min(wordSize, 32)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const displayText = text.toUpperCase() || "YOUR WORDS HERE";
      ctx.fillText(displayText.slice(0, 30), w / 2, h / 2 + animOffset);

      // Scanline effect
      const scanY = (frameCount * 3 * speed) % h;
      ctx.fillStyle = "rgba(200, 247, 81, 0.2)";
      ctx.fillRect(0, scanY, w, 4);

      // Watermark indicator
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px monospace";
      ctx.fillText(`SOUND: ${sound.toUpperCase()} | ASPECT: ${aspectRatio}`, w / 2, h - 32);

      if (isPlaying) {
        animationRef.current = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [text, highlightColor, customColor, isCustomColorActive, aspectRatio, sound, speed, wordSize, edgeBlur, isPlaying]);

  const handleShuffle = () => {
    const randomChip = QUICK_CHIPS[Math.floor(Math.random() * QUICK_CHIPS.length)];
    const randomColor = HIGHLIGHT_COLORS[Math.floor(Math.random() * HIGHLIGHT_COLORS.length)].hex;
    const randomSound = SOUNDS[Math.floor(Math.random() * SOUNDS.length)];
    const randomRatio = ASPECT_RATIOS[Math.floor(Math.random() * ASPECT_RATIOS.length)].value;

    setText(randomChip.toUpperCase());
    setHighlightColor(randomColor);
    setIsCustomColorActive(false);
    setSound(randomSound);
    setAspectRatio(randomRatio);
  };

  const handleExport = async () => {
    setIsExporting(true);
    setExportProgress(10);
    setExportStage("Formatting newspaper typography...");

    const activeColor = isCustomColorActive ? customColor : highlightColor;
    const formData = new FormData();
    formData.append("text", text);
    formData.append("highlightColor", activeColor);
    formData.append("aspectRatio", aspectRatio);
    formData.append("length", length);
    formData.append("sound", sound);
    formData.append("speed", String(speed));
    formData.append("wordSize", String(wordSize));
    formData.append("edgeBlur", String(edgeBlur));

    try {
      setExportProgress(35);
      setExportStage("Rendering match cut transition frames...");

      let response: Response | null = null;
      try {
        const directRes = await fetch("https://api.node2imgbg.de5.net/api/viral/newspaper-match", {
          method: "POST",
          body: formData,
        });
        if (directRes.ok) response = directRes;
      } catch {
        // Fallback to proxy
      }

      if (!response) {
        setExportProgress(65);
        setExportStage("Routing through edge video pipeline...");
        const proxyRes = await fetch("/api/viral/newspaper-match", {
          method: "POST",
          body: formData,
        });
        if (proxyRes.ok) response = proxyRes;
      }

      setExportProgress(90);
      setExportStage("Synthesizing audio sync and exporting video...");

      if (response && response.ok) {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const json = await response.json();
          if (json.video_url || json.url) {
            setExportedVideoUrl(json.video_url || json.url);
          } else {
            createLocalVideoFromCanvas();
          }
        } else {
          const blob = await response.blob();
          const videoUrl = URL.createObjectURL(blob);
          setExportedVideoUrl(videoUrl);
        }
      } else {
        createLocalVideoFromCanvas();
      }

      setExportProgress(100);
      setTimeout(() => {
        setIsExporting(false);
      }, 500);
    } catch (err: any) {
      console.warn("Newspaper export fallback engaged:", err.message);
      createLocalVideoFromCanvas();
      setExportProgress(100);
      setTimeout(() => {
        setIsExporting(false);
      }, 500);
    }
  };

  const createLocalVideoFromCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas && typeof (canvas as any).captureStream === "function") {
      try {
        const stream = (canvas as any).captureStream(30);
        const mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
        const chunks: Blob[] = [];
        mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: "video/webm" });
          setExportedVideoUrl(URL.createObjectURL(blob));
        };
        mediaRecorder.start();
        setTimeout(() => mediaRecorder.stop(), 2500);
      } catch {
        // Preview mode active
      }
    }
  };

  const currentAspectClass =
    ASPECT_RATIOS.find((a) => a.value === aspectRatio)?.class || "aspect-[9/16]";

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
          Newspaper <span className="bg-[#C8F751] text-[#0B0B14] px-3 py-0.5 rounded-2xl shadow-[4px_4px_0px_#0B0B14] inline-block -rotate-1">Match Cut</span>
        </h1>
        <p className="text-base sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
          Create trending newspaper headline transitions with custom color highlights, kinetic typography, and sound FX.
        </p>
      </div>

      {/* Main Interaction Card */}
      <div className="bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Video Preview Area */}
          <div className="lg:col-span-5 bg-[#EEF0F4] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] p-5 flex flex-col items-center justify-center w-full min-h-[400px]">
            <div className="w-full flex items-center justify-between mb-4">
              <span className="text-xs font-mono font-bold text-[#0B0B14] uppercase tracking-wider flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-[#5B3DF5]" />
                Effect Preview
              </span>
              <span className="text-xs font-mono text-[#0B0B14] bg-white px-2.5 py-1 rounded-lg border-2 border-[#0B0B14] font-bold shadow-[2px_2px_0px_#0B0B14]">
                {aspectRatio}
              </span>
            </div>

            {/* Interactive Video Box (INNER Video Frame) */}
            <div
              className={`w-full max-w-full bg-[#0B0B14] rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] overflow-hidden relative flex items-center justify-center transition-all duration-300 ${currentAspectClass}`}
            >
              {exportedVideoUrl ? (
                <video
                  src={exportedVideoUrl}
                  controls
                  autoPlay
                  loop
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="relative w-full h-full flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    width={360}
                    height={640}
                    className="w-full h-full object-cover"
                  />

                  {/* Controls Overlay */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white px-3 py-1.5 rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center gap-2 z-10">
                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="text-[#0B0B14] hover:text-[#5B3DF5] transition-colors cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <span className="text-[11px] font-mono font-bold text-[#0B0B14]">LIVE PREVIEW</span>
                  </div>
                </div>
              )}
            </div>

            {exportedVideoUrl && (
              <div className="w-full mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExportedVideoUrl(null)}
                  className="flex-1 py-2.5 bg-white text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center justify-center gap-1.5 transition-all hover:translate-x-[-1px] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>

                <a
                  href={exportedVideoUrl}
                  download="newspaper-match-cut.mp4"
                  className="flex-1 py-2.5 bg-[#5B3DF5] text-white font-extrabold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] flex items-center justify-center gap-1.5 hover:translate-x-[-1px] hover:translate-y-[-1px] transition-all cursor-pointer"
                >
                  <DownloadCloud className="w-4 h-4" />
                  <span>Download Video</span>
                </a>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Controls & Settings */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Text Input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                  Your Words (Max 30 chars)
                </label>
                <span className="text-xs font-mono font-bold text-[#3B3D4D]">
                  {text.length}/30
                </span>
              </div>
              <input
                type="text"
                maxLength={30}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type headline text..."
                className="w-full px-4 py-3.5 bg-white border-2 border-[#0B0B14] rounded-xl shadow-[3px_3px_0px_#0B0B14] text-[#0B0B14] font-bold placeholder-[#3B3D4D]/60 focus:outline-none focus:shadow-[5px_5px_0px_#5B3DF5] transition-all text-base"
              />

              {/* Quick Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className="text-xs font-mono font-bold text-[#3B3D4D]">Quick preset:</span>
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setText(chip.toUpperCase())}
                    className="px-3 py-1 bg-white text-[#0B0B14] text-xs font-bold rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4] transition-all cursor-pointer"
                  >
                    "{chip}"
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Highlight Color Picker */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14] flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#5B3DF5]" />
                Highlight Color
              </label>
              <div className="flex flex-wrap items-center gap-3">
                {HIGHLIGHT_COLORS.map((c) => {
                  const isSelected = !isCustomColorActive && highlightColor === c.hex;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => {
                        setHighlightColor(c.hex);
                        setIsCustomColorActive(false);
                      }}
                      style={{ backgroundColor: c.hex }}
                      className={`w-10 h-10 rounded-full border-2 border-[#0B0B14] transition-all cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? "shadow-[3px_3px_0px_#0B0B14] scale-110"
                          : "opacity-80 hover:opacity-100"
                      }`}
                      title={c.name}
                    >
                      {isSelected && <CheckCircle2 className="w-5 h-5 text-[#0B0B14] stroke-[3]" />}
                    </button>
                  );
                })}

                {/* Custom Color Button */}
                <label
                  className={`w-10 h-10 rounded-full border-2 border-[#0B0B14] transition-all cursor-pointer flex items-center justify-center relative overflow-hidden ${
                    isCustomColorActive
                      ? "shadow-[3px_3px_0px_#0B0B14] scale-110"
                      : "bg-white"
                  }`}
                  style={{ backgroundColor: isCustomColorActive ? customColor : undefined }}
                  title="Custom Color"
                >
                  <input
                    type="color"
                    value={customColor}
                    onChange={(e) => {
                      setCustomColor(e.target.value);
                      setIsCustomColorActive(true);
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  {!isCustomColorActive && (
                    <span className="text-xs font-black text-[#0B0B14]">+</span>
                  )}
                  {isCustomColorActive && (
                    <CheckCircle2 className="w-5 h-5 text-[#0B0B14] stroke-[3]" />
                  )}
                </label>
              </div>
            </div>

            {/* 3. Shape (Aspect Ratio) */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14] flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#5B3DF5]" />
                Shape (Aspect Ratio)
              </label>
              <div className="grid grid-cols-4 gap-2.5">
                {ASPECT_RATIOS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setAspectRatio(item.value)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      aspectRatio === item.value
                        ? "bg-[#0B0B14] text-[#C8F751] border-[#0B0B14] shadow-[3px_3px_0px_#5B3DF5]"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Length */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Length
              </label>
              <div className="grid grid-cols-4 gap-2.5">
                {LENGTHS.map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setLength(len)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      length === len
                        ? "bg-[#0B0B14] text-[#C8F751] border-[#0B0B14] shadow-[3px_3px_0px_#5B3DF5]"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Sound */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14] flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#5B3DF5]" />
                Sound Effect
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {SOUNDS.map((snd) => (
                  <button
                    key={snd}
                    type="button"
                    onClick={() => setSound(snd)}
                    className={`py-2 px-2.5 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      sound === snd
                        ? "bg-[#5B3DF5] text-white border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {snd}
                  </button>
                ))}
              </div>
            </div>

            {/* 6. Advanced Settings Collapsible */}
            <div className="border-2 border-[#0B0B14] rounded-2xl overflow-hidden bg-[#EEF0F4] shadow-[3px_3px_0px_#0B0B14]">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-mono font-bold text-[#0B0B14] hover:bg-white transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#5B3DF5]" />
                  Advanced Settings
                </span>
                {showAdvanced ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              <AnimatePresence>
                {showAdvanced && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="px-5 pb-5 space-y-4 pt-2 border-t-2 border-[#0B0B14] bg-white"
                  >
                    {/* Speed */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono font-bold text-[#0B0B14]">
                        <span>Speed</span>
                        <span className="text-[#5B3DF5]">{speed}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.1}
                        value={speed}
                        onChange={(e) => setSpeed(parseFloat(e.target.value))}
                        className="w-full accent-[#5B3DF5] cursor-pointer"
                      />
                    </div>

                    {/* Word Size */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono font-bold text-[#0B0B14]">
                        <span>Word Size</span>
                        <span className="text-[#5B3DF5]">{wordSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={16}
                        max={48}
                        step={2}
                        value={wordSize}
                        onChange={(e) => setWordSize(parseInt(e.target.value, 10))}
                        className="w-full accent-[#5B3DF5] cursor-pointer"
                      />
                    </div>

                    {/* Edge Blur */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono font-bold text-[#0B0B14]">
                        <span>Edge Blur</span>
                        <span className="text-[#5B3DF5]">{edgeBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        step={1}
                        value={edgeBlur}
                        onChange={(e) => setEdgeBlur(parseInt(e.target.value, 10))}
                        className="w-full accent-[#5B3DF5] cursor-pointer"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleShuffle}
                className="w-full sm:w-auto px-6 py-4 bg-white text-[#0B0B14] font-bold text-sm rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Shuffle className="w-4 h-4" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                onClick={handleExport}
                disabled={isExporting}
                className="w-full flex-1 py-4 px-8 bg-[#C8F751] hover:bg-[#b8f530] text-[#0B0B14] font-black text-base rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14] transition-all cursor-pointer flex items-center justify-center gap-3 disabled:opacity-50"
              >
                <Sparkles className="w-5 h-5 stroke-[2.5]" />
                <span>Export Video</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Loading Modal */}
      <AnimatePresence>
        {isExporting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0B14]/70 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md bg-white border-2 border-[#0B0B14] rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-[10px_10px_0px_#0B0B14]"
            >
              <div className="w-16 h-16 rounded-2xl bg-[#C8F751] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center mx-auto">
                <Loader2 className="w-8 h-8 text-[#0B0B14] animate-spin stroke-[2.5]" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-[#0B0B14] mb-1">
                  Exporting Match Cut Video
                </h3>
                <p className="text-xs font-mono text-[#5B3DF5] font-bold">
                  {exportStage}
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[#EEF0F4] h-3 rounded-full border-2 border-[#0B0B14] overflow-hidden">
                <div
                  className="h-full bg-[#C8F751] transition-all duration-300"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>

              <div className="text-[11px] font-mono text-[#3B3D4D]">
                POST /api/viral/newspaper-match
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
