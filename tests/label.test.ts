import { describe, expect, it } from "vitest";
import { linesOf } from "../src/find";
import { boundsOf, cloneItems, curveOf, hits, labelBox, lookupIn } from "../src/geometry";
import { parseBoard, serialize, titleOf, type Connector, type Item } from "../src/model";

const note = (id: string, x: number): Item => ({ id, type: "note", x, y: 0, w: 200, h: 200, color: "#ffffff", text: "" });
const link: Connector = { id: "c", type: "connector", from: { item: "a" }, to: { item: "b" }, color: "#1b2a2f", width: 2, label: { text: "depende de", w: 84, h: 24 } };
const items: Item[] = [note("a", 0), note("b", 500), link];
const lookup = lookupIn(items);

describe("texto en las uniones", () => {
  it("queda centrado en la línea, cuenta para el tamaño y se puede pulsar", () => {
    expect(labelBox(link, curveOf(link, lookup))).toEqual({ x: 300, y: 86, w: 100, h: 28 });
    expect(boundsOf(link, lookup)).toEqual({ x: 200, y: 86, w: 300, h: 28 });
    expect(hits(link, { x: 310, y: 90 }, 1, lookup)).toBe(true);
    expect(hits(link, { x: 250, y: 90 }, 1, lookup)).toBe(false);
  });
  it("se guarda, se copia y se encuentra, pero no da nombre a la nota", () => {
    expect(parseBoard(serialize(items, {}, null)).items).toEqual(items);
    expect(cloneItems([link], items, 0, 0, () => "n")[0]).toMatchObject({ label: link.label });
    expect(linesOf(items).map((l) => l.text)).toEqual(["depende de"]);
    expect(titleOf(items)).toBe("");
  });
  it("rechaza un texto dañado y acepta las uniones de versiones anteriores", () => {
    const read = (label: unknown) => () => parseBoard(serialize([items[0], items[1], { ...link, label } as Item], {}, null));
    expect(read(undefined)).not.toThrow();
    expect(read({ text: 5, w: 1, h: 1 })).toThrow("dañado");
  });
});
