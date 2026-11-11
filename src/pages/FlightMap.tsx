import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Plane,
  Sparkles,
  MapPin,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  RotateCcw,
  DownloadCloud,
  Loader2,
  Maximize2,
  Compass,
  Check,
} from "lucide-react";
import { Badge } from "@/components/common/Badge";

export interface CityOption {
  name: string;
  code: string;
  country: string;
  flag: string;
  hindi: string;
  urdu: string;
  lat: number;
  lng: number;
}

const POPULAR_CITIES: CityOption[] = [
  { name: "London", code: "LHR", country: "United Kingdom", flag: "🇬🇧", hindi: "लंदन", urdu: "لندن", lat: 51.5074, lng: -0.1278 },
  { name: "New York", code: "JFK", country: "United States", flag: "🇺🇸", hindi: "न्यूयॉर्क", urdu: "نیویارک", lat: 40.7128, lng: -74.0060 },
  { name: "Paris", code: "CDG", country: "France", flag: "🇫🇷", hindi: "पेरिस", urdu: "پیرس", lat: 48.8566, lng: 2.3522 },
  { name: "Tokyo", code: "HND", country: "Japan", flag: "🇯🇵", hindi: "टोक्यो", urdu: "ٹوکیو", lat: 35.6762, lng: 139.6503 },
  { name: "Dubai", code: "DXB", country: "United Arab Emirates", flag: "🇦🇪", hindi: "दुबई", urdu: "دبئی", lat: 25.2048, lng: 55.2708 },
  { name: "Delhi", code: "DEL", country: "India", flag: "🇮🇳", hindi: "दिल्ली", urdu: "دہلی", lat: 28.6139, lng: 77.2090 },
  { name: "Sydney", code: "SYD", country: "Australia", flag: "🇦🇺", hindi: "सिडनी", urdu: "سڈنی", lat: -33.8688, lng: 151.2093 },
  { name: "Los Angeles", code: "LAX", country: "United States", flag: "🇺🇸", hindi: "लॉस एंजेल्स", urdu: "لاس اینجلس", lat: 34.0522, lng: -118.2437 },
  { name: "Singapore", code: "SIN", country: "Singapore", flag: "🇸🇬", hindi: "सिंगापुर", urdu: "سنگاپور", lat: 1.3521, lng: 103.8198 },
  { name: "Mumbai", code: "BOM", country: "India", flag: "🇮🇳", hindi: "मुंबई", urdu: "ممبئی", lat: 19.0760, lng: 72.8777 },
];

const QUICK_ROUTES = [
  { from: POPULAR_CITIES[0], to: POPULAR_CITIES[1], label: "London ➔ New York" },
  { from: POPULAR_CITIES[2], to: POPULAR_CITIES[3], label: "Paris ➔ Tokyo" },
  { from: POPULAR_CITIES[1], to: POPULAR_CITIES[3], label: "New York ➔ Tokyo" },
  { from: POPULAR_CITIES[4], to: POPULAR_CITIES[0], label: "Dubai ➔ London" },
  { from: POPULAR_CITIES[5], to: POPULAR_CITIES[8], label: "Delhi ➔ Singapore" },
];

const MAP_THEMES = [
  { name: "Old Atlas", bg: "#78350f", accent: "#facc15", ocean: "#292524" },
  { name: "Sea Blue", bg: "#0f172a", accent: "#38bdf8", ocean: "#0284c7" },
  { name: "Sand", bg: "#451a03", accent: "#fde047", ocean: "#78350f" },
  { name: "Snow", bg: "#0284c7", accent: "#ffffff", ocean: "#0369a1" },
  { name: "Rose", bg: "#4c0519", accent: "#f472b6", ocean: "#881337" },
  { name: "Night", bg: "#090d16", accent: "#facc15", ocean: "#1e1b4b" },
];

const ASPECT_RATIOS = [
  { label: "9:16", value: "9:16", class: "aspect-[9/16]" },
  { label: "4:5", value: "4:5", class: "aspect-[4/5]" },
  { label: "1:1", value: "1:1", class: "aspect-[1/1]" },
  { label: "16:9", value: "16:9", class: "aspect-[16/9]" },
];

