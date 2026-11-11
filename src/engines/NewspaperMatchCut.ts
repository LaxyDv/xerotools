export type AspectRatioType = "9:16" | "4:5" | "1:1" | "16:9";

export interface NewspaperOptions {
  text: string;
  highlightColor: string;
  aspect: AspectRatioType;
  duration: number; // in seconds
  speed: number; // speed multiplier (1 to 2)
}

const HEADLINES = [
  "OFFICIALS DENY LINK TO {text}",
  "REPORT: {text} SURGES NATIONWIDE",
  "NEIGHBORS SPLIT OVER {text}",
  "EXPERTS CONFIRM {text} IS BACK",
  "{text} WINS TOP HONORS",
  "BREAKING: {text} CREATES STIR",
  "NEW STUDY EXAMINES {text}",
  "CONTROVERSY SURROUNDS {text}"
];

const LOREM_WORDS = [
  "lorem", "ipsum", "dolor", "sit", "amet", "consectetur", "adipiscing", "elit",
  "sed", "do", "eiusmod", "tempor", "incididunt", "ut", "labore", "et", "dolore",
  "magna", "aliqua", "ut", "enim", "ad", "minim", "veniam", "quis", "nostrud"
];

export class NewspaperMatchCut {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private pages: HTMLCanvasElement[] = [];
  private isPlaying: boolean = false;
  private options: NewspaperOptions;
  private animId: number | null = null;
  private lastCutTime: number = 0;
  private currentPageIdx: number = 0;

  constructor(canvasElement: HTMLCanvasElement) {
    this.canvas = canvasElement;
    const ctx = canvasElement.getContext("2d");
    if (!ctx) throw new Error("Canvas context 2d not supported");
    this.ctx = ctx;

    this.options = {
      text: "PLOT TWIST",
      highlightColor: "#facc15",
      aspect: "9:16",
      duration: 3,
      speed: 1.0,
    };

    this.updateCanvasDimensions();
    this.prerenderPages();
    this.drawCurrentPage();
  }

  public setOptions(newOptions: Partial<NewspaperOptions>) {
    const aspectChanged = newOptions.aspect && newOptions.aspect !== this.options.aspect;
    const textChanged = newOptions.text !== undefined && newOptions.text !== this.options.text;
    const colorChanged = newOptions.highlightColor && newOptions.highlightColor !== this.options.highlightColor;

    this.options = { ...this.options, ...newOptions };

    if (aspectChanged) {
      this.updateCanvasDimensions();
    }

    if (aspectChanged || textChanged || colorChanged) {
      this.prerenderPages();
      this.currentPageIdx = 0;
      this.drawCurrentPage();
    }
  }

  // Small preview resolution (max 480px on shortest side)
  private getDimensions(): { width: number; height: number } {
    switch (this.options.aspect) {
      case "9:16":
        return { width: 270, height: 480 };
      case "4:5":
        return { width: 384, height: 480 };
      case "1:1":
        return { width: 480, height: 480 };
      case "16:9":
        return { width: 854, height: 480 };
      default:
        return { width: 270, height: 480 };
    }
  }

  private updateCanvasDimensions() {
    const { width, height } = this.getDimensions();
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.style.aspectRatio = this.options.aspect.replace(":", "/");
  }

  // Pre-render 6 simple page variations ONCE to offscreen canvases
  private prerenderPages() {
    this.pages = [];
    const { width, height } = this.getDimensions();
    const baseFontSize = Math.min(width, height) * 0.05;
    const userText = (this.options.text || "PLOT TWIST").toUpperCase();

    for (let p = 0; p < 6; p++) {
      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const oCtx = offscreen.getContext("2d");
      if (!oCtx) continue;

      // 1. Beige Background
      oCtx.fillStyle = "#F5F0E6";
      oCtx.fillRect(0, 0, width, height);

      // 2. Newspaper Top Header
      oCtx.fillStyle = "#1e293b";
      oCtx.font = `bold ${Math.round(baseFontSize * 0.9)}px Georgia, serif`;
      oCtx.textAlign = "center";
      oCtx.fillText("THE DAILY GAZETTE", width / 2, baseFontSize * 1.5);

      // Header line
      oCtx.lineWidth = 1;
      oCtx.strokeStyle = "#334155";
      oCtx.beginPath();
      oCtx.moveTo(15, baseFontSize * 1.8);
      oCtx.lineTo(width - 15, baseFontSize * 1.8);
      oCtx.stroke();

      // 3. Headline containing user text
      const headlineTemplate = HEADLINES[p % HEADLINES.length];
      const headlineStr = headlineTemplate.replace("{text}", userText);

      oCtx.font = `bold ${Math.round(baseFontSize * 1.1)}px Georgia, serif`;
      oCtx.textAlign = "center";
      const headlineY = height / 2 - baseFontSize * 0.5;

      // Highlight rectangle around user's keyword
      const kwIdx = headlineStr.indexOf(userText);
      if (kwIdx !== -1) {
        const textMetrics = oCtx.measureText(userText);
        const kwWidth = textMetrics.width;
        const kwX = width / 2 - kwWidth / 2;

        oCtx.fillStyle = this.options.highlightColor || "#facc15";
        oCtx.fillRect(kwX - 6, headlineY - baseFontSize * 0.9, kwWidth + 12, baseFontSize * 1.3);
      }

      // Draw headline text
      oCtx.fillStyle = "#0f172a";
      oCtx.fillText(headlineStr, width / 2, headlineY);

      // 4. Lorem Ipsum columns
      const cols = width > 500 ? 3 : 2;
      const colWidth = (width - 30 - (cols - 1) * 10) / cols;
      oCtx.font = `${Math.round(baseFontSize * 0.45)}px Georgia, serif`;
      oCtx.fillStyle = "#475569";
      oCtx.textAlign = "left";

      for (let c = 0; c < cols; c++) {
        const colX = 15 + c * (colWidth + 10);
        let curY = headlineY + baseFontSize * 1.2;
        while (curY < height - 20) {
          let line = "";
          while (line.length < 25) {
            line += LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)] + " ";
          }
          oCtx.fillText(line.trim(), colX, curY);
          curY += baseFontSize * 0.6;
        }
      }

      this.pages.push(offscreen);
    }
  }

  private drawCurrentPage() {
    if (this.pages.length === 0) return;
    const pageCanvas = this.pages[this.currentPageIdx % this.pages.length];
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(pageCanvas, 0, 0);
  }

  public play() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastCutTime = performance.now();

    const intervalMs = Math.max(80, 180 / (this.options.speed || 1.0));

    const loop = (now: number) => {
      if (!this.isPlaying) return;

      if (now - this.lastCutTime >= intervalMs) {
        this.lastCutTime = now;
        this.currentPageIdx = Math.floor(Math.random() * this.pages.length);
        this.drawCurrentPage();
      }

      this.animId = requestAnimationFrame(loop);
    };

    this.animId = requestAnimationFrame(loop);
  }

  public pause() {
    this.isPlaying = false;
    if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    // Show final sharp highlighted page on pause
    this.currentPageIdx = 0;
    this.drawCurrentPage();
  }
}

export default NewspaperMatchCut;
