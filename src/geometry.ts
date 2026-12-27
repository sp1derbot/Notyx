import type { Box, Camera, Connector, End, Item, Items, Joined, Point } from "./model";

type Group = { box: Box; ids: string[] };
export type Lookup = ((id: string) => Item | undefined) & { group?: (id: string) => Group | undefined };

export const lookupIn = (items: Items): Lookup => {
  const map = new Map(items.map((i) => [i.id, i]));
  const find: Lookup = (id) => map.get(id);
  let groups: Map<string, Group> | null = null;
  find.group = (id) => {
    if (!groups) {
      const members = new Map<string, Item[]>();
      // Las uniones no cuentan: su sitio puede depender del propio grupo.
      for (const i of items) if (i.group && i.type !== "connector") members.set(i.group, [...(members.get(i.group) ?? []), i]);
      groups = new Map([...members].map(([g, list]) => [g, { box: union(list.map((i) => boundsOf(i, find)))!, ids: list.map((i) => i.id) }]));
    }
    return groups.get(id);
  };
  return find;
};

/** Caja de la que sale una unión: la del objeto, la del grupo entero o un punto sin tamaño. */
export function endBox(e: End, lookup: Lookup): Box {
  if (!("item" in e)) return { ...e, w: 0, h: 0 };
  const i = lookup(e.item);
  if (!i || i.type === "connector") return { x: 0, y: 0, w: 0, h: 0 };
  return (e.whole && i.group && lookup.group?.(i.group)?.box) || boundsOf(i, lookup);
}

/** Lo elegido, si se puede unir como una sola cosa: un objeto o un grupo. */
export function blockOf(picked: Items): Joined | null {
  const [first] = picked;
  if (picked.length === 1) return canConnect(first) ? { item: first.id } : null;
  if (!first?.group || picked.some((i) => i.group !== first.group)) return null;
  const own = picked.find(canConnect) ?? picked.find((i) => i.type !== "connector");
  return own ? { item: own.id, whole: true } : null;
}

/** Si los dos extremos están en el mismo grupo. */
export function together(a: End, b: End, lookup: Lookup): boolean {
  const group = "item" in a ? lookup(a.item)?.group : undefined;
  return !!group && "item" in b && lookup(b.item)?.group === group;
}
const single = (e: End): End => ("item" in e && e.whole ? { item: e.item } : e);
/** Dentro de un grupo las uniones van de objeto a objeto, no al grupo que las contiene. */
export const inner = (c: Connector, lookup: Lookup): Connector => (together(c.from, c.to, lookup) ? { ...c, from: single(c.from), to: single(c.to) } : c);

export const canConnect = (i: Item): i is Extract<Item, Box> =>
  i.type !== "stroke" && i.type !== "connector";

export const boxFrom = (a: Point, b: Point): Box => ({
  x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y),
});

export const contains = (b: Box, p: Point, pad = 0): boolean =>
  p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

export const intersects = (a: Box, b: Box): boolean =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

export function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const strokeBoxes = new WeakMap<Item, Box>();

export function boundsOf(item: Item, lookup: Lookup): Box {
  if (item.type === "connector") {
    const curve = curveOf(item, lookup), label = labelBox(item, curve);
    return union([...alongCurve(curve).map((p) => ({ ...p, w: 0, h: 0 })), ...(label ? [label] : [])])!;
  }
  if (item.type !== "stroke") return item;
  let b = strokeBoxes.get(item);
  if (!b) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < item.points.length; i += 2) {
      x0 = Math.min(x0, item.points[i]); x1 = Math.max(x1, item.points[i]);
      y0 = Math.min(y0, item.points[i + 1]); y1 = Math.max(y1, item.points[i + 1]);
    }
    const r = item.width / 2;
    b = { x: x0 - r, y: y0 - r, w: x1 - x0 + 2 * r, h: y1 - y0 + 2 * r };
    strokeBoxes.set(item, b);
  }
  return b;
}

const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Puntos medios de los lados: arriba, derecha, abajo e izquierda, separados `gap` del borde. */
export const sidesOf = (b: Box, gap = 0): Point[] => [
  { x: b.x + b.w / 2, y: b.y - gap }, { x: b.x + b.w + gap, y: b.y + b.h / 2 },
  { x: b.x + b.w / 2, y: b.y + b.h + gap }, { x: b.x - gap, y: b.y + b.h / 2 },
];

