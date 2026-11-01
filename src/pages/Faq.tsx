import { siteContent } from "../content";
import { Badge } from "../components/common/Badge";
import { StickerHighlight } from "../components/common/StickerHighlight";
import { Accordion } from "../components/faq/Accordion";

export function Faq() {
  const { faq } = siteContent;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-16">
      {/* Centered Header */}
      <div className="flex flex-col items-center text-center mb-12 sm:mb-16">
        <Badge className="mb-6">{faq.badge}</Badge>

        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-[#0B0B14] tracking-[-0.04em] leading-[1.05] max-w-2xl mb-4">
          <span>{faq.headlinePrefix}</span>
          <br />
          <StickerHighlight color="lime" className="mt-2">
            {faq.headlineSticker}
          </StickerHighlight>
        </h1>

        <p className="text-lg sm:text-xl text-[#3B3D4D] font-medium max-w-lg">
          {faq.subtext}
        </p>
      </div>

      {/* Accordion */}
      <Accordion items={faq.items} />
    </div>
  );
}
