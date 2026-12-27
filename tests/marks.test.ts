import { describe, expect, it } from "vitest";
import { realign, restyleRange, runs, shared, splice, without, type Marks } from "../src/marks";
import { parseBoard, serialize, type Item } from "../src/model";
import { wrap } from "../src/text";

const text = "uno dos tres";
const two: Marks = [{ from: 4, to: 7, bold: true }];

describe("estilo por palabras", () => {
  it("se pone en una parte y se une con lo de al lado", () => {
    expect(restyleRange(undefined, 12, 4, 7, { bold: true })).toEqual(two);
    expect(restyleRange(two, 12, 7, 12, { bold: true })).toEqual([{ from: 4, to: 12, bold: true }]);
    expect(restyleRange(two, 12, 5, 6, { italic: true })).toEqual([{ from: 4, to: 5, bold: true }, { from: 5, to: 6, bold: true, italic: true }, { from: 6, to: 7, bold: true }]);
  });
  it("quitarlo deja el texto como estaba", () => expect(restyleRange(two, 12, 0, 12, { bold: false })).toBeUndefined());
  it("quita la negrita a una palabra de un texto en negrita", () => {
    const marks = restyleRange(undefined, 12, 4, 7, { bold: false }, { bold: true });
    expect(marks).toEqual([{ from: 4, to: 7, bold: false }]);
    expect(shared(marks, 4, 7, { bold: true }).bold).toBe(false);
    expect(shared(marks, 0, 3, { bold: true }).bold).toBe(true);
    expect(restyleRange(marks, 12, 4, 7, { bold: true }, { bold: true })).toBeUndefined();
  });
  it("escribir y borrar mueve los tramos", () => {
    expect(splice(two, 12, 0, 0, 3)).toEqual([{ from: 7, to: 10, bold: true }]);
    expect(splice(two, 12, 7, 7, 1)).toEqual([{ from: 4, to: 8, bold: true }]);
    expect(splice(two, 12, 4, 4, 1)).toEqual([{ from: 5, to: 8, bold: true }]);
    expect(splice(two, 12, 5, 12, 0)).toEqual([{ from: 4, to: 5, bold: true }]);
    expect(splice(two, 12, 0, 12, 0)).toBeUndefined();
    expect(splice(undefined, 3, 3, 3, 2, { italic: true })).toEqual([{ from: 3, to: 5, italic: true }]);
  });
  it("poner y marcar casillas no los descoloca", () => {
    const old = "uno\nuno dos", marks: Marks = [{ from: 8, to: 11, bold: true }];
    const list = realign(marks, old, "☐ uno\n☐ uno dos");
    expect(list).toEqual([{ from: 12, to: 15, bold: true }]);
    expect(realign(list, "☐ uno\n☐ uno dos", "☐ uno\n☑ uno dos")).toEqual(list);
    expect(realign(list, "☐ uno\n☐ uno dos", old)).toEqual(marks);
  });
  it("los tramos cubren el trozo entero, aunque sobren letras de una versión anterior", () => {
    expect(runs(two, 2, 9).map((r) => [r.from, r.to, !!r.style.bold])).toEqual([[2, 4, false], [4, 7, true], [7, 9, false]]);
    expect(runs(two, 0, 5).map((r) => [r.from, r.to])).toEqual([[0, 4], [4, 5]]);
    expect(splice(two, 5, 5, 5, 1)).toEqual([{ from: 4, to: 6, bold: true }]);
  });
  it("la letra del objeto entero manda sobre las palabras", () => expect(without([{ from: 0, to: 2, bold: true, font: "mano" }], ["bold"])).toEqual([{ from: 0, to: 2, font: "mano" }]));
  it("cada línea sabe dónde empieza y las palabras anchas se miden como tales", () => {
    expect(wrap("uno dos\n\ntres", 4, (t) => t.length)).toEqual([{ text: "uno", from: 0 }, { text: "dos", from: 4 }, { text: "", from: 8 }, { text: "tres", from: 9 }]);
    const wide = (t: string, from: number) => runs(two, from, from + t.length).reduce((n, r) => n + (r.to - r.from) * (r.style.bold ? 2 : 1), 0);
    expect(wrap(text, 8, wide).map((l) => l.text)).toEqual(["uno", "dos", "tres"]);
  });
  it("va y vuelve en el archivo; los tramos imposibles se rechazan", () => {
    const note = (marks: unknown) => ({ id: "a", type: "note", x: 0, y: 0, w: 9, h: 9, color: "#ffe066", text, marks }) as unknown as Item;
    expect(parseBoard(serialize([note(two)], {}, null)).items).toEqual([note(two)]);
    for (const bad of [[{ from: 3, to: 3 }], [{ from: -1, to: 2 }], [{ from: 0, to: 5 }, { from: 4, to: 6 }], "x"]) expect(() => parseBoard(serialize([note(bad)], {}, null))).toThrow();
  });
});
