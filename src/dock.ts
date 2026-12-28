import type { Box } from "./model";

export type Dock = "bottom" | "top" | "left" | "right";
export const DOCKS: readonly Dock[] = ["bottom", "left", "top", "right"];
export const upright = (d: Dock) => d === "left" || d === "right";

/** Separación con lo que tenga cerca. */
const GAP = 12;
/** Márgenes, separadores y asa: lo que ocupa la barra además de los botones. */
export const EXTRA = 46;
const SMALL = 30;

export type Bar = Box & { /** Lado del botón a lo largo de la barra. */ size: number; labels: boolean };

/**
 * Coloca la barra en su lado de la zona libre. Si algo ocupa parte de ese lado, se encoge y se centra en
 * el hueco mayor; si no queda hueco para todos los botones, se aparta hacia dentro.
 */
export function fitBar(dock: Dock, area: Box, blocks: readonly Box[], count: number): Bar {
  const tall = upright(dock), far = dock === "bottom" || dock === "right";
  const [from, to] = tall ? [area.y, area.y + area.h] : [area.x, area.x + area.w];
  const [near, edge] = tall ? [area.x, area.x + area.w] : [area.y, area.y + area.h];
  const span = (b: Box) => (tall ? { a: b.y, b: b.y + b.h, c: b.x, d: b.x + b.w } : { a: b.x, b: b.x + b.w, c: b.y, d: b.y + b.h });
  const shape = (room: number) => {
    const fit = Math.floor((room - EXTRA) / count), labels = fit >= (tall ? 48 : 58);
    const size = labels ? Math.min(fit, tall ? 56 : 64) : Math.max(SMALL, Math.min(fit, 44));
    return { size, labels, cross: labels ? (tall ? 72 : 64) : 48 };
  };
  const strip = shape(to - from).cross + GAP;
  const inWay = blocks.filter((b) => b.w > 0 && b.h > 0).map(span)
    .filter((s) => s.b > from && s.a < to && (far ? s.d > edge - strip : s.c < near + strip)).sort((p, q) => p.a - q.a);
  let start = from, best = { a: from, b: from };
  for (const s of [...inWay, { a: to + GAP, b: to }]) {
    if (s.a - GAP - start > best.b - best.a) best = { a: start, b: Math.min(to, s.a - GAP) };
    start = Math.max(start, s.b + GAP);
  }
  let inset = 0;
  if (best.b - best.a < SMALL * count + EXTRA) {
    best = { a: from, b: to };
    inset = Math.max(0, ...inWay.map((s) => (far ? edge - s.c : s.d - near) + GAP));
  }
  const { size, labels, cross } = shape(best.b - best.a), long = size * count + EXTRA;
  const along = Math.round((best.a + best.b - long) / 2), across = far ? edge - cross - inset : near + inset;
  return tall ? { x: across, y: along, w: cross, h: long, size, labels } : { x: along, y: across, w: long, h: cross, size, labels };
}

/** Lado de la zona que queda más cerca de un punto. */
export function nearestDock(p: { x: number; y: number }, area: Box): Dock {
  const x = (p.x - area.x) / area.w, y = (p.y - area.y) / area.h;
  const far: [Dock, number][] = [["bottom", 1 - y], ["top", y], ["left", x], ["right", 1 - x]];
  return far.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}
