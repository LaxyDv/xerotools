import { Hero } from "../components/home/Hero";
import { Marquee } from "../components/home/Marquee";
import { ToolCard } from "../components/home/ToolCard";
import { CTA } from "../components/home/CTA";
import { siteContent } from "../content";
import { Link } from "react-router-dom";

export function Home() {
  const { tools, home } = siteContent;

  return (
    <div className="w-full">
      {/* 1. Hero Section */}
      <div className="px-4 sm:px-6">
        <Hero />
      </div>

      {/* 2. Full-Width Marquee */}
      <Marquee />

      {/* 3. Precision Tools Section */}
      <section id="precision-tools" className="py-12 sm:py-16 max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between mb-8 sm:mb-12">
          <h2 className="text-4xl sm:text-5xl font-extrabold text-[#0B0B14] tracking-[-0.04em]">
            {home.precisionTools.heading}
          </h2>

          <Link
            to={home.precisionTools.viewAllLink}
            className="font-bold text-sm sm:text-base text-[#0B0B14] hover:text-[#5B3DF5] transition-colors relative pb-1 after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[3px] after:bg-[#5B3DF5] after:rounded-full whitespace-nowrap shrink-0"
          >
            {home.precisionTools.viewAllText}
          </Link>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {tools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      {/* 4. Final CTA Section */}
      <div className="px-4 sm:px-6">
        <CTA />
      </div>
    </div>
  );
}
