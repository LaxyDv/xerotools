import { siteContent } from "../../content";

export function Marquee() {
  const items = siteContent.home.marqueeItems;
  // Duplicate array 6 times for seamless looping
  const repeatedItems = [...items, ...items, ...items, ...items, ...items, ...items];

  return (
    <div className="w-full bg-[#0B0B14] py-4.5 border-y-2 border-[#0B0B14] overflow-hidden select-none my-8">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
        {repeatedItems.map((item, idx) => (
          <div key={idx} className="flex items-center gap-10 md:gap-14 mx-5 md:mx-7">
            <span className="text-xl md:text-2xl font-black text-[#C8F751] uppercase tracking-wide">
              {item}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
