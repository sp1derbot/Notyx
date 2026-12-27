import type { Folder, Note } from "./files";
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
  folders: readonly Folder[];
  closed: ReadonlySet<string>;
  fold(id: string): void; newIn(folder: string): void; renameFolder(id: string, name: string): void; removeFolder(id: string): void;
  move(note: string, folder: string | null): void;
  /** Con una nota, la mete en la carpeta nueva. */
  newFolder(note?: string): void;
  texts(id: string): readonly Line[];
  /** Coincidencia en la que está el tablero. */
  at: { note: string; item: string | null } | null;
  restore(id: string): void; purge(id: string): void; thumb(id: string): HTMLElement; open(id: string): void; rename(id: string, name: string): void; remove(id: string): void; pin(id: string, pinned: boolean): void };

const PIN = '<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5"/>';
const FOLDER = "M3 18V6a2 2 0 0 1 2-2h4l2.5 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const ICONS = {
  new: line('<path d="M12 5v14M5 12h14"/>'),
  move: line(`<path d="${FOLDER}"/>`),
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

/** Orden de la lista: cada carpeta con lo suyo y después las notas sueltas. Al buscar y en la papelera, sin carpetas. */
export type Row = { folder: Folder; count: number; closed: boolean } | { note: Note; folder?: string } | { empty: string };
export function rowsOf(list: readonly Note[], folders: readonly Folder[], closed: ReadonlySet<string>): Row[] {
  const known = new Set(folders.map((f) => f.id));
  return [
    ...[...folders].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).flatMap((folder): Row[] => {
      const inside = list.filter((n) => n.folder === folder.id), shut = closed.has(folder.id);
      return [{ folder, count: inside.length, closed: shut }, ...(shut ? [] : inside.length ? inside.map((note) => ({ note, folder: folder.id })) : [{ empty: folder.id }])];
    }),
    ...list.filter((n) => !n.folder || !known.has(n.folder)).map((note) => ({ note })),
  ];
}