/** Curva de un conector: inicio, dos puntos de control y final. */
export type Curve = [Point, Point, Point, Point];

/** Sale y llega en perpendicular por los lados que se miran, así que no cruza los objetos que une si están separados. */
export function curveOf(c: Connector, lookup: Lookup): Curve {
  const a = endBox(c.from, lookup), b = endBox(c.to, lookup), ca = center(a), cb = center(b);
  const gapX = Math.max(b.x - a.x - a.w, a.x - b.x - b.w), gapY = Math.max(b.y - a.y - a.h, a.y - b.y - b.h);
  // Un eje fijado deja de valer si los objetos ya no están separados en esa dirección.
  const wide = c.axis === "x" && gapX > 0 ? true : c.axis === "y" && gapY > 0 ? false : gapX >= gapY;
  const sign = (wide ? cb.x - ca.x : cb.y - ca.y) < 0 ? -1 : 1;
  const side = wide ? (sign > 0 ? 1 : 3) : sign > 0 ? 2 : 0;
  const p = sidesOf(a)[side], q = sidesOf(b)[(side + 2) % 4];
  // Con poco hueco y mucho desvío hace falta más impulso para que la curva no salga casi doblada.
  const pull = sign * Math.max(Math.max(gapX, gapY) / 2, Math.min(60, Math.hypot(q.x - p.x, q.y - p.y) / 3));
  const dx = wide ? pull : 0, dy = wide ? 0 : pull;
  return [p, { x: p.x + dx, y: p.y + dy }, { x: q.x - dx, y: q.y - dy }, q];
}

export function resolveConnector(c: Connector, lookup: Lookup): [Point, Point] {
  const [a, , , b] = curveOf(c, lookup);
  return [a, b];
}

/** Sitio del texto de una unión: centrado en mitad de la curva, con algo de aire. */
export function labelBox(c: Connector, [a, c1, c2, b]: Curve): Box | null {
  if (!c.label) return null;
  const w = c.label.w + 16, h = c.label.h + 4;
  return { x: (a.x + b.x + 3 * (c1.x + c2.x)) / 8 - w / 2, y: (a.y + b.y + 3 * (c1.y + c2.y)) / 8 - h / 2, w, h };
}

const STEPS = 24;
/** Puntos a lo largo de la curva, para medirla y saber si se ha tocado. */
export function alongCurve([a, c, d, b]: Curve): Point[] {
  return Array.from({ length: STEPS + 1 }, (_, n) => {
    const t = n / STEPS, u = 1 - t;
    const mix = (k: "x" | "y") => u ** 3 * a[k] + 3 * u * u * t * c[k] + 3 * u * t * t * d[k] + t ** 3 * b[k];
    return { x: mix("x"), y: mix("y") };
  });
}

export function segmentDistance(p: Point, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / len)) : 0;
  return Math.hypot(p.x - ax - t * dx, p.y - ay - t * dy);
}

export function hits(item: Item, p: Point, tol: number, lookup: Lookup): boolean {
  if (!contains(boundsOf(item, lookup), p, tol)) return false;
  if (item.type === "connector") {
    const curve = curveOf(item, lookup), label = labelBox(item, curve);
    if (label && item.label!.text && contains(label, p)) return true;
    const s = alongCurve(curve), r = tol + item.width / 2;
    return s.some((q, n) => n > 0 && segmentDistance(p, s[n - 1].x, s[n - 1].y, q.x, q.y) <= r);
  }
  if (item.type === "stroke") {
    const s = item.points, r = tol + item.width / 2;
    if (s.length === 2) return Math.hypot(p.x - s[0], p.y - s[1]) <= r;
    for (let i = 0; i + 3 < s.length; i += 2) {
      if (segmentDistance(p, s[i], s[i + 1], s[i + 2], s[i + 3]) <= r) return true;
    }
    return false;
  }
  if (item.type === "shape" && item.shape === "ellipse") {
    const c = center(item);
    return Math.hypot((p.x - c.x) / (item.w / 2 + tol), (p.y - c.y) / (item.h / 2 + tol)) <= 1;
  }
  return true;
}

