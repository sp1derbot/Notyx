import { describe, expect, it } from "vitest";
import { setLang } from "../src/lang";
import { linesOf, snippet, wordsOf } from "../src/find";
import { titleOf, type Item } from "../src/model";
import { results, timeLeft, when } from "../src/notes";

setLang("es");

const note = (text: string): Item => ({ id: text, type: "note", x: 0, y: 0, w: 9, h: 9, color: "#ffffff", text });

describe("nombre automático", () => {
  it("usa la primera línea con texto", () => {
    expect(titleOf([note("  \n"), note("\n  Lista de compras \npan")])).toBe("Lista de compras");
    expect(titleOf([])).toBe("");
  });
});

describe("fecha de la lista", () => {
  const now = new Date(2026, 11, 26, 0, 30);
  it("distingue hoy, ayer y días anteriores aunque pasen minutos de medianoche", () => {
    expect(when(new Date(2026, 11, 26, 0, 5).getTime(), now)).toBe("Hoy, 00:05");
    expect(when(new Date(2026, 11, 25, 23, 50).getTime(), now)).toBe("Ayer");
    expect(when(new Date(2026, 11, 3).getTime(), now)).toBe("3 dic");
    expect(when(new Date(2025, 4, 3).getTime(), now)).toMatch(/2025/);
  });
});

describe("búsqueda", () => {
  const list = ["Canción de cuna", "Lista de compras", ""].map((name, n) => ({ id: String(n), name, custom: true, edited: 0, deleted_at: 0, pinned: false }));
  const ids = (q: string) => results(list, q, false, () => []).map((r) => r.note.id).join("");
  it("ignora tildes, mayúsculas y orden de palabras", () => {
    expect(ids("CANCION")).toBe("0");
    expect(ids("compras  lis")).toBe("1");
    expect(ids("sin titulo")).toBe("2");
    expect(ids(" ")).toBe("012");
    expect(ids("viaje")).toBe("");
  });
});

it("la papelera cuenta los días que quedan", () => {
  const day = 864e5, now = 100 * day;
  expect(timeLeft(now, now)).toBe("Quedan 30 días");
  expect(timeLeft(now - 28.5 * day, now)).toBe("Quedan 2 días");
  expect(timeLeft(now - 29.5 * day, now)).toBe("Queda 1 día");
  expect(timeLeft(now - 40 * day, now)).toBe("Queda 1 día");
});

describe("búsqueda en el contenido", () => {
  const boards: Record<string, Item[]> = {
    a: [note("☐ Reservar hotel\n☑ Avión a París"), note("Hotel céntrico")],
    b: [note("nada")],
    c: [note("pan"), note("queso")],
  };
  const list = [["a", "Viaje", 3], ["b", "Hoteles", 1], ["c", "Compra", 2]].map(([id, name, edited]) =>
    ({ id: id as string, name: name as string, custom: true, edited: edited as number, deleted_at: 0, pinned: false }));
  const find = (q: string) => results(list, q, false, (id) => linesOf(boards[id])).map((r) => [r.note.id, r.hits.length]);
  it("encuentra lo escrito, con las notas que coinciden por nombre delante", () => {
    expect(find("hotel")).toEqual([["b", 0], ["a", 2]]);
    expect(find("avion paris")).toEqual([["a", 1]]);
    expect(find("xyz")).toEqual([]);
  });
  it("admite palabras repartidas entre el nombre y varios objetos", () => {
    expect(find("queso pan")).toEqual([["c", 2]]);
    expect(find("viaje avion")).toEqual([["a", 1]]);
  });
  it("muestra el trozo con las tildes originales y sin la casilla", () => {
    const [line] = linesOf(boards.a);
    expect(snippet(line, wordsOf("PARIS"))).toEqual(["Avión a ", "París", ""]);
    expect(snippet(line, wordsOf("reser"))).toEqual(["", "Reser", "var hotel"]);
    const [long] = linesOf([note("una frase bastante larga que acaba en perro grande")]);
    expect(snippet(long, wordsOf("perro"))).toEqual(["…acaba en ", "perro", " grande"]);
  });
  it("las posiciones aguantan emojis y tildes sueltas", () => {
    const [l] = linesOf([note("😀 Cafe\u0301 İstanbul té")]);
    expect(snippet(l, wordsOf("te"))[1]).toBe("té");
    expect(snippet(l, wordsOf("cafe"))[1]).toBe("Café");
  });
});

it("las notas fijadas van primero, también al buscar, pero no en la papelera", () => {
  const list = [["a", "Pan", 3, false], ["b", "Plan", 1, true], ["c", "Pera", 2, false], ["d", "Pino", 4, true]].map(([id, name, edited, pinned]) =>
    ({ id: id as string, name: name as string, custom: true, edited: edited as number, deleted_at: edited as number, pinned: pinned as boolean }));
  const ids = (q: string, trash = false) => results(list, q, trash, () => []).map((r) => r.note.id).join("");
  expect(ids("")).toBe("dbac");
  expect(ids("an")).toBe("ba");
  expect(ids("", true)).toBe("dacb");
});
