import type { Box, Point } from "./model";

/** Línea de guía: vertical si `axis` es "x". Va de `from` a `to` en el otro eje. */
export type Guide = { axis: "x" | "y"; at: number; from: number; to: number };

const AXES = [["x", "w", "y", "h"], ["y", "h", "x", "w"]] as const;
const SAME = 0.01;

/** Lo que falta para la coincidencia más cercana, o 0 si ninguna está a menos de `tol`. */
function nearest(pairs: Iterable<[number, number]>, tol: number): number {
  let best = 0, least = tol;
  for (const [from, to] of pairs) {
    const d = Math.abs(to - from);
    if (d <= least) { least = d; best = to - from; }
  }
  return best;
}

/** Bordes con bordes y centros con centros: mezclarlos daría ajustes que no se ven alineados. */
function* matches(a: Box, b: Box, [p, s]: (typeof AXES)[number]): Generator<[number, number]> {
  yield [a[p] + a[s] / 2, b[p] + b[s] / 2];
  for (const mine of [a[p], a[p] + a[s]]) for (const other of [b[p], b[p] + b[s]]) yield [mine, other];
}

/** Guías de todo lo que coincide con la caja. `only` limita a unas posiciones, como los lados que se mueven. */
export function guidesFor(box: Box, others: readonly Box[], only?: Partial<Point>): Guide[] {
  const found: Guide[] = [];
  for (const axis of AXES) {
    const [p, , q, t] = axis;
    if (only && only[p] === undefined) continue;
    for (const o of others) {
      const same = [...matches(box, o, axis)].filter(([mine, at]) => Math.abs(mine - at) <= SAME && (!only || Math.abs(mine - only[p]!) <= SAME));
      // El centro va primero; si también coincide un borde, su línea solo taparía el texto.
      const middle = same.length > 1 && Math.abs(same[0][1] - (o[p] + o[axis[1]] / 2)) <= SAME;
      for (const [, at] of middle ? same.slice(1) : same) {
        const from = Math.min(box[q], o[q]), to = Math.max(box[q] + box[t], o[q] + o[t]);
        const g = found.find((f) => f.axis === p && Math.abs(f.at - at) <= SAME);
        if (g) { g.from = Math.min(g.from, from); g.to = Math.max(g.to, to); }
        else found.push({ axis: p, at, from, to });
      }
    }
  }
  return found;
}

/** Desplazamiento que alinea una caja con las demás, cada eje por su lado. */
export function snapBox(box: Box, others: readonly Box[], tol: number): Point {
  const [x, y] = AXES.map((axis) => nearest(others.flatMap((o) => [...matches(box, o, axis)]), tol));
  return { x, y };
}

/** Acerca una esquina a los bordes de las demás cajas. */
export function snapCorner(p: Point, others: readonly Box[], tol: number): Point {
  const [x, y] = AXES.map(([k, s]) => p[k] + nearest(others.flatMap((o): [number, number][] => [[p[k], o[k]], [p[k], o[k] + o[s]]]), tol));
  return { x, y };
}
