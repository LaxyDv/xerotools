import { Download, Image, Maximize2, Send, MessageCircle, Layers } from "lucide-react";

interface BrowserMockProps {
  iconType: "download" | "image" | "maximize" | "send" | "message-circle" | "layers";
  className?: string;
}

export function BrowserMock({ iconType, className = "" }: BrowserMockProps) {
  const renderIcon = () => {
    switch (iconType) {
      case "download":
        return <Download className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      case "image":
        return <Image className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      case "maximize":
        return <Maximize2 className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      case "send":
        return <Send className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      case "message-circle":
        return <MessageCircle className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      case "layers":
        return <Layers className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14] stroke-[2.2]" />;
      default:
        return <Download className="w-10 h-10 sm:w-12 sm:h-12 text-[#0B0B14]" />;
    }
  };

  return (
    <div
      className={`w-full max-w-[420px] bg-white rounded-2xl border-2 border-[#0B0B14] shadow-[4px_4px_0px_#0B0B14] overflow-hidden ${className}`}
    >
      {/* Browser window top bar with 3 dots */}
      <div className="flex items-center gap-1.5 px-4 py-3 border-b-2 border-[#0B0B14] bg-white">
        <span className="w-2.5 h-2.5 rounded-full bg-[#0B0B14]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#0B0B14]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#0B0B14]" />
      </div>

      {/* Browser canvas body */}
      <div className="py-10 sm:py-14 px-6 flex flex-col items-center justify-center">
        <div className="p-3 mb-2">{renderIcon()}</div>

        {/* Placeholder bars */}
        <div className="w-32 sm:w-40 h-2 bg-[#D9DCE2] rounded-full mt-2" />
        <div className="w-44 sm:w-56 h-2 bg-[#E6E9EE] rounded-full mt-2" />
      </div>
    </div>
  );
}
