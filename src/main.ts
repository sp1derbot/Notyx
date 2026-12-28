import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "./style.css";
import { smooth } from "./smooth";
import { between, blockOf, boundsOf, boxFrom, canConnect, cloneItems, curveOf, endBox, freeSpot, groupItems, hits, inner, intersects, labelBox, lookupIn, removeItems, rescale, resolveConnector, together, topHit, translate, ungroupItems, union, withGroups } from "./geometry";
import { Editor } from "./editor";
import { guidesFor, snapBox, snapCorner, type Guide } from "./align";
import * as files from "./files";
import { setLang, t, translatePage, type Lang } from "./lang";
import { version } from "../package.json";
import { newId, parseBoard, relook, serialize, TEXT_LINE, textIn, titleOf, type Assets, type Box, type Camera, type Connector, type End, type Item, type Items, type Joined, type Look, type Point } from "./model";
import { KEYS, realign, shared, without, type Marks } from "./marks";
import { nameFolder, nameOf, results, showNotes } from "./notes";
import { familyOf, fitText, FONTS, handlesOf, LABEL_SIZE, labelFor, linkDots, loadFonts, Renderer, taskAt, textArea, textHeight } from "./render";
import { Store } from "./store";
import * as tasks from "./tasks";
import * as tour from "./tour";
import { linesOf } from "./find";
import { DOCKS, fitBar, nearestDock, upright, type Dock } from "./dock";
import { joinable, type Joining } from "./join";
import { pictureOf } from "./picture";
import { onRead, paintThumb, textsOf, thumbOf } from "./thumbs";
import { INK, inkOn, paper, setAccent, surfaceTone, TURQUOISE, type Tone } from "./theme";
import { $, askClose, askPurge, buildTools, calm, EASE, INK_COLORS, MARKER_COLORS, MARKER_WIDTHS, NOTE_COLORS, setupSide, showLook, showOptions, SIZES, setupTips, toast, TOOLS, WIDTHS, type LookState, type Option, type Tool } from "./ui";

const canvas = $<HTMLCanvasElement>("board");
const editor = new Editor($("editor"), written, () => options());
const boardName = $<HTMLInputElement>("board-name");
const search = $<HTMLInputElement>("search");
const imageInput = $<HTMLInputElement>("image-input");

const MIN_ZOOM = 0.05, MAX_ZOOM = 8;
const NOTE_SIZE = 200;
const CLIP = "application/x-notyx";

/** Lado de la barra de herramientas. */
let dock: Dock = DOCKS.find((d) => d === localStorage.getItem("barra")) ?? "bottom";
/** Lo que tapan las barras por cada lado del tablero. Con las herramientas en otro lado, el panel baja. */
const covered = () => ({ top: dock === "top" ? 148 : 72, bottom: dock === "bottom" ? 204 : 128, left: dock === "left" ? 104 : 40, right: dock === "right" ? 104 : 40 });

let camera: Camera = { x: 0, y: 0, zoom: 1 };
let tool: Tool = "select";
let selection: ReadonlySet<string> = new Set();
let marquee: Box | null = null;
let target: Joined | null = null;
let guides: Guide[] = [];
/** Conector bajo el cursor. */
let hover: string | null = null;
let editing: { id: string; fresh: boolean } | null = null;
let spaceDown = false;
let pointer: Point = { x: 400, y: 300 };
const style = { note: NOTE_COLORS[0][0], ink: INK_COLORS[0][0], width: 4, link: INK_COLORS[0][0], linkWidth: WIDTHS[0][0], marker: MARKER_COLORS[0][0], markerWidth: 22, size: 24, look: undefined as Look | undefined };

/** Acción del puntero en curso. */
type Gesture = { move(p: Point, e: PointerEvent): void; end(): void; cancel?(): void };
let gesture: Gesture | null = null;
/** Dedo, lápiz o ratón que lo hace: los demás no cuentan hasta que acabe. */
let finger = 0;

// ---------- Dibujo ----------

let queued = false;
function redraw(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    renderer.draw(store.items, store.assets, { camera, selection, marquee, target, guides, hover, editing: editing?.id ?? null });
    if (editing) placeEditor();
  });
}
const renderer = new Renderer(canvas, redraw);

const store = new Store((committed) => {
  if (committed) {
    const alive = new Set(store.items.map((i) => i.id));
    selection = new Set([...selection].filter((id) => alive.has(id)));
  }
  refresh();
});

/** Actualiza la interfaz que rodea al tablero. */
function refresh(): void {
  redraw();
  if (gesture) return;
  if (store.dirty && !editing) scheduleSave();
  const note = notes.find((n) => n.id === current), name = nameOf(note);
  if (document.activeElement !== boardName) boardName.value = note?.name ?? "";
  boardName.placeholder = nameOf(undefined);
  boardName.disabled = !note;
  $("board-state").textContent = !current ? (store.dirty ? t("Sin guardar") : "") : t(failed ? "Sin guardar" : (editing ? saveTimer : store.dirty) ? "Guardando" : "Guardado");
  $("board-state").classList.toggle("failed", failed);
  files.setTitle(`${name} - Notyx`);
  $("side").classList.toggle("trash", inTrash);
  $("side-title").textContent = t(inTrash ? "Papelera" : "Notas");
  $("trash-count").textContent = trash.length ? String(trash.length) : "";
  document.querySelector<HTMLButtonElement>('[data-cmd="empty-trash"]')!.disabled = !trash.length;
  search.placeholder = t(inTrash ? "Buscar en la papelera" : "Buscar en tus notas");
  showNotes(inTrash ? trash : notes, current, inTrash, {
    folders,
    closed,
    fold: (id) => { fold(id); refresh(); },
    newIn: (id) => { sideDone(); inTurn(() => addNote(empty(), null, id)); },
    renameFolder: (id, name) => inTurn(async () => {
      const f = folders.find((o) => o.id === id);
      if (f && f.name !== name) { const next = await files.renameFolder(id, name); folders = folders.map((o) => (o.id === id ? next : o)); }
      refresh();
    }),
    removeFolder: (id) => inTurn(() => removeFolder(id)),
    move: (id, folder) => inTurn(() => moveNote(id, folder)),
    newFolder: (id) => inTurn(() => newFolder(id)),
    texts: textsNow,
    at: spot,
    restore: (id) => inTurn(() => restoreNote(id)),
    purge: (id) => void purgeNotes([id]),
    thumb: thumbOf,
    open: (id) => {
      sideDone();
      const hits = search.value.trim() ? found().find((r) => r.note.id === id)?.hits ?? [] : [];
      // Otro clic en la misma nota pasa a la siguiente coincidencia.
      const n = spot?.note === id ? hits.findIndex((h) => h.item === spot!.item) + 1 : 0;
      visit(id, hits.length ? hits[n % hits.length].item : null);
      canvas.focus();
    },
    rename: (id, v) => inTurn(() => renameNote(id, v)),
    remove: (id) => inTurn(() => removeNote(id)),
    pin: (id, on) => inTurn(async () => { put(await files.setPinned(id, on)); refresh(); }),
  });
  document.querySelector<HTMLButtonElement>('[data-cmd="undo"]')!.disabled = !store.canUndo;
  document.querySelector<HTMLButtonElement>('[data-cmd="redo"]')!.disabled = !store.canRedo;
  $("zoom-value").textContent = `${Math.round(camera.zoom * 100)}%`;
  $("hint").hidden = store.items.length > 0 || tool !== "select" || tour.touring();
  for (const b of document.querySelectorAll<HTMLElement>("#tools button")) {
    b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
    if (b.dataset.tool === tool) $("tools").style.setProperty("--at", `${upright(dock) ? b.offsetTop : b.offsetLeft}px`);
  }
  const tint = $("tools").style;
  tint.setProperty("--note", paper(style.note));
  tint.setProperty("--pen", inkOn(style.ink, "dark"));
  tint.setProperty("--marker", style.marker);
  hover = canvas.matches(":hover") ? hoverAt(toWorld(pointer)) : null;
  canvas.style.cursor = tool === "hand" || spaceDown ? "grab" : tool !== "select" ? "crosshair" : cursorAt(toWorld(pointer));
  options();
  placeOffer();
  tour.follow({ note: current, items: store.items, camera, editing: !!editing });
}

// ---------- Opciones de color, grosor y orden ----------

const picked = (): Item[] => store.items.filter((i) => selection.has(i.id));

