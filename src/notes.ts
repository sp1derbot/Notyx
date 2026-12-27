import type { Note } from "./files";
import { search, snippet, wordsOf, type Line } from "./find";
import { lang, t } from "./lang";
import { $, calm, EASE, line } from "./ui";

export const nameOf = (n: Note | undefined): string => n?.name || t("Nota sin título");

export type Result = { note: Note; hits: Line[] };
/** Notas que mostrar: las fijadas y después lo más reciente. Al buscar, antes las que coinciden por el nombre. */
export function results(notes: readonly Note[], query: string, trash: boolean, texts: (id: string) => readonly Line[]): Result[] {
  const words = wordsOf(query);
  const named = new Set<string>();
  const list = notes.flatMap((note): Result[] => {
    if (!words.length) return [{ note, hits: [] }];
    const hits = search(nameOf(note), texts(note.id), words);
    if (search(nameOf(note), [], words)) named.add(note.id);
    return hits ? [{ note, hits }] : [];
  });
  const rank = (r: Result) => Number(named.has(r.note.id));
  return list.sort((a, b) => rank(b) - rank(a) || (trash ? b.note.deleted_at - a.note.deleted_at : Number(b.note.pinned) - Number(a.note.pinned) || b.note.edited - a.note.edited));
}

/** Fecha corta: la hora si es de hoy, y el año solo si no es el actual. */
export function when(ms: number, now = new Date()): string {
  const d = new Date(ms);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 864e5);
  if (days <= 0) return t("Hoy, {hora}", { hora: d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) });
  if (days === 1) return t("Ayer");
  return d.toLocaleDateString(lang(), { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}

/** Lo que falta para que la papelera borre una nota. El plazo lo aplica `storage.rs` al abrir. */
export function timeLeft(deletedAt: number, now = Date.now()): string {
  const days = Math.min(30, Math.max(1, Math.ceil((deletedAt - now) / 864e5 + 30)));
  return days === 1 ? t("Queda 1 día") : t("Quedan {n} días", { n: days });
}

type Actions = {
  texts(id: string): readonly Line[];
  /** Coincidencia en la que está el tablero. */
  at: { note: string; item: string | null } | null;
  restore(id: string): void; purge(id: string): void; thumb(id: string): HTMLElement; open(id: string): void; rename(id: string, name: string): void; remove(id: string): void; pin(id: string, pinned: boolean): void };

const PIN = '<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5"/>';
const ICONS = {
  pin: line(PIN),
  unpin: line(PIN),
  rename: line('<path d="M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4"/>'),
  restore: line('<path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12H9"/>'),
  purge: line('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11l4 5M14 11l-4 5"/>'),
  remove: line('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
};

let renaming = false;
let drawn = "";
let first = true;

/** Lista de notas o papelera, lo más reciente primero. */
export function showNotes(notes: readonly Note[], current: string | null, trash: boolean, actions: Actions): void {
  const query = $<HTMLInputElement>("search").value.trim();
  const words = wordsOf(query);
  const found = results(notes, query, trash, actions.texts), list = found.map((r) => r.note);
  // En la papelera importa más el plazo que queda que el texto encontrado.
  const spots = new Map(trash ? [] : found.filter((r) => r.hits.length).map(({ note, hits }) => {
    const n = actions.at?.note === note.id ? Math.max(0, hits.findIndex((h) => h.item === actions.at!.item)) : 0;
    return [note.id, { text: snippet(hits[n], words), count: hits.length > 1 ? t("{n} de {total}", { n: n + 1, total: hits.length }) : "" }];
  }));
  const date = (n: Note) => (trash ? timeLeft(n.deleted_at) : when(n.edited));
  const empty = list.length ? "" : query ? t("Ninguna nota contiene «{texto}»", { texto: query }) : trash ? t("La papelera está vacía") : "";
  const key = JSON.stringify([lang(), current, trash, empty, list.map((n) => [n.id, n.name, n.pinned, date(n), spots.get(n.id)])]);
  // Rehacer la lista mientras se escribe un nombre lo borraría.
  if (renaming || key === drawn) return;
  drawn = key;
  $("no-match").hidden = !empty;
  $("no-match").querySelector("p")!.textContent = empty;
  $("no-match").querySelector("button")!.hidden = !query;
  const ul = $("notes");
  const focused = ul.contains(document.activeElement)
    ? { id: document.activeElement!.closest("li")!.dataset.id, cls: document.activeElement!.className } : null;

  const rows = () => new Map([...ul.children].map((li) => [(li as HTMLElement).dataset.id, li as HTMLElement]));
  const before = new Map([...rows()].map(([id, li]) => [id, li.offsetTop]));

  ul.replaceChildren(...list.map((n) => {
    const li = document.createElement("li");
    li.dataset.id = n.id;
    const open = document.createElement(trash ? "div" : "button");
    open.className = "open";
    if (n.id === current) open.setAttribute("aria-current", "true");
    const name = document.createElement("span"), time = document.createElement("time");
    name.textContent = nameOf(n);
    time.textContent = date(n);
    if (n.pinned && !trash) name.insertAdjacentHTML("afterbegin", line(PIN));
    const spot = spots.get(n.id);
    if (spot) {
      const text = document.createElement("p"), mark = document.createElement("mark");
      mark.textContent = spot.text[1];
      text.append(spot.text[0], mark, spot.text[2]);
      time.textContent = spot.count;
      li.classList.add("spot");
      open.append(actions.thumb(n.id), name, time, text);
    } else open.append(actions.thumb(n.id), name, time);
    const rename = () => startRename(li, n, (v) => { drawn = ""; actions.rename(n.id, v); });
    if (!trash) {
      open.onclick = () => actions.open(n.id);
      open.ondblclick = rename;
      li.onkeydown = (e) => { if (e.key === "F2") { e.preventDefault(); rename(); } };
    }
    const icon = (cls: keyof typeof ICONS, label: string, run: () => void) => {
      const b = document.createElement("button");
      b.className = cls;
      b.innerHTML = ICONS[cls];
      b.dataset.tip = t(label);
      b.setAttribute("aria-label", `${t(label)} ${nameOf(n)}`);
      b.onclick = run;
      return b;
    };
    const acts = document.createElement("div");
    acts.className = "acts";
    if (trash) acts.append(icon("restore", "Restaurar", () => actions.restore(n.id)), icon("purge", "Borrar para siempre", () => actions.purge(n.id)));
    else acts.append(icon(n.pinned ? "unpin" : "pin", n.pinned ? "Dejar de fijar" : "Fijar arriba", () => actions.pin(n.id, !n.pinned)), icon("rename", "Cambiar nombre", rename), icon("remove", "Eliminar", () => actions.remove(n.id)));
    li.append(open);
    // El fragmento ocupa el sitio de los botones.
    if (!spot) li.append(acts);
    return li;
  }));
  if (!first && !calm()) for (const [id, li] of rows()) {
    const from = before.get(id), dy = from === undefined ? 0 : from - li.offsetTop;
    if (from === undefined) li.animate([{ opacity: 0, scale: 0.96 }, {}], { duration: 220, easing: EASE });
    else if (dy) li.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: 280, easing: EASE });
  }
  first = false;
  if (focused) ul.querySelector<HTMLElement>(`li[data-id="${focused.id}"] :is(${/pin$/.test(focused.cls) ? ".pin, .unpin" : `.${focused.cls}`})`)?.focus();
}

function startRename(li: HTMLElement, n: Note, done: (name: string) => void): void {
  if (renaming) return;
  renaming = true;
  const input = document.createElement("input");
  input.value = n.name;
  input.maxLength = 80;
  input.placeholder = nameOf(n);
  input.setAttribute("aria-label", t("Nombre de la nota"));
  const old = [...li.children];
  li.replaceChildren(input);
  input.focus();
  input.select();
  const finish = (keep: boolean) => {
    if (!renaming) return;
    renaming = false;
    const name = input.value.trim();
    li.replaceChildren(...old);
    li.querySelector<HTMLElement>(".open")!.focus();
    done(keep && name ? name : n.name);
  };
  input.onblur = () => finish(true);
  input.onkeydown = (e) => {
    if (e.key === "Enter") finish(true);
    if (e.key === "Escape") finish(false);
  };
}
