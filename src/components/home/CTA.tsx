import { siteContent } from "../../content";
import { Link } from "react-router-dom";

export function CTA() {
  const { finalCta } = siteContent.home;

  return (
    <section className="py-12 sm:py-16 max-w-[1200px] mx-auto">
      <div className="w-full bg-[#C8F751] rounded-[32px] sm:rounded-[36px] border-2 border-[#0B0B14] shadow-[10px_10px_0px_#0B0B14] p-8 sm:p-14 md:p-16 flex flex-col items-center text-center">
        <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-[#0B0B14] tracking-[-0.04em] max-w-3xl mb-5">
          {finalCta.heading}
        </h2>

        <p className="text-base sm:text-lg text-[#0B0B14]/85 font-medium max-w-xl mb-8">
          {finalCta.subtext}
        </p>

        {/* Two white pill chips */}
        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          {finalCta.chips.map((chip, idx) => (
            <div
              key={idx}
              className="px-5 py-2 bg-white text-[#0B0B14] font-mono text-xs sm:text-sm font-bold rounded-full border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14]"
            >
              {chip}
            </div>
          ))}
        </div>

        {/* Black "Start Now" button with violet hard shadow */}
        <Link
          to="/tools/multi-downloader"
          className="px-8 py-4 bg-[#0B0B14] text-white font-extrabold text-base rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#5B3DF5] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[8px_8px_0px_#5B3DF5] transition-all cursor-pointer inline-flex items-center justify-center"
        >
          {finalCta.buttonText}
        </Link>
      </div>
    </section>
  );
}
