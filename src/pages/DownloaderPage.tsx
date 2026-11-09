import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Downloader from "@/components/Downloader";

export function DownloaderPage() {
  return (
    <div className="min-h-screen bg-slate-950 py-10 px-4 sm:px-6 flex flex-col justify-center items-center">
      <div className="w-full max-w-md mb-4 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
        <span className="text-[11px] font-mono font-bold text-lime-400 bg-lime-950/60 border border-lime-800/60 px-2 py-0.5 rounded">
          LIVE ENGINE
        </span>
      </div>

      <Downloader />
    </div>
  );
}

export default DownloaderPage;
