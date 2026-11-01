import { siteContent } from "../content";
import { Badge } from "../components/common/Badge";

export function About() {
  const { about } = siteContent;

  const getBeliefCardClass = (color: string) => {
    switch (color) {
      case "lime":
        return "bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "violet":
        return "bg-[#5B3DF5] text-white border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "pink":
        return "bg-[#FFB8E0] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      default:
        return "bg-white text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-16">
      {/* 1. Header & Intro */}
      <div className="max-w-3xl mb-16 sm:mb-20">
        <Badge className="mb-6">{about.badge}</Badge>

        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-[#0B0B14] tracking-[-0.04em] leading-[1.05] mb-8">
          <span>{about.headlinePrefix}</span>
          <br />
          <span className="text-[#5B3DF5]">{about.headlineAccent}</span>
        </h1>

        <p className="text-lg sm:text-xl text-[#3B3D4D] font-medium leading-relaxed">
          {about.intro}
        </p>
      </div>

      {/* 2. Our Philosophy */}
      <div className="max-w-3xl mb-16 sm:mb-20">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-6">
          {about.philosophyTitle}
        </h2>
        <p className="text-base sm:text-lg text-[#3B3D4D] font-medium leading-relaxed">
          {about.philosophyText}
        </p>
      </div>

      {/* 3. Here's what we believe in */}
      <div className="mb-16 sm:mb-20">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-8">
          {about.beliefsTitle}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
          {about.beliefs.map((belief, idx) => (
            <div
              key={idx}
              className={`rounded-[28px] p-7 sm:p-8 flex flex-col justify-between transition-all duration-200 hover:-translate-x-1 hover:-translate-y-1 ${getBeliefCardClass(
                belief.color
              )}`}
            >
              <div>
                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4">
                  {belief.title}
                </h3>
                <p
                  className={`text-sm sm:text-base leading-relaxed ${
                    belief.textColor === "white" ? "text-white/90" : "text-[#0B0B14]/85"
                  }`}
                >
                  {belief.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. What's Next Panel */}
      <div className="w-full bg-[#0B0B14] text-white rounded-[32px] sm:rounded-[36px] border-2 border-[#0B0B14] shadow-[10px_10px_0px_#5B3DF5] p-8 sm:p-12 md:p-14">
        <h3 className="text-3xl sm:text-4xl font-extrabold text-[#C8F751] tracking-[-0.04em] mb-4">
          {about.whatsNextTitle}
        </h3>
        <p className="text-base sm:text-lg text-white/90 leading-relaxed max-w-3xl">
          {about.whatsNextText}
        </p>
      </div>
    </div>
  );
}
