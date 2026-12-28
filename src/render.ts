import { blockOf, boundsOf, curveOf, endBox, intersects, labelBox, lookupIn, resolveConnector, sidesOf, union, type Lookup } from "./geometry";
import { TEXT_LINE, type Assets, type Box, type Camera, type Connector, type Item, type Items, type Joined, type Label, type Look, type Point, type Stroke } from "./model";
import type { Guide } from "./align";
import { runs, type Marks } from "./marks";
import { hasTasks, isDone, isTask, OPEN, plain, progress } from "./tasks";
import { fit, wrap, type Line, type Measure } from "./text";
import { ACCENT, BOARD, dotStep, INK, inkOn, paper, SHAPE_FILL, surfaceTone, type Tone } from "./theme";

export const FONT = '"Atkinson Hyperlegible Next Variable", "Segoe UI", sans-serif';
/** Letras que se pueden elegir. Van en la app o vienen con Windows, así que no hace falta internet. */
export const FONTS: Record<string, { name: string; family: string }> = {
  "": { name: "Normal", family: FONT },
  moderna: { name: "Moderna", family: '"Plus Jakarta Sans Variable", "Segoe UI", sans-serif' },
  clasica: { name: "Clásica", family: "Georgia, serif" },
  mano: { name: "A mano", family: '"Segoe Print", cursive' },
  maquina: { name: "Máquina", family: "Consolas, monospace" },
};
export const familyOf = (look?: Look): string => (FONTS[look?.font ?? ""] ?? FONTS[""]).family;
const fontOf = (size: number, look?: Look) => `${look?.italic ? "italic " : ""}${look?.bold ? 700 : 400} ${size}px ${familyOf(look)}`;
const HANDLE = 5;

export type Overlay = {
  /** Conector bajo el cursor: enseña los puntos para soltarlo. */
  hover?: string | null;
  camera: Camera;
  selection: ReadonlySet<string>;
  marquee: Box | null;
  target: Joined | null;
  /** Líneas que muestran con qué se alinea lo que se mueve. */
  guides?: readonly Guide[];
  editing: string | null;
  /** Miniatura o imagen exportada: sin puntos y con las líneas finas reforzadas. */
  small?: boolean;
};

const measurer = document.createElement("canvas").getContext("2d")!;
const measureAt = (size: number, look?: Look, marks?: Marks): Measure => {
  const base = fontOf(size, look);
  const width = (t: string, font: string) => {
    if (measurer.font !== font) measurer.font = font;
    return measurer.measureText(t).width;
  };
  if (!marks) return (t) => width(t, base);
  return (t, from) => runs(marks, from, from + t.length).reduce((sum, r) => sum + width(t.slice(r.from - from, r.to - from), fontOf(size, { ...look, ...r.style })), 0);
};

/** Objeto ya dibujado que cambia el fondo de lo que tenga encima. */
type Surface = { id: string; box: Box; path: Path2D; tone: Tone };

type Boxed = Extract<Item, { type: "note" | "shape" }>;
type Written = Extract<Item, { type: "note" | "shape" | "text" }>;

/** Zona de texto y letra más grande de una nota o forma. */
export function textArea(i: Boxed): Box & { max: number } {
  const k = i.type === "shape" && i.shape === "ellipse" ? 0.15 : 0;
  const pad = Math.min(i.w, i.h) * 0.08;
  const dx = i.w * k + pad, dy = i.h * k + pad;
  const max = Math.min(i.w, i.h) * 0.14;
  return { x: i.x + dx, y: i.y + dy, w: i.w - 2 * dx, h: i.h - 2 * dy, max };
}

export function fitText(i: Boxed, text = i.text): { size: number; lines: Line[] } {
  const a = textArea(i);
  const size = i.look?.size, at = (s: number) => measureAt(s, i.look, i.marks);
  return size ? fit(text, a.w, a.h, size, TEXT_LINE, at, Math.min(size, a.max / 4)) : fit(text, a.w, a.h, a.max, TEXT_LINE, at);
}