function options(): void {
  const sel = picked();
  const out: Option[] = [];
  const same = <T>(values: T[]) => (values.every((v) => v === values[0]) ? values[0] : undefined);
  const colors = (list: [string, string][], now: unknown, set: (v: string) => void) =>
    list.forEach(([value, label]) => out.push({ kind: "color", value, show: list === NOTE_COLORS ? paper(value) : inkOn(value, "dark"), label, on: now === value, run: () => { set(value); refresh(); } }));
  const widths = (list: [number, string][], now: unknown, set: (v: number) => void) => {
    out.push({ kind: "sep" });
    list.forEach(([value, label], n) => out.push({ kind: "width", value: 2 + n * 4, label, on: now === value, run: () => { set(value); refresh(); } }));
  };
  const patch = (p: object) => {
    const items = store.items.map((i) => (selection.has(i.id) ? ({ ...i, ...p } as Item) : i));
    if (editing) { store.preview(items); scheduleSave(); }
    else store.commit(items);
  };
  let notes = false;

  if (sel.length) {
    const is = (...t: Item["type"][]) => sel.every((i) => t.includes(i.type));
    const color = same(sel.map((i) => ("color" in i ? i.color : "")));
    const width = same(sel.map((i) => ("width" in i ? i.width : 0)));
    const markers = sel.every((i) => i.type === "stroke" && i.kind === "marker");
    const anyMarker = sel.some((i) => i.type === "stroke" && i.kind === "marker");
    if (is("note")) {
      notes = true;
      colors(NOTE_COLORS, color, (v) => { style.note = v; patch({ color: v }); });
    } else if (markers) {
      colors(MARKER_COLORS, color, (v) => { style.marker = v; patch({ color: v }); });
      widths(MARKER_WIDTHS, width, (v) => { style.markerWidth = v; patch({ width: v }); });
    } else if (is("connector")) {
      colors(INK_COLORS, color, (v) => { style.link = v; patch({ color: v }); });
      widths(WIDTHS, width, (v) => { style.linkWidth = v; patch({ width: v }); });
      if (!editing && sel.length === 1) out.push({ kind: "sep" }, { kind: "text", label: "Texto", run: () => startEdit(sel[0].id) });
    } else if (is("text", "shape", "stroke", "connector") && !anyMarker) {
      colors(INK_COLORS, color, (v) => { style.ink = v; patch({ color: v }); });
      if (is("shape", "stroke", "connector")) widths(WIDTHS, width, (v) => { style.width = v; patch({ width: v }); });
    }
    if (is("note", "text", "shape")) {
      if (out.length) out.push({ kind: "sep" });
      out.push({ kind: "text", label: "Tareas", name: "tasks", on: sel.every((i) => "text" in i && tasks.hasTasks(i.text)),
        run: () => (editing ? edit(tasks.toggleRange(editor.text, editor.start, editor.end)) : makeTasks(sel)) });
    }
    if (out.length) out.push({ kind: "sep" });
    if (oneGroup(sel)) out.push({ kind: "text", label: "Desagrupar", key: "Ctrl Mayús G", run: ungroup });
    else if (sel.length > 1) out.push({ kind: "text", label: "Agrupar", key: "Ctrl G", run: group });
    // Con un texto a medias, primero se da por terminado.
    const then = (run: () => void) => () => { finishEdit(); run(); };
    out.push(
      { kind: "text", label: "Al frente", run: then(() => reorder(true)) },
      { kind: "text", label: "Al fondo", run: then(() => reorder(false)) },
      { kind: "text", label: "Duplicar", run: then(duplicate) },
      { kind: "text", label: "Eliminar", name: "danger", run: then(removeSelected) },
    );
  } else if (tool === "note" || tool === "tasks") {
    notes = true;
    colors(NOTE_COLORS, style.note, (v) => (style.note = v));
  } else if (tool === "marker") {
    colors(MARKER_COLORS, style.marker, (v) => (style.marker = v));
    widths(MARKER_WIDTHS, style.markerWidth, (v) => (style.markerWidth = v));
  } else if (tool === "text") {
    colors(INK_COLORS, style.ink, (v) => (style.ink = v));
  } else if (tool === "connector") {
    colors(INK_COLORS, style.link, (v) => (style.link = v));
    widths(WIDTHS, style.linkWidth, (v) => (style.linkWidth = v));
  } else if (["pen", "rect", "ellipse"].includes(tool)) {
    colors(INK_COLORS, style.ink, (v) => (style.ink = v));
    widths(WIDTHS, style.width, (v) => (style.width = v));
  }
  // La letra acompaña a los colores siempre que haya texto que cambiar o se vaya a escribir.
  const written = editing || lettered().some((i) => textIn(i).trim()) || (tool === "text" && !sel.length);
  showOptions(out, notes);
  showLook(written ? lookNow() : null, FONTS, { set: (change) => restyle(() => change), step: stepSize, leave: leaveSize });
}

/** Devuelve el teclado a lo que se estaba haciendo después de escribir un tamaño. */
function leaveSize(back: boolean, to: EventTarget | null): void {
  if (back) { if (editing) editor.focus(); else canvas.focus(); }
  else if (editing && to !== editor.el) finishEdit();
  refresh();
}
// Un botón del panel vale también con el tamaño a medias: antes se aplica lo escrito.
$("panel").addEventListener("click", (e) => { if (document.activeElement?.id === "size" && (e.target as Element).id !== "size") leaveSize(true, null); }, true);

// ---------- Letra ----------

/** Objetos cuya letra se cambiaría: el que se escribe o, si no, los elegidos que tienen texto. */
type Lettered = Exclude<Item, { type: "stroke" | "image" }>;
const lettered = (): Lettered[] => store.items.filter((i): i is Lettered =>
  (editing ? i.id === editing.id : selection.has(i.id)) && ("text" in i || (i.type === "connector" && !!i.label)));

/** Letra con la que se ve un objeto, que puede ser menor que la pedida si no cabe. */
const sizeOf = (i: Lettered): number => (i.type === "text" ? i.size : i.type === "connector" ? i.look?.size ?? LABEL_SIZE : fitText(i).size);

function lookNow(): LookState | null {
  const list = lettered();
  if (!list.length) return tool === "text" ? { look: style.look ?? {}, size: style.size, align: style.look?.align ?? "left", full: false } : null;
  const styles = list.map((i) => (editing ? editor.now() : shared(i.marks, 0, textIn(i).length, i.look)));
  const all = (k: "bold" | "italic" | "under" | "strike") => styles.every((s) => s[k]);
  const same = <T>(v: T[]) => (v.every((x) => x === v[0]) ? v[0] : null);
  const boxed = list.filter((i) => i.type === "note" || i.type === "shape");
  // Una lista de tareas va siempre a la izquierda y el texto de una unión, centrado en la línea.
  const free = list.every((i) => i.type !== "connector" && !tasks.hasTasks(i.text));
  return {
    look: { font: same(styles.map((s) => s.font)) ?? "varias", bold: all("bold"), italic: all("italic"), under: all("under"), strike: all("strike") },
    size: same(list.map((i) => Math.round(sizeOf(i)))),
    auto: boxed.length === list.length ? list.every((i) => !i.look?.size) : undefined,
    align: free ? same(list.map((i) => i.look?.align ?? (i.type === "text" ? "left" : "center"))) : undefined,
    full: list.every((i) => i.type !== "text" && !!i.look?.size && sizeOf(i) < i.look.size - 0.5),
  };
}

/** Cambia la letra de las palabras seleccionadas, del objeto que se escribe o de lo elegido; sin nada, la de los próximos textos. */
function restyle(change: (i: Lettered | null) => Look): void {
  const list = lettered(), ids = new Set(list.map((i) => i.id));
  if (editing && !editor.whole) {
    const own = change(list[0]);
    if (KEYS.some((k) => k in own)) return editor.mark(own);
  }
  if (list.every((i) => i.type === "text")) {
    const { size, ...rest } = change(list[0] ?? null);
    if (size) style.size = size;
    style.look = relook(style.look, rest);
  }
  if (!list.length) return refresh();
  const items = refit(store.items.map((i) => {
    if (!ids.has(i.id)) return i;
    const own = i as Lettered, c = change(own), marks = without(own.marks, Object.keys(c));
    const { size, ...rest } = c, look = relook(own.look, own.type === "text" ? rest : c);
    if (editing) editor.adopt(look, marks);
    if (own.type !== "text") return { ...own, look, marks };
    return { ...own, size: size ?? own.size, look, marks, h: textHeight(own.text, own.w, size ?? own.size, look, marks) };
  }));
  if (editing) { store.preview(items); scheduleSave(); }
  else store.commit(items);
}

function stepSize(by: 1 | -1): void {
  restyle((i) => {
    const now = Math.round(i ? sizeOf(i) : style.size);
    return { size: (by > 0 ? SIZES.find((s) => s > now) : SIZES.findLast((s) => s < now)) ?? now };
  });
}

function makeTasks(sel: Item[]): void {
  if (sel.length === 1 && "text" in sel[0] && !sel[0].text.trim()) {
    startEdit(sel[0].id);
    return edit(tasks.toggleRange("", 0, 0));
  }
  // Si unas notas ya tienen casillas y otras no, primero las tienen todas.
  const all = sel.every((i) => "text" in i && tasks.hasTasks(i.text));
  const ids = new Set(sel.filter((i) => "text" in i && i.text.trim() && tasks.hasTasks(i.text) === all).map((i) => i.id));
  store.commit(store.items.map((i) => (ids.has(i.id) && "text" in i ? retext(i, tasks.toggleTasks(i.text, all)) : i)));
}

/** Cambia el texto sin descolocar los estilos de sus palabras. */
const retext = <T extends Item & { text: string; marks?: Marks }>(i: T, text: string): T => {
  const next = { ...i, text, marks: realign(i.marks, i.text, text) };
  return next.type === "text" ? { ...next, h: textHeight(text, next.w, next.size, next.look, next.marks) } : next;
};

const oneGroup = (sel: Item[]) => sel.length > 1 && !!sel[0].group && sel.every((i) => i.group === sel[0].group);
function group(): void {
  if (selection.size < 2 || oneGroup(picked())) return;
  const id = newId(), items = groupItems(store.items, selection, id);
  selection = new Set(items.filter((i) => i.group === id).map((i) => i.id));
  store.commit(items);
}
function ungroup(): void {
  if (picked().some((i) => i.group)) store.commit(ungroupItems(store.items, withGroups(store.items, selection)));
}

function reorder(front: boolean): void {
  if (!selection.size) return;
  const sel = picked(), rest = store.items.filter((i) => !selection.has(i.id));
  store.commit(front ? [...rest, ...sel] : [...sel, ...rest]);
}

function addCopies(source: Items, all: Items, dx: number, dy: number): void {
  const copies = cloneItems(source, all, dx, dy, newId);
  selection = new Set(copies.map((i) => i.id));
  store.commit([...store.items, ...copies]);
}
const duplicate = () => { if (selection.size) addCopies(picked(), store.items, 24, 24); };
const removeSelected = () => { if (selection.size) store.commit(removeItems(store.items, selection)); };

function setTool(next: Tool): void {
  finishEdit();
  tool = next;
  target = null;
  if (next !== "select") selection = new Set();
  refresh();
}

// ---------- Cámara ----------

const toWorld = (p: Point): Point => ({ x: p.x / camera.zoom + camera.x, y: p.y / camera.zoom + camera.y });
/** El tablero empieza donde acaba la lista de notas. */
const eventPoint = (e: MouseEvent): Point => {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
/** Centro de la parte visible: con la lista abierta, el tablero sale por la derecha. */
const visible = () => canvas.clientWidth - sideShift();
const middle = (): Point => ({ x: visible() / 2, y: canvas.clientHeight / 2 });

let glide: { to: Camera; frame: number } | null = null;
function stopGlide(): void {
  if (glide) cancelAnimationFrame(glide.frame);
  glide = null;
}
/** Lleva la cámara con suavidad. Solo para botones y atajos: la rueda y el arrastre van al instante. */
function glideTo(to: Camera): void {
  stopGlide();
  if (calm() || document.hidden) return moveCamera(to);
  const from = camera, start = performance.now(), ms = 260;
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    if (t === 1) { glide = null; return moveCamera(to); }
    glide!.frame = requestAnimationFrame(step);
    camera = between(from, to, 1 - (1 - t) ** 3);
    refresh();
  };
  glide = { to, frame: requestAnimationFrame(step) };
}

function moveCamera(c: Camera): void {
  stopGlide();
  camera = c;
  scheduleSave();
  refresh();
}
function zoomTo(zoom: number, at: Point): void {
  const w = toWorld(at);
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  moveCamera({ zoom: z, x: w.x - at.x / z, y: w.y - at.y / z });
}
/** Zoom con botones: si aún se está moviendo, suma sobre el destino. */
function zoomBy(factor: number): void {
  const c = glide?.to ?? camera, m = middle();
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, factor ? c.zoom * factor : 1));
  glideTo({ zoom, x: c.x + m.x / c.zoom - m.x / zoom, y: c.y + m.y / c.zoom - m.y / zoom });
}
function zoomFit(go: (c: Camera) => void = moveCamera): void {
  const lookup = lookupIn(store.items);
  const b = union(store.items.map((i) => boundsOf(i, lookup)));
  if (!b) return go({ x: 0, y: 0, zoom: 1 });
  const z = Math.min(2, Math.max(MIN_ZOOM, Math.min((visible() - (upright(dock) ? 224 : 120)) / b.w, (canvas.clientHeight - (dock === "top" ? 312 : 240)) / b.h)));
  go({ zoom: z, x: b.x + b.w / 2 - middle().x / z, y: b.y + b.h / 2 - middle().y / z });
}

