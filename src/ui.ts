import { lang, t } from "./lang";
import type { Look } from "./model";

export type Tool =
  | "select" | "hand" | "note" | "tasks" | "text" | "rect" | "ellipse" | "connector" | "pen" | "marker" | "eraser";

export const line = (d: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/** `short` es el rótulo bajo el icono; `label`, el nombre completo. Un corte separa grupos en la barra. */
export const TOOLS: { id: Tool | "image"; label: string; short: string; key: string; icon: string; cut?: boolean }[] = [
  { id: "select", label: "Seleccionar", short: "Elegir", key: "V", icon: line('<path d="M5 3l6 17 2.5-7 7-2.5z"/>') },
  { id: "hand", label: "Mover el tablero", short: "Mover", key: "H", icon: line('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>') },
  { id: "note", label: "Nota adhesiva", short: "Nota", key: "N", cut: true, icon: line('<path fill="var(--note)" stroke="none" d="M6 3h12a3 3 0 0 1 3 3v9l-6 6H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z"/><path fill="#1c1917" fill-opacity=".35" stroke="none" d="M21 15h-3a3 3 0 0 0-3 3v3z"/>') },
  { id: "tasks", label: "Lista de tareas", short: "Tareas", key: "L", icon: line('<rect x="3" y="4" width="6.5" height="6.5" rx="1.5"/><path d="M4.8 7.2l1.3 1.3L9.5 4.5M13 7h8M13 17h8"/><rect x="3" y="14" width="6.5" height="6.5" rx="1.5"/>') },
  { id: "text", label: "Texto", short: "Texto", key: "T", icon: line('<path d="M5 7V4h14v3M12 4v16M9 20h6"/>') },
  { id: "pen", label: "Lápiz", short: "Lápiz", key: "P", icon: line('<path d="M5 16l1-4 9-9 3.5 3.5-9 9zM12.8 5.2l3.5 3.5"/><path stroke="var(--pen)" stroke-width="3" d="M4 21h16"/>') },
  { id: "marker", label: "Resaltador", short: "Resaltar", key: "M", icon: line('<path d="M8 12l7-9 5 4-7 9H9.5L8 14.5zM8 14.5L5.5 17H10l1-1"/><path stroke="var(--marker)" stroke-width="3" d="M4 21h16"/>') },
  { id: "eraser", label: "Borrador de trazos", short: "Borrar", key: "E", icon: line('<path d="M8 20l-4.5-4.5a1.5 1.5 0 0 1 0-2L13 4a1.5 1.5 0 0 1 2 0l5.5 5.5a1.5 1.5 0 0 1 0 2L12 20zM8 9l7.5 7.5M8 20h12"/>') },
  { id: "rect", label: "Rectángulo", short: "Cuadro", key: "R", cut: true, icon: line('<rect x="3" y="5" width="18" height="14" rx="2"/>') },
  { id: "ellipse", label: "Elipse", short: "Elipse", key: "O", icon: line('<ellipse cx="12" cy="12" rx="9.5" ry="7.5"/>') },
  { id: "connector", label: "Conector", short: "Conector", key: "C", icon: line('<circle cx="5" cy="5" r="2"/><path d="M5 7c0 9 14 1 14 10"/><circle cx="19" cy="19" r="2"/>') },
  { id: "image", label: "Imagen", short: "Imagen", key: "I", icon: line('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="8.5" r="1.3"/>') },
];

type Named = [value: string, name: string];
export const NOTE_COLORS: Named[] = [["#ffe066", "Amarillo"], ["#ffb561", "Naranja"], ["#ff9eb5", "Rosa"], ["#c4e86b", "Lima"], ["#8fd3f4", "Celeste"], ["#ffffff", "Blanco"]];
export const INK_COLORS: Named[] = [["#1b2a2f", "Tinta"], ["#2456c7", "Azul"], ["#d3342f", "Rojo"], ["#1e8a4c", "Verde"], ["#e87511", "Naranja"], ["#7a3fc0", "Violeta"]];
export const MARKER_COLORS: Named[] = [["#ffe94a", "Amarillo"], ["#8dea6a", "Verde"], ["#ff9ecb", "Rosa"], ["#7fdcff", "Celeste"]];
export const WIDTHS: [number, string][] = [[2, "Fino"], [4, "Medio"], [8, "Grueso"]];
export const MARKER_WIDTHS: [number, string][] = [[14, "Fino"], [22, "Medio"], [34, "Grueso"]];
/** Tamaños de letra por los que pasan los botones menos y más. */
export const SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 80, 96, 128, 160, 200];

