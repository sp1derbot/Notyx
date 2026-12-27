import type { Item } from "./model";

/** Superficie sobre la que se dibuja: papel (notas, imágenes) o mesa (tablero, formas). */
export type Tone = "light" | "dark";

export const BOARD = "#1c1917";
export const SHAPE_FILL = "#262321";
export const INK = "#1b2a2f";
/** Color principal de fábrica. */
export const TURQUOISE = "#2dd4bf";
/** Líneas de selección en el tablero; cambia con el color elegido. */
export let ACCENT = TURQUOISE;

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Mezcla `a` con una parte `k` de `b`. */
const mix = (a: string, b: string, k: number): string => {
  const y = rgb(b);
  return `#${rgb(a).map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
};
const light = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string): number => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** Acerca un color a otro solo lo necesario para que se lea sobre `on`. */
const readable = (c: string, toward: string, on: string, min: number): string => {
  let out = c;
  for (let k = 0; k <= 20 && contrast(out, on) < min; k++) out = mix(c, toward, k / 20);
  return out;
};

export type Accent = { accent: string; hover: string; on: string; ink: string; active: string; onActive: string; deep: string };
/** Los tonos de la interfaz a partir de un color cualquiera, claros u oscuros según haga falta para que se lean. */
export function accentFrom(c: string): Accent {
  if (c === TURQUOISE) return { accent: c, hover: "#5eead4", on: "#0b2522", ink: c, active: "#134e4a", onActive: "#ccfbf1", deep: "#0f766e" };
  const dark = contrast(c, BOARD) >= contrast(c, "#ffffff");
  const ink = readable(c, "#ffffff", SHAPE_FILL, 4.5);
  const active = readable(mix(ink, BOARD, 0.6), "#000000", "#ffffff", 7);
  return { accent: c, hover: mix(c, dark ? "#ffffff" : "#000000", 0.2), on: dark ? BOARD : "#ffffff", ink, active, onActive: readable(mix(ink, "#ffffff", 0.75), "#ffffff", active, 4.5), deep: readable(c, "#000000", "#fafaf9", 4.5) };
}
export function setAccent(c: string): Accent {
  const a = accentFrom(c);
  ACCENT = a.ink;
  return a;
}

/**
 * Los archivos guardan siempre los colores originales. Aquí se decide cómo se ven sobre la mesa
 * oscura, para que un tablero antiguo se lea sin modificarlo.
 */
const ON_DARK: Record<string, string> = {
  "#1b2a2f": "#ecebe7", "#2456c7": "#7ba4f5", "#d3342f": "#f0705f",
  "#1e8a4c": "#5cbf85", "#e87511": "#f2994a", "#7a3fc0": "#b392ea",
};
const PAPER: Record<string, string> = {
  "#ffe066": "#f2d25c", "#ffb561": "#eda557", "#ff9eb5": "#eb93a9",
  "#c4e86b": "#b9d66a", "#8fd3f4": "#8ac5e2", "#ffffff": "#ecebe7",
};

export const inkOn = (color: string, tone: Tone): string => (tone === "dark" ? ON_DARK[color] ?? color : color);
export const paper = (color: string): string => PAPER[color] ?? color;

export const surfaceTone = (i: Item): Tone | null =>
  i.type === "note" || i.type === "image" ? "light" : i.type === "shape" ? "dark" : null;

/** Separación entre puntos del tablero (1, 2 o 5 por potencia de diez), en unidades del tablero. */
export function dotStep(zoom: number, minPx = 20): number {
  const raw = minPx / zoom;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 5, 10].find((n) => n * power >= raw * (1 - 1e-9))!;
  return unit * power;
}
