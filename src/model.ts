import { removeItems } from "./geometry";
import { plain } from "./tasks";

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** Extremo unido a un objeto o, con `whole`, a todo su grupo. */
export type Joined = { item: string; whole?: boolean };
/** Extremo de un conector: suelto en un punto o unido. */
export type End = Point | Joined;

/** Aspecto de la letra; lo que falta queda como siempre. `size` es la letra máxima de notas, formas y uniones. */
export type Look = {
  font?: string; size?: number; align?: "left" | "center" | "right";
  bold?: boolean; italic?: boolean; under?: boolean; strike?: boolean;
};

/** Lo que puede cambiar en una parte del texto. */
export type Style = Pick<Look, "font" | "bold" | "italic" | "under" | "strike">;
/** Tramo con estilo propio, de la letra `from` a la `to` sin incluirla. */
export type Mark = Style & { from: number; to: number };
type Lettering = { look?: Look; marks?: readonly Mark[] };

export type Note = Box & { id: string; type: "note"; color: string; text: string } & Lettering;
export type Text = Box & { id: string; type: "text"; color: string; text: string; size: number } & Lettering;
export type Shape = Box & {
  id: string; type: "shape"; shape: "rect" | "ellipse"; color: string; width: number; text: string;
} & Lettering;
export type Stroke = {
  id: string; type: "stroke"; kind: "pen" | "marker"; color: string; width: number;
  /** Coordenadas planas: x0, y0, x1, y1... */
  points: readonly number[];
};
/** Texto en mitad de una unión. Guarda lo que ocupa para no medirlo cada vez que se busca bajo el cursor. */
export type Label = { text: string; w: number; h: number };
export type Connector = {
  id: string; type: "connector"; from: End; to: End; color: string; width: number;
  /** Lados por los que se une: "x", izquierda y derecha; "y", arriba y abajo. Sin él, se elige según la distancia. */
  axis?: "x" | "y";
  label?: Label;
} & Lettering;
export type Picture = Box & { id: string; type: "image"; asset: string };

/** Los objetos son inmutables: cambiar uno siempre crea otro. */
export type Item = Readonly<(Note | Text | Shape | Stroke | Connector | Picture) & { /** Los que comparten grupo se eligen y mueven juntos. */ group?: string }>;
export type Items = readonly Item[];
export type Assets = Record<string, string>;
export type Camera = { x: number; y: number; zoom: number };
export type Board = { items: Items; assets: Assets; camera: Camera | null };

export const newId = (): string => crypto.randomUUID();
export const TEXT_LINE = 1.3;

/** Cambia el aspecto y quita lo que vuelve a ser normal, para no guardar de más. */
export function relook(look: Look | undefined, change: Look): Look | undefined {
  const next = Object.fromEntries(Object.entries({ ...look, ...change }).filter(([, v]) => v));
  return Object.keys(next).length ? next : undefined;
}

/** Lo escrito en un objeto, también sobre una unión. */
export const textIn = (i: Item): string => ("text" in i ? i.text : i.type === "connector" ? i.label?.text ?? "" : "");

export function serialize(items: Items, assets: Assets, camera: Camera | null): string {
  const used: Assets = {};
  for (const i of items) if (i.type === "image" && assets[i.asset]) used[i.asset] = assets[i.asset];
  return JSON.stringify({ format: "notyx", version: 1, camera, items, assets: used });
}

/** Nombre automático de una nota: la primera línea con texto. */
export function titleOf(items: Items): string {
  for (const i of items) {
    const line = "text" in i && i.text.split("\n").map((l) => plain(l).trim()).find(Boolean);
    if (line) return line.slice(0, 80);
  }
  return "";
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === "string";
const pos = (v: unknown): v is number => num(v) && v > 0;
const color = (v: unknown): v is string => str(v) && /^#[0-9a-f]{6}$/i.test(v);
const box = (o: Raw) => num(o.x) && num(o.y) && pos(o.w) && pos(o.h);
const label = (v: unknown) => v === undefined || (isObj(v) && str(v.text) && pos(v.w) && pos(v.h));
const look = (v: unknown) => v === undefined || (isObj(v) && (v.font === undefined || str(v.font)) && (v.size === undefined || pos(v.size)) &&
  (v.align === undefined || ["left", "center", "right"].includes(v.align as string)));
const marks = (v: unknown) => v === undefined || (Array.isArray(v) && v.every((m, n) => isObj(m) && Number.isInteger(m.from) && Number.isInteger(m.to) &&
  (m.from as number) >= (n ? (v[n - 1] as Mark).to : 0) && (m.to as number) > (m.from as number) && (m.font === undefined || str(m.font))));
const end = (v: unknown) => isObj(v) && ((str(v.item) && (v.whole === undefined || typeof v.whole === "boolean")) || (num(v.x) && num(v.y)));

function validItem(o: unknown): o is Item {
  if (!isObj(o) || !str(o.id) || !look(o.look) || !marks(o.marks) || !(o.group === undefined || str(o.group))) return false;
  switch (o.type) {
    case "note": return box(o) && color(o.color) && str(o.text);
    case "text": return box(o) && color(o.color) && str(o.text) && pos(o.size);
    case "shape":
      return box(o) && color(o.color) && pos(o.width) && str(o.text) &&
        (o.shape === "rect" || o.shape === "ellipse");
    case "stroke":
      return color(o.color) && pos(o.width) && (o.kind === "pen" || o.kind === "marker") &&
        Array.isArray(o.points) && o.points.length >= 2 && o.points.length % 2 === 0 && o.points.every(num);
    case "connector": return end(o.from) && end(o.to) && color(o.color) && pos(o.width) && label(o.label);
    case "image": return box(o) && str(o.asset);
    default: return false;
  }
}

/** Lee un tablero y falla con un mensaje claro si el archivo no es válido. */
export function parseBoard(json: string): Board {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("El archivo está dañado o no es un tablero de Notyx.");
  }
  if (!isObj(raw) || raw.format !== "notyx") throw new Error("El archivo no es un tablero de Notyx.");
  if (raw.version !== 1) throw new Error("El tablero se creó con una versión más nueva de Notyx.");
  if (!Array.isArray(raw.items) || !isObj(raw.assets)) throw new Error("El tablero está incompleto.");

  const assets: Assets = {};
  for (const [k, v] of Object.entries(raw.assets)) {
    if (!str(v) || !v.startsWith("data:image/")) throw new Error("El tablero contiene una imagen dañada.");
    assets[k] = v;
  }
  const items: Item[] = [];
  const ids = new Set<string>();
  for (const o of raw.items as unknown[]) {
    if (!validItem(o) || ids.has(o.id)) {
      throw new Error("El tablero contiene un objeto dañado.");
    }
    ids.add(o.id);
    items.push(o);
  }
  for (const i of items) {
    if (i.type !== "connector") continue;
    for (const e of [i.from, i.to]) {
      if ("item" in e && !ids.has(e.item)) throw new Error("El tablero contiene un conector dañado.");
    }
  }
  const c = raw.camera;
  const camera = isObj(c) && num(c.x) && num(c.y) && pos(c.zoom) ? { x: c.x, y: c.y, zoom: c.zoom } : null;
  // Una imagen sin su archivo ya no se puede recuperar, pero no debe impedir que se abra lo demás.
  const lost = new Set(items.filter((i) => i.type === "image" && !assets[i.asset]).map((i) => i.id));
  return { items: lost.size ? removeItems(items, lost) : items, assets, camera };
}
