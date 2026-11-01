import type { ReactNode } from "react";

interface BadgeProps {
  children?: ReactNode;
  className?: string;
}

export function Badge({ children = "POWERED BY XQD", className = "" }: BadgeProps) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 bg-[#0B0B14] text-[#C8F751] font-mono text-[11px] font-bold tracking-wider rounded-md border-2 border-[#0B0B14] shadow-[3px_3px_0px_#0B0B14] uppercase select-none ${className}`}
    >
      <span>{children}</span>
    </div>
  );
}