addEventListener("wheel", (e) => {
  if (e.ctrlKey) e.preventDefault();
  if (e.target !== canvas && !editor.el.contains(e.target as Node)) return;
  e.preventDefault();
  // Un panel táctil envía pasos pequeños o laterales; la rueda, pasos grandes.
  const pan = !e.ctrlKey && (e.shiftKey || e.deltaX !== 0 || Math.abs(e.deltaY) < 30);
  if (pan) {
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, dy = e.shiftKey ? 0 : e.deltaY;
    moveCamera({ ...camera, x: camera.x + dx / camera.zoom, y: camera.y + dy / camera.zoom });
  } else {
    const d = Math.max(-100, Math.min(100, e.deltaY));
    zoomTo(camera.zoom * Math.exp(-d * (Math.abs(d) < 30 ? 0.01 : 0.0018)), eventPoint(e));
  }
}, { passive: false });

// ---------- Texto ----------

/** Cambia el texto de una unión, repartido en líneas según el hueco que haya entre lo que une. */
function relabel<T extends Connector>(c: T, text: string, lookup = lookupIn(store.items)): T {
  const [a, b, , d] = curveOf(c, lookup);
  return { ...c, label: labelFor(text, b.x !== a.x ? Math.abs(d.x - a.x) - 28 : 200, c.look, c.marks) };
}

/** Vuelve a repartir los textos de las uniones cuando cambia el hueco entre los objetos. */
function refit(items: Items): Items {
  const lookup = lookupIn(items);
  return items.map((i) => {
    if (i.type !== "connector" || !i.label) return i;
    const next = relabel(i, i.label.text, lookup), { w, h } = next.label!;
    return w === i.label.w && h === i.label.h ? i : next;
  });
}

function startEdit(id: string, fresh = false): void {
  const i = store.items.find((o) => o.id === id);
  if (!i || !("text" in i || i.type === "connector")) return;
  const text = textIn(i);
  // Así se ve el hueco en la línea antes de teclear nada.
  if (i.type === "connector") store.preview(store.items.map((o) => (o === i ? relabel(i, text) : o)));
  editing = { id, fresh };
  selection = new Set([id]);
  editor.open(text, i.marks, i.look);
  placeEditor();
  editor.el.focus();
  // Una lista se suele ampliar; un texto suelto, sustituir.
  if (tasks.hasTasks(text)) editor.select(text.length, text.length);
  else editor.select(0, text.length);
  refresh();
  // El panel no debe tapar lo que se escribe.
  if ("w" in i) {
    const z = camera.zoom, top = (i.y - camera.y) * z, gap = covered(), under = top + i.h * z - (canvas.clientHeight - gap.bottom);
    const left = (i.x - camera.x) * z, dy = Math.max(0, Math.min(under, top - gap.top));
    // Tampoco las herramientas, si están a un lado.
    const dx = dock === "left" ? Math.min(0, left - gap.left) : dock === "right" ? Math.max(0, Math.min(left + i.w * z - visible() + gap.right, left - gap.left)) : 0;
    if (dx || dy) glideTo({ ...camera, x: camera.x + dx / z, y: camera.y + dy / z });
  }
}

/** Tono de lo que hay justo debajo del centro de un objeto. */
function toneUnder(item: Item & Box): Tone {
  const below = store.items.slice(0, store.items.indexOf(item));
  const center = { x: item.x + item.w / 2, y: item.y + item.h / 2 };
  const hit = topHit(below, center, 0, (i) => surfaceTone(i) !== null);
  return (hit && surfaceTone(hit)) ?? "dark";
}

function placeEditor(): void {
  const i = editing && store.items.find((o) => o.id === editing!.id);
  const label = i?.type === "connector" ? labelBox(i, curveOf(i, lookupIn(store.items))) : null;
  if (!i || !("text" in i || label)) return;
  let box: Box, size: number, pad = 0;
  if (label) {
    // Un poco más ancho que el texto, para que el navegador no parta la línea por un redondeo.
    box = { x: label.x + 4, y: label.y + 2, w: label.w - 8, h: label.h - 4 };
    size = i.type === "connector" ? i.look?.size ?? LABEL_SIZE : LABEL_SIZE;
  } else if (!("text" in i)) return;
  else if (i.type === "text") {
    box = i;
    size = i.size;
  } else {
    box = textArea(i);
    const f = fitText(i);
    size = f.size;
    pad = Math.max(0, (box.h - f.lines.length * size * TEXT_LINE) / 2);
  }
  const s = editor.el.style, look = "look" in i ? i.look : undefined;
  s.width = `${box.w}px`;
  s.height = `${box.h}px`;
  s.padding = `${pad}px 0 0`;
  s.fontSize = `${size}px`;
  s.textAlign = "text" in i && tasks.hasTasks(i.text) ? "left" : look?.align ?? (i.type === "text" ? "left" : "center");
  s.fontFamily = familyOf(look);
  s.fontWeight = look?.bold ? "700" : "400";
  s.fontStyle = look?.italic ? "italic" : "normal";
  s.color = i.type === "connector" ? inkOn(i.color, "dark") : i.type === "text" ? inkOn(i.color, toneUnder(i)) : inkOn(INK, i.type === "note" ? "light" : "dark");
  editor.paint();
  s.transform = `translate(${(box.x - camera.x) * camera.zoom}px, ${(box.y - camera.y) * camera.zoom}px) scale(${camera.zoom})`;
}

/** En una unión no hay sitio para tareas. */
const takesTasks = () => store.items.find((i) => i.id === editing?.id)?.type !== "connector";
function edit(e: tasks.Edit): void {
  editor.retext(editor.text.slice(0, e.from) + e.put + editor.text.slice(e.to), e.caret);
}
editor.el.addEventListener("keydown", (e) => {
  if (e.isComposing || e.altKey || e.shiftKey || !takesTasks()) return;
  const { text: value, start: a, end: b } = editor;
  const ctrl = e.ctrlKey || e.metaKey;
  const change = e.key === "Enter" ? (ctrl ? tasks.check(value, a) : tasks.enter(value, a, b))
    : e.key === "Backspace" && !ctrl ? tasks.backspace(value, a, b) : null;
  if (change) { e.preventDefault(); edit(change); }
});
/** Pasa al tablero lo que se escribe; `typed` son las letras recién tecleadas. */
function written(typed: number): void {
  const box = typed && takesTasks() ? tasks.typed(editor.text, editor.start, typed) : null;
  // Poner la casilla es otro cambio, que vuelve a pasar por aquí.
  if (box) return edit(box);
  const { text, marks, look } = editor;
  scheduleSave();
  store.preview(store.items.map((i) => {
    if (i.id !== editing?.id) return i;
    if (i.type === "text") return { ...i, text, marks, look, h: textHeight(text, i.w, i.size, look, marks) };
    if (i.type === "connector") return relabel({ ...i, marks, look }, text);
    return { ...i, text, marks, look } as Item;
  }));
}
editor.el.addEventListener("blur", (e) => { if ((e.relatedTarget as Element | null)?.id !== "size") finishEdit(); });

/** Si cambió algo más que el texto: letra, color o grosor. */
const restyled = (a: Item, b: Item) => {
  const rest = (i: Item) => JSON.stringify(Object.entries({ ...i, label: undefined, h: 0 }).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)));
  return rest(a) !== rest(b);
};

function finishEdit(): void {
  const size = document.activeElement;
  if (size?.id === "size") (size as HTMLElement).blur();
  if (!editing) return;
  const { id, fresh } = editing;
  editing = null;
  editor.el.hidden = true;
  const now = store.items.find((i) => i.id === id);
  const before = store.committed.find((i) => i.id === id);
  if (now?.type === "text" && !now.text.trim()) {
    if (fresh) store.cancel();
    else store.commit(removeItems(store.items, new Set([id])));
    selection = new Set();
  } else if (now && before && textIn(now) === textIn(before) && !restyled(now, before)) store.cancel();
  else if (now?.type === "connector" && !textIn(now).trim()) store.commit(store.items.map((i) => (i === now ? { ...now, label: undefined } : i)));
  else store.commit();
  refresh();
}

// ---------- Gestos ----------

function pan(e: PointerEvent): Gesture {
  let last = eventPoint(e);
  return {
    move(_, ev) {
      // Paso a paso: la rueda puede cambiar el zoom a mitad del arrastre.
      const to = eventPoint(ev);
      camera = { ...camera, x: camera.x - (to.x - last.x) / camera.zoom, y: camera.y - (to.y - last.y) / camera.zoom };
      last = to;
      redraw();
    },
    end: scheduleSave,
  };
}

/** Cajas a las que alinearse: lo que se ve y no se está moviendo. Los trazos y las uniones no cuentan. */
function anchors(items: Items): Box[] {
  const view = { x: camera.x, y: camera.y, w: visible() / camera.zoom, h: canvas.clientHeight / camera.zoom };
  return items.filter((i): i is Item & Box => canConnect(i) && !selection.has(i.id) && intersects(i, view));
}

/** Arrastra la selección. Si se suelta sin mover, es un clic. */
function moveSelection(origin: Point, click?: () => void): Gesture {
  const base = store.items, ids = selection;
  const box = union(picked().filter(canConnect));
  let moved = false;
  return {
    move(p, e) {
      let dx = p.x - origin.x, dy = p.y - origin.y;
      if (!moved && Math.hypot(dx, dy) * camera.zoom < 3) return;
      moved = true;
      guides = [];
      if (box && !e.ctrlKey) {
        const others = anchors(base), at = (): Box => ({ ...box, x: box.x + dx, y: box.y + dy });
        const by = snapBox(at(), others, tolerance());
        dx += by.x;
        dy += by.y;
        guides = guidesFor(at(), others);
      }
      store.preview(refit(base.map((i) => (ids.has(i.id) ? translate(i, dx, dy) : i))));
    },
    end() {
      if (moved) store.commit();
      else click?.();
    },
  };
}

