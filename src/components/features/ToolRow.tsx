import { ToolItem } from "../../content";
import { BrowserMock } from "../common/BrowserMock";
import { Link } from "react-router-dom";

interface ToolRowProps {
  key?: string;
  tool: ToolItem;
  index: number;
}

export function ToolRow({ tool, index }: ToolRowProps) {
  // Alternating layout: even indices (0, 2, 4) have mock on left; odd (1, 3, 5) have mock on right
  const isMockLeft = index % 2 === 0;

  const getContainerBg = () => {
    switch (tool.color) {
      case "violet":
        return "bg-[#5B3DF5] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
      case "lime":
        return "bg-[#C8F751] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
      case "white":
        return "bg-white border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
      case "orange":
        return "bg-[#FF7A3D] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
      case "black":
        return "bg-[#0B0B14] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#5B3DF5]";
      case "pink":
        return "bg-[#FFB8E0] border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
      default:
        return "bg-white border-2 border-[#0B0B14] shadow-[8px_8px_0px_#0B0B14]";
    }
  };

  const getNumberChipBg = () => {
    switch (tool.color) {
      case "violet":
        return "bg-[#5B3DF5] text-white";
      case "lime":
        return "bg-[#C8F751] text-[#0B0B14]";
      case "white":
        return "bg-white text-[#0B0B14]";
      case "orange":
        return "bg-[#FF7A3D] text-[#0B0B14]";
      case "black":
        return "bg-[#0B0B14] text-white";
      case "pink":
        return "bg-[#FFB8E0] text-[#0B0B14]";
      default:
        return "bg-[#5B3DF5] text-white";
    }
  };

  const MockVisual = (
    <Link
      to={tool.path}
      className={`w-full rounded-[28px] p-6 sm:p-10 flex items-center justify-center transition-transform duration-300 hover:scale-[1.01] cursor-pointer block ${getContainerBg()}`}
    >
      <BrowserMock iconType={tool.iconType} />
    </Link>
  );

  const TextContent = (
    <div className="flex flex-col items-start justify-center py-4">
      {/* Mono number chip */}
      <div
        className={`px-3 py-1 font-mono text-xs font-bold rounded-lg border-2 border-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] mb-4 ${getNumberChipBg()}`}
      >
        {tool.number}
      </div>

      <h3 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B14] tracking-[-0.04em] mb-4">
        {tool.name}
      </h3>

      <p className="text-base sm:text-lg text-[#3B3D4D] leading-relaxed mb-6 max-w-lg">
        {tool.featureDescription || tool.description}
      </p>

      <Link
        to={tool.path}
        className="px-6 py-2.5 bg-[#0B0B14] text-white font-bold rounded-xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#5B3DF5] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0px_#5B3DF5] transition-all cursor-pointer inline-flex items-center"
      >
        Open Tool
      </Link>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center py-6 sm:py-10">
      {isMockLeft ? (
        <>
          <div className="order-1">{MockVisual}</div>
          <div className="order-2">{TextContent}</div>
        </>
      ) : (
        <>
          <div className="order-2 lg:order-1">{TextContent}</div>
          <div className="order-1 lg:order-2">{MockVisual}</div>
        </>
      )}
    </div>
  );
}
