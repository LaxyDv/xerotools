import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus } from "lucide-react";
import { FaqItem } from "../../content";

interface AccordionProps {
  items: FaqItem[];
}

export function Accordion({ items }: AccordionProps) {
  // First item starts open by default
  const [openId, setOpenId] = useState<number | null>(items[0]?.id ?? 1);

  const toggleItem = (id: number) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="w-full max-w-[820px] mx-auto space-y-4">
      {items.map((item) => {
        const isOpen = openId === item.id;

        return (
          <div
            key={item.id}
            className="w-full bg-white rounded-2xl border-2 border-[#0B0B14] shadow-[6px_6px_0px_#0B0B14] transition-all duration-200 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleItem(item.id)}
              aria-expanded={isOpen}
              aria-controls={`faq-answer-${item.id}`}
              id={`faq-question-${item.id}`}
              className="w-full flex items-center justify-between p-5 sm:p-6 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5B3DF5] select-none"
            >
              <span className="font-extrabold text-base sm:text-lg text-[#0B0B14] pr-4 tracking-tight">
                {item.question}
              </span>

              {/* Lime circle button with plus icon rotating to cross */}
              <div
                className={`w-8 h-8 shrink-0 rounded-full bg-[#C8F751] border-2 border-[#0B0B14] flex items-center justify-center font-bold text-[#0B0B14] shadow-[2px_2px_0px_#0B0B14] transition-transform duration-300 ${
                  isOpen ? "rotate-45" : "rotate-0"
                }`}
              >
                <Plus className="w-4 h-4 stroke-[3]" />
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={`faq-answer-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-question-${item.id}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="px-5 sm:px-6 pb-6 pt-1 text-sm sm:text-base text-[#3B3D4D] font-medium leading-relaxed border-t border-[#0B0B14]/10">
                    <p>{item.answer}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