function resizeSelection(corner: number, box: Box): Gesture {
  const base = store.items, sel = picked();
  const fixed = handlesOf(box)[(corner + 2) % 4];
  const only = sel.length === 1 ? sel[0] : null;
  const free = only?.type === "note" || only?.type === "shape";
  const right = corner === 1 || corner === 2, below = corner >= 2;
  const min = 16;
  return {
    move(p, e) {
      guides = [];
      const others = e.ctrlKey || (only?.type !== "text" && (!free || e.shiftKey)) ? [] : anchors(base);
      const q = snapCorner(p, others, tolerance());
      // El ajuste no debe dejar el objeto por debajo de su tamaño mínimo.
      if ((right ? q.x - fixed.x : fixed.x - q.x) >= min) p = { ...p, x: q.x };
      if ((below ? q.y - fixed.y : fixed.y - q.y) >= min) p = { ...p, y: q.y };
      let w = Math.max(min, right ? p.x - fixed.x : fixed.x - p.x);
      let h = Math.max(min, below ? p.y - fixed.y : fixed.y - p.y);
      if (only?.type === "text") {
        // Un texto suelto cambia de ancho y se reajusta, sin cambiar la letra.
        const tw = Math.max(only.size * 2, w);
        const next = { ...only, x: right ? fixed.x : fixed.x - tw, w: tw, h: textHeight(only.text, tw, only.size, only.look, only.marks) };
        guides = guidesFor(next, others, { x: p.x });
        return store.preview(base.map((i) => (i === only ? next : i)));
      }
      if (!free || e.shiftKey) {
        const k = Math.max(box.w ? w / box.w : 0, box.h ? h / box.h : 0);
        w = box.w * k;
        h = box.h * k;
      }
      const to = { x: right ? fixed.x : fixed.x - w, y: below ? fixed.y : fixed.y - h, w, h };
      guides = guidesFor(to, others, p);
      store.preview(refit(base.map((i) => (selection.has(i.id) ? rescale(i, box, to, !free || e.shiftKey) : i))));
    },
    end: () => store.commit(),
  };
}

function marqueeSelect(origin: Point, add: boolean): Gesture {
  const before = add ? selection : new Set<string>();
  selection = before;
  return {
    move(p) {
      marquee = boxFrom(origin, p);
      const lookup = lookupIn(store.items);
      selection = withGroups(store.items, new Set([...before, ...store.items.filter((i) => intersects(boundsOf(i, lookup), marquee!)).map((i) => i.id)]));
      redraw();
    },
    end() { marquee = null; },
    cancel() { marquee = null; selection = before; },
  };
}

const tolerance = () => 6 / camera.zoom;

/** A qué se uniría un conector en ese punto: al grupo entero o, con Ctrl, solo al objeto. */
function aimAt(p: Point, single: boolean): Joined | null {
  const i = topHit(store.items, p, 0, (o) => canConnect(o) || (!!o.group && o.type === "stroke"));
  if (!i || ((single || !i.group) && !canConnect(i))) return null;
  return i.group && !single ? { item: i.id, whole: true } : { item: i.id };
}

/**
 * Arrastra un extremo de conector; `build` crea el tablero con ese extremo. Si estaba unido, `origin`
 * es el punto del que sale: soltarlo en el vacío quita la conexión entera.
 */
function dragEnd(avoid: End, build: (end: End) => Items, origin: Point | null = null, closed = "item" in avoid && !!avoid.whole): Gesture {
  let self = false, loose: Point | null = null;
  return {
    move(p, e) {
      const over = aimAt(p, e.ctrlKey), near = !!over && together(avoid, over, lookupIn(store.items));
      self = !!over && "item" in avoid && (avoid.item === over.item || (closed && near));
      const valid = self || !over ? null : near ? { item: over.item } : over;
      loose = valid ? null : p;
      target = valid;
      store.preview(refit(build(valid ?? p)));
    },
    end() {
      target = null;
      // Soltar sobre el mismo objeto del que sale es arrepentirse.
      if (self) return store.cancel();
      const c = store.items.find((i) => selection.has(i.id));
      if (origin && loose && c) {
        // Un tirón mínimo no cuenta: vuelve a su sitio.
        if (Math.hypot(loose.x - origin.x, loose.y - origin.y) * camera.zoom < 12) store.cancel();
        else store.commit(removeItems(store.items, new Set([c.id])));
        return;
      }
      if (c?.type === "connector") {
        const [a, b] = resolveConnector(c, lookupIn(store.items));
        if (Math.hypot(a.x - b.x, a.y - b.y) * camera.zoom < 8) {
          store.cancel();
          return;
        }
      }
      store.commit();
    },
    cancel() { target = null; },
  };
}

function selectDown(p: Point, e: PointerEvent): Gesture {
  const lookup = lookupIn(store.items);
  const sel = picked();
  const near = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y) <= 10 / camera.zoom;
  if (sel.length && !(sel.length === 1 && sel[0].type === "connector")) {
    const box = union(sel.map((i) => boundsOf(i, lookup)))!;
    const corner = handlesOf(box).findIndex(near);
    if (corner >= 0) return resizeSelection(corner, box);
    const own = blockOf(sel), side = linkDots(sel, camera.zoom, lookup).findIndex(near);
    if (own && side >= 0) return linkFrom(own, () => sprout(own, side));
  }
  const grab = e.shiftKey ? null : linkEndAt(p);
  if (grab) {
    const { c, n } = grab, base = store.items, end = n ? c.to : c.from;
    selection = new Set([c.id]);
    return dragEnd(n ? c.from : c.to, (to) => base.map((i) => (i === c ? inner({ ...c, axis: undefined, [n ? "to" : "from"]: to }, lookup) : i)),
      "item" in end ? resolveConnector(c, lookup)[n] : null);
  }
  const hit = topHit(store.items, p, tolerance());
  if (!hit) return marqueeSelect(p, e.shiftKey);
  // Un clic elige el grupo entero; con Ctrl, solo el objeto.
  const unit = e.ctrlKey ? new Set([hit.id]) : withGroups(store.items, new Set([hit.id]));
  if (e.shiftKey) {
    const next = new Set(selection), off = next.has(hit.id);
    for (const id of unit) if (off) next.delete(id); else next.add(id);
    selection = next;
    return next.has(hit.id) ? moveSelection(p) : { move() {}, end() {} };
  }
  const already = [...unit].every((id) => selection.has(id)), row = taskAt(hit, p), before = selection;
  if (!already) selection = unit;
  if (row >= 0) return moveSelection(p, () => {
    selection = before;
    store.commit(store.items.map((i) => (i.id === hit.id && "text" in i ? retext(i, tasks.toggleDone(i.text, row)) : i)));
  });
  return moveSelection(p, already ? () => (selection = unit) : undefined);
}

function drawStroke(p: Point, kind: "pen" | "marker"): Gesture {
  const base = store.items, id = newId();
  const points = [p.x, p.y];
  const show = () => store.preview([...base, {
    id, type: "stroke", kind, points: smooth(points, camera.zoom),
    color: kind === "pen" ? style.ink : style.marker, width: kind === "pen" ? style.width : style.markerWidth,
  }]);
  show();
  return {
    move(_, e) {
      const events = e.getCoalescedEvents?.() ?? [];
      for (const ev of events.length ? events : [e]) {
        const q = toWorld(eventPoint(ev));
        const n = points.length;
        if (Math.hypot(q.x - points[n - 2], q.y - points[n - 1]) * camera.zoom >= 1) points.push(q.x, q.y);
      }
      show();
    },
    end() {
      store.commit();
      const found = kind === "pen" && joining !== "never" ? joinable(store.items, id, camera.zoom, { id: newId(), color: style.link, width: style.linkWidth }) : null;
      if (!found) return;
      // Va aparte en el historial: Deshacer devuelve la línea tal como se dibujó.
      if (joining === "always") return store.commit(found.items);
      const s = smooth(points, camera.zoom);
      offer = { ...found, over: store.items, at: { x: s[s.length - 2], y: s[s.length - 1] } };
    },
  };
}

type Joins = "ask" | "always" | "never";
/** Qué hacer al dibujar una línea que llega a otra o que va de un objeto a otro. */
let joining: Joins = (["always", "never"] as const).find((j) => j === localStorage.getItem("unir")) ?? "ask";
/** Unión que se ofrece junto a la línea recién dibujada, mientras no cambie nada más. */
let offer: (Joining & { over: Items; at: Point }) | null = null;
let offerTimer = 0;
function setJoining(j: Joins): void {
  joining = j;
  localStorage.setItem("unir", j);
  paintChoices();
}
function join(): void {
  const o = offer;
  offer = null;
  if (o && o.over === store.items) store.commit(o.items);
  else refresh();
}
/** Coloca la oferta junto al final de la línea, sin salirse ni quedar bajo las barras. */
function placeOffer(): void {
  const el = $("join");
  if (offer && (offer.over !== store.items || editing)) offer = null;
  if (el.hidden === !!offer) {
    clearTimeout(offerTimer);
    el.hidden = !offer;
    if (offer) offerTimer = window.setTimeout(() => { offer = null; refresh(); }, 10000);
  }
  if (!offer) return;
  $("join-go").firstChild!.textContent = t(offer.kind === "link" ? "Unir objetos" : "Unir líneas");
  const gap = covered(), x = (offer.at.x - camera.x) * camera.zoom, y = (offer.at.y - camera.y) * camera.zoom;
  const fit = (v: number, min: number, max: number) => Math.round(Math.max(min, Math.min(v, max)));
  el.style.transform = `translate(${fit(x + 16, gap.left, visible() - gap.right - el.offsetWidth)}px, ${fit(y + 16, gap.top, canvas.clientHeight - gap.bottom - el.offsetHeight)}px)`;
}

function erase(start: Point): Gesture {
  let last = start;
  const none = () => undefined;
  const sweep = (p: Point) => {
    const r = 8 / camera.zoom;
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / r));
    let items = store.items;
    for (let n = 0; n <= steps; n++) {
      const q = { x: last.x + ((p.x - last.x) * n) / steps, y: last.y + ((p.y - last.y) * n) / steps };
      if (items.some((i) => i.type === "stroke" && hits(i, q, r, none))) {
        items = items.filter((i) => i.type !== "stroke" || !hits(i, q, r, none));
      }
    }
    last = p;
    if (items !== store.items) store.preview(items);
  };
  sweep(start);
  return { move: sweep, end: () => store.commit() };
}

function drawShape(origin: Point, shape: "rect" | "ellipse"): Gesture {
  const base = store.items, id = newId();
  const put = (b: Box) => store.preview([...base, { id, type: "shape", shape, ...b, color: style.ink, width: style.width, text: "" }]);
  let box: Box = { ...origin, w: 0, h: 0 };
  return {
    move(p, e) {
      let q = p;
      if (e.shiftKey) {
        const s = Math.max(Math.abs(p.x - origin.x), Math.abs(p.y - origin.y));
        q = { x: origin.x + Math.sign(p.x - origin.x || 1) * s, y: origin.y + Math.sign(p.y - origin.y || 1) * s };
      }
      box = boxFrom(origin, q);
      if (box.w && box.h) put(box);
    },
    end() {
      // Un clic sin arrastrar crea una forma de tamaño estándar.
      if (Math.max(box.w, box.h) * camera.zoom < 6) put({ x: origin.x - 90, y: origin.y - 60, w: 180, h: 120 });
      else put({ ...box, w: Math.max(box.w, 16), h: Math.max(box.h, 16) });
      selection = new Set([id]);
      tool = "select";
      store.commit();
    },
  };
}