export function topHit(items: Items, p: Point, tol: number, filter?: (i: Item) => boolean): Item | undefined {
  const lookup = lookupIn(items);
  for (let k = items.length - 1; k >= 0; k--) {
    if ((!filter || filter(items[k])) && hits(items[k], p, tol, lookup)) return items[k];
  }
  return undefined;
}

export function translate(item: Item, dx: number, dy: number): Item {
  if (item.type === "stroke") {
    return { ...item, points: item.points.map((v, i) => v + (i % 2 ? dy : dx)) };
  }
  if (item.type === "connector") {
    const move = (e: End): End => ("item" in e ? e : { x: e.x + dx, y: e.y + dy });
    return { ...item, from: move(item.from), to: move(item.to) };
  }
  return { ...item, x: item.x + dx, y: item.y + dy };
}

/** Lleva un objeto del marco `a` al marco `b`. Con `letters`, la letra elegida crece o mengua con él. */
export function rescale(item: Item, a: Box, b: Box, letters = false): Item {
  const sx = a.w ? b.w / a.w : 1, sy = a.h ? b.h / a.h : 1;
  const k = Math.min(sx, sy);
  const px = (x: number) => b.x + (x - a.x) * sx;
  const py = (y: number) => b.y + (y - a.y) * sy;
  if (item.type === "stroke") {
    return { ...item, width: item.width * k, points: item.points.map((v, i) => (i % 2 ? py(v) : px(v))) };
  }
  if (item.type === "connector") {
    const move = (e: End): End => ("item" in e ? e : { x: px(e.x), y: py(e.y) });
    return { ...item, from: move(item.from), to: move(item.to) };
  }
  const box = { x: px(item.x), y: py(item.y), w: item.w * sx, h: item.h * sy };
  if (item.type === "text") return { ...item, ...box, size: item.size * k };
  if (letters && "look" in item && item.look?.size) return { ...item, ...box, look: { ...item.look, size: item.look.size * k } };
  return { ...item, ...box };
}

const AWAY = 100, APART = 32;
/**
 * Hueco para un objeto nuevo junto a otro, por el lado pedido (0 arriba, 1 derecha, 2 abajo, 3 izquierda).
 * Prueba enfrente y después alterna hacia un lado y otro hasta no pisar nada.
 */
export function freeSpot(from: Box, side: number, w: number, h: number, taken: readonly Box[]): Box {
  const across = side % 2 === 1, sign = side === 1 || side === 2 ? 1 : -1;
  const c = center(from);
  const at = (n: number): Box => across
    ? { x: sign > 0 ? from.x + from.w + AWAY : from.x - AWAY - w, y: c.y - h / 2 + n * (h + APART), w, h }
    : { x: c.x - w / 2 + n * (w + APART), y: sign > 0 ? from.y + from.h + AWAY : from.y - AWAY - h, w, h };
  // Lo que ya toca al objeto, como un marco que lo rodea, no cuenta como obstáculo.
  const blocks = taken.filter((b) => !intersects(b, from));
  for (let n = 0; n < 60; n++) {
    const spot = at(n % 2 ? (n + 1) / 2 : -n / 2);
    if (!blocks.some((b) => intersects(b, spot))) return spot;
  }
  return at(0);
}

/** Borra objetos; los conectores unidos a ellos quedan sueltos donde estaban, salvo que quede algo de su grupo. */
export function removeItems(items: Items, ids: ReadonlySet<string>): Items {
  const lookup = lookupIn(items);
  return items.filter((i) => !ids.has(i.id)).map((i) => {
    if (i.type !== "connector") return i;
    const cut = (e: End) => "item" in e && ids.has(e.item);
    if (!cut(i.from) && !cut(i.to)) return i;
    const ends = resolveConnector(i, lookup);
    const keep = (e: End, at: Point): End => {
      if (!("item" in e) || !ids.has(e.item)) return e;
      const group = lookup(e.item)?.group, rest = e.whole && group && lookup.group?.(group)?.ids.find((o) => !ids.has(o));
      return rest ? { item: rest, whole: true } : at;
    };
    return { ...i, from: keep(i.from, ends[0]), to: keep(i.to, ends[1]) };
  });
}

