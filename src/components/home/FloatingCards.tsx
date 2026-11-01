import { useState, useRef, type MouseEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";

export function FloatingCards() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const shouldReduceMotion = useReducedMotion();

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || shouldReduceMotion) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMousePos({ x, y });
  };

  const handleMouseLeave = () => {
    setMousePos({ x: 0, y: 0 });
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full max-w-[500px] h-[380px] sm:h-[460px] mx-auto flex items-center justify-center"
    >
      {/* 1. Violet Card: Multi Downloader (tilted -8deg) */}
      <motion.div
        animate={
          shouldReduceMotion
            ? {}
            : {
                y: [0, -14, 0],
                x: mousePos.x * 20,
              }
        }
        transition={{
          y: {
            duration: 4.2,
            repeat: Infinity,
            ease: "easeInOut",
          },
        }}
        className="absolute top-4 left-2 sm:left-6 z-10"
      >
        <Link
          to="/tools/multi-downloader"
          className="block w-[180px] sm:w-[220px] p-6 sm:p-7 bg-[#5B3DF5] text-white border-2 border-[#0B0B14] rounded-[24px] sm:rounded-[28px] shadow-[8px_8px_0px_#0B0B14] rotate-[-8deg] hover:rotate-[-5deg] hover:scale-105 transition-all duration-300 select-none cursor-pointer"
        >
          <span className="block font-black text-xl sm:text-2xl leading-tight tracking-tight">
            Multi
            <br />
            Downloader
          </span>
        </Link>
      </motion.div>

      {/* 2. Lime Card: Background Remover (tilted +6deg) */}
      <motion.div
        animate={
          shouldReduceMotion
            ? {}
            : {
                y: [0, 16, 0],
                x: mousePos.x * -25,
              }
        }
        transition={{
          y: {
            duration: 4.8,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 0.8,
          },
        }}
        className="absolute top-16 sm:top-20 right-2 sm:right-4 z-20"
      >
        <Link
          to="/tools/bg-remover"
          className="block w-[190px] sm:w-[230px] p-6 sm:p-7 bg-[#C8F751] text-[#0B0B14] border-2 border-[#0B0B14] rounded-[24px] sm:rounded-[28px] shadow-[8px_8px_0px_#0B0B14] rotate-[6deg] hover:rotate-[3deg] hover:scale-105 transition-all duration-300 select-none cursor-pointer"
        >
          <span className="block font-black text-xl sm:text-2xl leading-tight tracking-tight">
            Background
            <br />
            Remover
          </span>
        </Link>
      </motion.div>

      {/* 3. Orange Card: Upscale to 4K (tilted -3deg) */}
      <motion.div
        animate={
          shouldReduceMotion
            ? {}
            : {
                y: [0, -12, 0],
                x: mousePos.x * 15,
              }
        }
        transition={{
          y: {
            duration: 4.5,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 1.6,
          },
        }}
        className="absolute bottom-6 sm:bottom-8 left-12 sm:left-20 z-30"
      >
        <Link
          to="/tools/upscaler"
          className="block w-[180px] sm:w-[220px] p-6 sm:p-7 bg-[#FF7A3D] text-[#0B0B14] border-2 border-[#0B0B14] rounded-[24px] sm:rounded-[28px] shadow-[8px_8px_0px_#0B0B14] rotate-[-3deg] hover:rotate-0 hover:scale-105 transition-all duration-300 select-none cursor-pointer"
        >
          <span className="block font-black text-xl sm:text-2xl leading-tight tracking-tight">
            Upscale
            <br />
            to 4K
          </span>
        </Link>
      </motion.div>
    </div>
  );
}