function drawConnector(p: Point, single: boolean): Gesture {
  // Con la herramienta también se puede unir un objeto con otro de su mismo grupo.
  return linkFrom(aimAt(p, single) ?? p, undefined, false);
}

function linkFrom(from: End, click?: () => void, closed?: boolean): Gesture {
  const lookup = lookupIn(store.items);
  const base = store.items, id = newId(), before = selection;
  let start: Point | null = null, moved = !click;
  selection = new Set([id]);
  const g = dragEnd(from, (to) => [...base, inner({ id, type: "connector", from, to, color: style.link, width: style.linkWidth }, lookup)], null, closed);
  return {
    move(p, e) {
      start ??= p;
      moved ||= Math.hypot(p.x - start.x, p.y - start.y) * camera.zoom >= 4;
      if (moved) g.move(p, e);
    },
    end() {
      if (!moved) { selection = before; return click!(); }
      g.end(); if (store.items.some((i) => i.id === id)) tool = "select"; else selection = before;
    },
    cancel() { g.cancel?.(); selection = before; },
  };
}

/** Crea una nota unida a un objeto o grupo por uno de sus lados y la deja lista para escribir. */
function sprout(parent: Joined, side: number): void {
  const lookup = lookupIn(store.items), from = parent.whole ? undefined : lookup(parent.item), box = endBox(parent, lookup);
  if (!lookup(parent.item)) return;
  const taken = store.items.filter((i) => i.type !== "connector").map((i) => boundsOf(i, lookup));
  const like = from?.type === "note" ? from : { w: NOTE_SIZE, h: NOTE_SIZE, color: style.note };
  const spot = freeSpot(box, side, like.w, like.h, taken), id = newId();
  store.preview([...store.items,
    { id, type: "note", ...spot, color: like.color, text: "", look: from?.type === "note" ? from.look : undefined },
    { id: newId(), type: "connector", from: parent, to: { item: id }, color: style.link, width: style.linkWidth, axis: side % 2 ? "x" : "y" }]);
  tool = "select";
  startEdit(id, true);
  reveal(spot);
}

/** Unión por la que cuelga un objeto o grupo y lado de su padre del que sale. */
function parentOf(own: Joined): { from: Joined; side: number } | null {
  const lookup = lookupIn(store.items);
  for (const c of store.items) {
    if (c.type !== "connector" || !("item" in c.to) || !("item" in c.from) || !c.to.whole !== !own.whole) continue;
    if (c.to.item !== own.item && !(own.whole && together(c.to, own, lookup))) continue;
    const [a, b] = curveOf(c, lookup);
    // La curva sale recta del lado: el primer tramo dice cuál es.
    return { from: c.from, side: b.x !== a.x ? (b.x > a.x ? 1 : 3) : b.y > a.y ? 2 : 0 };
  }
  return null;
}

/** Tab sigue la rama con una nota unida; Mayús Tab crea otra al lado, unida al mismo objeto. */
function branch(sibling: boolean): void {
  const own = editing ? { item: editing.id } : blockOf(picked());
  const text = store.items.find((i) => i.id === own?.item);
  // Una nota vacía todavía no tiene nada de lo que tirar.
  if (!own || (editing && text && "text" in text && !text.text.trim())) return;
  finishEdit();
  const up = parentOf(own);
  if (!sibling) sprout(own, up?.side ?? 1);
  else if (up) sprout(up.from, up.side);
}

/** Mueve la cámara lo justo para que se vea una zona, sin que la tapen las barras. */
function reveal(b: Box): void {
  const z = camera.zoom, x = (b.x - camera.x) * z, y = (b.y - camera.y) * z;
  const shift = (from: number, to: number, min: number, max: number) => (from < min ? from - min : to > max ? Math.min(to - max, from - min) : 0);
  const gap = covered(), dx = shift(x, x + b.w * z, gap.left, visible() - gap.right), dy = shift(y, y + b.h * z, gap.top + 18, canvas.clientHeight - gap.bottom);
  if (dx || dy) glideTo({ zoom: z, x: camera.x + dx / z, y: camera.y + dy / z });
}

/** Las notas y textos nuevos se crean al soltar, para que el foco pase bien al editor. */
function place(p: Point, kind: "note" | "text" | "tasks"): Gesture {
  return {
    move() {},
    end() {
      const id = newId();
      const item: Item = kind !== "text"
        ? { id, type: "note", x: p.x - NOTE_SIZE / 2, y: p.y - NOTE_SIZE / 2, w: NOTE_SIZE, h: NOTE_SIZE, color: style.note, text: "" }
        : { id, type: "text", x: p.x, y: p.y - (style.size * TEXT_LINE) / 2, w: style.size * 14, h: style.size * TEXT_LINE, color: style.ink, size: style.size, text: "", look: style.look };
      tool = "select";
      store.preview([...store.items, item]);
      startEdit(id, true);
      if (kind === "tasks") edit(tasks.toggleRange("", 0, 0));
    },
  };
}

function begin(p: Point, e: PointerEvent): Gesture | null {
  if (e.button === 1 || e.button === 2 || (e.button === 0 && (spaceDown || tool === "hand"))) return pan(e);
  if (e.button !== 0) return null;
  switch (tool) {
    case "select": return selectDown(p, e);
    case "note": case "text": case "tasks": return place(p, tool);
    case "pen": case "marker": return drawStroke(p, tool);
    case "eraser": return erase(p);
    case "rect": case "ellipse": return drawShape(p, tool);
    case "connector": return drawConnector(p, e.ctrlKey);
    case "hand": return pan(e);
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (gesture) return;
  stopGlide();
  // Impide el cambio de foco nativo, que cerraría el editor recién abierto.
  e.preventDefault();
  if (offer) { offer = null; placeOffer(); }
  finishEdit();
  canvas.focus();
  pointer = eventPoint(e);
  gesture = begin(toWorld(pointer), e);
  finger = e.pointerId;
  if (gesture) canvas.setPointerCapture(e.pointerId);
  redraw();
});
/** Extremo de conector bajo el punto, si no lo tapa otro objeto. Si varios comparten sitio, gana el elegido. */
function linkEndAt(p: Point): { c: Connector; n: number } | null {
  const lookup = lookupIn(store.items);
  let found: { c: Connector; n: number } | null = null;
  for (const c of store.items) {
    if (c.type !== "connector" || (found && selection.has(found.c.id))) continue;
    const n = resolveConnector(c, lookup).findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 10 / camera.zoom);
    if (n >= 0) found = { c, n };
  }
  if (!found) return null;
  const end = found.n ? found.c.to : found.c.from;
  const top = topHit(store.items, p, tolerance());
  return !top || top.type === "connector" || ("item" in end && (top.id === end.item || (end.whole && together(end, { item: top.id }, lookup)))) ? found : null;
}
function hoverAt(p: Point): string | null {
  if (tool !== "select" || spaceDown || editing) return null;
  const end = linkEndAt(p);
  if (end) return end.c.id;
  const hit = topHit(store.items, p, tolerance());
  return hit?.type === "connector" ? hit.id : null;
}
function cursorAt(p: Point): string {
  if (!editing && linkDots(picked(), camera.zoom, lookupIn(store.items)).some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 10 / camera.zoom)) return "crosshair";
  return linkEndAt(p) ? "grab" : onBox(p) ? "pointer" : "default";
}
function onBox(p: Point): boolean {
  const hit = topHit(store.items, p, 6 / camera.zoom);
  return !!hit && taskAt(hit, p) >= 0;
}
canvas.addEventListener("pointermove", (e) => {
  if (gesture && e.pointerId !== finger) return;
  pointer = eventPoint(e);
  if (gesture) return gesture.move(toWorld(pointer), e);
  const p = toWorld(pointer);
  if (tool === "select" && !spaceDown) {
    canvas.style.cursor = cursorAt(p);
    const over = hoverAt(p);
    if (over !== hover) { hover = over; redraw(); }
  }
  if (tool === "connector") {
    // Marca de qué objeto saldría la unión.
    const over = aimAt(p, e.ctrlKey);
    if (over?.item !== target?.item || over?.whole !== target?.whole) { target = over; redraw(); }
  }
});
function endGesture(cancel: boolean): void {
  const g = gesture;
  if (!g) return;
  gesture = null;
  guides = [];
  if (cancel) { g.cancel?.(); store.cancel(); selection = new Set([...selection].filter((id) => store.items.some((i) => i.id === id))); }
  else g.end();
  refresh();
}
canvas.addEventListener("pointerleave", () => { if (!gesture && hover) { hover = null; redraw(); } });
canvas.addEventListener("pointerup", (e) => { if (e.pointerId === finger) endGesture(false); });
canvas.addEventListener("pointercancel", (e) => { if (e.pointerId === finger) endGesture(true); });
canvas.addEventListener("dblclick", (e) => {
  if (tool !== "select" || editing) return;
  const p = toWorld(eventPoint(e)), hit = topHit(store.items, p, tolerance());
  // Dos clics rápidos en una casilla la marcan y desmarcan, no abren el texto.
  if (hit && !onBox(p)) startEdit(hit.id);
});
addEventListener("contextmenu", (e) => { if (!editor.el.contains(e.target as Node)) e.preventDefault(); });

// ---------- Imágenes y portapapeles ----------

const MAX_SIDE = 2400;

/** Lee una imagen; las enormes se reducen para no inflar el archivo del tablero. */
async function readImage(file: Blob): Promise<{ url: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  let blob = file;
  if (k < 1) {
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    blob = await c.convertToBlob({ type: file.type === "image/jpeg" ? "image/jpeg" : "image/png", quality: 0.9 });
  }
  bmp.close();
  const url = await new Promise<string>((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => bad(r.error);
    r.readAsDataURL(blob);
  });
  return { url, w, h };
}