/** Curva común de la interfaz, igual que --ease en la hoja de estilos. */
export const EASE = "cubic-bezier(.22, 1, .36, 1)";
/** Si Windows tiene desactivados los efectos de animación. */
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let timer = 0;
export function toast(message: string, action?: { label: string; run: () => void }): void {
  const el = $("toast");
  el.replaceChildren(message);
  if (action) {
    const b = document.createElement("button");
    b.textContent = action.label;
    b.onclick = () => { el.hidden = true; action.run(); };
    el.append(b);
  }
  el.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (el.hidden = true), action ? 10000 : 5000);
}

/** Rótulo con el atajo de teclado; sustituye al del sistema, que tarda y no muestra teclas. */
export function setupTips(): void {
  const tip = $("tip");
  let wait = 0;
  const hide = () => { clearTimeout(wait); tip.hidden = true; };
  const show = (el: HTMLElement) => {
    if (!el.isConnected) return;
    const keys = (el.dataset.key ?? "").split(" ").filter(Boolean).map((k) => {
      const node = document.createElement("kbd");
      node.textContent = k;
      return node;
    });
    const box = document.createElement("span");
    box.append(...keys.flatMap((k, n) => (n ? [" ", k] : [k])));
    tip.replaceChildren(el.dataset.tip!, ...(keys.length ? [box] : []));
    tip.hidden = false;
    const a = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    // Con las herramientas a un lado, encima o debajo taparía la siguiente.
    const place = document.body.dataset.dock, beside = !!el.closest("#tools") && (place === "left" || place === "right");
    const x = beside ? (place === "left" ? a.right + 12 : a.left - t.width - 12) : Math.max(8, Math.min(innerWidth - t.width - 8, a.left + (a.width - t.width) / 2));
    const y = beside ? a.top + (a.height - t.height) / 2 : a.top > innerHeight / 2 ? a.top - t.height - 8 : a.bottom + 8;
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  const target = (e: Event) => (e.target as Element).closest?.<HTMLElement>("[data-tip]") ?? null;
  addEventListener("pointerover", (e) => {
    const el = target(e);
    hide();
    if (el) wait = window.setTimeout(() => show(el), 350);
  });
  addEventListener("focusin", (e) => {
    const el = target(e);
    if (el?.matches(":focus-visible")) show(el);
  });
  for (const type of ["pointerdown", "focusout", "keydown", "blur"]) addEventListener(type, hide);
}

/** Lista lateral. En ventanas estrechas flota sobre el tablero y se cierra al elegir. */
export function setupSide(): { toggle(): void; done(): void; shift(): number } {
  const wide = matchMedia("(min-width: 1080px)");
  const pref = () => localStorage.getItem("lista") !== "cerrada";
  const set = (open: boolean) => {
    document.body.classList.toggle("side-open", open);
    $("side").inert = !open;
    $("side-toggle").setAttribute("aria-expanded", String(open));
  };
  const isOpen = () => document.body.classList.contains("side-open");
  set(wide.matches && pref());
  wide.addEventListener("change", () => set(wide.matches && pref()));
  $("stage").addEventListener("pointerdown", (e) => { if (!wide.matches && !(e.target as Element).closest("#side-toggle")) set(false); });
  return {
    toggle() {
      set(!isOpen());
      if (wide.matches) localStorage.setItem("lista", isOpen() ? "abierta" : "cerrada");
    },
    done() { if (!wide.matches) set(false); },
    /** Ancho del tablero que queda fuera de la ventana por la derecha. */
    shift: () => (wide.matches && isOpen() ? $("side").offsetWidth : 0),
  };
}

/** Solo aparece si falla el guardado al cerrar. */
export function askClose(): Promise<"retry" | "close" | "cancel"> {
  const d = $<HTMLDialogElement>("confirm");
  d.returnValue = "cancel";
  d.showModal();
  return new Promise((ok) =>
    d.addEventListener("close", () => ok(d.returnValue as "retry" | "close" | "cancel"), { once: true }));
}

const separator = () => Object.assign(document.createElement("span"), { className: "sep" });

/** Lo que se borra de la papelera no vuelve, así que se pregunta con el nombre delante. */
export function askPurge(question: string): Promise<boolean> {
  const d = $<HTMLDialogElement>("purge");
  $("purge-title").textContent = question;
  d.returnValue = "keep";
  d.showModal();
  return new Promise((ok) => d.addEventListener("close", () => ok(d.returnValue === "purge"), { once: true }));
}

export function buildTools(pick: (id: Tool | "image") => void): void {
  const grip = document.createElement("button");
  grip.id = "grip";
  grip.dataset.tip = t("Arrastra para llevar la barra a otro lado");
  grip.setAttribute("aria-label", t("Cambiar la barra de lado"));
  grip.innerHTML = line('<path d="M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01"/>');
  $("tools").replaceChildren(grip);
  for (const tool of TOOLS) {
    const b = document.createElement("button");
    b.dataset.tool = tool.id;
    b.dataset.tip = t(tool.label);
    b.dataset.key = tool.key;
    b.setAttribute("aria-label", t(tool.label));
    b.innerHTML = tool.icon;
    b.append(Object.assign(document.createElement("span"), { textContent: t(tool.short) }));
    b.onclick = () => pick(tool.id);
    if (tool.cut) $("tools").append(separator());
    $("tools").append(b);
  }
}

export type Option = { kind: "color" | "width" | "text" | "sep"; value?: string | number; show?: string; label?: string; on?: boolean; name?: string; key?: string; run?: () => void };

export function showOptions(options: Option[], notes: boolean): void {
  const el = $("options");
  $("panel").hidden = !options.length;
  // Al irse conserva los botones hasta que termina de desvanecerse.
  if (!options.length) return;
  el.classList.toggle("notes", notes);
  el.replaceChildren(...options.map((o) => {
    if (o.kind === "sep") return separator();
    const b = document.createElement("button");
    if (o.on !== undefined) b.setAttribute("aria-pressed", String(o.on));
    if (o.kind === "text") {
      b.textContent = t(o.label!);
      if (o.name) b.className = o.name;
      if (o.key) { b.dataset.tip = t(o.label!); b.dataset.key = t(o.key); }
    }
    else {
      b.className = o.kind === "color" ? "swatch" : "width";
      b.dataset.tip = t(o.label!);
      b.setAttribute("aria-label", t(o.label!));
      const i = document.createElement("i");
      i.style.setProperty(o.kind === "color" ? "--c" : "--h", o.kind === "color" ? o.show ?? String(o.value) : `${o.value}px`);
      b.append(i);
    }
    // Evita que el botón le quite el foco al texto que se está editando.
    b.onpointerdown = (e) => e.preventDefault();
    b.onclick = o.run!;
    return b;
  }));
}

export type LookState = {
  look: Look;
  /** Letra que se ve, o null si los elegidos tienen varias. */
  size: number | null;
  /** Solo en los que pueden ajustar la letra al sitio. */
  auto?: boolean;
  align?: "left" | "center" | "right" | null;
  /** Ya no cabe una letra mayor. */
  full: boolean;
};

const ALIGN = {
  left: ["Alinear a la izquierda", '<path d="M4 6h16M4 12h9M4 18h13"/>'],
  center: ["Centrar", '<path d="M4 6h16M7.5 12h9M5.5 18h13"/>'],
  right: ["Alinear a la derecha", '<path d="M4 6h16M11 12h9M7 18h13"/>'],
} as const;

const MIN_SIZE = 4, MAX_SIZE = 400;
/** Tamaño escrito a mano, dentro de lo que se puede dibujar, o null si no es un número. */
export function sizeFrom(text: string): number | null {
  const n = Number(text.trim().replace(",", ".").replace(/ ?(px|pt)$/i, ""));
  return text.trim() && Number.isFinite(n) && n > 0 ? Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, n))) : null;
}

