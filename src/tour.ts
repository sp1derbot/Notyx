import { t } from "./lang";
import type { Camera, Items } from "./model";
import { $ } from "./ui";

export type View = { note: string | null; items: Items; camera: Camera; editing: boolean };
type Step = { id: string; title: string; text: string; /** Texto si el tablero no tiene ninguna nota adhesiva. */ empty?: string; done?(now: View, start: View): boolean };

const strokes = (v: View) => v.items.filter((i) => i.type === "stroke").length;
const written = (v: View, ok: RegExp) => !v.editing && v.items.some((i) => i.type === "note" && ok.test(i.text));

/** Cada paso se completa haciéndolo de verdad en el tablero. */
export const STEPS: Step[] = [
  { id: "note", title: "Escribe una nota", text: "Pulsa Nota, haz clic en el tablero y escribe lo que quieras. Al acabar, haz clic fuera.", done: (now) => written(now, /\S/) },
  { id: "pen", title: "Dibuja a mano", text: "Pulsa Lápiz y arrastra por el tablero. Encima de la barra eliges el color y el grosor.", done: (now, start) => strokes(now) > strokes(start) },
  {
    id: "move", title: "Muévete por el tablero", text: "No tiene bordes. Gira la rueda para acercarte o alejarte, y arrastra con Espacio pulsado para desplazarte.",
    done: ({ camera: a }, { camera: b }) => Math.abs(Math.log(a.zoom / b.zoom)) > 0.1 || Math.hypot(a.x - b.x, a.y - b.y) * a.zoom > 40,
  },
  { id: "tasks", title: "Haz una lista de tareas", text: "Pulsa Elegir, haz clic en tu nota y después en Tareas, en la barra de colores. Luego marca la casilla con un clic.",
    empty: "Pulsa Tareas, haz clic en el tablero y escribe la primera. Haz clic fuera y marca la casilla.", done: (now) => written(now, /^☑/m) },
  { id: "end", title: "Ya sabes lo básico", text: "Todo se guarda solo. En Notas tienes tus tableros, y lo que elimines espera 30 días en la papelera." },
];

const SEEN = "tutorial";
const LAST = STEPS.length - 1;
/** Paso actual; -1 es la bienvenida. */
let at: number | null = null;
let start: View | null = null;
let last: View | null = null;
let timer = 0;

export const touring = () => at !== null;
export const seen = () => localStorage.getItem(SEEN) !== null;

function show(step: number | null): void {
  clearTimeout(timer);
  timer = 0;
  at = step;
  start = last;
  const card = $("tour");
  card.hidden = step === null;
  card.classList.remove("done");
  if (step === null) {
    delete document.body.dataset.step;
    return localStorage.setItem(SEEN, "visto");
  }
  const s = STEPS[step] ?? { id: "hello", title: "¿Primera vez en Notyx?", text: "Aprende lo básico en un minuto, probándolo en un tablero nuevo." } as Step;
  const empty = s.empty && !last?.items.some((i) => i.type === "note");
  document.body.dataset.step = empty ? "new-tasks" : s.id;
  $("tour-title").textContent = t(s.title);
  $("tour-text").textContent = t(empty ? s.empty! : s.text);
  $("tour-count").textContent = step >= 0 && step < LAST ? t("Paso {n} de {total}", { n: step + 1, total: LAST }) : "";
  $("tour-next").textContent = t(step < 0 ? "Empezar" : step === LAST ? "Terminar" : "Saltar paso");
  $("tour-next").classList.toggle("main", step < 0 || step === LAST);
  $("tour-close").textContent = t(step < 0 ? "Ahora no" : "Salir");
  $("tour-close").hidden = step === LAST;
}

export const hello = () => show(-1);
export const begin = () => show(0);
/** Vuelve a escribir el paso actual al cambiar de idioma. */
export const relabel = () => { if (at !== null) show(at); };
export const close = () => show(null);
/** Devuelve `true` si toca empezar, que necesita preparar antes un tablero. */
export function next(): boolean {
  if (at === -1) return true;
  if (at !== null) show(at === LAST ? null : at + 1);
  return false;
}

/** Se llama con cada cambio del tablero. Al completar un paso deja ver la marca un momento. */
export function follow(now: View): void {
  last = now;
  if (at === null || at < 0 || timer || !now.note) return;
  // En otra nota se empieza a contar de nuevo.
  if (start?.note !== now.note) start = now;
  if (!STEPS[at].done?.(now, start)) return;
  $("tour").classList.add("done");
  const step = at;
  timer = window.setTimeout(() => show(step + 1), 1100);
}