/** Va en la fila de cambios de nota: así las imágenes acaban en la nota donde se soltaron, aunque tarden. */
const addImages = (list: Blob[], at: Point) => inTurn(() => loadImages(list, at));
async function loadImages(list: Blob[], at: Point): Promise<void> {
  const added: Item[] = [];
  let offset = 0, failed = 0;
  const notice = window.setTimeout(() => toast(list.length === 1 ? t("Añadiendo la imagen") : t("Añadiendo {n} imágenes", { n: list.length })), 400);
  // De cuatro en cuatro: a la vez van más rápido, pero todas juntas podrían llenar la memoria.
  const read: PromiseSettledResult<Awaited<ReturnType<typeof readImage>>>[] = [];
  for (let n = 0; n < list.length; n += 4) read.push(...await Promise.allSettled(list.slice(n, n + 4).map(readImage)));
  clearTimeout(notice);
  for (const r of read) {
    if (r.status === "fulfilled") {
      const { url, w, h } = r.value;
      const k = Math.min(1, 480 / Math.max(w, h));
      const asset = newId();
      store.assets[asset] = url;
      added.push({ id: newId(), type: "image", asset, x: at.x - (w * k) / 2 + offset, y: at.y - (h * k) / 2 + offset, w: w * k, h: h * k });
      offset += 32;
    } else failed++;
  }
  if (failed) toast(failed === 1 ? t("No se pudo leer una imagen. Prueba con PNG, JPG, WebP o GIF.") : t("No se pudieron leer {n} imágenes. Prueba con PNG, JPG, WebP o GIF.", { n: failed }));
  if (!added.length) return;
  endGesture(false);
  finishEdit();
  tool = "select";
  selection = new Set(added.map((i) => i.id));
  store.commit([...store.items, ...added]);
}

const imagesIn = (d: DataTransfer | null) => [...(d?.files ?? [])].filter((f) => f.type.startsWith("image/"));

addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  const list = imagesIn(e.dataTransfer);
  if (list.length) addImages(list, toWorld(eventPoint(e)));
  else if (e.dataTransfer?.files.length) toast(t("Solo se pueden soltar imágenes en el tablero."));
});
imageInput.addEventListener("change", () => {
  addImages([...(imageInput.files ?? [])], toWorld(middle()));
  imageInput.value = "";
});

function copy(e: ClipboardEvent): boolean {
  if (editing || !selection.size || !e.clipboardData || e.target instanceof HTMLInputElement) return false;
  e.preventDefault();
  const sel = picked();
  // Los conectores se copian con sus extremos ya resueltos si el otro objeto no va en la copia.
  const loose = cloneItems(sel, store.items, 0, 0, newId);
  e.clipboardData.setData(CLIP, serialize(loose, store.assets, null));
  e.clipboardData.setData("text/plain", sel.map(textIn).filter(Boolean).join("\n\n"));
  return true;
}
addEventListener("copy", (e) => void copy(e));
addEventListener("cut", (e) => { if (copy(e)) removeSelected(); });
addEventListener("paste", (e) => {
  if (editing || gesture || e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  const d = e.clipboardData;
  const at = toWorld(pointer);
  const own = d?.getData(CLIP);
  if (own) {
    try {
      const b = parseBoard(own);
      const lookup = lookupIn(b.items);
      const box = union(b.items.map((i) => boundsOf(i, lookup)));
      if (!box) return;
      Object.assign(store.assets, b.assets);
      tool = "select";
      addCopies(b.items, b.items, at.x - box.x - box.w / 2, at.y - box.y - box.h / 2);
    } catch (err) { toast(message(err)); }
    return;
  }
  const list = imagesIn(d);
  if (list.length) return addImages(list, at);
  const text = d?.getData("text/plain").replace(/\r\n?/g, "\n").trim();
  if (!text) return;
  const w = style.size * 14, id = newId();
  tool = "select";
  selection = new Set([id]);
  store.commit([...store.items, { id, type: "text", x: at.x, y: at.y, w, h: textHeight(text, w, style.size, style.look), color: style.ink, size: style.size, text, look: style.look }]);
});

// ---------- Notas y guardado automático ----------

const message = (e: unknown) => t(e instanceof Error ? e.message : String(e));
const contents = (items: Items, assets: Assets) => serialize(items, assets, camera);

const SAVE_EVERY = 800, RETRY = 5000;
let notes: files.Note[] = [];
let trash: files.Note[] = [];
let folders: files.Folder[] = [];
/** Carpetas plegadas. Es cosa de esta ventana, no de las notas. */
const closed = new Set<string>(readList("carpetas"));
let inTrash = false;
let current: string | null = null;
let saveTimer = 0;
let failed = false;

function readList(key: string): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list.filter((v) => typeof v === "string") : [];
  } catch { return []; }
}
function fold(id: string, shut = !closed.has(id)): void {
  if (shut) closed.add(id); else closed.delete(id);
  localStorage.setItem("carpetas", JSON.stringify([...closed].filter((c) => folders.some((f) => f.id === c))));
}

async function moveNote(id: string, folder: string | null): Promise<void> {
  if ((notes.find((n) => n.id === id)?.folder ?? null) !== folder) put(await files.setFolder(id, folder));
  refresh();
}
/** Crea una carpeta, con una nota dentro si se pide, y deja el nombre listo para escribir. */
async function newFolder(note?: string): Promise<void> {
  const folder = await files.createFolder(t("Nueva carpeta"));
  folders = [...folders, folder];
  search.value = "";
  if (note) put(await files.setFolder(note, folder.id));
  refresh();
  nameFolder(folder.id);
}
async function removeFolder(id: string): Promise<void> {
  const folder = folders.find((f) => f.id === id);
  if (!folder) return;
  const inside = notes.filter((n) => n.folder === id).map((n) => n.id);
  await files.deleteFolder(id);
  folders = folders.filter((f) => f.id !== id);
  const out = (n: files.Note) => (n.folder === id ? { ...n, folder: null } : n);
  notes = notes.map(out);
  trash = trash.map(out);
  refresh();
  toast(t(inside.length ? "Se quitó la carpeta «{carpeta}». Sus notas siguen en la lista." : "Se quitó la carpeta «{carpeta}»", { carpeta: folder.name }), { label: t("Deshacer"), run: () => inTurn(async () => {
    const again = await files.createFolder(folder.name);
    folders = [...folders, again];
    for (const n of inside) if (notes.some((o) => o.id === n)) put(await files.setFolder(n, again.id));
    refresh();
  }) });
}

function put(note: files.Note): void {
  notes = [...notes.filter((n) => n.id !== note.id), note];
}

let thumbTimer = 0;
/** La miniatura espera a una pausa: rehacerla en cada guardado frenaría el dibujo. */
function thumbSoon(): void {
  clearTimeout(thumbTimer);
  thumbTimer = window.setTimeout(thumbNow, 1000);
}
function thumbNow(): void {
  clearTimeout(thumbTimer);
  thumbTimer = 0;
  if (current) paintThumb(current, store.committed, store.assets);
}

/** Programa el guardado. No se aplaza con cada cambio, así que nunca queda más de un instante sin guardar. */
function scheduleSave(): void {
  if (current && !saveTimer) saveTimer = window.setTimeout(() => void save().catch(() => {}), failed ? RETRY : SAVE_EVERY);
}

async function save(): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (!current) return;
  // Lo que se está escribiendo también se guarda, aunque aún no sea un paso de deshacer.
  const id = current, items = editing ? store.items : store.committed;
  try {
    put(await files.saveNote(id, contents(items, store.assets), titleOf(items), store.dirty || !!editing));
    failed = false;
    if (id === current) { store.markSaved(items); thumbSoon(); }
  } catch (e) {
    if (!failed) toast(t("No se pudo guardar la nota: {error}", { error: message(e) }));
    failed = true;
    scheduleSave();
    refresh();
    throw e;
  }
}

/** Termina lo que esté a medias y espera a que todo quede escrito. */
async function flush(): Promise<void> {
  do {
    finishEdit();
    endGesture(false);
    if (current && (store.dirty || saveTimer)) await save();
  } while (current && (store.dirty || editing || gesture));
  await files.settled();
}

/** Los cambios de nota van en fila: dos clics rápidos no se mezclan. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = (f: () => Promise<void>) => {
  turn = turn.then(f).catch((e) => toast(message(e)));
};

const empty = () => ({ items: [], assets: {}, camera: null });

function show(board: ReturnType<typeof parseBoard>, id: string): void {
  finishEdit();
  endGesture(true);
  stopGlide();
  if (thumbTimer) thumbNow();
  current = null;
  selection = new Set();
  tool = "select";
  renderer.forgetImages();
  store.load(board);
  if (board.camera) moveCamera(board.camera);
  else zoomFit();
  current = id;
  if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
  thumbSoon();
  refresh();
}

async function openNote(id: string): Promise<void> {
  if (id === current) return;
  let board;
  try { board = parseBoard(await files.readNote(id)); }
  catch (e) { throw new Error(t("No se pudo abrir «{nota}»: {error}", { nota: nameOf(notes.find((n) => n.id === id)), error: message(e) })); }
  await flush();
  show(board, id);
  await files.setActive(id);
}

/** Coincidencia que se está viendo de la búsqueda. */
let spot: { note: string; item: string | null } | null = null;
/** La nota abierta se busca tal como está ahora; las demás, como se leyeron o guardaron. */
const textsNow = (id: string) => (id === current ? linesOf(store.items) : textsOf(id));
const found = () => results(notes, search.value, false, textsNow);

/** Abre una nota y, si la búsqueda apunta a un objeto, lleva hasta él. */
function visit(id: string, item: string | null): void {
  spot = { note: id, item };
  inTurn(async () => {
    await openNote(id);
    const i = item && store.items.find((o) => o.id === item);
    const b = !i ? null : "w" in i ? i : i.type === "connector" ? labelBox(i, curveOf(i, lookupIn(store.items))) : null;
    if (!i || !b) return refresh();
    finishEdit();
    tool = "select";
    selection = new Set([i.id]);
    const room = Math.min((visible() - (upright(dock) ? 224 : 160)) / b.w, (canvas.clientHeight - (dock === "top" ? 320 : 280)) / b.h);
    const zoom = Math.max(MIN_ZOOM, Math.min(Math.max(camera.zoom, 0.75), room));
    const m = middle();
    glideTo({ zoom, x: b.x + b.w / 2 - m.x / zoom, y: b.y + b.h / 2 - m.y / zoom });
    refresh();
  });
}

/** Recorre todas las coincidencias, nota por nota. */
function step(by: number): void {
  if (inTrash || !search.value.trim()) return;
  const all = found().flatMap((r) => (r.hits.length ? r.hits.map((h) => ({ note: r.note.id, item: h.item as string | null })) : [{ note: r.note.id, item: null }]));
  if (!all.length) return;
  const n = all.findIndex((s) => s.note === spot?.note && s.item === spot.item);
  const to = all[n < 0 ? (by > 0 ? 0 : all.length - 1) : (n + by + all.length) % all.length];
  visit(to.note, to.item);
}