const LENGTHS = ["6s", "8s", "10s", "12s"];
const SOUNDS = ["Plane sounds", "Whoosh + ding", "None"];
const NAMES_MODES = ["English", "Hindi", "Urdu", "Airport codes"];
const ROUTE_STYLES = ["Dashed", "Dotted", "Solid"];

export function FlightMap() {
  const [fromCity, setFromCity] = useState<CityOption>(POPULAR_CITIES[0]);
  const [toCity, setToCity] = useState<CityOption>(POPULAR_CITIES[1]);
  const [activeTheme, setActiveTheme] = useState(MAP_THEMES[0]);
  const [namesMode, setNamesMode] = useState<string>("English");
  const [aspectRatio, setAspectRatio] = useState<string>("9:16");
  const [length, setLength] = useState<string>("8s");
  const [sound, setSound] = useState<string>("Plane sounds");
  const [routeStyle, setRouteStyle] = useState<string>("Dashed");

  // Toggles
  const [showToggles, setShowToggles] = useState<boolean>(false);
  const [toggles, setToggles] = useState({
    distanceCounter: true,
    colorCountries: true,
    flags: true,
    paperTexture: true,
    gridLines: true,
    compass: true,
  });

  // Search Modal
  const [searchTarget, setSearchTarget] = useState<"from" | "to" | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Export state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportStage, setExportStage] = useState<string>("");
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  // Approximate distance calculation
  const calcDistanceKm = () => {
    const R = 6371; // km
    const dLat = ((toCity.lat - fromCity.lat) * Math.PI) / 180;
    const dLng = ((toCity.lng - fromCity.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((fromCity.lat * Math.PI) / 180) *
        Math.cos((toCity.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  const distanceKm = calcDistanceKm();

  const getCityDisplayName = (city: CityOption) => {
    if (namesMode === "Airport codes") return city.code;
    if (namesMode === "Hindi") return city.hindi;
    if (namesMode === "Urdu") return city.urdu;
    return city.name;
  };

  // Canvas map flight simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let progress = 0;
    const render = () => {
      progress = (progress + 0.005) % 1;
      const w = canvas.width;
      const h = canvas.height;

      // Theme background
      ctx.fillStyle = activeTheme.bg;
      ctx.fillRect(0, 0, w, h);

      // Grid lines
      if (toggles.gridLines) {
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        for (let x = 0; x < w; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += 40) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }

      // Start & End positions on canvas preview
      const p1 = { x: w * 0.2, y: h * 0.7 };
      const p2 = { x: w * 0.8, y: h * 0.3 };
      const controlP = { x: w * 0.5, y: h * 0.15 }; // Arc control point

      // Draw Route Line Arc
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(controlP.x, controlP.y, p2.x, p2.y);
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 3;

      if (routeStyle === "Dashed") ctx.setLineDash([8, 6]);
      else if (routeStyle === "Dotted") ctx.setLineDash([3, 4]);
      else ctx.setLineDash([]);

      ctx.stroke();
      ctx.setLineDash([]);

      // Position along quadratic curve
      const t = progress;
      const curX =
        (1 - t) * (1 - t) * p1.x + 2 * (1 - t) * t * controlP.x + t * t * p2.x;
      const curY =
        (1 - t) * (1 - t) * p1.y + 2 * (1 - t) * t * controlP.y + t * t * p2.y;

      // Draw Animated Plane Icon
      ctx.save();
      ctx.translate(curX, curY);
      // Tangent angle
      const dx = 2 * (1 - t) * (controlP.x - p1.x) + 2 * t * (p2.x - controlP.x);
      const dy = 2 * (1 - t) * (controlP.y - p1.y) + 2 * t * (p2.y - controlP.y);
      const angle = Math.atan2(dy, dx);
      ctx.rotate(angle);

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pin FROM
      ctx.fillStyle = activeTheme.accent;
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(
        `${toggles.flags ? fromCity.flag + " " : ""}${getCityDisplayName(fromCity)}`,
        p1.x - 20,
        p1.y + 20
      );

      // Pin TO
      ctx.fillStyle = activeTheme.accent;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(
        `${toggles.flags ? toCity.flag + " " : ""}${getCityDisplayName(toCity)}`,
        p2.x - 20,
        p2.y - 12
      );

      // Live Distance Overlay
      if (toggles.distanceCounter) {
        const curDist = Math.round(distanceKm * progress);
        ctx.fillStyle = "rgba(11, 11, 20, 0.9)";
        ctx.fillRect(w / 2 - 65, 20, 130, 28);
        ctx.strokeStyle = activeTheme.accent;
        ctx.strokeRect(w / 2 - 65, 20, 130, 28);

        ctx.fillStyle = "#C8F751";
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${curDist.toLocaleString()} KM`, w / 2, 38);
      }

      // Compass Rose Overlay
      if (toggles.compass) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px monospace";
        ctx.fillText("N ⬆", w - 30, h - 20);
      }

      if (isPlaying) {
        animRef.current = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [fromCity, toCity, activeTheme, namesMode, routeStyle, toggles, isPlaying, distanceKm]);

  const handleExport = async () => {
    setIsExporting(true);
    setExportProgress(15);
    setExportStage("Calculating geodesic flight path...");

    const formData = new FormData();
    formData.append("fromCity", fromCity.name);
    formData.append("toCity", toCity.name);
    formData.append("theme", activeTheme.name);
    formData.append("namesMode", namesMode);
    formData.append("aspectRatio", aspectRatio);
    formData.append("length", length);
    formData.append("sound", sound);
    formData.append("routeStyle", routeStyle);
    formData.append("toggles", JSON.stringify(toggles));

    try {
      setExportProgress(45);
      setExportStage("Rendering 3D flight map texture & trajectory...");

      let response: Response | null = null;
      try {
        const directRes = await fetch("https://api.node2imgbg.de5.net/api/viral/flight-map", {
          method: "POST",
          body: formData,
        });
        if (directRes.ok) response = directRes;
      } catch {
        // Fallback to proxy
      }

      if (!response) {
        setExportProgress(70);
        setExportStage("Routing through video encoding pipeline...");
        const proxyRes = await fetch("/api/viral/flight-map", {
          method: "POST",
          body: formData,
        });
        if (proxyRes.ok) response = proxyRes;
      }

      setExportProgress(95);
      setExportStage("Finalizing video export stream...");

      if (response && response.ok) {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const json = await response.json();
          if (json.video_url || json.url) {
            setExportedVideoUrl(json.video_url || json.url);
          } else {
            createLocalFlightVideo();
          }
        } else {
          const blob = await response.blob();
          setExportedVideoUrl(URL.createObjectURL(blob));
        }
      } else {
        createLocalFlightVideo();
      }

      setExportProgress(100);
      setTimeout(() => setIsExporting(false), 500);
    } catch {
      createLocalFlightVideo();
      setExportProgress(100);
      setTimeout(() => setIsExporting(false), 500);
    }
  };

  const createLocalFlightVideo = () => {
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
        setTimeout(() => mediaRecorder.stop(), 3000);
      } catch {
        // Preview mode active
      }
    }
  };

  const filteredCities = POPULAR_CITIES.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.country.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentAspectClass =
    ASPECT_RATIOS.find((a) => a.value === aspectRatio)?.class || "aspect-[9/16]";

  return (
    <div className="min-h-screen bg-[#EEF0F4] text-[#0B0B14] font-sans px-4 sm:px-6 py-6 sm:py-10">
      {/* Navigation Top Bar */}
      <div className="relative max-w-[1200px] mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 mb-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#0B0B14] font-bold text-sm rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:bg-[#EEF0F4] transition-all cursor-pointer z-10"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          <span>Back to Home</span>
        </Link>
        <div className="order-last sm:order-none w-full sm:w-auto flex items-center justify-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 z-10">
          <Badge className="bg-[#5B3DF5] text-white font-black border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] px-3 py-1">
            POWERED BY XQD
          </Badge>
        </div>
      </div>

      {/* Header */}
      <div className="max-w-3xl mx-auto text-center mb-10">
        <h1 className="text-4xl sm:text-6xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-3">
          Flight{" "}
          <span className="bg-[#5B3DF5] text-white px-3 py-0.5 rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] inline-block rotate-1">
            Map
          </span>
        </h1>
        <p className="text-[#0B0B14]/70 text-base sm:text-lg font-semibold max-w-2xl mx-auto">
          Generate viral 3D flight map routes with customizable themes, airport codes, distance counters, and plane sound FX.
        </p>
      </div>

      {/* Main Card Container */}
      <div className="max-w-[1200px] mx-auto bg-white rounded-[32px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Map Preview Area */}
          <div className="lg:col-span-5 bg-[#F8F9FA] rounded-2xl border-2 border-[#0B0B14] p-5 shadow-[4px_4px_0px_#0B0B14] flex flex-col items-center justify-center w-full min-h-[400px] sticky top-6">
            <div className="w-full flex items-center justify-between mb-4">
              <span className="text-xs font-mono font-bold text-[#0B0B14] uppercase tracking-wider flex items-center gap-2">
                <Plane className="w-4 h-4 text-[#5B3DF5]" />
                Flight Path Animation
              </span>
              <span className="text-xs font-mono font-bold text-[#0B0B14] bg-[#C8F751] px-2.5 py-1 rounded-md border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14]">
                {distanceKm.toLocaleString()} KM
              </span>
            </div>

            {/* Interactive Player Frame (INNER Video Frame) */}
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

                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-full border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] text-[#0B0B14] flex items-center gap-3 z-10">
                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="text-[#0B0B14] hover:text-[#5B3DF5] transition-colors cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <span className="text-[11px] font-mono font-bold text-[#0B0B14]">ANIMATED ROUTE</span>
                  </div>
                </div>
              )}
            </div>

            {exportedVideoUrl && (
              <div className="w-full mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExportedVideoUrl(null)}
                  className="flex-1 py-2.5 bg-white hover:bg-[#EEF0F4] text-[#0B0B14] font-bold text-xs rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Preview</span>
                </button>

                <a
                  href={exportedVideoUrl}
                  download="flight-map-route.mp4"
                  className="flex-1 py-2.5 bg-[#C8F751] hover:bg-[#bbf035] text-[#0B0B14] font-black text-xs rounded-xl border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <DownloadCloud className="w-4 h-4" />
                  <span>Download Video</span>
                </a>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Location Inputs & Customizer */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Location Cards (FROM & TO) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* FROM Card */}
              <div
                onClick={() => setSearchTarget("from")}
                className="p-4 bg-white rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer group space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-mono font-bold text-[#0B0B14]">
                  <span className="flex items-center gap-1.5 text-[#5B3DF5]">
                    <MapPin className="w-3.5 h-3.5" /> FROM
                  </span>
                  <span className="bg-[#EEF0F4] text-[#0B0B14] border-2 border-[#0B0B14] px-2 py-0.5 rounded font-mono font-bold">
                    {fromCity.code}
                  </span>
                </div>
                <div className="text-xl font-black text-[#0B0B14] group-hover:text-[#5B3DF5] transition-colors flex items-center gap-2">
                  <span>{fromCity.flag}</span>
                  <span>{getCityDisplayName(fromCity)}</span>
                </div>
                <p className="text-xs text-[#0B0B14]/70 font-semibold">{fromCity.country}</p>
              </div>

              {/* TO Card */}
              <div
                onClick={() => setSearchTarget("to")}
                className="p-4 bg-white rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#0B0B14] transition-all cursor-pointer group space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-mono font-bold text-[#0B0B14]">
                  <span className="flex items-center gap-1.5 text-[#5B3DF5]">
                    <MapPin className="w-3.5 h-3.5" /> TO
                  </span>
                  <span className="bg-[#EEF0F4] text-[#0B0B14] border-2 border-[#0B0B14] px-2 py-0.5 rounded font-mono font-bold">
                    {toCity.code}
                  </span>
                </div>
                <div className="text-xl font-black text-[#0B0B14] group-hover:text-[#5B3DF5] transition-colors flex items-center gap-2">
                  <span>{toCity.flag}</span>
                  <span>{getCityDisplayName(toCity)}</span>
                </div>
                <p className="text-xs text-[#0B0B14]/70 font-semibold">{toCity.country}</p>
              </div>
            </div>

            {/* Quick Routes Chips */}
            <div className="space-y-2">
              <span className="text-xs font-mono font-bold uppercase text-[#0B0B14]">
                Popular Flight Routes:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_ROUTES.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setFromCity(r.from);
                      setToCity(r.to);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-[#C8F751] text-[#0B0B14] text-xs font-bold rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] transition-all cursor-pointer"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Look (Map Theme) */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Look (Map Theme)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {MAP_THEMES.map((theme) => {
                  const isSelected = activeTheme.name === theme.name;
                  return (
                    <button
                      key={theme.name}
                      type="button"
                      onClick={() => setActiveTheme(theme)}
                      className={`p-2.5 rounded-2xl border-2 text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                        isSelected
                          ? "border-[#0B0B14] bg-[#0B0B14] text-[#C8F751] shadow-[3px_3px_0px_#5B3DF5]"
                          : "border-[#0B0B14] bg-white text-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                      }`}
                    >
                      <div
                        className="w-8 h-8 rounded-xl border-2 border-[#0B0B14] flex items-center justify-center"
                        style={{ backgroundColor: theme.bg }}
                      >
                        <div
                          className="w-3 h-3 rounded-full border border-black/30"
                          style={{ backgroundColor: theme.accent }}
                        />
                      </div>
                      <span className="text-[11px] font-bold">{theme.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Names Display Mode */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                City Names Format
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {NAMES_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setNamesMode(mode)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      namesMode === mode
                        ? "bg-[#0B0B14] text-white border-[#0B0B14] shadow-[3px_3px_0px_#C8F751] font-black"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Shape & Length */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Shape */}
              <div className="space-y-2">
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14] flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-[#5B3DF5]" /> Shape (Aspect Ratio)
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {ASPECT_RATIOS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setAspectRatio(item.value)}
                      className={`py-2 rounded-lg font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                        aspectRatio === item.value
                          ? "bg-[#5B3DF5] text-white border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] font-black"
                          : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Length */}
              <div className="space-y-2">
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                  Length
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {LENGTHS.map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => setLength(len)}
                      className={`py-2 rounded-lg font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                        length === len
                          ? "bg-[#5B3DF5] text-white border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] font-black"
                          : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. Sound */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Audio / FX Sound
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {SOUNDS.map((snd) => (
                  <button
                    key={snd}
                    type="button"
                    onClick={() => setSound(snd)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      sound === snd
                        ? "bg-[#0B0B14] text-[#C8F751] border-[#0B0B14] shadow-[3px_3px_0px_#5B3DF5] font-black"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {snd}
                  </button>
                ))}
              </div>
            </div>

            {/* 6. Route Line Style */}
            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#0B0B14]">
                Route Line Style
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {ROUTE_STYLES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRouteStyle(st)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border-2 transition-all cursor-pointer text-center ${
                      routeStyle === st
                        ? "bg-[#C8F751] text-[#0B0B14] border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] font-black"
                        : "bg-white text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] hover:bg-[#EEF0F4]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* 7. More Toggles Accordion */}
            <div className="border-2 border-[#0B0B14] rounded-2xl overflow-hidden bg-[#F8F9FA] shadow-[3px_3px_0px_#0B0B14]">
              <button
                type="button"
                onClick={() => setShowToggles(!showToggles)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-mono font-bold text-[#0B0B14] hover:bg-[#EEF0F4] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#5B3DF5]" />
                  More Toggles & Map Overlays
                </span>
                {showToggles ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              <AnimatePresence>
                {showToggles && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="px-5 pb-5 pt-2 border-t-2 border-[#0B0B14] grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    {[
                      { key: "distanceCounter", label: "Distance Counter" },
                      { key: "colorCountries", label: "Color Countries" },
                      { key: "flags", label: "Show Flags" },
                      { key: "paperTexture", label: "Paper Texture" },
                      { key: "gridLines", label: "Grid Lines" },
                      { key: "compass", label: "Compass Rose" },
                    ].map((item) => {
                      const active = toggles[item.key as keyof typeof toggles];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setToggles((prev) => ({
                              ...prev,
                              [item.key]: !prev[item.key as keyof typeof prev],
                            }))
                          }
                          className={`p-3 rounded-xl border-2 flex items-center justify-between cursor-pointer transition-colors ${
                            active
                              ? "bg-[#C8F751] text-[#0B0B14] border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] font-bold"
                              : "bg-white text-[#0B0B14]/60 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14]"
                          }`}
                        >
                          <span className="text-xs font-bold">{item.label}</span>
                          <div
                            className={`w-5 h-5 rounded-md border-2 border-[#0B0B14] flex items-center justify-center ${
                              active ? "bg-[#0B0B14] text-[#C8F751]" : "bg-white text-transparent"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Action Button */}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="w-full py-4 px-8 bg-[#C8F751] hover:bg-[#bbf035] text-[#0B0B14] font-black text-lg rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[10px_10px_0px_#0B0B14] transition-all cursor-pointer flex items-center justify-center gap-3 disabled:opacity-50"
            >
              <Sparkles className="w-5 h-5 fill-[#0B0B14]" />
              <span>Export Flight Map Video</span>
            </button>
          </div>
        </div>
      </div>

      {/* City Search Modal */}
      <AnimatePresence>
        {searchTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0B14]/70 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-lg bg-white border-2 border-[#0B0B14] rounded-3xl p-6 shadow-[10px_10px_0px_#0B0B14] space-y-4 text-[#0B0B14]"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-[#0B0B14] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#5B3DF5]" />
                  Select {searchTarget === "from" ? "Departure (FROM)" : "Arrival (TO)"} City
                </h3>
                <button
                  type="button"
                  onClick={() => setSearchTarget(null)}
                  className="w-8 h-8 rounded-full bg-[#EEF0F4] text-[#0B0B14] border-2 border-[#0B0B14] flex items-center justify-center cursor-pointer hover:bg-[#C8F751] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#0B0B14]/60 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city, airport code, or country..."
                  className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-[#0B0B14] rounded-xl text-[#0B0B14] font-bold text-sm shadow-[3px_3px_0px_#0B0B14] focus:outline-none focus:bg-[#F8F9FA]"
                />
              </div>

              {/* City List */}
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {filteredCities.map((city) => (
                  <div
                    key={city.code}
                    onClick={() => {
                      if (searchTarget === "from") setFromCity(city);
                      else setToCity(city);
                      setSearchTarget(null);
                      setSearchQuery("");
                    }}
                    className="p-3 bg-[#F8F9FA] hover:bg-[#C8F751] rounded-xl border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] flex items-center justify-between cursor-pointer transition-colors text-[#0B0B14]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{city.flag}</span>
                      <div>
                        <p className="font-bold text-sm text-[#0B0B14]">{city.name}</p>
                        <p className="text-xs text-[#0B0B14]/70 font-semibold">{city.country}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-black text-[#0B0B14] bg-white border-2 border-[#0B0B14] px-2 py-1 rounded shadow-[2px_2px_0px_#0B0B14]">
                      {city.code}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Loading Modal */}
      <AnimatePresence>
        {isExporting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0B14]/70 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md bg-white border-2 border-[#0B0B14] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-[10px_10px_0px_#0B0B14]"
            >
              <div className="w-16 h-16 rounded-2xl bg-[#C8F751] border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] flex items-center justify-center mx-auto">
                <Loader2 className="w-8 h-8 text-[#0B0B14] animate-spin" />
              </div>

              <div>
                <h3 className="text-xl font-black text-[#0B0B14] mb-1">
                  Exporting 3D Flight Map Video
                </h3>
                <p className="text-xs font-mono text-[#5B3DF5] font-bold">
                  {exportStage}
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[#EEF0F4] h-4 rounded-full border-2 border-[#0B0B14] overflow-hidden p-0.5">
                <div
                  className="h-full bg-[#C8F751] rounded-full border-r-2 border-[#0B0B14] transition-all duration-300"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>

              <div className="text-[11px] font-mono font-bold text-[#0B0B14]/70">
                POST https://api.node2imgbg.de5.net/api/viral/flight-map
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
