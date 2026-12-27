import { expect, it } from "vitest";
import type { Item } from "../src/model";
import { STEPS, type View } from "../src/tour";

const view = (v: Partial<View> = {}): View => ({ note: "1", items: [], camera: { x: 0, y: 0, zoom: 1 }, editing: false, ...v });
const note = (text: string) => ({ id: "n", type: "note", x: 0, y: 0, w: 9, h: 9, color: "#ffffff", text }) as Item;
const stroke = { id: "s", type: "stroke", kind: "pen", color: "#1b2a2f", width: 4, points: [0, 0, 1, 1] } as Item;
const done = (id: string, now: View, start = view()) => STEPS.find((s) => s.id === id)!.done!(now, start);

it("la nota cuenta al terminar de escribirla, no vacía ni a medias", () => {
  expect(done("note", view({ items: [note("")] }))).toBe(false);
  expect(done("note", view({ items: [note("Hola")], editing: true }))).toBe(false);
  expect(done("note", view({ items: [note("Hola")] }))).toBe(true);
});
it("dibujar pide un trazo nuevo", () => {
  const before = view({ items: [stroke] });
  expect(done("pen", before, before)).toBe(false);
  expect(done("pen", view({ items: [stroke, stroke] }), before)).toBe(true);
});
it("moverse vale con zoom o desplazamiento, no con un roce", () => {
  expect(done("move", view({ camera: { x: 5, y: 5, zoom: 1.02 } }))).toBe(false);
  expect(done("move", view({ camera: { x: 60, y: 0, zoom: 1 } }))).toBe(true);
  expect(done("move", view({ camera: { x: 0, y: 0, zoom: 0.8 } }))).toBe(true);
});
it("las tareas piden marcar una casilla", () => {
  expect(done("tasks", view({ items: [note("☐ Pan")] }))).toBe(false);
  expect(done("tasks", view({ items: [note("☐ Pan\n☑ Leche")] }))).toBe(true);
});
