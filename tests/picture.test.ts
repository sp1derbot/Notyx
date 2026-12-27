import { expect, it } from "vitest";
import { frameOf } from "../src/geometry";
import type { Item } from "../src/model";

const note = (id: string, x: number, y: number): Item => ({ id, type: "note", x, y, w: 200, h: 200, color: "#ffffff", text: "" });

it("la imagen abarca todo con margen, y las enormes se reducen sin deformarse", () => {
  expect(frameOf([])).toBeNull();
  expect(frameOf([note("a", -100, 0), note("b", 300, 50)])).toMatchObject({ x: -140, y: -40, w: 680, h: 330, scale: 2, width: 1360, height: 660 });
  for (const far of [note("b", 1e6, 0), note("b", 30000, 30000)]) {
    const f = frameOf([note("a", 0, 0), far])!;
    expect(Math.max(f.width, f.height)).toBeLessThanOrEqual(12000);
    expect(f.width * f.height).toBeLessThanOrEqual(40e6);
    expect(Math.abs(f.width - f.w * f.scale)).toBeLessThan(1);
  }
});
