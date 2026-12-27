/** Distancia en pantalla entre muestras y muestras a cada lado que se promedian (unos 14 px). */
const STEP = 2, REACH = 7;

/** Puntos intermedios de una curva que pasa por todos los puntos del trazo, para que un gesto rápido no salga a tramos rectos. */
function dense(p: readonly number[], step: number): number[] {
  const out = [p[0], p[1]], last = p.length - 2;
  for (let k = 0; k < last; k += 2) {
    const a = Math.max(0, k - 2), d = Math.min(last, k + 4);
    const [x0, y0, x1, y1, x2, y2, x3, y3] = [p[a], p[a + 1], p[k], p[k + 1], p[k + 2], p[k + 3], p[d], p[d + 1]];
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(len / step));
    // Catmull-Rom centrípeta: no forma lazos aunque los puntos estén muy desiguales.
    const s1 = Math.sqrt(len) || 1, s0 = Math.sqrt(Math.hypot(x1 - x0, y1 - y0)) || s1, s2 = Math.sqrt(Math.hypot(x3 - x2, y3 - y2)) || s1;
    const tangent = (a: number, b: number, c: number, sa: number, sb: number) => s1 * ((b - a) / sa - (c - a) / (sa + sb) + (c - b) / sb);
    const mx1 = tangent(x0, x1, x2, s0, s1), my1 = tangent(y0, y1, y2, s0, s1);
    const mx2 = tangent(x1, x2, x3, s1, s2), my2 = tangent(y1, y2, y3, s1, s2);
    for (let j = 1; j <= n; j++) {
      const t = j / n, u = 1 - t;
      const h1 = (1 + 2 * t) * u * u, h2 = t * t * (3 - 2 * t), g1 = t * u * u, g2 = -t * t * u;
      out.push(h1 * x1 + h2 * x2 + g1 * mx1 + g2 * mx2, h1 * y1 + h2 * y2 + g1 * my1 + g2 * my2);
    }
  }
  return out;
}

/** Los mismos trazos con muestras a la misma distancia, para que ir despacio o deprisa suavice igual. */
function even(p: readonly number[], step: number): number[] {
  const out = [p[0], p[1]];
  let left = step;
  for (let k = 2; k < p.length; k += 2) {
    let x = p[k - 2], y = p[k - 1], len = Math.hypot(p[k] - x, p[k + 1] - y);
    while (len >= left) {
      const t = left / len;
      x += (p[k] - x) * t; y += (p[k + 1] - y) * t;
      out.push(x, y);
      len -= left;
      left = step;
    }
    left -= len;
  }
  const n = p.length;
  if (left < step) out.push(p[n - 2], p[n - 1]);
  return out;
}

/**
 * Quita el temblor de un trazo a mano. Se llama en cada movimiento con el trazo entero:
 * el promedio se estrecha hacia los extremos, así que empieza y acaba justo donde está el puntero, sin retraso.
 */
export function smooth(raw: readonly number[], zoom: number): number[] {
  if (raw.length <= 4) return raw.slice();
  const step = STEP / zoom, p = even(dense(raw, step), step), last = p.length / 2 - 1;
  const unit = 100 * 10 ** Math.max(0, Math.ceil(Math.log10(zoom)));
  const out: number[] = [];
  for (let i = 0; i <= last; i++) {
    if (i % 2 && i < last) continue;
    const r = Math.min(i, last - i, REACH);
    let x = 0, y = 0, sum = 0;
    for (let j = -r; j <= r; j++) {
      const w = 1 + Math.cos((Math.PI * j) / (r + 1));
      x += w * p[2 * (i + j)]; y += w * p[2 * (i + j) + 1]; sum += w;
    }
    out.push(Math.round((x / sum) * unit) / unit, Math.round((y / sum) * unit) / unit);
  }
  return out;
}
