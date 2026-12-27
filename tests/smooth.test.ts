import { expect, it } from "vitest";
import { smooth } from "../src/smooth";

const flat = (n: number, f: (i: number) => [number, number]) => Array.from({ length: n }, (_, i) => f(i)).flat();
const pairs = (p: number[]) => Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]);
/** Giro medio entre tramos: cuanto menor, más suave. */
const turning = (p: number[]) => {
  const q = pairs(p), a = q.slice(1).map((b, i) => Math.atan2(b[1] - q[i][1], b[0] - q[i][0]));
  return a.slice(1).reduce((s, v, i) => s + Math.abs(Math.atan2(Math.sin(v - a[i]), Math.cos(v - a[i]))), 0);
};

it("quita el temblor sin mover los extremos", () => {
  const raw = flat(100, (i) => [i * 3, 100 + (i % 2 ? 1 : -1)]);
  const out = smooth(raw, 1);
  expect(out.slice(0, 2)).toEqual(raw.slice(0, 2));
  expect(out.slice(-2)).toEqual(raw.slice(-2));
  expect(turning(out)).toBeLessThan(turning(raw) / 20);
  for (const [, y] of pairs(out).slice(5, -5)) expect(Math.abs(y - 100)).toBeLessThan(0.15);
});

it("un gesto rápido con pocos puntos sale redondo y una letra pequeña conserva su tamaño", () => {
  const circle = (r: number, n: number) => pairs(smooth(flat(n + 1, (i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]), 1)).map(([x, y]) => Math.hypot(x, y));
  for (const d of circle(100, 12)) expect(Math.abs(d - 100)).toBeLessThan(2);
  for (const d of circle(12, 30)) expect(d).toBeGreaterThan(10);
});

it("suaviza lo mismo con cualquier zoom", () => {
  const raw = flat(60, (i) => [i * 4, Math.round(20 * Math.sin(i / 5))]);
  const near = smooth(raw.map((v) => v / 4), 4), far = smooth(raw, 1);
  expect(near.length).toBe(far.length);
  near.forEach((v, i) => expect(v * 4).toBeCloseTo(far[i], 1));
});

it("aguanta puntos, tramos cortos y trazos muy largos", () => {
  expect(smooth([5, 5], 1)).toEqual([5, 5]);
  expect(smooth([5, 5, 9, 9], 1)).toEqual([5, 5, 9, 9]);
  expect(smooth([0, 0, 1, 1, 0, 0, 0, 0], 1).every(Number.isFinite)).toBe(true);
  const long = flat(20000, (i) => [300 * Math.cos(i / 90), 300 * Math.sin(i / 70)]), t = performance.now();
  for (let i = 0; i < 5; i++) smooth(long, 1);
  const ms = (performance.now() - t) / 5;
  console.log(`trazo de 20000 puntos: ${ms.toFixed(1)} ms`);
  expect(ms).toBeLessThan(100);
});
