import type { ReactNode } from "react";

interface StickerHighlightProps {
  children: ReactNode;
  className?: string;
  color?: "lime" | "violet" | "pink" | "orange";
  rotate?: string;
}

export function StickerHighlight({
  children,
  className = "",
  color = "lime",
  rotate = "-rotate-[1.5deg]",
}: StickerHighlightProps) {
  const bgClass = {
    lime: "bg-[#C8F751] text-[#0B0B14]",
    violet: "bg-[#5B3DF5] text-white",
    pink: "bg-[#FFB8E0] text-[#0B0B14]",
    orange: "bg-[#FF7A3D] text-[#0B0B14]",
  }[color];

  return (
    <span
      className={`inline-block px-3 sm:px-4 py-0.5 sm:py-1 rounded-xl sm:rounded-2xl font-extrabold ${bgClass} ${rotate} transition-transform duration-200 hover:rotate-0 select-none ${className}`}
    >
      {children}
    </span>
  );
}
