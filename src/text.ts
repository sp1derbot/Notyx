/** Ancho de un trozo; `from` es dónde empieza en el texto, porque cada tramo puede tener su letra. */
export type Measure = (text: string, from: number) => number;
export type Line = { text: string; from: number };

/** Divide en líneas respetando saltos; parte las palabras que no caben. */
export function wrap(text: string, width: number, measure: Measure): Line[] {
  const out: Line[] = [];
  let at = 0;
  for (const para of text.split("\n")) {
    let line = "", from = at;
    const push = (end: string) => {
      out.push({ text: end, from });
      from += line.length;
      line = "";
    };
    for (const word of para.split(/(?<= )/)) {
      if (measure((line + word).trimEnd(), from) <= width) { line += word; continue; }
      if (line) push(line.trimEnd());
      for (const ch of word) {
        if (line && measure((line + ch).trimEnd(), from) > width) push(line);
        line += ch;
      }
    }
    push(line.trimEnd());
    at += para.length + 1;
  }
  return out;
}

/** Mayor tamaño de letra con el que el texto cabe en la caja. */
export function fit(
  text: string, w: number, h: number, max: number, lineHeight: number,
  measureAt: (size: number) => Measure, min = max / 4,
): { size: number; lines: Line[] } {
  let size = max;
  for (;;) {
    const lines = wrap(text, w, measureAt(size));
    if (lines.length * size * lineHeight <= h || size <= min) return { size, lines };
    size = Math.max(min, size * 0.92);
  }
}
