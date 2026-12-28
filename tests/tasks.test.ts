import { describe, expect, it } from "vitest";
import { titleOf, type Item } from "../src/model";
import { backspace, check, enter, toggleDone, toggleRange, toggleTasks, typed, type Edit } from "../src/tasks";
import { progress as tasksProgress } from "../src/tasks";

const apply = (text: string, e: Edit | null) => e && text.slice(0, e.from) + e.put + text.slice(e.to);

describe("casillas", () => {
  it("marca solo la línea pedida, y solo si es una tarea", () => {
    expect(toggleDone("Lista\n☐ pan\n☐ leche", 2)).toBe("Lista\n☐ pan\n☑ leche");
    expect(toggleDone("☑ pan", 0)).toBe("☐ pan");
    expect(toggleDone("Lista\n☐ pan", 0)).toBe("Lista\n☐ pan");
  });
  it("pone y quita casillas sin tocar las líneas vacías ni lo marcado", () => {
    expect(toggleTasks("pan\n\n☑ leche")).toBe("☐ pan\n\n☑ leche");
    expect(toggleTasks("☐ pan\n\n☑ leche")).toBe("pan\n\nleche");
    expect(toggleTasks("")).toBe("☐ ");
  });
  it("el botón al escribir afecta a las líneas seleccionadas", () => {
    const t = "Lista\npan\nleche";
    expect(apply(t, toggleRange(t, 8, 12))).toBe("Lista\n☐ pan\n☐ leche");
    expect(apply(t, toggleRange(t, 0, 0))).toBe("☐ Lista\npan\nleche");
  });
});

describe("teclado", () => {
  it("[] y espacio al empezar la línea crea una casilla", () => {
    expect(apply("a\n[] ", typed("a\n[] ", 5))).toBe("a\n☐ ");
    expect(apply("[x] pan", typed("[x] pan", 4))).toBe("☑ pan");
    expect(typed("ver [] ", 7)).toBeNull();
    expect(typed("[] pan", 6)).toBeNull();
    expect(typed("[] pan", 6, 6)).toEqual({ from: 0, to: 3, put: "☐ ", caret: 5 });
  });
  it("Intro sigue la lista y en una tarea vacía la termina", () => {
    expect(apply("☑ pan", enter("☑ pan", 5, 5))).toBe("☑ pan\n☐ ");
    expect(apply("☐ pan y sal", enter("☐ pan y sal", 5, 6))).toBe("☐ pan\n☐ y sal");
    expect(apply("☐ pan\n☐ ", enter("☐ pan\n☐ ", 8, 8))).toBe("☐ pan\n");
    expect(enter("pan", 3, 3)).toBeNull();
    expect(enter("☐ pan", 0, 0)).toBeNull();
  });
  it("Retroceso tras la casilla la quita", () => {
    expect(apply("☐ pan", backspace("☐ pan", 2, 2))).toBe("pan");
    expect(backspace("☐ pan", 3, 3)).toBeNull();
    expect(backspace("☐ pan", 2, 4)).toBeNull();
  });
  it("Ctrl Intro marca la tarea del cursor", () => {
    expect(apply("☐ pan\n☐ sal", check("☐ pan\n☐ sal", 9))).toBe("☐ pan\n☑ sal");
    expect(check("pan", 1)).toBeNull();
  });
});

it("el nombre de la nota no lleva la casilla", () => {
  const n = (text: string) => ({ id: "1", type: "note", x: 0, y: 0, w: 9, h: 9, color: "#ffffff", text }) as Item;
  expect(titleOf([n("☐ \n☑ Comprar pan")])).toBe("Comprar pan");
});

it("cuenta las tareas hechas y no los renglones normales", () => {
  expect(tasksProgress("Compra\n☑ Pan\n☐ Leche\n\n☑ Té")).toEqual({ done: 2, total: 3 });
  expect(tasksProgress("Compra")).toEqual({ done: 0, total: 0 });
});

it("una lista con guiones pasa a casillas en su sitio y el título queda igual", () => {
  const list = "Pendiente IMPORTANTE:\n\n- Grabar\n- Poner ads en Roblox - Studio.\n•Icono";
  const made = "Pendiente IMPORTANTE:\n\n☐ Grabar\n☐ Poner ads en Roblox - Studio.\n☐ Icono";
  expect(toggleTasks(list)).toBe(made);
  expect(toggleTasks(made)).toBe("Pendiente IMPORTANTE:\n\nGrabar\nPoner ads en Roblox - Studio.\nIcono");
  expect(toggleTasks("Compra\n- [x] pan\n* sal\n-5 grados")).toBe("Compra\n☑ pan\n☐ sal\n-5 grados");
  expect(toggleTasks("Compra:\npan\nsal")).toBe("Compra:\n☐ pan\n☐ sal");
  expect(toggleTasks("Compra:")).toBe("☐ Compra:");
  expect(toggleTasks("Compra\n☑ pan", true)).toBe("Compra\npan");
});
