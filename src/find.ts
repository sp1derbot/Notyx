import { textIn, type Items } from "./model";
import { plain } from "./tasks";

/** Texto de un objeto del tablero, con su versión para comparar. */
export type Line = { item: string; text: string; folded: string };

/** Quita tildes y mayúsculas letra a letra, para que cada posición coincida con la del original. */
export const fold = (s: string): string =>
  Array.from(s, (c) => c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().slice(0, c.length).padEnd(c.length)).join("");
export const wordsOf = (query: string): string[] => fold(query.normalize("NFC")).split(/\s+/).filter(Boolean);

const made = new WeakMap<Items, Line[]>();
export function linesOf(items: Items): Line[] {
  let list = made.get(items);
  if (!list) {
    list = items.flatMap((i) => {
      const own = textIn(i);
      if (!own.trim()) return [];
      const text = own.normalize("NFC").split("\n").map(plain).join("\n");
      return [{ item: i.id, text, folded: fold(text) }];
    });
    made.set(items, list);
  }
  return list;
}

/** Objetos que contienen todas las palabras, o null si a la nota le falta alguna. El nombre también cuenta. */
export function search(name: string, lines: readonly Line[], words: readonly string[]): Line[] | null {
  const title = fold(name.normalize("NFC"));
  if (!words.every((w) => title.includes(w) || lines.some((l) => l.folded.includes(w)))) return null;
  const full = lines.filter((l) => words.every((w) => l.folded.includes(w)));
  // Las palabras pueden estar repartidas entre varios objetos: entonces sirven los que tengan alguna.
  if (full.length || words.every((w) => title.includes(w))) return full;
  return lines.filter((l) => words.some((w) => l.folded.includes(w)));
}

/** Trozo de texto alrededor de la primera palabra encontrada: antes, coincidencia y después. */
export function snippet(line: Line, words: readonly string[]): [string, string, string] {
  const found = words.map((w) => ({ at: line.folded.indexOf(w), size: w.length })).filter((f) => f.at >= 0).sort((a, b) => a.at - b.at)[0];
  if (!found) return [line.text.split("\n")[0], "", ""];
  const { at, size } = found;
  const from = line.text.lastIndexOf("\n", at - 1) + 1, end = line.text.indexOf("\n", at + size);
  let before = line.text.slice(from, at);
  if (before.length > 12) {
    const cut = before.indexOf(" ", before.length - 12);
    before = "…" + before.slice(cut < 0 ? before.length - 10 : cut + 1);
  }
  return [before, line.text.slice(at, at + size), line.text.slice(at + size, end < 0 ? undefined : end).slice(0, 60)];
}
