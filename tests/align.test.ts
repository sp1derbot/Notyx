import { describe, expect, it } from "vitest";
import { guidesFor, snapBox, snapCorner } from "../src/align";

const box = (x: number, y: number, w = 200, h = 200) => ({ x, y, w, h });

describe("guías de alineación", () => {
  it("ajusta cada eje a lo más cercano y no toca lo que está lejos", () => {
    expect(snapBox(box(304, 7), [box(0, 0)], 6)).toEqual({ x: 0, y: 0 });
    expect(snapBox(box(304, 5), [box(0, 0)], 6)).toEqual({ x: 0, y: -5 });
    expect(snapBox(box(4, 500), [box(0, 0), box(6, 900)], 6)).toEqual({ x: 2, y: 0 });
    expect(snapBox(box(4, 5), [], 6)).toEqual({ x: 0, y: 0 });
  });
  it("alinea bordes con bordes y centros con centros, nunca borde con centro", () => {
    expect(snapBox(box(203, 500), [box(0, 0)], 6).x).toBe(-3);
    expect(snapBox(box(53, 500, 100), [box(0, 0)], 6).x).toBe(-3);
    expect(snapBox(box(103, 500, 300), [box(0, 0)], 6).x).toBe(0);
  });
  it("une en una sola guía lo que comparte línea y abarca todos los objetos", () => {
    const g = guidesFor(box(0, 300), [box(0, 0, 100), box(0, 800, 100)]);
    expect(g).toEqual([{ axis: "x", at: 0, from: 0, to: 1000 }]);
    expect(guidesFor(box(1, 300), [box(0, 0, 100)])).toEqual([]);
  });
  it("la guía del centro solo sale cuando no coinciden los bordes", () => {
    expect(guidesFor(box(0, 300), [box(0, 0)]).map((g) => g.at)).toEqual([0, 200]);
    expect(guidesFor(box(50, 300, 100), [box(0, 0)]).map((g) => g.at)).toEqual([100]);
  });
  it("al redimensionar solo cuentan los lados que se mueven", () => {
    expect(snapCorner({ x: 198, y: 50 }, [box(0, 0)], 6)).toEqual({ x: 200, y: 50 });
    const g = guidesFor(box(0, 300, 200, 90), [box(0, 0)], { x: 200 });
    expect(g).toEqual([{ axis: "x", at: 200, from: 0, to: 390 }]);
  });
});
