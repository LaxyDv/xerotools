import { ToolItem } from "../../content";
import { Link } from "react-router-dom";

interface ToolCardProps {
  key?: string;
  tool: ToolItem;
}

export function ToolCard({ tool }: ToolCardProps) {
  const getCardClasses = () => {
    switch (tool.color) {
      case "violet":
        return "bg-[#5B3DF5] text-white border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "lime":
        return "bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "white":
        return "bg-white text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "orange":
        return "bg-[#FF7A3D] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      case "black":
        return "bg-[#0B0B14] text-white border-2 border-[#0B0B14] shadow-[8px_8px_0px_#5B3DF5] hover:shadow-[12px_12px_0px_#5B3DF5]";
      case "pink":
        return "bg-[#FFB8E0] text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14] hover:shadow-[12px_12px_0px_#0B0B14]";
      default:
        return "bg-white text-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
    }
  };

  const colSpanClass = tool.colSpan === 2 ? "md:col-span-2" : "col-span-1";

  return (
    <Link
      to={tool.path}
      className={`group rounded-[28px] p-7 sm:p-9 flex flex-col justify-between transition-all duration-200 hover:-translate-x-1 hover:-translate-y-1 relative cursor-pointer block no-underline focus:outline-none focus:ring-4 focus:ring-[#5B3DF5]/40 ${colSpanClass} ${getCardClasses()}`}
    >
      <div>
        {/* Header row: Number and optional HOT badge */}
        <div className="flex items-center justify-between mb-8">
          <span
            className={`font-mono text-xs font-bold ${
              tool.textColor === "white" ? "text-white/80" : "text-[#0B0B14]/80"
            }`}
          >
            {tool.number}
          </span>

          {tool.isHot && (
            <span className="bg-[#C8F751] text-[#0B0B14] font-mono text-[11px] font-black tracking-wider px-2.5 py-0.5 rounded-full border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14]">
              HOT
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">
          {tool.name}
        </h3>

        {/* Description */}
        <p
          className={`text-base sm:text-lg leading-relaxed max-w-lg mb-8 ${
            tool.textColor === "white" ? "text-white/90" : "text-[#0B0B14]/85"
          }`}
        >
          {tool.description}
        </p>
      </div>

      {/* Action: White button for Multi Downloader, or underlined Launch link */}
      <div>
        {tool.id === "multi-downloader" ? (
          <span
            className="inline-flex items-center justify-center px-6 py-3 bg-white text-[#0B0B14] font-bold rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] group-hover:translate-x-[-2px] group-hover:translate-y-[-2px] group-hover:shadow-[6px_6px_0px_#0B0B14] transition-all"
          >
            {tool.buttonText}
          </span>
        ) : (
          <span
            className={`font-bold text-base tracking-tight underline underline-offset-4 decoration-2 group-hover:opacity-80 transition-opacity inline-flex items-center ${
              tool.textColor === "white" ? "text-white decoration-white" : "text-[#0B0B14] decoration-[#0B0B14]"
            }`}
          >
            {tool.buttonText}
          </span>
        )}
      </div>
    </Link>
  );
}
