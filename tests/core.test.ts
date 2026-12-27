import { describe, expect, it } from "vitest";
import { boundsOf, cloneItems, curveOf, freeSpot, hits, lookupIn, removeItems, rescale, resolveConnector, topHit, translate } from "../src/geometry";
import { parseBoard, serialize, type Connector, type Item, type Note } from "../src/model";
import { Store } from "../src/store";
import { fit, wrap } from "../src/text";

const note = (id: string, x: number, y = 0): Note =>
  ({ id, type: "note", x, y, w: 100, h: 100, color: "#ffe066", text: "" });
const link: Connector =
  { id: "c", type: "connector", from: { item: "a" }, to: { item: "b" }, color: "#000000", width: 2 };
const scene: Item[] = [note("a", 0), note("b", 300), link];

describe("conectores", () => {
  it("van de borde a borde y siguen al objeto", () => {
    expect(resolveConnector(link, lookupIn(scene))).toEqual([{ x: 100, y: 50 }, { x: 300, y: 50 }]);
    const moved = [scene[0], translate(scene[1], 100, 0), link];
    expect(resolveConnector(link, lookupIn(moved))[1]).toEqual({ x: 400, y: 50 });
  });
  it("quedan sueltos en su sitio al borrar un extremo", () => {
    const c = removeItems(scene, new Set(["b"])).find((i) => i.id === "c") as Connector;
    expect(c.from).toEqual({ item: "a" });
    expect(c.to).toEqual({ x: 300, y: 50 });
  });
  it("al copiar se unen a las copias", () => {
    let n = 0;
    const copy = cloneItems(scene, scene, 10, 10, () => `n${n++}`);
    expect(copy[2]).toMatchObject({ id: "n2", from: { item: "n0" }, to: { item: "n1" } });
  });
  it("copiado solo, conserva la posición", () => {
    const [c] = cloneItems([link], scene, 10, 0, () => "z") as Connector[];
    expect(c.from).toEqual({ x: 110, y: 50 });
  });
});

describe("geometría", () => {
  it("la elipse no se toca en su esquina", () => {
    const e: Item = { id: "e", type: "shape", shape: "ellipse", x: 0, y: 0, w: 100, h: 100, color: "#000000", width: 2, text: "" };
    expect(hits(e, { x: 3, y: 3 }, 0, () => undefined)).toBe(false);
    expect(hits(e, { x: 50, y: 50 }, 0, () => undefined)).toBe(true);
  });
  it("elige el objeto de encima", () => {
    expect(topHit([note("a", 0), note("b", 50)], { x: 75, y: 50 }, 0)?.id).toBe("b");
  });
  it("escala trazos", () => {
    const s: Item = { id: "s", type: "stroke", kind: "pen", color: "#000000", width: 2, points: [0, 0, 10, 10] };
    expect(rescale(s, { x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 20, h: 20 }))
      .toMatchObject({ width: 4, points: [5, 5, 25, 25] });
  });
});

describe("historial", () => {
  it("la vista previa no crea pasos y deshacer vuelve a 'guardado'", () => {
    const s = new Store(() => {});
    s.preview([note("a", 0)]);
    expect(s.canUndo).toBe(false);
    s.commit();
    expect(s.dirty).toBe(true);
    s.undo();
    expect(s.dirty).toBe(false);
    s.redo();
    expect(s.items).toHaveLength(1);
  });
  it("cancelar descarta la acción a medias", () => {
    const s = new Store(() => {});
    s.preview([note("a", 0)]);
    s.cancel();
    expect(s.items).toHaveLength(0);
  });
});

describe("archivo", () => {
  it("ida y vuelta, sin imágenes que ya no se usan", () => {
    const b = parseBoard(serialize(scene, { x: "data:image/png;base64,AA" }, { x: 1, y: 2, zoom: 1 }));
    expect(b.items).toEqual(scene);
    expect(b.assets).toEqual({});
  });
  it("una imagen sin su archivo no impide abrir lo demás", () => {
    const photo: Item = { id: "b", type: "image", asset: "perdida", x: 300, y: 0, w: 100, h: 100 };
    const b = parseBoard(serialize([note("a", 0), photo, link], {}, null));
    expect(b.items.map((i) => i.id)).toEqual(["a", "c"]);
    expect(b.items[1]).toMatchObject({ from: { item: "a" }, to: { x: 300, y: 50 } });
  });
  it.each([
    ["no es JSON", "hola"],
    ["otro formato", "{}"],
    ["versión futura", '{"format":"notyx","version":2,"items":[],"assets":{}}'],
    ["objeto dañado", '{"format":"notyx","version":1,"items":[{"id":"a","type":"note"}],"assets":{}}'],
    ["conector a la nada", serialize([link], {}, null)],
    ["ids repetidos", serialize([note("a", 0), note("a", 1)], {}, null)],
  ])("rechaza: %s", (_, json) => expect(() => parseBoard(json)).toThrow());
});

