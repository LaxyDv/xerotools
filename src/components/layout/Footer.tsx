import { useState } from "react";
import { Link } from "react-router-dom";
import { siteContent } from "../../content";
import { X, ShieldCheck } from "lucide-react";

export function Footer() {
  const { brand, footer } = siteContent;
  const [legalModal, setLegalModal] = useState<string | null>(null);

  return (
    <footer className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-12">
      <div className="w-full bg-[#0B0B14] rounded-[32px] sm:rounded-[36px] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-8 sm:p-12 md:p-14 text-white">
        {/* Main 4-column layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 pb-12 border-b border-white/10">
          {/* Column 1: Brand & Bio (Spans 5 cols on desktop) */}
          <div className="lg:col-span-5 flex flex-col items-start pr-0 lg:pr-6">
            <Link to="/" className="flex items-center gap-1.5 mb-4 group select-none">
              <span className="text-2xl font-black text-white tracking-tight">
                {brand.namePrefix}
              </span>
              <span className="bg-[#C8F751] text-[#0B0B14] font-black text-sm px-2 py-0.5 rounded-lg border border-[#0B0B14]">
                {brand.nameChip}
              </span>
            </Link>
            <p className="text-sm sm:text-base text-slate-300 font-normal leading-relaxed max-w-sm">
              {brand.tagline}
            </p>
          </div>

          {/* Column 2: Company */}
          <div className="lg:col-span-2">
            <h4 className="text-sm font-bold text-[#C8F751] uppercase tracking-wider mb-4 font-mono">
              {footer.columns[0].title}
            </h4>
            <ul className="space-y-2.5">
              {footer.columns[0].links.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.path}
                    className="text-sm text-slate-300 hover:text-white transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Tools */}
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#C8F751] uppercase tracking-wider mb-4 font-mono">
              {footer.columns[1].title}
            </h4>
            <ul className="space-y-2.5">
              {footer.columns[1].links.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.path}
                    className="text-sm text-slate-300 hover:text-white transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Legal */}
          <div className="lg:col-span-2">
            <h4 className="text-sm font-bold text-[#C8F751] uppercase tracking-wider mb-4 font-mono">
              {footer.columns[2].title}
            </h4>
            <ul className="space-y-2.5">
              {footer.columns[2].links.map((link) => (
                <li key={link.name}>
                  <button
                    onClick={() => setLegalModal(link.name)}
                    className="text-sm text-slate-300 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    {link.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-mono text-xs">
          <p className="text-slate-400">{brand.copyright}</p>

          <div className="flex items-center gap-2 text-[#C8F751] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#C8F751] animate-pulse" />
            <span>{brand.statusText}</span>
          </div>
        </div>
      </div>

      {/* Legal Modal to eliminate dead clicks */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0B14]/60 backdrop-blur-xs"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-3xl border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] p-6 sm:p-8 relative text-[#0B0B14]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLegalModal(null)}
              aria-label="Close modal"
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center font-bold text-[#0B0B14] cursor-pointer shadow-[2px_2px_0px_#0B0B14]"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>

            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="w-6 h-6 text-[#5B3DF5]" />
              <h3 className="text-2xl font-black tracking-tight">{legalModal}</h3>
            </div>

            <div className="text-sm text-[#3B3D4D] space-y-3 font-normal max-h-80 overflow-y-auto pr-2">
              <p>
                <strong>Zero Tracking Guarantee:</strong> XeroTools operates under a strict privacy-first architecture. We do not sell user data, track web histories across external domains, or store customer files after delivery.
              </p>
              <p>
                <strong>Fair Usage:</strong> Our multi-downloader, background remover, and resolution upscalers are free for personal, creative, and educational projects.
              </p>
              <p>
                <strong>Direct Delivery:</strong> All processed downloads belong solely to you. Buffers are automatically flushed and discarded from our edge cache upon transfer completion.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setLegalModal(null)}
                className="px-5 py-2 bg-[#0B0B14] text-white font-bold rounded-xl text-sm border-2 border-[#0B0B14]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