type LookActions = {
  set(change: Look): void;
  step(by: 1 | -1): void;
  /** Se deja de escribir el tamaño: con el teclado (`back`) o pulsando en `to`. */
  leave(back: boolean, to: EventTarget | null): void;
};

/** Letra: fuente, tamaño, énfasis y alineación. Sin estado, se esconde. */
export function showLook(s: LookState | null, fonts: Record<string, { name: string; family: string }>, { set, step, leave }: LookActions): void {
  const el = $("look");
  // Rehacerlo mientras se escribe un tamaño lo borraría.
  if (s && document.activeElement?.id === "size") return;
  // Si se va el panel entero, se desvanece sin cambiar de alto.
  if (!s && $("panel").hidden) return;
  el.hidden = !s;
  if (!s) return;
  const button = (label: string, run: () => void, on?: boolean, key = "") => {
    const b = document.createElement("button");
    b.dataset.tip = t(label);
    if (key) b.dataset.key = key;
    b.setAttribute("aria-label", t(label));
    if (on !== undefined) b.setAttribute("aria-pressed", String(on));
    // Sin esto el botón le quitaría el foco al texto que se está escribiendo.
    b.onpointerdown = (e) => e.preventDefault();
    b.onclick = run;
    return b;
  };
  const families = Object.entries(fonts).map(([id, f]) => {
    const b = button(f.name, () => set({ font: id }), (s.look.font ?? "") === id);
    b.textContent = "Ag";
    b.style.fontFamily = f.family;
    return b;
  });
  const less = button("Letra más pequeña", () => step(-1)), more = button("Letra más grande", () => step(1)), value = document.createElement("input");
  less.innerHTML = line('<path d="M5 12h14"/>');
  more.innerHTML = line('<path d="M12 5v14M5 12h14"/>');
  less.disabled = s.size !== null && s.size <= SIZES[0];
  more.disabled = s.full || (s.size !== null && s.size >= SIZES[SIZES.length - 1]);
  const shown = s.size === null ? "" : String(Math.round(s.size));
  let applied = shown;
  value.id = "size";
  value.inputMode = "numeric";
  value.autocomplete = "off";
  value.maxLength = 6;
  value.value = shown;
  value.placeholder = t("Varios");
  value.dataset.tip = t("Tamaño de la letra");
  value.setAttribute("aria-label", t("Tamaño de la letra"));
  const apply = () => {
    const size = sizeFrom(value.value);
    if (size === null || value.value === applied) return;
    applied = value.value = String(size);
    set({ size });
  };
  value.onfocus = () => value.select();
  value.onblur = (e) => { apply(); leave(false, e.relatedTarget); };
  value.onkeydown = (e) => {
    if (e.key === "Escape") value.value = applied;
    if (e.key === "Escape" || e.key === "Enter" || e.key === "Tab") { e.preventDefault(); apply(); leave(true, null); }
    const by = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (by) { e.preventDefault(); value.value = String((sizeFrom(value.value) ?? SIZES[0]) + by); apply(); }
  };
  const auto = s.auto === undefined ? [] : [button("Ajustar la letra al sitio", () => set({ size: undefined }), s.auto)];
  if (auto[0]) { auto[0].textContent = "Auto"; auto[0].className = "auto"; }
  const marks = ([["bold", "Negrita", "NB", "Ctrl B"], ["italic", "Cursiva", "KI", "Ctrl I"], ["under", "Subrayado", "SU", "Ctrl U"], ["strike", "Tachado", "TS", ""]] as const).map(([k, label, letter, key]) => {
    const b = button(label, () => set({ [k]: !s.look[k] }), !!s.look[k], key);
    b.className = k;
    b.textContent = letter[lang() === "es" ? 0 : 1];
    return b;
  });
  const aligns = s.align === undefined ? [] : [separator(), ...(["left", "center", "right"] as const).map((a) => {
    const b = button(ALIGN[a][0], () => set({ align: a }), s.align === a);
    b.innerHTML = line(ALIGN[a][1]);
    return b;
  })];
  el.replaceChildren(...families, separator(), less, value, more, ...auto, separator(), ...marks, ...aligns);
}