describe("texto", () => {
  const m = (t: string) => t.length;
  it("ajusta, parte palabras largas y conserva líneas vacías", () => {
    expect(wrap("hola que tal", 8, m).map((l) => l.text)).toEqual(["hola que", "tal"]);
    expect(wrap("abcdefgh", 3, m).map((l) => l.text)).toEqual(["abc", "def", "gh"]);
    expect(wrap("a\n\nb", 5, m).map((l) => l.text)).toEqual(["a", "", "b"]);
  });
  it("reduce la letra hasta que cabe", () => {
    const r = fit("x".repeat(60), 100, 100, 20, 1.2, (s) => (t) => t.length * s * 0.5);
    expect(r.size).toBeLessThan(20);
    expect(r.lines.length * r.size * 1.2).toBeLessThanOrEqual(100);
  });
});

describe("curva de los conectores", () => {
  const box = (id: string, x: number, y: number): Item => ({ id, type: "note", x, y, w: 100, h: 100, color: "#ffffff", text: "" });
  it("une los lados que se miran y sale en perpendicular", () => {
    const [p, c1, c2, q] = curveOf(link, lookupIn([box("a", 0, 0), box("b", 60, 300)]));
    expect([p, q]).toEqual([{ x: 50, y: 100 }, { x: 110, y: 300 }]);
    expect(c1.x).toBe(p.x);
    expect(c1.y).toBeGreaterThan(p.y);
    expect(c2.x).toBe(q.x);
    expect(c2.y).toBeLessThan(q.y);
  });
  it("también hacia atrás", () => {
    const [p, , , q] = curveOf(link, lookupIn([box("a", 400, 0), box("b", 0, 50)]));
    expect([p, q]).toEqual([{ x: 400, y: 50 }, { x: 100, y: 100 }]);
  });
  it("se elige tocando la curva, no la recta entre sus extremos", () => {
    const l = lookupIn([box("a", 0, 0), box("b", 300, 400)]);
    const [p, , , q] = curveOf(link, l), at = (k: number) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    expect(hits(link, at(0.5), 4, l)).toBe(true);
    expect(hits(link, at(0.2), 4, l)).toBe(false);
    expect(boundsOf(link, l)).toEqual({ x: 50, y: 100, w: 300, h: 300 });
  });
});

describe("mapa de ideas", () => {
  const from = { x: 0, y: 0, w: 200, h: 200 };
  it("coloca la nota enfrente del lado pedido", () => {
    const at = [0, 1, 2, 3].map((s) => freeSpot(from, s, 200, 200, [from]));
    expect(at.map((b) => [b.x, b.y])).toEqual([[0, -300], [300, 0], [0, 300], [-300, 0]]);
  });
  it("reparte las hermanas a un lado y a otro sin pisarse", () => {
    const taken = [from];
    for (let n = 0; n < 5; n++) taken.push(freeSpot(from, 1, 200, 200, taken));
    expect(taken.slice(1).map((b) => b.y)).toEqual([0, 232, -232, 464, -464]);
  });
  it("un marco que rodea al objeto no estorba", () => {
    expect(freeSpot(from, 1, 200, 200, [from, { x: -50, y: -50, w: 900, h: 900 }]).y).toBe(0);
  });
  it("el eje fijado mantiene el lado aunque la nota quede muy abajo, y se suelta si no hay hueco", () => {
    const n = (id: string, x: number, y: number): Item => ({ id, type: "note", x, y, w: 200, h: 200, color: "#ffffff", text: "" });
    const c = { ...link, axis: "x" as const };
    expect(curveOf(c, lookupIn([n("a", 0, 0), n("b", 300, 700)]))[0]).toEqual({ x: 200, y: 100 });
    expect(curveOf(c, lookupIn([n("a", 0, 0), n("b", 50, 700)]))[0]).toEqual({ x: 100, y: 200 });
  });
});
