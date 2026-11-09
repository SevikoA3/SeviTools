import { transformPoint, type Transform, type Clip } from "./project";
export interface Guide {
  axis: "x" | "y";
  value: number;
}
export function rotatedBounds(t: Transform) {
  const corners = [
    [0, 0],
    [t.width, 0],
    [0, t.height],
    [t.width, t.height],
  ].map(([x, y]) => transformPoint(t, x, y));
  const left = Math.min(...corners.map((p) => p.x)),
    right = Math.max(...corners.map((p) => p.x)),
    top = Math.min(...corners.map((p) => p.y)),
    bottom = Math.max(...corners.map((p) => p.y));
  return {
    left,
    right,
    top,
    bottom,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  };
}
function targets(width: number, height: number, other: Transform[]) {
  const bounds = other.map(rotatedBounds);
  return {
    x: [0, width / 2, width, ...bounds.flatMap((b) => [b.left, b.cx, b.right])],
    y: [
      0,
      height / 2,
      height,
      ...bounds.flatMap((b) => [b.top, b.cy, b.bottom]),
    ],
  };
}
function nearest(values: number[], targets: number[], tolerance: number) {
  let best: { delta: number; target: number } | undefined;
  for (const value of values)
    for (const target of targets) {
      const delta = target - value;
      if (
        Math.abs(delta) <= tolerance &&
        (!best || Math.abs(delta) < Math.abs(best.delta))
      )
        best = { delta, target };
    }
  return best;
}
export function snapMove(
  t: Transform,
  width: number,
  height: number,
  other: Transform[],
  tx: number,
  ty: number,
) {
  const b = rotatedBounds(t),
    points = targets(width, height, other),
    x = nearest([b.left, b.cx, b.right], points.x, tx),
    y = nearest([b.top, b.cy, b.bottom], points.y, ty);
  const guides: Guide[] = [];
  if (x) guides.push({ axis: "x", value: x.target });
  if (y) guides.push({ axis: "y", value: y.target });
  return {
    transform: { ...t, x: t.x + (x?.delta ?? 0), y: t.y + (y?.delta ?? 0) },
    guides,
  };
}
export function snapTime(
  start: number,
  length: number,
  targets: number[],
  tolerance: number,
) {
  const result = nearest([start, start + length], targets, tolerance);
  return {
    value: result ? Math.max(0, start + result.delta) : start,
    target: result?.target,
  };
}
export function timelineTargets(
  clips: Clip[],
  selected: Clip,
  playhead: number,
) {
  return [
    0,
    playhead,
    ...clips
      .filter(
        (c) =>
          c.id !== selected.id && (!selected.link || c.link !== selected.link),
      )
      .flatMap((c) => [c.start, c.start + c.out - c.in]),
  ];
}
export function snapAngle(degrees: number) {
  const stop = Math.round(degrees / 15) * 15;
  return Math.abs(stop - degrees) <= 3 ? stop : degrees;
}
export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export interface FrameContact {
  corner: { x: number; y: number };
  from: { x: number; y: number };
  to: { x: number; y: number };
}
function frameCorners(width: number, height: number) {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}
function localPoint(t: Transform, p: { x: number; y: number }) {
  const a = (t.rotation * Math.PI) / 180,
    dx = p.x - t.x - t.width / 2,
    dy = p.y - t.y - t.height / 2;
  return {
    x: dx * Math.cos(a) + dy * Math.sin(a),
    y: -dx * Math.sin(a) + dy * Math.cos(a),
  };
}
/** Rectangle coverage only; alpha already present in the source is not changed. */
export function coversFrame(t: Transform, width: number, height: number) {
  return frameCorners(width, height).every((p) => {
    const local = localPoint(t, p);
    return (
      Math.abs(local.x) <= t.width / 2 + 1e-7 &&
      Math.abs(local.y) <= t.height / 2 + 1e-7
    );
  });
}
function frameContacts(
  t: Transform,
  width: number,
  height: number,
): FrameContact[] {
  const result: FrameContact[] = [];
  for (const corner of frameCorners(width, height)) {
    const p = localPoint(t, corner);
    for (const sign of [-1, 1]) {
      if (
        Math.abs(p.x - (sign * t.width) / 2) < 1e-6 &&
        Math.abs(p.y) <= t.height / 2 + 1e-6
      )
        result.push({
          corner,
          from: transformPoint(t, ((sign + 1) * t.width) / 2, 0),
          to: transformPoint(t, ((sign + 1) * t.width) / 2, t.height),
        });
      if (
        Math.abs(p.y - (sign * t.height) / 2) < 1e-6 &&
        Math.abs(p.x) <= t.width / 2 + 1e-6
      )
        result.push({
          corner,
          from: transformPoint(t, 0, ((sign + 1) * t.height) / 2),
          to: transformPoint(t, t.width, ((sign + 1) * t.height) / 2),
        });
    }
  }
  return result;
}
function resizeAxes(handle: ResizeHandle) {
  return {
    sx: handle.includes("w") ? -1 : handle.includes("e") ? 1 : 0,
    sy: handle.includes("n") ? -1 : handle.includes("s") ? 1 : 0,
  };
}
export function resizeFromDelta(
  t: Transform,
  dx: number,
  dy: number,
  ratio: boolean,
  handle: ResizeHandle = "se",
  centered = false,
): Transform {
  const a = (t.rotation * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  const { sx, sy } = resizeAxes(handle),
    lx = (dx * cos + dy * sin) * (centered ? 2 : 1),
    ly = (-dx * sin + dy * cos) * (centered ? 2 : 1);
  let width = Math.max(1, t.width + sx * lx),
    height = Math.max(1, t.height + sy * ly);
  if (ratio) {
    const scaleX = (sx * lx) / t.width,
      scaleY = (sy * ly) / t.height,
      change =
        sx && (!sy || Math.abs(scaleX) >= Math.abs(scaleY)) ? scaleX : scaleY,
      scale = Math.max(1 / t.width, 1 / t.height, 1 + change);
    width = t.width * scale;
    height = t.height * scale;
  }
  const dw = width - t.width,
    dh = height - t.height;
  return {
    ...t,
    width,
    height,
    x: t.x + (centered ? -dw / 2 : (cos * sx * dw - sin * sy * dh - dw) / 2),
    y: t.y + (centered ? -dh / 2 : (sin * sx * dw + cos * sy * dh - dh) / 2),
  };
}
export function snapResize(
  t: Transform,
  width: number,
  height: number,
  other: Transform[],
  tx: number,
  ty: number,
  ratio: boolean,
  handle: ResizeHandle = "se",
  centered = false,
) {
  const { sx, sy } = resizeAxes(handle),
    corner = transformPoint(
      t,
      (t.width * (1 + sx)) / 2,
      (t.height * (1 + sy)) / 2,
    ),
    points = targets(width, height, other),
    x = nearest([corner.x], points.x, tx),
    y = nearest([corner.y], points.y, ty),
    guides: Guide[] = [];
  let dx = x?.delta ?? 0,
    dy = y?.delta ?? 0;
  if (ratio || !sx || !sy) {
    const a = (t.rotation * Math.PI) / 180,
      r = ratio ? t.height / t.width : 1,
      fx = Math.cos(a) * sx - Math.sin(a) * sy * r,
      fy = Math.sin(a) * sx + Math.cos(a) * sy * r,
      canX = x && Math.abs(fx) > 0.0001,
      canY = y && Math.abs(fy) > 0.0001;
    const useX =
      canX && (!canY || Math.abs(x.delta) / tx <= Math.abs(y.delta) / ty);
    const dw = useX ? x.delta / fx : canY ? y.delta / fy : 0;
    dx = dw * fx;
    dy = dw * fy;
    if (useX) guides.push({ axis: "x", value: x.target });
    else if (canY) guides.push({ axis: "y", value: y.target });
  } else {
    if (x) guides.push({ axis: "x", value: x.target });
    if (y) guides.push({ axis: "y", value: y.target });
  }
  const transform = resizeFromDelta(t, dx, dy, ratio, handle, centered),
    actual = transformPoint(
      transform,
      (transform.width * (1 + sx)) / 2,
      (transform.height * (1 + sy)) / 2,
    );
  // A minimum-size clamp or constrained side must not show a guide it did not reach.
  const correction = Math.hypot(
    (actual.x - corner.x) / tx,
    (actual.y - corner.y) / ty,
  );
  const within = !(ratio || !sx || !sy) || correction <= 1;
  const aligned = {
    transform: within ? transform : t,
    guides: within
      ? guides.filter((g) => Math.abs(actual[g.axis] - g.value) < 0.001)
      : [],
    contacts: [] as FrameContact[],
  };
  // Solve edge/corner contact in media-local coordinates. The opposite anchor
  // (or Shift's center) stays fixed even when the rectangle is rotated.
  if (Math.abs(Math.sin((2 * t.rotation * Math.PI) / 180)) < 1e-7)
    return aligned;
  const angle = (t.rotation * Math.PI) / 180,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  let best:
    | {
        transform: Transform;
        contacts: FrameContact[];
        score: number;
        covered: boolean;
      }
    | undefined;
  for (const corner of frameCorners(width, height)) {
    const p = localPoint(t, corner);
    for (const axis of ["x", "y"] as const)
      for (const sign of [-1, 1]) {
        const direction = axis === "x" ? sx : sy;
        if (!ratio && !direction) continue;
        const derivative = ((centered ? 0 : direction) + sign) / 2;
        if (Math.abs(derivative) < 1e-7) continue;
        const change =
          (p[axis] - (sign * (axis === "x" ? t.width : t.height)) / 2) /
          derivative;
        const dw =
          axis === "x" ? change : ratio ? (change * t.width) / t.height : 0;
        const dh =
          axis === "y" ? change : ratio ? (change * t.height) / t.width : 0;
        if (t.width + dw < 1 || t.height + dh < 1) continue;
        const candidate = {
          ...t,
          width: t.width + dw,
          height: t.height + dh,
          x:
            t.x +
            (centered ? -dw / 2 : (cos * sx * dw - sin * sy * dh - dw) / 2),
          y:
            t.y +
            (centered ? -dh / 2 : (sin * sx * dw + cos * sy * dh - dh) / 2),
        };
        const next = transformPoint(
          candidate,
          (candidate.width * (1 + sx)) / 2,
          (candidate.height * (1 + sy)) / 2,
        );
        const score = Math.hypot(
          (next.x - cornerPosition(t, sx, sy).x) / tx,
          (next.y - cornerPosition(t, sx, sy).y) / ty,
        );
        if (score > 1) continue;
        const contacts = frameContacts(candidate, width, height);
        if (!contacts.length) continue;
        const covered = coversFrame(candidate, width, height);
        if (
          !best ||
          score < best.score - 1e-8 ||
          (Math.abs(score - best.score) < 1e-8 && covered && !best.covered)
        )
          best = { transform: candidate, contacts, score, covered };
      }
  }
  return best && (!aligned.guides.length || best.score <= correction + 1e-8)
    ? { transform: best.transform, guides: [], contacts: best.contacts }
    : aligned;
}
function cornerPosition(t: Transform, sx: number, sy: number) {
  return transformPoint(t, (t.width * (1 + sx)) / 2, (t.height * (1 + sy)) / 2);
}