export const textHeight = (text: string, w: number, size: number, look?: Look, marks?: Marks): number =>
  wrap(text, w, measureAt(size, look, marks)).length * size * TEXT_LINE;

export const LABEL_SIZE = 18;
/** Texto de una unión y lo que ocupa. Se ajusta al hueco, pero sin partir palabras si no es imprescindible. */
export function labelFor(text: string, room: number, look?: Look, marks?: Marks): Label {
  const size = look?.size ?? LABEL_SIZE, measure = measureAt(size, look, marks);
  const longest = Math.max(0, ...[...text.matchAll(/\S+/g)].map((m) => measure(m[0], m.index)));
  const lines = wrap(text, Math.min(200 * Math.max(1, size / LABEL_SIZE), Math.max(room, longest + 0.5)), measure);
  return { text, w: Math.max(16, ...lines.map((l) => measure(l.text, l.from))), h: lines.length * size * TEXT_LINE };
}

/** Caché por objeto: válida porque los objetos son inmutables. */
function cached<V>(make: (i: Item) => V): (i: Item) => V {
  const map = new WeakMap<Item, V>();
  return (i) => {
    let v = map.get(i);
    if (v === undefined) map.set(i, (v = make(i)));
    return v;
  };
}

const boxedLayout = cached((i) => fitText(i as Boxed));
const textLayout = cached((i) => (i.type === "text" ? wrap(i.text, i.w, measureAt(i.size, i.look, i.marks)) : []));
const labelLines = cached((i) => (i.type === "connector" && i.label ? wrap(i.label.text, i.label.w + 0.5, measureAt(i.look?.size ?? LABEL_SIZE, i.look, i.marks)) : []));
const strokePath = cached((i) => {
  const s = (i as Stroke).points;
  const p = new Path2D();
  p.moveTo(s[0], s[1]);
  if (s.length <= 4) p.lineTo(s[s.length - 2], s[s.length - 1] + (s.length === 2 ? 0.01 : 0));
  for (let k = 2; k + 3 < s.length; k += 2) {
    p.quadraticCurveTo(s[k], s[k + 1], (s[k] + s[k + 2]) / 2, (s[k + 1] + s[k + 3]) / 2);
  }
  if (s.length > 4) p.lineTo(s[s.length - 2], s[s.length - 1]);
  return p;
});

/** Si el trazo puede pasar por la caja. Mira los puntos de tres en tres, que encierran cada curva. */
export function crosses(s: Stroke, b: Box): boolean {
  const p = s.points, r = s.width / 2 + 1, last = p.length - 2;
  for (let k = 0; k <= last; k += 2) {
    const m = Math.min(k + 2, last), n = Math.min(k + 4, last);
    if (Math.max(p[k], p[m], p[n]) >= b.x - r && Math.min(p[k], p[m], p[n]) <= b.x + b.w + r
      && Math.max(p[k + 1], p[m + 1], p[n + 1]) >= b.y - r
      && Math.min(p[k + 1], p[m + 1], p[n + 1]) <= b.y + b.h + r) return true;
  }
  return false;
}

type Row = Line & { line: number; box: boolean; done: boolean };
/** Zona y letra con las que se escribe un objeto. */
const pageOf = (i: Written): { area: Box; size: number } => (i.type === "text" ? { area: i, size: i.size } : { area: textArea(i), size: boxedLayout(i).size });
/** Líneas de un objeto con tareas. Se parten igual que sin ellas, sabiendo de qué renglón viene cada una. */
const taskRows = cached((i): Row[] => {
  const n = i as Written, { area: { w }, size } = pageOf(n), measure = measureAt(size, n.look, n.marks);
  let next = 0;
  return n.text.split("\n").flatMap((para, line) => {
    const start = next;
    next += para.length + 1;
    return wrap(para, w, (t, from) => measure(t, start + from)).map(({ text, from }, k) => ({ text, from: start + from, line, box: !k && isTask(para), done: isDone(para) }));
  });
});
const rowsTop = (i: Written, rows: number, size: number): number => {
  if (i.type === "text") return i.y;
  const a = textArea(i);
  return a.y + Math.max(0, (a.h - rows * size * TEXT_LINE) / 2);
};

