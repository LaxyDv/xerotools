import { siteContent } from "../../content";
import { Badge } from "../common/Badge";
import { StickerHighlight } from "../common/StickerHighlight";
import { FloatingCards } from "./FloatingCards";
import { Link } from "react-router-dom";

export function Hero() {
  const { hero } = siteContent.home;

  const handleScrollToTools = () => {
    const el = document.getElementById("precision-tools");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="pt-8 sm:pt-12 pb-12 sm:pb-20 max-w-[1200px] mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
        {/* Left Column: Headline and Actions */}
        <div className="lg:col-span-7 flex flex-col items-start">
          <Badge className="mb-6">{hero.badge}</Badge>

          <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-[#0B0B14] leading-[1.05] tracking-[-0.04em] mb-6">
            <span>{hero.headlineLine1}</span>
            <br />
            <span className="text-[#5B3DF5]">{hero.headlineLine2} </span>
            <br />
            <StickerHighlight color="lime" className="mt-1">
              {hero.headlineLine3}
            </StickerHighlight>
          </h1>

          <p className="text-lg sm:text-xl text-[#3B3D4D] font-medium leading-relaxed max-w-xl mb-8">
            {hero.subtext}
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={handleScrollToTools}
              className="px-7 py-3.5 bg-[#0B0B14] text-white font-bold rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#5B3DF5] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[8px_8px_0px_#5B3DF5] transition-all cursor-pointer"
            >
              {hero.primaryCta}
            </button>

            <Link
              to="/features"
              className="px-7 py-3.5 bg-white text-[#0B0B14] font-bold rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[8px_8px_0px_#0B0B14] transition-all cursor-pointer inline-flex items-center"
            >
              {hero.secondaryCta}
            </Link>
          </div>
        </div>

        {/* Right Column: Floating Tilted Cards */}
        <div className="lg:col-span-5 flex justify-center items-center">
          <FloatingCards />
        </div>
      </div>
    </section>
  );
}
