import { siteContent } from "../content";
import { Badge } from "../components/common/Badge";
import { StickerHighlight } from "../components/common/StickerHighlight";
import { ToolRow } from "../components/features/ToolRow";

export function Features() {
  const { tools, features } = siteContent;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-16">
      {/* Header */}
      <div className="flex flex-col items-center text-center mb-12 sm:mb-20">
        <Badge className="mb-6">{features.badge}</Badge>

        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-[#0B0B14] tracking-[-0.04em] leading-[1.05] max-w-2xl">
          <span>{features.headlinePrefix}</span>
          <br />
          <StickerHighlight color="lime" className="mt-2">
            {features.headlineSticker}
          </StickerHighlight>
        </h1>
      </div>

      {/* Six Alternating Rows */}
      <div className="space-y-6 sm:space-y-12">
        {tools.map((tool, index) => (
          <ToolRow key={tool.id} tool={tool} index={index} />
        ))}
      </div>
    </div>
  );
}