async function addNote(board: ReturnType<typeof parseBoard> = empty(), name: string | null = null, folder: string | null = null): Promise<void> {
  await flush();
  const note = await files.createNote(serialize(board.items, board.assets, board.camera), name);
  put(folder ? await files.setFolder(note.id, folder) : note);
  if (folder) fold(folder, false);
  search.value = "";
  inTrash = false;
  await flush();
  show(board, note.id);
}

/** Abre la primera nota que se pueda leer; si no hay ninguna, crea una. */
async function openAny(ids: string[]): Promise<void> {
  for (const id of ids) {
    try { return await openNote(id); } catch (e) { toast(message(e)); }
  }
  await addNote();
}
const recent = () => [...notes].sort((a, b) => b.edited - a.edited).map((n) => n.id);

async function removeNote(id: string): Promise<void> {
  if (id === current) await flush();
  const note = await files.setDeleted(id, true);
  notes = notes.filter((n) => n.id !== id);
  trash = [...trash, note];
  if (id === current) {
    current = null;
    await openAny(recent());
  }
  refresh();
  toast(t("«{nota}» está en la papelera", { nota: nameOf(note) }), { label: t("Deshacer"), run: () => inTurn(async () => {
    await restore(id);
    await openNote(id);
  }) });
}

async function restore(id: string): Promise<void> {
  if (!trash.some((n) => n.id === id)) return;
  put(await files.setDeleted(id, false));
  trash = trash.filter((n) => n.id !== id);
  refresh();
}
async function restoreNote(id: string): Promise<void> {
  await restore(id);
  toast(t("Se restauró «{nota}»", { nota: nameOf(notes.find((n) => n.id === id)) }), { label: t("Abrir"), run: () => inTurn(async () => {
    inTrash = false;
    await openNote(id);
    refresh();
  }) });
}

async function purgeNotes(ids: string[]): Promise<void> {
  const question = ids.length === 1 ? t("¿Borrar «{nota}» para siempre?", { nota: nameOf(trash.find((n) => n.id === ids[0])) }) : t("¿Borrar las {n} notas de la papelera para siempre?", { n: ids.length });
  if (!ids.length || !(await askPurge(question))) return;
  inTurn(async () => {
    try {
      for (const id of ids) {
        // Pudo restaurarse mientras se preguntaba.
        if (!trash.some((n) => n.id === id)) continue;
        await files.purgeNote(id);
        trash = trash.filter((n) => n.id !== id);
      }
    } finally { refresh(); }
  });
}

async function renameNote(id: string, name: string): Promise<void> {
  const note = notes.find((n) => n.id === id);
  if (note && note.name !== name) put(await files.renameNote(id, name));
  refresh();
}

async function importNote(): Promise<void> {
  const file = await files.importFile();
  if (file) await addNote(parseBoard(file.contents), file.name);
}

async function exportNote(): Promise<void> {
  await flush();
  const name = nameOf(notes.find((n) => n.id === current));
  if (await files.exportFile(name, contents(store.committed, store.assets))) toast(t("Copia exportada"));
}

async function exportImage(): Promise<void> {
  await flush();
  const image = await pictureOf(store.committed, store.assets);
  if (await files.exportImage(nameOf(notes.find((n) => n.id === current)), image)) toast(t("Imagen guardada"));
}

/** El tutorial se hace en un tablero vacío, para no tocar las notas de nadie. */
async function startTour(): Promise<void> {
  finishEdit();
  if (store.items.length) await addNote(empty(), "Tutorial");
  sideDone();
  setTool("select");
  tour.begin();
  refresh();
}

// ---------- Órdenes y teclado ----------

const commands: Record<string, () => void> = {
  new: () => { sideDone(); inTurn(() => addNote()); },
  "new-folder": () => inTurn(() => newFolder()),
  import: () => inTurn(importNote),
  export: () => inTurn(exportNote),
  "export-image": () => inTurn(exportImage),
  save: () => { finishEdit(); void save().catch(() => {}); },
  side: () => toggleSide(),
  undo: () => { finishEdit(); store.undo(); },
  redo: () => { finishEdit(); store.redo(); },
  "zoom-in": () => zoomBy(1.25),
  "zoom-out": () => zoomBy(1 / 1.25),
  "zoom-reset": () => zoomBy(0),
  "zoom-fit": () => zoomFit(glideTo),
  find: () => { if (!document.body.classList.contains("side-open")) toggleSide(); search.focus(); search.select(); },
  trash: () => {
    inTrash = !inTrash;
    search.value = "";
    refresh();
    document.querySelector<HTMLElement>(inTrash ? "#side .back" : "#trash-open")!.focus();
  },
  "empty-trash": () => void purgeNotes(trash.map((n) => n.id)),
  update: () => void updateNow(),
  settings: openSettings,
  join,
  "join-always": () => { setJoining("always"); join(); toast(t("Las líneas se unirán solas. Puedes cambiarlo en Configuración.")); },
  "join-no": () => { offer = null; refresh(); },
  tour: () => inTurn(startTour),
  "tour-next": () => { if (tour.next()) commands.tour(); else refresh(); },
  "tour-close": () => { tour.close(); refresh(); },
  "clear-search": () => { search.value = ""; refresh(); },
  "first-note": () => place(toWorld(middle()), "note").end(),
  "first-pen": () => setTool("pen"),
  "first-image": () => pickTool("image"),
};
for (const b of document.querySelectorAll<HTMLElement>("[data-cmd]")) b.onclick = () => { b.closest<HTMLElement>("[popover]")?.hidePopover(); commands[b.dataset.cmd!](); if (!editing && !/trash$|folder$/.test(b.dataset.cmd!)) canvas.focus(); };

function pickTool(id: Tool | "image"): void {
  if (id === "image") { finishEdit(); imageInput.click(); }
  else setTool(id);
  canvas.focus();
}
setupTips();
const { toggle: toggleSide, done: sideDone, shift: sideShift } = setupSide();

// ---------- Barra de herramientas ----------

function placeTools(): void {
  const el = $("tools"), card = $("tour"), floats = document.body.classList.contains("side-open") && !sideShift();
  const area = { x: 16, y: 72, w: visible() - 32, h: canvas.clientHeight - 88 };
  const blocks: Box[] = [];
  if (floats) blocks.push({ x: 0, y: 0, w: $("side").offsetWidth, h: canvas.clientHeight });
  if (!card.hidden) blocks.push({ x: visible() - 16 - card.offsetWidth, y: 72, w: card.offsetWidth, h: card.offsetHeight });
  const bar = fitBar(dock, area, blocks, TOOLS.length);
  document.body.dataset.dock = dock;
  el.classList.toggle("bare", !bar.labels);
  for (const [k, v] of [["--size", bar.size], ["--x", bar.x], ["--y", bar.y]] as const) el.style.setProperty(k, `${v}px`);
  // El panel se centra en lo que queda libre al lado y, si no cabe, se parte en más filas.
  const from = dock === "left" ? bar.x + bar.w + 12 : floats ? $("side").offsetWidth + 12 : 8, to = dock === "right" ? bar.x - 12 : visible() - 8;
  $("stage").style.setProperty("--aside", `${(from + to - visible()) / 2}px`);
  $("stage").style.setProperty("--room", `${to - from}px`);
  refresh();
}
function setDock(d: Dock): void {
  if (d === dock) return;
  dock = d;
  localStorage.setItem("barra", d);
  placeTools();
  paintChoices();
}
/** El asa lleva la barra al lado más cercano mientras se arrastra; un clic la pasa al siguiente. */
function setupGrip(): void {
  const grip = $("grip");
  let from: Point | null = null, moved = false;
  grip.addEventListener("pointerdown", (e) => { if (e.button === 0) { from = { x: e.clientX, y: e.clientY }; moved = false; grip.setPointerCapture(e.pointerId); } });
  grip.addEventListener("pointermove", (e) => {
    if (!from) return;
    moved ||= Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6;
    if (moved) setDock(nearestDock(eventPoint(e), { x: 0, y: 56, w: visible(), h: canvas.clientHeight - 56 }));
  });
  for (const type of ["pointerup", "pointercancel"]) grip.addEventListener(type, () => { from = null; });
  grip.addEventListener("click", () => { if (!moved) setDock(DOCKS[(DOCKS.indexOf(dock) + 1) % 4]); moved = false; });
}
{
  // Se recoloca sola cuando cambia la ventana o aparece la lista o el tutorial.
  const seen = new ResizeObserver(placeTools);
  seen.observe($("stage"));
  seen.observe($("tour"));
  let open = document.body.className;
  new MutationObserver(() => { if (open !== (open = document.body.className)) placeTools(); }).observe(document.body, { attributeFilter: ["class"] });
}

search.addEventListener("input", () => { spot = null; refresh(); });
onRead(() => { if (search.value.trim()) refresh(); });
search.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { search.value = ""; refresh(); canvas.focus(); }
  else if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
});
boardName.addEventListener("blur", () => {
  const id = current, name = boardName.value.trim();
  if (id && name) inTurn(() => renameNote(id, name));
  else refresh();
});
boardName.addEventListener("keydown", (e) => {
  if (e.key === "Escape") boardName.value = "";
  if (e.key === "Escape" || e.key === "Enter") canvas.focus();
});