const DRAG = "application/x-notyx-note";
/** Arrastrar una nota a una carpeta la mete dentro; a la zona de sueltas, la saca. */
function allowDrag(ul: HTMLElement, move: Actions["move"]): void {
  const zone = (e: DragEvent) => (e.target as Element).closest<HTMLElement>("[data-folder]")?.dataset.folder ?? null;
  const mark = (id: string | null) => { for (const li of ul.querySelectorAll<HTMLElement>("[data-folder]")) li.classList.toggle("drop", li.dataset.folder === id); };
  ul.ondragstart = (e) => {
    const id = (e.target as Element).closest<HTMLElement>("li")?.dataset.id;
    if (!id || !e.dataTransfer) return;
    e.dataTransfer.setData(DRAG, id);
    e.dataTransfer.effectAllowed = "move";
  };
  ul.ondragover = (e) => {
    if (!e.dataTransfer?.types.includes(DRAG)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    mark(zone(e));
  };
  ul.ondragleave = (e) => { if (!ul.contains(e.relatedTarget as Node | null)) mark(null); };
  ul.ondragend = () => mark(null);
  ul.ondrop = (e) => {
    const id = e.dataTransfer?.getData(DRAG);
    mark(null);
    if (id) move(id, zone(e));
  };
}

function openMenu(from: HTMLElement, note: Note, actions: Actions): void {
  const menu = $("folder-menu");
  const item = (text: string, icon: string, run: () => void, on = false) => {
    const b = document.createElement("button"), name = document.createElement("span");
    b.innerHTML = line(icon);
    name.textContent = text;
    b.append(name);
    if (on) b.setAttribute("aria-current", "true");
    b.onclick = () => { menu.hidePopover(); run(); };
    return b;
  };
  menu.replaceChildren(
    ...[...actions.folders].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((f) => item(f.name, `<path d="${FOLDER}"/>`, () => actions.move(note.id, f.id), f.id === note.folder)),
    ...(note.folder ? [item(t("Sin carpeta"), '<path d="M6 6l12 12M18 6L6 18"/>', () => actions.move(note.id, null))] : []),
    item(t("Nueva carpeta"), '<path d="M12 5v14M5 12h14"/>', () => actions.newFolder(note.id)),
  );
  menu.showPopover();
  const a = from.getBoundingClientRect(), m = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(a.left, innerWidth - m.width - 8))}px`;
  menu.style.top = `${a.bottom + 4 + m.height > innerHeight - 8 ? Math.max(8, a.top - m.height - 4) : a.bottom + 4}px`;
  menu.querySelector("button")!.focus();
}

/** Deja listo para escribir el nombre de una carpeta. */
export const nameFolder = (id: string): void => void $("notes").querySelector(`li[data-id="f:${id}"]`)?.dispatchEvent(new Event("rename"));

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
  const flat = trash || !!words.length;
  const layout: Row[] = flat ? list.map((note) => ({ note })) : rowsOf(list, actions.folders, actions.closed);
  const date = (n: Note) => (trash ? timeLeft(n.deleted_at) : when(n.edited));
  const empty = list.length ? "" : query ? t("Ninguna nota contiene «{texto}»", { texto: query }) : trash ? t("La papelera está vacía") : "";
  const key = JSON.stringify([lang(), current, trash, empty, layout.map((r) => ("note" in r ? [r.note.id, r.note.name, r.note.pinned, date(r.note), spots.get(r.note.id), r.folder] : r))]);
  // Rehacer la lista mientras se escribe un nombre lo borraría.
  if (renaming || key === drawn) return;
  drawn = key;
  $("no-match").hidden = !empty;
  $("no-match").querySelector("p")!.textContent = empty;
  $("no-match").querySelector("button")!.hidden = !query;
  const ul = $("notes");
  allowDrag(ul, actions.move);
  const focused = ul.contains(document.activeElement)
    ? { id: document.activeElement!.closest("li")!.dataset.id, cls: document.activeElement!.className } : null;

  const rows = () => new Map([...ul.children].map((li) => [(li as HTMLElement).dataset.id, li as HTMLElement]));
  const before = new Map([...rows()].map(([id, li]) => [id, li.offsetTop]));

  const icon = (cls: keyof typeof ICONS, label: string, of: string, run: (b: HTMLElement) => void) => {
    const b = document.createElement("button");
    b.className = cls;
    b.innerHTML = ICONS[cls];
    b.dataset.tip = t(label);
    b.setAttribute("aria-label", `${t(label)} ${of}`);
    b.onclick = () => run(b);
    return b;
  };
  const naming = (li: HTMLElement, open: HTMLElement, rename: () => void) => {
    open.ondblclick = rename;
    li.onkeydown = (e) => { if (e.key === "F2") { e.preventDefault(); rename(); } };
  };
  const folderRow = ({ folder: f, count, closed }: Extract<Row, { count: number }>) => {
    const li = document.createElement("li"), open = document.createElement("button"), name = document.createElement("span"), total = document.createElement("small"), acts = document.createElement("div");
    li.className = "folder";
    li.dataset.id = `f:${f.id}`;
    li.dataset.folder = f.id;
    open.className = "open";
    open.setAttribute("aria-expanded", String(!closed));
    open.innerHTML = line('<path d="M9 6l6 6-6 6"/>') + line(`<path d="${FOLDER}"/>`);
    open.classList.toggle("has", closed && list.some((n) => n.id === current && n.folder === f.id));
    name.textContent = f.name;
    total.textContent = String(count);
    open.append(name, total);
    const rename = () => startRename(li, f.name, f.name, t("Nombre de la carpeta"), (v) => { drawn = ""; actions.renameFolder(f.id, v); });
    // Un doble clic cambia el nombre: el segundo no debe plegarla otra vez.
    open.onclick = (e) => { if (e.detail < 2) actions.fold(f.id); };
    naming(li, open, rename);
    li.addEventListener("rename", rename);
    acts.className = "acts";
    acts.append(icon("new", "Nota nueva en esta carpeta", f.name, () => actions.newIn(f.id)), icon("rename", "Cambiar nombre", f.name, rename), icon("remove", "Quitar carpeta", f.name, () => actions.removeFolder(f.id)));
    li.append(open, acts);
    return li;
  };

  ul.replaceChildren(...layout.map((r) => {
    if ("count" in r) return folderRow(r);
    const li = document.createElement("li");
    if ("empty" in r) {
      li.className = "in none";
      li.dataset.id = `e:${r.empty}`;
      li.dataset.folder = r.empty;
      li.textContent = t("Arrastra una nota aquí");
      return li;
    }
    const n = r.note;
    li.dataset.id = n.id;
    li.draggable = !flat;
    if (r.folder) { li.className = "in"; li.dataset.folder = r.folder; }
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
    const rename = () => startRename(li, n.name, nameOf(n), t("Nombre de la nota"), (v) => { drawn = ""; actions.rename(n.id, v); });
    if (!trash) {
      open.onclick = () => actions.open(n.id);
      naming(li, open, rename);
    }
    const acts = document.createElement("div");
    acts.className = "acts";
    if (trash) acts.append(icon("restore", "Restaurar", nameOf(n), () => actions.restore(n.id)), icon("purge", "Borrar para siempre", nameOf(n), () => actions.purge(n.id)));
    else acts.append(icon(n.pinned ? "unpin" : "pin", n.pinned ? "Dejar de fijar" : "Fijar arriba", nameOf(n), () => actions.pin(n.id, !n.pinned)), icon("move", "Mover a una carpeta", nameOf(n), (b) => openMenu(b, n, actions)), icon("rename", "Cambiar nombre", nameOf(n), rename), icon("remove", "Eliminar", nameOf(n), () => actions.remove(n.id)));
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

function startRename(li: HTMLElement, before: string, hint: string, label: string, done: (name: string) => void): void {
  if (renaming) return;
  renaming = true;
  const input = document.createElement("input");
  input.value = before;
  input.maxLength = 80;
  input.placeholder = hint;
  input.setAttribute("aria-label", label);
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
    done(keep && name ? name : before);
  };
  input.onblur = () => finish(true);
  input.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    // Al acabar, el foco pasa a la fila: sin esto, la misma tecla la pulsaría.
    e.preventDefault();
    finish(e.key === "Enter");
  };
}
