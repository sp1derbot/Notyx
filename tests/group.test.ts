import { expect, it } from "vitest";
import { cloneItems, groupItems, ungroupItems, withGroups } from "../src/geometry";
import { parseBoard, serialize, type Item } from "../src/model";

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
