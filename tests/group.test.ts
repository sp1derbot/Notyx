import { expect, it } from "vitest";
import { blockOf, cloneItems, groupItems, lookupIn, removeItems, resolveConnector, ungroupItems, withGroups } from "../src/geometry";
import { parseBoard, serialize, type Connector, type End, type Item } from "../src/model";

const note = (id: string, group?: string): Item => ({ id, type: "note", x: 0, y: 0, w: 9, h: 9, color: "#ffe066", text: id, group });
const link: Item = { id: "u", type: "connector", from: { item: "a" }, to: { item: "b" }, color: "#1b2a2f", width: 2 };
const groups = (items: readonly Item[]) => items.map((i) => i.group);
let n = 0;
const id = () => `n${++n}`;

it("agrupa lo elegido y la unión que haya entre medias", () =>
  expect(groups(groupItems([note("a"), note("b"), note("c"), link], new Set(["a", "b"]), "g"))).toEqual(["g", "g", undefined, "g"]));
it("elegir uno elige su grupo, y agrupar funde los grupos", () => {
  const items = [note("a", "g"), note("b", "g"), note("c"), note("d", "h")];
  expect([...withGroups(items, new Set(["a", "c"]))].sort()).toEqual(["a", "b", "c"]);
  expect(groups(groupItems(items, new Set(["a", "d"]), "k"))).toEqual(["k", "k", undefined, "k"]);
  expect(groups(ungroupItems(items, new Set(["a", "b"])))).toEqual([undefined, undefined, undefined, "h"]);
});
it("la copia de un grupo es otro grupo; la de un solo objeto va suelta", () => {
  const items = [note("a", "g"), note("b", "g"), note("c")];
  const [a, b, c] = cloneItems(items, items, 0, 0, id);
  expect(a.group).toBeTruthy();
  expect(a.group).not.toBe("g");
  expect(b.group).toBe(a.group);
  expect(c.group).toBeUndefined();
  expect(cloneItems([items[0]], items, 0, 0, id)[0].group).toBeUndefined();
});
it("el grupo se guarda en el archivo", () => expect(groups(parseBoard(serialize([note("a", "g")], {}, null)).items)).toEqual(["g"]));

const at = (id: string, x: number, group?: string): Item => ({ id, type: "note", x, y: 0, w: 100, h: 100, color: "#ffe066", text: id, group });
const tie = (from: End, to: End): Connector => ({ id: "u", type: "connector", from, to, color: "#1b2a2f", width: 2 });
const board = [at("a", 0, "g"), at("b", 200, "g"), at("c", 600)];
const ends = (items: readonly Item[]) => { const c = items.find((i) => i.type === "connector") as Connector; return [c.from, c.to]; };

it("una unión con el grupo sale del borde del grupo y va y vuelve en el archivo", () => {
  const items = [...board, tie({ item: "a", whole: true }, { item: "c" })];
  expect(resolveConnector(items[3] as Connector, lookupIn(items))[0]).toEqual({ x: 300, y: 50 });
  expect(parseBoard(serialize(items, {}, null)).items).toEqual(items);
  expect(blockOf(items.slice(0, 2))).toEqual({ item: "a", whole: true });
  expect(blockOf([items[0], items[2]])).toBeNull();
});
it("al desagrupar, la unión pasa al objeto más cercano", () =>
  expect(ends(ungroupItems([...board, tie({ item: "a", whole: true }, { item: "c" })], new Set(["a", "b"])))).toEqual([{ item: "b" }, { item: "c" }]));
it("borrar un objeto no suelta la unión mientras quede grupo", () => {
  const items = [...board, tie({ item: "a", whole: true }, { item: "c" })];
  expect(ends(removeItems(items, new Set(["a"])))[0]).toEqual({ item: "b", whole: true });
  expect(ends(removeItems(items, new Set(["a", "b"])))[0]).toEqual({ x: 300, y: 50 });
});
it("copiar el grupo copia su unión; agrupar los dos lados la deja entre objetos", () => {
  const items = [...board, tie({ item: "a", whole: true }, { item: "c" })];
  const copy = cloneItems(items, items, 0, 0, id);
  expect(ends(copy)).toEqual([{ item: copy[0].id, whole: true }, { item: copy[2].id }]);
  expect(ends(groupItems(items, new Set(["a", "c"]), "k"))).toEqual([{ item: "a" }, { item: "c" }]);
});
