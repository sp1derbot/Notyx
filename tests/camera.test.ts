import { expect, it } from "vitest";
import { between } from "../src/geometry";

it("al animar el zoom, el punto fijo no se mueve en la pantalla", () => {
  const a = { x: 10, y: 20, zoom: 0.5 }, p = { x: 400, y: 300 }, zoom = 3;
  const w = { x: a.x + p.x / a.zoom, y: a.y + p.y / a.zoom };
  const b = { zoom, x: w.x - p.x / zoom, y: w.y - p.y / zoom };
  for (const t of [0, 0.2, 0.7, 1]) {
    const c = between(a, b, t);
    expect((w.x - c.x) * c.zoom).toBeCloseTo(p.x);
    expect((w.y - c.y) * c.zoom).toBeCloseTo(p.y);
  }
});
it("sin cambio de zoom se desplaza en línea recta", () => {
  expect(between({ x: 0, y: 0, zoom: 2 }, { x: 10, y: 4, zoom: 2 }, 0.5)).toEqual({ x: 5, y: 2, zoom: 2 });
});