/** Añade a lo elegido el resto de sus grupos. */
export function withGroups(items: Items, ids: ReadonlySet<string>): ReadonlySet<string> {
  const groups = new Set(items.flatMap((i) => (i.group && ids.has(i.id) ? [i.group] : [])));
  return groups.size ? new Set([...ids, ...items.filter((i) => i.group && groups.has(i.group)).map((i) => i.id)]) : ids;
}

/** Junta lo elegido en un grupo, con las uniones que haya entre medias. Los grupos de antes se funden en él. */
export function groupItems(items: Items, picked: ReadonlySet<string>, group: string): Items {
  const ids = withGroups(items, picked), inside = (e: End) => "item" in e && ids.has(e.item);
  return items.map((i) => {
    if (i.type === "connector" && inside(i.from) && inside(i.to)) return { ...i, group, from: single(i.from), to: single(i.to) };
    return ids.has(i.id) ? { ...i, group } : i;
  });
}

/** Suelta los grupos. Lo que estaba unido a uno entero pasa al objeto que quede más cerca. */
export function ungroupItems(items: Items, ids: ReadonlySet<string>): Items {
  const lookup = lookupIn(items);
  const away = (p: Point, b: Box) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
  const loosen = (e: End, at: Point): End => {
    const group = "item" in e && e.whole && ids.has(e.item) && lookup(e.item)?.group;
    if (!group) return e;
    const near = items.filter(canConnect).filter((i) => i.group === group).sort((a, b) => away(at, a) - away(at, b))[0];
    return near ? { item: near.id } : at;
  };
  return items.map((i) => {
    const free = i.group && ids.has(i.id) ? { ...i, group: undefined } : i;
    if (free.type !== "connector") return free;
    const [a, b] = resolveConnector(free, lookup), from = loosen(free.from, a), to = loosen(free.to, b);
    return from === free.from && to === free.to ? free : { ...free, from, to };
  });
}

/** Copia objetos con ids nuevos, conservando las uniones entre los copiados. */
export function cloneItems(picked: Items, all: Items, dx: number, dy: number, id: () => string): Item[] {
  const ids = new Map(picked.map((i) => [i.id, id()]));
  const lookup = lookupIn(all);
  // Las copias forman su propio grupo; una sola copia no forma ninguno.
  const groups = new Map<string, string>();
  for (const i of picked) if (i.group && !groups.has(i.group) && picked.some((o) => o !== i && o.group === i.group)) groups.set(i.group, id());
  return picked.map((i): Item => {
    const group = i.group && groups.get(i.group);
    if (i.type !== "connector") return { ...translate(i, dx, dy), id: ids.get(i.id)!, group };
    const ends = resolveConnector(i, lookup);
    const copy = (e: End, at: Point): End => {
      const inside = "item" in e ? ids.get(e.item) : undefined, whole = "item" in e && e.whole && groups.has(lookup(e.item)?.group ?? "");
      return inside ? { item: inside, ...(whole && { whole }) } : { x: at.x + dx, y: at.y + dy };
    };
    return { ...i, id: ids.get(i.id)!, group, from: copy(i.from, ends[0]), to: copy(i.to, ends[1]) };
  });
}

/** Cámara intermedia (t de 0 a 1). Con x lineal en 1/zoom, el punto fijo del zoom no se desvía. */
export function between(a: Camera, b: Camera, t: number): Camera {
  if (t >= 1) return b;
  const zoom = a.zoom * (b.zoom / a.zoom) ** t;
  const k = Math.abs(b.zoom / a.zoom - 1) < 1e-6 ? t : (1 / zoom - 1 / a.zoom) / (1 / b.zoom - 1 / a.zoom);
  return { zoom, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

const MARGIN = 40, SCALE = 2;
/** Por encima de esto la imagen no cabe en memoria o muchos visores no la abren. */
const MAX_SIDE = 12000, MAX_PIXELS = 40e6;

/** Imagen exportada: zona del tablero que ocupa todo lo dibujado y su tamaño en píxeles, o null si no hay nada. */
export function frameOf(items: Items): (Box & { scale: number; width: number; height: number }) | null {
  const lookup = lookupIn(items);
  const b = union(items.map((i) => boundsOf(i, lookup)));
  if (!b) return null;
  const x = b.x - MARGIN, y = b.y - MARGIN, w = b.w + 2 * MARGIN, h = b.h + 2 * MARGIN;
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
  return { x, y, w, h, scale, width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
}
