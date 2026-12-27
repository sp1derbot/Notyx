export type Measure = (text: string) => number;

/** Divide en líneas respetando saltos; parte las palabras que no caben. */
export function wrap(text: string, width: number, measure: Measure): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/(?<= )/)) {
      if (measure((line + word).trimEnd()) <= width) { line += word; continue; }
      if (line) out.push(line.trimEnd());
      line = "";
      for (const ch of word) {
        if (line && measure((line + ch).trimEnd()) > width) { out.push(line); line = ""; }
        line += ch;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** Mayor tamaño de letra con el que el texto cabe en la caja. */
export function fit(
  text: string, w: number, h: number, max: number, lineHeight: number,
  measureAt: (size: number) => Measure, min = max / 4,
): { size: number; lines: string[] } {
  let size = max;
  for (;;) {
    const lines = wrap(text, w, measureAt(size));
    if (lines.length * size * lineHeight <= h || size <= min) return { size, lines };
    size = Math.max(min, size * 0.92);
  }
}