/** Renglón cuya casilla está bajo el punto, o -1. */
export function taskAt(i: Item, p: Point): number {
  if (!("text" in i) || !hasTasks(i.text)) return -1;
  const { size, area: a } = pageOf(i), rows = taskRows(i);
  if (p.x < (i.type === "note" ? i.x : a.x) || p.x > a.x + measureAt(size, i.look)(OPEN, 0)) return -1;
  const row = rows[Math.floor((p.y - rowsTop(i, rows.length, size)) / (size * TEXT_LINE))];
  return row?.box && p.y <= a.y + a.h ? row.line : -1;
}

/** Se espera antes del primer dibujo: el texto se mide una vez y queda en caché. */
export const loadFonts = () => Promise.all([{}, { italic: true }, { font: "moderna" }].map((l) => document.fonts.load(fontOf(20, l))));

export const handlesOf = (b: Box): Point[] => [
  { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h },
];

/** Las uniones se ven algo más gruesas que un trazo del mismo grosor, también las ya guardadas. */
const linkWidth = (c: Connector) => c.width + 1.5;

/** Puntos del objeto o grupo elegido: un clic crea una nota unida y arrastrar lo une con otro. */
export function linkDots(picked: Items, zoom: number, lookup: Lookup): Point[] {
  const own = blockOf(picked), b = own && endBox(own, lookup);
  return b && Math.min(b.w, b.h) * zoom >= 24 ? sidesOf(b, 22 / zoom) : [];
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private images = new Map<string, HTMLImageElement>();
  private dpr = 1;
  private surfaces: Surface[] = [];
  private thin = 0;

  constructor(private canvas: HTMLCanvasElement, private redraw: () => void) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
  }

  resize(): void {
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.canvas.clientWidth * this.dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * this.dpr);
  }

  forgetImages(): void { this.images.clear(); }

  private image(id: string, assets: Assets): HTMLImageElement | null {
    let img = this.images.get(id);
    if (!img) {
      img = new Image();
      img.onload = this.redraw;
      img.src = assets[id];
      this.images.set(id, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  /** Espera a las imágenes, para un dibujo que no se va a repetir. */
  async loadImages(items: Items, assets: Assets): Promise<void> {
    await Promise.all(items.map((i) => {
      if (i.type !== "image") return;
      this.image(i.asset, assets);
      return this.images.get(i.asset)!.decode().catch(() => {});
    }));
  }

  draw(items: Items, assets: Assets, o: Overlay): void {
    const { ctx, dpr } = this;
    const { x, y, zoom } = o.camera;
    const w = this.canvas.width / dpr, h = this.canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BOARD;
    ctx.fillRect(0, 0, w, h);
    if (!o.small) this.dots(o.camera, w, h);
    this.thin = o.small ? 1.25 / zoom : 0;

    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -x * zoom * dpr, -y * zoom * dpr);
    ctx.lineCap = ctx.lineJoin = "round";
    const view: Box = { x: x - 20 / zoom, y: y - 20 / zoom, w: w / zoom + 40 / zoom, h: h / zoom + 40 / zoom };
    const lookup = lookupIn(items);
    this.surfaces = [];
    for (const i of items) {
      const box = boundsOf(i, lookup);
      if (!intersects(box, view)) continue;
      this.item(i, box, assets, lookup, o);
      this.addSurface(i);
    }
    this.overlay(items, lookup, o);
  }

  /** Puntos de guía; cambian de paso con el zoom para no amontonarse. */
  private dots(c: Camera, w: number, h: number): void {
    const { ctx } = this;
    const step = dotStep(c.zoom), size = Math.max(2, Math.round(1.5 * this.dpr)) / this.dpr;
    const snap = (v: number) => Math.round(v * this.dpr) / this.dpr - size / 2;
    ctx.fillStyle = "#47413d";
    ctx.beginPath();
    for (let n = Math.floor(c.x / step); (n * step - c.x) * c.zoom < w; n++) {
      const x = snap((n * step - c.x) * c.zoom);
      for (let m = Math.floor(c.y / step); (m * step - c.y) * c.zoom < h; m++) ctx.rect(x, snap((m * step - c.y) * c.zoom), size, size);
    }
    ctx.fill();
  }

  private addSurface(i: Item): void {
    const tone = surfaceTone(i);
    if (!tone || !("w" in i)) return;
    const path = new Path2D();
    if (i.type === "shape" && i.shape === "ellipse") {
      path.ellipse(i.x + i.w / 2, i.y + i.h / 2, i.w / 2, i.h / 2, 0, 0, Math.PI * 2);
    } else path.rect(i.x, i.y, i.w, i.h);
    this.surfaces.push({ id: i.id, box: i, path, tone });
  }

  /**
   * Pinta por zonas según lo que haya debajo: así un trazo se ve claro sobre la mesa
   * y oscuro en el tramo que pasa por encima de una nota. Cada punto se pinta una sola vez.
   */
  private over(area: Box, paint: (tone: Tone) => void, skip: readonly string[] = [], touches = (b: Box) => intersects(b, area)): void {
    const { ctx } = this;
    // Recortar es lo más caro del dibujo: solo cuentan los papeles que se tocan y lo oscuro que los tapa.
    const under: Surface[] = [];
    for (const s of this.surfaces) {
      if (!intersects(s.box, area) || skip.includes(s.id)) continue;
      const matters = s.tone === "light" || under.some((l) => l.tone === "light" && intersects(l.box, s.box));
      if (matters && touches(s.box)) under.push(s);
    }
    const outside = (s: Surface) => {
      const p = new Path2D();
      p.rect(area.x - area.w - 1e3, area.y - area.h - 1e3, area.w * 3 + 2e3, area.h * 3 + 2e3);
      p.addPath(s.path);
      ctx.clip(p, "evenodd");
    };
    for (let k = -1; k < under.length; k++) {
      ctx.save();
      if (k >= 0) ctx.clip(under[k].path);
      for (const s of under.slice(k + 1)) if (k < 0 || intersects(s.box, under[k].box)) outside(s);
      paint(k < 0 ? "dark" : under[k].tone);
      ctx.restore();
    }
  }

  /** Marco de selección con contorno oscuro, para que se vea también sobre notas claras. */
  private frame(b: Box, px: number): void {
    const { ctx } = this;
    const width = ctx.lineWidth;
    ctx.save();
    ctx.strokeStyle = "rgba(28,25,23,.7)";
    ctx.lineWidth = width + 2 * px;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();
    ctx.strokeRect(b.x, b.y, b.w, b.h);
  }

  private item(i: Item, box: Box, assets: Assets, lookup: Lookup, o: Overlay): void {
    const { ctx } = this;
    switch (i.type) {
      case "note": {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.35)";
        ctx.shadowBlur = 10 * o.camera.zoom * this.dpr;
        ctx.shadowOffsetY = 3 * o.camera.zoom * this.dpr;
        ctx.fillStyle = paper(i.color);
        ctx.fillRect(i.x, i.y, i.w, i.h);
        ctx.restore();
        if (o.editing !== i.id) this.boxedText(i);
        this.progress(i);
        break;
      }
      case "shape":
        ctx.beginPath();
        if (i.shape === "rect") ctx.rect(i.x, i.y, i.w, i.h);
        else ctx.ellipse(i.x + i.w / 2, i.y + i.h / 2, i.w / 2, i.h / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = SHAPE_FILL;
        ctx.fill();
        ctx.strokeStyle = inkOn(i.color, "dark");
        ctx.lineWidth = Math.max(i.width, this.thin);
        ctx.stroke();
        if (o.editing !== i.id) this.boxedText(i);
        this.progress(i);
        break;
      case "text": {
        if (o.editing === i.id) break;
        ctx.textBaseline = "middle";
        this.over(box, (tone) => {
          ctx.fillStyle = inkOn(i.color, tone);
          if (hasTasks(i.text)) return taskRows(i).forEach((r, n) => this.taskRow(r, i, i.y + (n + 0.5) * i.size * TEXT_LINE, i.size, i, null));
          textLayout(i).forEach((l, n) => this.line(l, i, i.y + (n + 0.5) * i.size * TEXT_LINE, i.size, i, "left"));
        });
        break;
      }
      case "stroke":
        ctx.lineWidth = Math.max(i.width, this.thin);
        this.over(box, (tone) => {
          if (i.kind === "marker") {
            // Sobre papel el resaltador oscurece como el real; sobre la mesa tiene que aclarar.
            ctx.globalAlpha = tone === "light" ? 0.55 : 0.4;
            if (tone === "light") ctx.globalCompositeOperation = "multiply";
          }
          ctx.strokeStyle = i.kind === "marker" ? i.color : inkOn(i.color, tone);
          ctx.stroke(strokePath(i));
        }, [], (b) => crosses(i, b));
        break;
      case "connector": {
        const pad = linkWidth(i) / 2 + 4;
        const area = { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad };
        // Los objetos que une solo los toca con el extremo: ahí conserva el color de la línea.
        const ends = [i.from, i.to].flatMap((e) => {
          if (!("item" in e)) return [];
          const group = e.whole && lookup(e.item)?.group;
          return (group && lookup.group?.(group)?.ids) || [e.item];
        });
        this.over(area, (tone) => this.connector(i, lookup, inkOn(i.color, tone)), ends);
        this.label(i, lookup, o.editing === i.id);
        break;
      }
      case "image": {
        const img = this.image(i.asset, assets);
        if (img) ctx.drawImage(img, i.x, i.y, i.w, i.h);
        else { ctx.fillStyle = "#37322f"; ctx.fillRect(i.x, i.y, i.w, i.h); }
      }
    }
  }

  /** Un renglón dentro de una caja, con su alineación, subrayado y tachado. */
  private line({ text, from }: Line, b: { x: number; w: number }, y: number, size: number, { look, marks }: { look?: Look; marks?: Marks }, usual: "left" | "center", done = false): void {
    const { ctx } = this;
    const align = look?.align ?? usual, k = align === "left" ? 0 : align === "right" ? 1 : 0.5;
    if (!text) return;
    let x = b.x + (b.w - measureAt(size, look, marks)(text, from)) * k;
    ctx.textAlign = "left";
    for (const r of runs(marks, from, from + text.length)) {
      const own = { ...look, ...r.style }, part = text.slice(r.from - from, r.to - from), h = size * (own.bold ? 0.09 : 0.06);
      ctx.font = fontOf(size, own);
      const w = ctx.measureText(part).width;
      ctx.fillText(part, x, y);
      if (own.under) ctx.fillRect(x, y + size * 0.42, w, h);
      // Una tarea hecha ya va tachada: no hace falta otra raya.
      if (own.strike || done) ctx.fillRect(x, y - h / 2 + size * 0.04, w, h);
      x += w;
    }
  }

  /** Cuántas tareas van hechas, en el margen de abajo. En una elipse no hay sitio. */
  private progress(i: Boxed): void {
    const { done, total } = progress(i.text);
    if (total < 2 || (i.type === "shape" && i.shape === "ellipse")) return;
    const { ctx } = this, a = textArea(i), pad = i.y + i.h - a.y - a.h, y = i.y + i.h - pad * 0.52, thick = pad * 0.2;
    const tone: Tone = i.type === "note" ? "light" : "dark", ink = inkOn(INK, tone);
    ctx.save();
    ctx.font = fontOf(pad * 0.68);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    const label = `${done}/${total}`, w = a.w - ctx.measureText(label).width - pad * 0.5;
    ctx.fillText(label, a.x + a.w, y);
    ctx.lineWidth = thick;
    const line = (to: number) => { ctx.beginPath(); ctx.moveTo(a.x + thick / 2, y); ctx.lineTo(a.x + Math.max(thick / 2, to - thick / 2), y); ctx.stroke(); };
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = ink;
    line(w);
    ctx.globalAlpha = 1;
    if (done === total) ctx.strokeStyle = inkOn("#1e8a4c", tone);
    if (done) line((w * done) / total);
    ctx.restore();
  }

  private boxedText(i: Boxed): void {
    if (!i.text) return;
    const { ctx } = this;
    const { size, lines } = boxedLayout(i);
    const a = textArea(i);
    ctx.save();
    ctx.beginPath();
    ctx.rect(a.x, a.y, a.w, a.h);
    ctx.clip();
    ctx.fillStyle = i.type === "note" ? INK : inkOn(INK, "dark");
    ctx.textBaseline = "middle";
    const lh = size * TEXT_LINE;
    const top = rowsTop(i, lines.length, size);
    if (hasTasks(i.text)) {
      taskRows(i).forEach((r, n) => this.taskRow(r, a, top + (n + 0.5) * lh, size, i, i.type === "note" ? paper(i.color) : SHAPE_FILL));
      return ctx.restore();
    }
    lines.forEach((l, n) => this.line(l, a, top + (n + 0.5) * lh, size, i, "center"));
    ctx.restore();
  }

  /** `back` es el color del fondo, para la marca sobre la casilla llena. Sin él, la marca va sobre la casilla vacía. */
  private taskRow(r: Row, { x, w }: Box, y: number, size: number, i: Written, back: string | null): void {
    const { ctx } = this;
    const gap = r.box ? measureAt(size, i.look)(OPEN, 0) : 0;
    const text = r.box ? plain(r.text) : r.text, from = r.from + r.text.length - text.length;
    if (r.box) {
      const s = size * 0.7, left = x + size * 0.04, top = y - s / 2 - size * 0.04;
      ctx.beginPath();
      ctx.roundRect(left, top, s, s, s * 0.22);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = size * 0.075;
      ctx.stroke();
      if (r.done) {
        if (back) ctx.fill();
        ctx.beginPath();
        ctx.moveTo(left + s * 0.24, top + s * 0.52);
        ctx.lineTo(left + s * 0.43, top + s * 0.71);
        ctx.lineTo(left + s * 0.77, top + s * 0.31);
        if (back) ctx.strokeStyle = back;
        ctx.lineWidth = size * 0.09;
        ctx.stroke();
      }
    }
    ctx.save();
    if (r.done) ctx.globalAlpha = 0.6;
    this.line({ text, from }, { x: x + gap, w: w - gap }, y, size, { look: { ...i.look, align: "left" }, marks: i.marks }, "left", r.done);
    ctx.restore();
  }

  private connector(c: Connector, lookup: Lookup, color: string): void {
    const { ctx } = this;
    const [a, c1, c2, b] = curveOf(c, lookup);
    const width = Math.max(linkWidth(c), this.thin);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    // Alineados, la curva es una recta: dibujada como tal queda más limpia en los extremos.
    if (a.x === b.x || a.y === b.y) ctx.lineTo(b.x, b.y);
    else ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
    ctx.lineCap = "butt";
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.lineCap = "round";
  }

  /** El texto va sobre un trozo de mesa que interrumpe la línea, así se lee también encima de una nota. */
  private label(c: Connector, lookup: Lookup, editing: boolean): void {
    const b = labelBox(c, curveOf(c, lookup));
    if (!b || !(editing || c.label!.text)) return;
    const { ctx } = this;
    ctx.fillStyle = BOARD;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 6);
    ctx.fill();
    if (editing) return;
    ctx.fillStyle = inkOn(c.color, "dark");
    const size = c.look?.size ?? LABEL_SIZE;
    ctx.textBaseline = "middle";
    labelLines(c).forEach((l, n) => this.line(l, { x: b.x + 8, w: b.w - 16 }, b.y + 2 + (n + 0.5) * size * TEXT_LINE, size, c, "center"));
  }

  private handles(list: Point[], px: number): void {
    const { ctx } = this;
    ctx.fillStyle = BOARD;
    for (const p of list) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, HANDLE * px, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Halo que indica que un conector está elegido, sin tapar sus extremos. */
  private glow(c: Connector, lookup: Lookup, px: number): void {
    const { ctx } = this;
    const [a, c1, c2, b] = curveOf(c, lookup);
    const label = labelBox(c, [a, c1, c2, b]);
    ctx.save();
    if (label) {
      const m = boundsOf(c, lookup), pad = 50 * px + 50, around = new Path2D();
      around.rect(m.x - pad, m.y - pad, m.w + 2 * pad, m.h + 2 * pad);
      around.roundRect(label.x, label.y, label.w, label.h, 6);
      ctx.clip(around, "evenodd");
    }
    ctx.globalAlpha = 0.35;
    ctx.lineCap = "butt";
    ctx.lineWidth = linkWidth(c) + 6 * px;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  private overlay(items: Items, lookup: Lookup, o: Overlay): void {
    const { ctx } = this;
    const px = 1 / o.camera.zoom;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5 * px;
    if (o.target) {
      const b = endBox(o.target, lookup);
      ctx.lineWidth = 3 * px;
      this.frame({ x: b.x - 4 * px, y: b.y - 4 * px, w: b.w + 8 * px, h: b.h + 8 * px }, px);
      ctx.lineWidth = 1.5 * px;
    }
    const picked = items.filter((i) => o.selection.has(i.id));
    if (picked.length && !o.editing) {
      // Un grupo entero lleva un solo marco.
      const boxes: Box[] = [], groups = new Map<string, Box[]>();
      for (const i of picked) {
        const b = boundsOf(i, lookup);
        if (i.group) groups.set(i.group, [...(groups.get(i.group) ?? []), b]);
        else boxes.push(b);
      }
      for (const g of groups.values()) boxes.push(union(g)!);
      const only = picked[0];
      let handles: Point[];
      if (picked.length === 1 && only.type === "connector") {
        this.glow(only, lookup, px);
        // Los extremos unidos solo se enseñan al pasar el cursor; los sueltos, siempre.
        const free = [only.from, only.to].map((e) => !("item" in e));
        handles = only.id === o.hover ? [] : resolveConnector(only, lookup).filter((_, n) => free[n]);
      }
      else {
        for (const b of boxes) this.frame(b, px);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const b of boxes) {
          x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
          x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        }
        const all = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        if (boxes.length > 1) this.frame(all, px);
        handles = handlesOf(all);
      }
      this.handles(handles, px);
      ctx.fillStyle = ACCENT;
      ctx.strokeStyle = BOARD;
      for (const p of linkDots(picked, o.camera.zoom, lookup)) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8 * px, 0, Math.PI * 2);
        ctx.fill();
        ctx.moveTo(p.x - 3.5 * px, p.y);
        ctx.lineTo(p.x + 3.5 * px, p.y);
        ctx.moveTo(p.x, p.y - 3.5 * px);
        ctx.lineTo(p.x, p.y + 3.5 * px);
        ctx.stroke();
      }
      ctx.strokeStyle = ACCENT;
    }
    const over = o.hover && !o.editing && lookup(o.hover);
    if (over && over.type === "connector") this.handles(resolveConnector(over, lookup), px);
    for (const g of o.guides ?? []) {
      const over = 12 * px, line = new Path2D();
      if (g.axis === "x") { line.moveTo(g.at, g.from - over); line.lineTo(g.at, g.to + over); }
      else { line.moveTo(g.from - over, g.at); line.lineTo(g.to + over, g.at); }
      ctx.strokeStyle = "rgba(28,25,23,.7)";
      ctx.lineWidth = 3.5 * px;
      ctx.stroke(line);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.5 * px;
      ctx.stroke(line);
    }
    if (o.marquee) {
      ctx.fillStyle = ACCENT;
      ctx.globalAlpha = 0.12;
      ctx.fillRect(o.marquee.x, o.marquee.y, o.marquee.w, o.marquee.h);
      ctx.globalAlpha = 1;
      ctx.strokeRect(o.marquee.x, o.marquee.y, o.marquee.w, o.marquee.h);
    }
  }
}