const ctrlKeys: Record<string, string> = { s: "save", f: "find", n: "new", o: "import", b: "side", z: "undo", y: "redo", "0": "zoom-reset", "+": "zoom-in", "=": "zoom-in", "-": "zoom-out" };
const noteKeys = ["s", "n", "o", "b", "f"];
const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  const key = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  // Atajos del navegador interno que recargarían o taparían el tablero.
  if (e.key === "F5" || e.key === "F3" || e.key === "F7" || (ctrl && ["r", "p", "j"].includes(key)) || (ctrl && key === "u" && !editing) || (ctrl && key === "g" && (editing || e.target instanceof HTMLInputElement))) return e.preventDefault();
  // Al escribir un nombre o buscar solo valen los atajos de notas.
  if (e.target instanceof HTMLInputElement) {
    if (ctrl && noteKeys.includes(key)) { e.preventDefault(); if (!e.repeat) { e.target.blur(); commands[ctrlKeys[key]](); } }
    return;
  }
  if (ctrl && e.key === ",") { e.preventDefault(); if (!e.repeat) openSettings(); return; }
  if (e.key === "F1") { e.preventDefault(); if (!e.repeat) commands.tour(); return; }
  // Tab solo es del tablero cuando hay un objeto elegido; si no, recorre los botones como siempre.
  const onBoard = e.target === canvas || e.target === editor.el || e.target === document.body;
  if (e.key === "Tab" && !ctrl && !e.altKey && !gesture && onBoard && (editing || (tool === "select" && blockOf(picked())))) {
    e.preventDefault();
    if (!e.repeat) branch(e.shiftKey);
    return;
  }
  if (editing) {
    const mark = ctrl && !e.shiftKey && !e.altKey && ({ b: "bold", i: "italic", u: "under" } as const)[key];
    if (e.key === "Escape") { e.preventDefault(); finishEdit(); canvas.focus(); }
    // Al escribir, Ctrl B es negrita, como en cualquier editor; fuera del texto muestra la lista.
    else if (mark) { e.preventDefault(); if (!e.repeat) restyle(() => ({ [mark]: !lookNow()?.look[mark] })); }
    else if (ctrl && noteKeys.includes(key)) { e.preventDefault(); if (!e.repeat) commands[ctrlKeys[key]](); }
    return;
  }
  if (gesture) {
    if (e.key === "Escape") endGesture(true);
    if (ctrl || e.key !== "Escape") e.preventDefault();
    return;
  }
  if (ctrl) {
    // Con la tecla mantenida solo se repiten deshacer, rehacer y el zoom.
    if (e.repeat && !["z", "y", "+", "=", "-"].includes(key)) return e.preventDefault();
    if (key === "a") selection = new Set(store.items.map((i) => i.id)), (tool = "select"), refresh();
    else if (key === "d") duplicate();
    else if (key === "g") (e.shiftKey ? ungroup : group)();
    else if (key === "s" && e.shiftKey) commands.export();
    else if (key === "e" && e.shiftKey) commands["export-image"]();
    else if (key === "z" && e.shiftKey) commands.redo();
    else if (ctrlKeys[key]) commands[ctrlKeys[key]]();
    else return;
    return e.preventDefault();
  }
  // En la lista de notas las teclas no deben tocar los objetos del tablero.
  if ((e.target as Element).closest?.("#side")) return;
  // Un botón con el foco usa Espacio e Intro para sí.
  const onButton = e.target instanceof HTMLButtonElement;
  if (e.key === " " && !onButton) { e.preventDefault(); if (!spaceDown) { spaceDown = true; refresh(); } return; }
  if (e.key === "Delete" || e.key === "Backspace") return removeSelected();
  if (offer && !onButton && (e.key === "Enter" || e.key === "Escape")) {
    e.preventDefault();
    if (e.key === "Enter") return join();
    offer = null;
    return refresh();
  }
  if (e.key === "Escape") {
    if (selection.size) { selection = new Set(); refresh(); }
    else setTool("select");
    return;
  }
  if (e.key === "Enter" && !onButton && selection.size === 1) { e.preventDefault(); return startEdit([...selection][0]); }
  if (e.shiftKey && e.code === "Digit1") return zoomFit(glideTo);
  if (arrows[e.key] && selection.size) {
    e.preventDefault();
    const [x, y] = arrows[e.key], n = e.shiftKey ? 10 : 1;
    return store.commit(refit(store.items.map((i) => (selection.has(i.id) ? translate(i, x * n, y * n) : i))));
  }
  const t = TOOLS.find((o) => o.key.toLowerCase() === key);
  if (t && !e.altKey && !e.shiftKey) { e.preventDefault(); pickTool(t.id); }
});
addEventListener("keyup", (e) => { if (e.key === " " && spaceDown) { spaceDown = false; refresh(); } });
addEventListener("blur", () => { spaceDown = false; });

// ---------- Arranque ----------

const resize = () => { renderer.resize(); redraw(); };
new ResizeObserver(resize).observe(canvas);
/** Al pasar a una pantalla con otra escala el tablero mide lo mismo, pero necesita más o menos píxeles. */
const watchScale = () => matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => { resize(); watchScale(); }, { once: true });
watchScale();

files.onClose(async () => {
  for (;;) {
    try {
      (document.activeElement as HTMLElement | null)?.blur();
      await turn;
      if (!current && store.dirty) throw new Error();
      await flush();
      return true;
    } catch {
      const answer = await askClose();
      if (answer !== "retry") return answer === "close";
    }
  }
});

// ---------- Actualizaciones ----------

const updateButton = $("update") as HTMLButtonElement;
let newest: string | null = null;
/** Resultado de la última comprobación pedida desde Configuración. */
let checked: "" | "Buscando" | "Al día: versión {version}" | "No se pudo comprobar. Revisa tu conexión." = "";

function paintUpdate(): void {
  updateButton.textContent = t(updateButton.disabled ? "Descargando" : "Actualizar");
  updateButton.dataset.tip = t("Instalar Notyx {version}", { version: newest ?? "" });
  $("version-state").textContent = newest ? t("Hay una versión nueva: {version}", { version: newest }) : checked && checked !== "Buscando" ? t(checked, { version }) : t("Versión {version}", { version });
  const b = $<HTMLButtonElement>("version-check");
  b.textContent = t(newest ? (updateButton.disabled ? "Descargando" : "Actualizar") : checked === "Buscando" ? "Buscando" : "Buscar actualizaciones");
  b.disabled = updateButton.disabled || checked === "Buscando";
}

/** Al abrir y cada pocas horas se mira sin decir nada si falla: Notyx funciona igual sin conexión. */
async function lookForUpdate(): Promise<void> {
  // Durante una descarga, otra comprobación la dejaría a medias.
  if (updateButton.disabled || checked === "Buscando") return;
  checked = "Buscando";
  paintUpdate();
  try {
    newest = await files.checkUpdate();
    checked = "Al día: versión {version}";
  } catch {
    checked = "No se pudo comprobar. Revisa tu conexión.";
  }
  updateButton.hidden = !newest;
  paintUpdate();
}

async function updateNow(): Promise<void> {
  if (updateButton.disabled) return;
  updateButton.disabled = true;
  paintUpdate();
  try {
    await files.downloadUpdate();
    // Se puede seguir dibujando durante la descarga; antes de cerrar se guarda todo. Si algo no se guarda, no se instala.
    await (turn = turn.catch(() => {}).then(flush).then(files.installUpdate));
  } catch (e) {
    console.error(e);
    turn = Promise.resolve();
    toast(t(failed ? "No se actualizó porque hay cambios sin guardar." : "No se pudo actualizar. Tu versión sigue funcionando; prueba más tarde."));
    updateButton.disabled = false;
    paintUpdate();
  }
}

// ---------- Configuración ----------

const COLORS: [string, string][] = [[TURQUOISE, "Turquesa"], ["#60a5fa", "Azul"], ["#a78bfa", "Violeta"], ["#f472b6", "Rosa"], ["#f87171", "Rojo"], ["#fb923c", "Naranja"], ["#facc15", "Amarillo"], ["#4ade80", "Verde"]];
const settings = $<HTMLDialogElement>("settings");

function useColor(color: string): void {
  const a = setAccent(color), css = document.documentElement.style;
  for (const [name, value] of [["accent", a.accent], ["accent-hover", a.hover], ["accent-ink", a.ink], ["accent-deep", a.deep], ["on-accent", a.on], ["active", a.active], ["on-active", a.onActive]]) css.setProperty(`--${name}`, value);
  localStorage.setItem("color", color);
  const own = !COLORS.some(([c]) => c === color);
  for (const b of $("colors").querySelectorAll<HTMLElement>("button")) b.setAttribute("aria-pressed", String(b.dataset.color === color));
  const other = $("colors").querySelector("label");
  other?.classList.toggle("on", own);
  other?.style.setProperty("--c", color);
  redraw();
}

function buildColors(): void {
  const now = savedColor();
  const label = document.createElement("label"), input = document.createElement("input");
  input.type = "color";
  input.value = now;
  input.setAttribute("aria-label", t("Otro color"));
  input.oninput = () => useColor(input.value);
  label.dataset.tip = t("Otro color");
  label.append(document.createElement("i"), input);
  $("colors").replaceChildren(...COLORS.map(([value, name]) => {
    const b = document.createElement("button"), dot = document.createElement("i");
    b.dataset.color = value;
    b.setAttribute("aria-label", t(name));
    dot.style.setProperty("--c", value);
    b.append(dot);
    b.onclick = () => { input.value = value; useColor(value); };
    return b;
  }), label);
  useColor(now);
}

function savedColor(): string {
  const c = localStorage.getItem("color") ?? "";
  return /^#[0-9a-f]{6}$/i.test(c) ? c : TURQUOISE;
}

function useLang(l: Lang): void {
  setLang(l);
  localStorage.setItem("idioma", l);
  translatePage();
  buildTools(pickTool);
  setupGrip();
  paintChoices();
  buildColors();
  paintUpdate();
  tour.relabel();
  for (const b of $("languages").querySelectorAll<HTMLElement>("button")) b.setAttribute("aria-pressed", String(b.dataset.lang === l));
  refresh();
}

function openSettings(): void {
  finishEdit();
  checked = checked === "Buscando" ? checked : "";
  paintUpdate();
  settings.showModal();
}
settings.querySelector<HTMLElement>(".close")!.onclick = () => settings.close();
settings.addEventListener("click", (e) => { if (e.target === settings) settings.close(); });
settings.addEventListener("close", () => canvas.focus());
for (const b of $("languages").querySelectorAll<HTMLElement>("button")) b.onclick = () => useLang(b.dataset.lang as Lang);
function paintChoices(): void {
  for (const b of document.querySelectorAll<HTMLElement>("[data-place]")) b.setAttribute("aria-pressed", String(b.dataset.place === dock));
  for (const b of document.querySelectorAll<HTMLElement>("[data-join]")) b.setAttribute("aria-pressed", String(b.dataset.join === joining));
}
for (const b of document.querySelectorAll<HTMLElement>("[data-place]")) b.onclick = () => setDock(b.dataset.place as Dock);
for (const b of document.querySelectorAll<HTMLElement>("[data-join]")) b.onclick = () => setJoining(b.dataset.join as Joins);
$("version-check").onclick = () => { if (newest) { settings.close(); void updateNow(); } else void lookForUpdate(); };

// Las fechas de la lista («Hoy», «Ayer») cambian aunque no se toque nada.
addEventListener("focus", () => refresh());

async function start(): Promise<void> {
  await loadFonts().catch(() => {});
  renderer.resize();
  zoomFit();
  try {
    const lib = await files.loadLibrary();
    notes = lib.notes;
    trash = lib.trash;
    folders = lib.folders;
    await openAny([...new Set([lib.active, ...recent()])].filter((id) => notes.some((n) => n.id === id)) as string[]);
  } catch (e) {
    toast(t("No se pudieron abrir tus notas: {error}", { error: message(e) }));
  }
  if (!tour.seen()) { tour.hello(); refresh(); }
  canvas.focus();
  // Las transiciones empiezan con la ventana ya colocada, para que no se mueva al abrir.
  requestAnimationFrame(() => document.body.classList.add("ready"));
}
useLang(localStorage.getItem("idioma") === "es" ? "es" : "en");
document.body.hidden = false;
inTurn(start);
void lookForUpdate();
setInterval(() => void lookForUpdate(), 6 * 3600e3);
