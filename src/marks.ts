import type { Look, Mark, Style } from "./model";

/** Estilo por tramos de un texto. Un tramo solo guarda lo que cambia respecto a la letra del objeto. */
export type Marks = readonly Mark[] | undefined;
export const KEYS = ["font", "bold", "italic", "under", "strike"] as const;
const NONE: Style = {};

const same = (a: Style, b: Style) => a === b || KEYS.every((k) => a[k] === b[k]);
/** Sin poner, apagado y la fuente normal son lo mismo. */
const alike = (a: unknown, b: unknown) => (a || "") === (b || "");

/** Estilo de cada letra. Los textos son cortos, y así cortar y pegar tramos no tiene casos raros. */
function spread(marks: Marks, length: number): Style[] {
  const out: Style[] = new Array(length).fill(NONE);
  for (const { from, to, ...style } of marks ?? []) out.fill(style, from, Math.min(to, length));
  return out;
}

function collect(list: Style[]): Marks {
  const out: Mark[] = [];
  let from = 0;
  for (let n = 1; n <= list.length; n++) {
    if (n < list.length && same(list[n], list[from])) continue;
    if (KEYS.some((k) => list[from][k] !== undefined)) out.push({ ...list[from], from, to: n });
    from = n;
  }
  return out.length ? out : undefined;
}

/** Tramos seguidos que cubren todo el trozo, también los que no tienen estilo propio. */
export function runs(marks: Marks, from: number, to: number): { from: number; to: number; style: Style }[] {
  const out: { from: number; to: number; style: Style }[] = [];
  let at = from;
  for (const { from: a, to: b, ...style } of marks ?? []) {
    if (b <= at || a >= to) continue;
    if (a > at) out.push({ from: at, to: a, style: NONE });
    out.push({ from: Math.max(a, at), to: Math.min(b, to), style });
    at = Math.min(b, to);
  }
  if (at < to) out.push({ from: at, to, style: NONE });
  return out;
}

/** Sustituye un trozo por `count` letras, que siguen el estilo de lo anterior si no se dice otro. */
export function splice(marks: Marks, length: number, from: number, to: number, count: number, style?: Style): Marks {
  if (!marks && !style) return undefined;
  const list = spread(marks, length);
  const own = style ?? (to > from ? list[from] : list[from - 1] ?? list[from]) ?? NONE;
  return collect([...list.slice(0, from), ...new Array<Style>(count).fill(own), ...list.slice(to)]);
}

/** Conserva los estilos al pasar de un texto a otro. Con las mismas líneas, compara una a una. */
export function realign(marks: Marks, old: string, next: string): Marks {
  if (!marks || old === next) return marks;
  const a = old.split("\n"), b = next.split("\n"), byLine = a.length === b.length;
  let end = old.length, length = old.length;
  for (const [x, y] of byLine ? a.map((l, n) => [l, b[n]]).reverse() : [[old, next]]) {
    let p = 0, s = 0;
    while (s < Math.min(x.length, y.length) && x[x.length - 1 - s] === y[y.length - 1 - s]) s++;
    while (p < Math.min(x.length, y.length) - s && x[p] === y[p]) p++;
    const start = end - x.length;
    if (x !== y) {
      marks = splice(marks, length, start + p, end - s, y.length - p - s);
      length += y.length - x.length;
    }
    end = start - 1;
  }
  return marks;
}

/** Cambia el estilo de un trozo. Lo que queda igual que la letra del objeto no se guarda. */
export function restyleRange(marks: Marks, length: number, from: number, to: number, change: Style, look?: Look): Marks {
  const list = spread(marks, length);
  for (let n = from; n < to; n++) list[n] = blend(list[n], change, look);
  return collect(list);
}
export function blend(style: Style, change: Style, look?: Look): Style {
  const next: Record<string, unknown> = { ...style };
  for (const k of KEYS) {
    if (!(k in change)) continue;
    if (alike(change[k], look?.[k])) delete next[k];
    else next[k] = change[k] || (k === "font" ? "" : false);
  }
  return next;
}

/** Quita de los tramos lo que ahora manda la letra del objeto entero. */
export const without = (marks: Marks, keys: readonly string[]): Marks =>
  marks && keys.length ? collect(spread(marks, marks[marks.length - 1].to).map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k))) as Style)) : marks;

/** Estilo de un trozo: lo que tiene de principio a fin. La fuente es null si hay varias. */
export function shared(marks: Marks, from: number, to: number, look?: Look): Omit<Required<Style>, "font"> & { font: string | null } {
  const list = runs(marks, from, to).map((r) => ({ ...look, ...r.style }));
  if (!list.length) list.push({ ...look, ...styleAt(marks, from) });
  const all = (k: "bold" | "italic" | "under" | "strike") => list.every((s) => s[k]);
  const font = list[0].font ?? "";
  return { font: list.every((s) => (s.font ?? "") === font) ? font : null, bold: all("bold"), italic: all("italic"), under: all("under"), strike: all("strike") };
}

/** Estilo con el que se seguiría escribiendo en ese punto. */
export function styleAt(marks: Marks, at: number): Style {
  const m = marks?.find((o) => o.from < Math.max(at, 1) && o.to >= Math.max(at, 1));
  if (!m) return NONE;
  const { from: _, to: __, ...style } = m;
  return style;
}
