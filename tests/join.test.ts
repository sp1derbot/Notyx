import { expect, it } from "vitest";
import { joinable } from "../src/join";
import type { Item } from "../src/model";

const line = (id: string, points: number[], more = {}) => ({ id, type: "stroke", kind: "pen", color: "#1b2a2f", width: 4, points, ...more }) as Item;
const note = (id: string, x: number, group?: string) => ({ id, type: "note", x, y: 0, w: 100, h: 100, color: "#ffe066", text: "", group }) as Item;
const link = { id: "u", color: "#1b2a2f", width: 2 };
const go = (items: Item[], id = "s") => joinable(items, id, 1, link);

it("una línea de un objeto a otro se convierte en unión, en su mismo sitio", () => {
  const r = go([note("a", 0), line("s", [110, 50, 290, 50]), note("b", 300)]);
  expect(r?.kind).toBe("link");
  expect(r?.items[1]).toEqual({ id: "u", type: "connector", from: { item: "a" }, to: { item: "b" }, color: "#1b2a2f", width: 2 });
});
it("si un lado está agrupado, une el grupo entero; dentro del grupo, los objetos", () => {
  expect(go([note("a", 0, "g"), note("c", 0, "g"), line("s", [110, 50, 290, 50]), note("b", 300)])?.items[2]).toMatchObject({ from: { whole: true }, to: { item: "b" } });
  expect(go([note("a", 0, "g"), line("s", [110, 50, 290, 50]), note("b", 300, "g")])?.items[1]).toMatchObject({ from: { item: "a" }, to: { item: "b" } });
});
it("dos líneas que se tocan pasan a ser una, sin importar hacia dónde se dibujaron", () => {
  const ends = (other: number[]) => (go([line("o", other), line("s", [0, 0, 100, 0])])?.items[0] as Extract<Item, { type: "stroke" }>).points;
  expect(ends([105, 0, 200, 90])).toEqual([0, 0, 100, 0, 105, 0, 200, 90]);
  expect(ends([200, 90, 105, 0])).toEqual([0, 0, 100, 0, 105, 0, 200, 90]);
  expect(ends([-90, 90, -5, 0])).toEqual([-90, 90, -5, 0, 0, 0, 100, 0]);
  expect(ends([-5, 0, -90, 90])).toEqual([-90, 90, -5, 0, 0, 0, 100, 0]);
});
it("la que cierra una figura la deja cerrada, y la que va entre dos las junta", () => {
  const closed = go([line("o", [100, 5, 50, 90, 0, 5]), line("s", [0, 0, 100, 0])])!.items;
  expect(closed).toHaveLength(1);
  const p = (closed[0] as Extract<Item, { type: "stroke" }>).points;
  expect(p.slice(0, 2)).toEqual(p.slice(-2));
  expect(go([line("o", [-90, 0, -5, 0]), line("n", [105, 0, 200, 0]), line("s", [0, 0, 100, 0])])!.items).toHaveLength(1);
});
it("no ofrece nada con garabatos, trazos cortos, otro color o líneas sueltas", () => {
  const near = line("o", [105, 0, 200, 90]);
  expect(go([near, line("s", [0, 0, 60, 90, 20, -90, 80, 90, 100, 0])])).toBeNull();
  expect(go([line("o", [25, 0, 90, 0]), line("s", [0, 0, 20, 0])])).toBeNull();
  expect(go([near, line("s", [0, 0, 100, 0], { color: "#d3342f" })])).toBeNull();
  expect(go([line("o", [150, 0, 200, 90]), line("s", [0, 0, 100, 0])])).toBeNull();
  expect(go([note("a", 0), line("s", [10, 50, 90, 50])])).toBeNull();
});
