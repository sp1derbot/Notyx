import { describe, expect, it } from "vitest";
import { rescale } from "../src/geometry";
import { parseBoard, relook, serialize, type Item, type Look } from "../src/model";
import { fit } from "../src/text";

const note = (look?: Look): Item => ({ id: "a", type: "note", x: 0, y: 0, w: 100, h: 100, color: "#ffe066", text: "hola", look });

describe("letra", () => {
  it("guarda solo lo que no es normal", () => {
    expect(relook(undefined, { bold: true })).toEqual({ bold: true });
    expect(relook({ bold: true, font: "mano" }, { bold: false, size: 20 })).toEqual({ font: "mano", size: 20 });
    expect(relook({ font: "mano", size: 20 }, { font: "", size: undefined })).toBeUndefined();
  });
  it("va y vuelve en el archivo, y una nota de antes sigue igual", () => {
    const look: Look = { font: "clasica", size: 32, align: "right", bold: true, italic: true, under: true, strike: true };
    expect(parseBoard(serialize([note(look)], {}, null)).items).toEqual([note(look)]);
    expect(serialize([note()], {}, null)).not.toContain("look");
  });
  it.each([[{ size: -1 }], [{ size: "20" }], [{ align: "arriba" }], ["negrita"]])("rechaza %j", (look) =>
    expect(() => parseBoard(serialize([note(look as Look)], {}, null))).toThrow());
  it("una letra elegida que no cabe se reduce; si cabe, se respeta", () => {
    const measure = (s: number) => (t: string) => t.length * s * 0.5;
    expect(fit("hola", 100, 100, 40, 1.3, measure, 7).size).toBe(40);
    expect(fit("hola ".repeat(20), 100, 100, 40, 1.3, measure, 7).size).toBeLessThan(20);
    expect(fit("hola ".repeat(200), 100, 100, 5, 1.3, measure, 5).size).toBe(5);
  });
  it("crece con el objeto solo al ampliar en proporción", () => {
    const to = { x: 0, y: 0, w: 200, h: 200 }, from = { x: 0, y: 0, w: 100, h: 100 };
    expect(rescale(note({ size: 20 }), from, to, true)).toMatchObject({ w: 200, look: { size: 40 } });
    expect(rescale(note({ size: 20 }), from, to)).toMatchObject({ w: 200, look: { size: 20 } });
  });
});
