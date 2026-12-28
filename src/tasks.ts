/**
 * Casillas de tareas. Viven en el propio texto, como líneas que empiezan por ☐ o ☑: así el formato
 * de archivo no cambia y al copiar una lista se entiende en cualquier programa.
 */
export const OPEN = "☐ ", DONE = "☑ ";

export const isTask = (line: string) => /^[☐☑]/.test(line);
export const isDone = (line: string) => line.startsWith("☑");
export const hasTasks = (text: string) => /^[☐☑]/m.test(text);
export const plain = (line: string) => line.replace(/^[☐☑] ?/, "");

/** Tareas hechas y totales. */
export function progress(text: string): { done: number; total: number } {
  const list = text.split("\n").filter(isTask);
  return { done: list.filter(isDone).length, total: list.length };
}

/** Marca o desmarca la línea n. */
export function toggleDone(text: string, n: number): string {
  const lines = text.split("\n");
  if (isTask(lines[n] ?? "")) lines[n] = (isDone(lines[n]) ? "☐" : "☑") + lines[n].slice(1);
  return lines.join("\n");
}

/** Guion o punto con el que se escribe una lista a mano, con o sin los corchetes de otros programas. */
const BULLET = /^\s*(?:[-–—•*·]\s+(?:\[( |x)?\]\s+)?|[-•](?=\p{L}))/iu;
const isTitle = (line: string) => /:\s*$/.test(line);

/**
 * Convierte las líneas en tareas, o las devuelve a texto si ya lo eran todas. En una lista con guiones,
 * las casillas ocupan su lugar y el resto queda igual. Sin guiones, un título acabado en dos puntos no
 * es una tarea. Las líneas vacías se respetan. `clear` quita las casillas aunque haya más texto.
 */
export function toggleTasks(text: string, clear = false): string {
  const lines = text.split("\n");
  const full = lines.filter((l) => l.trim());
  if (!full.length) return OPEN;
  if (full.some((l) => BULLET.test(l))) return lines.map((l) => l.replace(BULLET, (_, x) => (x?.trim() ? DONE : OPEN))).join("\n");
  const rest = full.filter((l) => !isTitle(l) || isTask(l));
  if (rest.length && !clear && !rest.every(isTask)) return lines.map((l) => (!l.trim() || isTask(l) || isTitle(l) ? l : OPEN + l)).join("\n");
  const off = clear || rest.length > 0;
  return lines.map((l) => (off ? plain(l) : !l.trim() || isTask(l) ? l : OPEN + l)).join("\n");
}

/** Cambio que hacer en el texto: sustituir de `from` a `to` por `put` y dejar el cursor en `caret`. */
export type Edit = { from: number; to: number; put: string; caret: number };

const lineAt = (text: string, at: number) => {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at);
  return { from, to: end < 0 ? text.length : end, line: text.slice(from, end < 0 ? undefined : end) };
};
const marker = (line: string) => line.length - plain(line).length;

/**
 * Escribir `[] `, `[ ] ` o `[x] ` al empezar una línea crea una casilla. `added` son los caracteres
 * recién escritos: si no completan la marca no se toca, para poder deshacerla y dejar los corchetes.
 */
export function typed(text: string, caret: number, added = 1): Edit | null {
  const { from } = lineAt(text, caret);
  const m = /^\[( |x)?\] /i.exec(text.slice(from, caret));
  if (!m || caret - added >= from + m[0].length) return null;
  return { from, to: from + m[0].length, put: m[1]?.trim() ? DONE : OPEN, caret: caret - m[0].length + 2 };
}

/** Intro sigue la lista; en una tarea vacía, la termina. */
export function enter(text: string, start: number, end: number): Edit | null {
  const { from, line } = lineAt(text, start);
  const k = marker(line);
  if (!isTask(line) || start < from + k) return null;
  if (start === end && !plain(line).trim()) return { from, to: from + line.length, put: "", caret: from };
  return { from: start, to: end, put: "\n" + OPEN, caret: start + 3 };
}

/** Retroceso justo tras la casilla la quita entera. */
export function backspace(text: string, start: number, end: number): Edit | null {
  const { from, line } = lineAt(text, start);
  return start === end && isTask(line) && start === from + marker(line) ? { from, to: start, put: "", caret: from } : null;
}

/** Marca la tarea donde está el cursor. */
export function check(text: string, caret: number): Edit | null {
  const { from, line } = lineAt(text, caret);
  return isTask(line) ? { from, to: from + 1, put: isDone(line) ? "☐" : "☑", caret } : null;
}

/** Pone o quita casillas en las líneas seleccionadas. */
export function toggleRange(text: string, start: number, end: number): Edit {
  const from = lineAt(text, start).from, to = lineAt(text, end).to;
  const put = toggleTasks(text.slice(from, to));
  return { from, to, put, caret: from + put.length };
}
