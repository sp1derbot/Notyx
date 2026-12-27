import { expect, it } from "vitest";
import { rowsOf } from "../src/notes";
import { sizeFrom } from "../src/ui";

const note = (id: string, folder?: string) => ({ id, name: id, custom: true, edited: 0, deleted_at: 0, pinned: false, folder });
const brief = (closed: string[]) => rowsOf([note("a", "2"), note("b"), note("c", "perdida"), note("d", "2")], [{ id: "1", name: "Zeta" }, { id: "2", name: "Ámbar" }], new Set(closed))
  .map((r) => ("count" in r ? `${r.folder.name}:${r.count}` : "empty" in r ? "vacía" : r.note.id)).join(" ");

it("primero las carpetas por nombre, después las notas sueltas; ninguna nota se pierde de vista", () => {
  expect(brief([])).toBe("Ámbar:2 a d Zeta:0 vacía b c");
  expect(brief(["1", "2"])).toBe("Ámbar:2 Zeta:0 b c");
});
it("el tamaño escrito admite cualquier número razonable", () => {
  expect(["37", " 22 px", "13,6", "9999", "1"].map(sizeFrom)).toEqual([37, 22, 14, 400, 4]);
  expect(["", "hola", "-5", "0"].map(sizeFrom)).toEqual([null, null, null, null]);
});
