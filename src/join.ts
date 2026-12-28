import { boundsOf, canConnect, inner, lookupIn, removeItems } from "./geometry";
import type { Box, Connector, Item, Items, Joined, Point } from "./model";

type Stroke = Extract<Item, { type: "stroke" }>;
export type Joining = { kind: "link" | "lines"; items: Items; id: string };

const away = (b: Box, p: Point) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));

/** Objeto al que llega un extremo: el de encima si lo toca, o el más cercano. Si está agrupado, el grupo entero. */
function aimed(items: Items, p: Point, reach: number): Joined | null {
  const lookup = lookupIn(items);
  let best: Item | null = null, d = reach;
  for (const i of items) {
    if (!canConnect(i)) continue;
    const far = away(boundsOf(i, lookup), p);
    if (far <= d) { best = i; d = far; }
  }
  return best && (best.group ? { item: best.id, whole: true } : { item: best.id });
}

const flip = (q: readonly number[]) => { const out: number[] = []; for (let n = q.length - 2; n >= 0; n -= 2) out.push(q[n], q[n + 1]); return out; };

/**
 * Qué se puede unir con una línea recién dibujada: dos objetos, si va de uno a otro, u otras líneas
 * iguales, si acaba donde empiezan o terminan. Los garabatos y la letra a mano no cuentan.
 */
export function joinable(items: Items, id: string, zoom: number, link: { id: string; color: string; width: number }): Joining | null {
  const s = items.find((i) => i.id === id);
  if (s?.type !== "stroke" || s.kind !== "pen") return null;
  const q = s.points, n = q.length;
  const a = { x: q[0], y: q[1] }, b = { x: q[n - 2], y: q[n - 1] };
  let long = 0;
  for (let k = 2; k < n; k += 2) long += Math.hypot(q[k] - q[k - 2], q[k + 1] - q[k - 1]);
  const straight = Math.hypot(a.x - b.x, a.y - b.y);
  if (straight * zoom < 48 || long > straight * 2.2) return null;

  const from = aimed(items, a, 28 / zoom), to = aimed(items, b, 28 / zoom);
  if (from && to && from.item !== to.item) {
    // Dentro de un mismo grupo, la unión va de objeto a objeto.
    const c: Connector = inner({ id: link.id, type: "connector", from, to, color: link.color, width: link.width }, lookupIn(items));
    return { kind: "link", id: c.id, items: items.map((i) => (i === s ? c : i)) };
  }

  const reach = 18 / zoom;
  let points: readonly number[] = q;
  const met: Stroke[] = [];
  for (const [end, first] of [[a, true], [b, false]] as const) {
    let hit: { o: Stroke; back: boolean } | null = null, d = reach;
    for (const o of items) {
      if (o === s || met.includes(o as Stroke) || o.type !== "stroke" || o.kind !== "pen" || o.color !== s.color || o.width !== s.width) continue;
      const m = o.points.length;
      const starts = Math.hypot(o.points[0] - end.x, o.points[1] - end.y), ends = Math.hypot(o.points[m - 2] - end.x, o.points[m - 1] - end.y);
      const near = Math.min(starts, ends);
      // La otra línea tiene que acabar en el extremo por el que se junta.
      if (near <= d) { d = near; hit = { o, back: first ? starts < ends : ends < starts }; }
    }
    if (!hit) continue;
    const other = hit.back ? flip(hit.o.points) : hit.o.points;
    points = first ? [...other, ...points] : [...points, ...other];
    met.push(hit.o);
  }
  if (!met.length) return null;
  // Si la otra línea vuelve hasta el principio, la figura queda cerrada.
  const m = points.length;
  if (met.length === 1 && Math.hypot(points[0] - points[m - 2], points[1] - points[m - 1]) <= reach) points = [...points, points[0], points[1]];
  // Se conserva la primera, con su sitio y su grupo.
  const keep = met[0];
  const rest = removeItems(items, new Set([id, ...met.slice(1).map((o) => o.id)]));
  return { kind: "lines", id: keep.id, items: rest.map((i) => (i.id === keep.id ? { ...keep, points: [...points] } : i)) };
}
