export const cropGuideOptions = [
  { value: "thirds", label: "Rule of thirds" },
  { value: "grid", label: "Grid (4 × 4)" },
  { value: "diagonal", label: "Diagonal" },
  { value: "triangles", label: "Triangles" },
  { value: "golden-ratio", label: "Golden ratio" },
  { value: "golden-spiral", label: "Golden spiral" },
  { value: "center", label: "Center" },
  { value: "none", label: "None" },
] as const;

export type CropGuide = (typeof cropGuideOptions)[number]["value"];
type VisibleCropGuide = Exclude<CropGuide, "none">;

const goldenRatio = (1 + Math.sqrt(5)) / 2;
const goldenHeight = 100 / goldenRatio;

type GuideLine = { x1: number; y1: number; x2: number; y2: number };
type GuideGeometry = { lines?: GuideLine[]; paths?: string[] };

function goldenSpiralPath() {
  const radii = Array.from(
    { length: 11 },
    (_, index) => 100 / goldenRatio ** (index + 1),
  );
  let x = 0;
  let y = radii[0];
  const commands = [`M ${x} ${y}`];

  radii.forEach((radius, index) => {
    const startAngle = ((180 + index * 90) * Math.PI) / 180;
    const endAngle = startAngle + Math.PI / 2;
    const centerX = x - radius * Math.cos(startAngle);
    const centerY = y - radius * Math.sin(startAngle);
    x = centerX + radius * Math.cos(endAngle);
    y = centerY + radius * Math.sin(endAngle);
    commands.push(`A ${radius} ${radius} 0 0 1 ${x} ${y}`);
  });

  return commands.join(" ");
}

const geometry: Record<VisibleCropGuide, GuideGeometry> = {
  thirds: {
    lines: [
      { x1: 100 / 3, y1: 0, x2: 100 / 3, y2: 100 },
      { x1: (100 * 2) / 3, y1: 0, x2: (100 * 2) / 3, y2: 100 },
      { x1: 0, y1: 100 / 3, x2: 100, y2: 100 / 3 },
      { x1: 0, y1: (100 * 2) / 3, x2: 100, y2: (100 * 2) / 3 },
    ],
  },
  grid: {
    lines: [
      { x1: 25, y1: 0, x2: 25, y2: 100 },
      { x1: 50, y1: 0, x2: 50, y2: 100 },
      { x1: 75, y1: 0, x2: 75, y2: 100 },
      { x1: 0, y1: 25, x2: 100, y2: 25 },
      { x1: 0, y1: 50, x2: 100, y2: 50 },
      { x1: 0, y1: 75, x2: 100, y2: 75 },
    ],
  },
  diagonal: {
    paths: ["M 0 0 L 100 100", "M 100 0 L 0 100"],
  },
  triangles: {
    paths: ["M 0 0 L 100 100", "M 0 100 L 70 30", "M 100 0 L 30 70"],
  },
  "golden-ratio": {
    lines: [
      { x1: 38.2, y1: 0, x2: 38.2, y2: 100 },
      { x1: 61.8, y1: 0, x2: 61.8, y2: 100 },
      { x1: 0, y1: 38.2, x2: 100, y2: 38.2 },
      { x1: 0, y1: 61.8, x2: 100, y2: 61.8 },
    ],
  },
  "golden-spiral": {},
  center: {
    lines: [
      { x1: 50, y1: 0, x2: 50, y2: 100 },
      { x1: 0, y1: 50, x2: 100, y2: 50 },
    ],
  },
};

export function CropGuideOverlay({
  guide,
  aspect = 1,
}: {
  guide: CropGuide;
  aspect?: number;
}) {
  if (guide === "none") return null;
  const selected = geometry[guide];
  const spiral = guide === "golden-spiral";
  const portraitSpiral = spiral && aspect < 1;
  const viewBox = spiral
    ? portraitSpiral
      ? `0 0 ${goldenHeight} 100`
      : `0 0 100 ${goldenHeight}`
    : "0 0 100 100";

  return (
    <svg
      className="crop-guide-overlay"
      viewBox={viewBox}
      preserveAspectRatio={spiral ? "xMidYMid meet" : "none"}
      aria-hidden="true"
    >
      {selected.lines?.map((line, index) => (
        <line key={index} {...line} />
      ))}
      {selected.paths?.map((path, index) => (
        <path key={index} d={path} />
      ))}
      {spiral && (
        <path
          d={goldenSpiralPath()}
          transform={
            portraitSpiral ? `matrix(0 1 -1 0 ${goldenHeight} 0)` : undefined
          }
        />
      )}
    </svg>
  );
}
