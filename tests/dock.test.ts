import { expect, it } from "vitest";
import { DOCKS, fitBar, nearestDock } from "../src/dock";
import type { Box } from "../src/model";

const area = (w: number, h: number): Box => ({ x: 16, y: 72, w: w - 32, h: h - 88 });
const cross = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

it("con sitio de sobra va centrada, a tamaño completo y con rótulos", () => {
  expect(fitBar("bottom", area(1280, 820), [], 12)).toEqual({ x: 233, y: 740, w: 814, h: 64, size: 64, labels: true });
  expect(fitBar("right", area(1280, 820), [], 12)).toMatchObject({ x: 1192, w: 72, labels: true });
});
it("en cualquier ventana y con lo que aparezca, cabe entera y no tapa nada", () => {
  for (const dock of DOCKS) for (const w of [820, 900, 992, 1080, 1280, 1920]) for (const h of [520, 640, 820, 1080]) {
    const list = { x: 0, y: 0, w: 288, h }, tour = { x: w - 312, y: 72, w: 296, h: 210 };
    for (const blocks of [[], [tour], ...(w < 1080 ? [[list]] : [])]) {
      const bar = fitBar(dock, area(w, h), blocks, 12), where = `${dock} ${w}x${h} con ${blocks.length}`;
      expect(inside(bar, area(w, h)), where).toBe(true);
      for (const b of blocks) expect(cross(bar, b), where).toBe(false);
    }
  }
});
it("al arrastrarla se va al lado más cercano", () =>
  expect([[500, 790], [500, 80], [20, 400], [980, 400]].map(([x, y]) => nearestDock({ x, y }, area(1000, 800)))).toEqual(["bottom", "top", "left", "right"]));
