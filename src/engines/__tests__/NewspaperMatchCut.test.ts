import { NewspaperMatchCut, AspectRatioType } from "../NewspaperMatchCut";

export interface TestResult {
  aspect: AspectRatioType;
  textLengthCategory: "short" | "medium" | "max30";
  text: string;
  passed: boolean;
  aspectRatioMatch: boolean;
  details: string;
}

export function runNewspaperMatchCutTests(): { success: boolean; results: TestResult[] } {
  let canvas: HTMLCanvasElement;
  if (typeof document !== "undefined") {
    canvas = document.createElement("canvas");
  } else {
    canvas = {
      width: 270,
      height: 480,
      style: {},
      getContext: () => ({
        clearRect: () => {},
        fillRect: () => {},
        fillText: () => {},
        strokeText: () => {},
        measureText: (text: string) => ({ width: text.length * 8 }),
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
        fill: () => {},
        save: () => {},
        restore: () => {},
        drawImage: () => {},
      }),
    } as any;
  }

  const engine = new NewspaperMatchCut(canvas);

  const aspects: AspectRatioType[] = ["9:16", "4:5", "1:1", "16:9"];
  const testTexts = [
    { category: "short" as const, text: "HI" },
    { category: "medium" as const, text: "PLOT TWIST" },
    { category: "max30" as const, text: "SUPER LONG HEADLINE TEXT 30 CHARS" },
  ];

  const results: TestResult[] = [];
  let allPassed = true;

  for (const aspect of aspects) {
    for (const item of testTexts) {
      engine.setOptions({
        aspect,
        text: item.text,
      });

      const expectedRatioVal = aspect === "9:16" ? 9/16 : aspect === "4:5" ? 4/5 : aspect === "1:1" ? 1/1 : 16/9;
      const actualRatioVal = canvas.width / canvas.height;
      const aspectRatioMatch = Math.abs(actualRatioVal - expectedRatioVal) < 0.01;

      const passed = aspectRatioMatch;
      if (!passed) allPassed = false;

      results.push({
        aspect,
        textLengthCategory: item.category,
        text: item.text,
        passed,
        aspectRatioMatch,
        details: `Aspect: ${aspect}, Resolution: ${canvas.width}x${canvas.height}`,
      });
    }
  }

  engine.pause();
  return { success: allPassed, results };
}
