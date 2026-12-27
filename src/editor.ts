import { blend, realign, restyleRange, runs, shared, splice, styleAt, type Marks } from "./marks";
import type { Look, Style } from "./model";
import { familyOf } from "./render";

const CLIP = "application/x-notyx-text";
type State = { text: string; marks: Marks; look: Look | undefined; start: number; end: number };

/**
 * Campo de escritura que enseña cada palabra con su estilo. Lo escrito vive aquí y no en la página:
 * cada tecla cambia el texto y después se vuelve a pintar. Por eso también lleva su propio deshacer.
 */
export class Editor {
  text = "";
  marks: Marks;
  look: Look | undefined;
  start = 0;
  end = 0;
  /** Estilo elegido sin nada seleccionado: vale para lo siguiente que se escriba. */
  private pending: Style | null = null;
  private past: State[] = [];
  private future: State[] = [];
  private last = { kind: "", at: 0, caret: 0 };
  /** Dónde estaba el cursor antes de la última tecla. */
  private origin = 0;
  private painted = "";
  private composing = false;
  private backward = false;

  /** `onChange` recibe cuántas letras se acaban de teclear, o 0 si el cambio fue otro. */
  constructor(readonly el: HTMLElement, private onChange: (typed: number) => void, private onSelect: () => void) {
    el.addEventListener("beforeinput", (e) => this.input(e));
    el.addEventListener("compositionstart", () => { this.read(); this.composing = true; });
    el.addEventListener("compositionend", () => { this.composing = false; this.sync(); });
    // Lo que el navegador no deja interceptar se recoge ya escrito.
    el.addEventListener("input", () => this.sync());
    el.addEventListener("keydown", (e) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (key !== "z" && key !== "y")) return;
      e.preventDefault();
      this.travel(key === "y" || e.shiftKey ? 1 : -1);
    });
    el.addEventListener("copy", (e) => this.copy(e));
    el.addEventListener("cut", (e) => { if (this.copy(e)) this.replace(this.start, this.end, ""); });
    el.addEventListener("paste", (e) => this.paste(e));
    el.addEventListener("dragstart", (e) => e.preventDefault());
    document.addEventListener("selectionchange", () => { if (!el.hidden && !this.composing) { this.read(); this.onSelect(); } });
  }

  /** Un cambio de estilo toca a todo el objeto. */
  get whole(): boolean { this.read(); return !this.text || (this.start === 0 && this.end === this.text.length); }

  open(text: string, marks: Marks, look: Look | undefined): void {
    Object.assign(this, { text, marks, look, start: 0, end: 0, pending: null, past: [], future: [], painted: "", composing: false });
    this.last.kind = "";
    this.el.hidden = false;
    this.paint();
  }

  /** Estilo de lo seleccionado o de lo que se escribiría ahora. */
  now(): ReturnType<typeof shared> {
    return this.pending ? shared(undefined, 0, 0, { ...this.look, ...this.pending }) : shared(this.marks, this.start, this.end, this.look);
  }

  /** Cambia el estilo de lo seleccionado; con solo el cursor, el de lo que se escriba después. */
  mark(change: Style): void {
    this.read();
    if (this.start === this.end) {
      this.pending = blend(this.pending ?? styleAt(this.marks, this.start), change, this.look);
      return this.onSelect();
    }
    this.save("mark");
    this.marks = restyleRange(this.marks, this.text.length, this.start, this.end, change, this.look);
    this.changed();
  }

  /** La letra del objeto entero cambió desde el panel. */
  adopt(look: Look | undefined, marks: Marks): void {
    this.save("look");
    this.look = look;
    this.marks = marks;
    this.pending = null;
  }

  /** Sustituye un trozo. Sin `marks`, lo nuevo sigue el estilo de lo que tiene al lado. */
  replace(from: number, to: number, put: string, kind = "", typed = 0, marks?: Marks): void {
    this.save(kind);
    const length = this.text.length, own = this.pending;
    this.marks = splice(this.marks, length, from, to, put.length, own ?? undefined);
    this.text = this.text.slice(0, from) + put + this.text.slice(to);
    for (const { from: a, to: b, ...style } of marks ?? []) this.marks = restyleRange(this.marks, this.text.length, from + a, from + b, style, this.look);
    this.start = this.end = this.last.caret = from + put.length;
    if (put) this.pending = null;
    this.changed(typed);
  }

  /** Cambia el texto entero sin perder los estilos, para las casillas. */
  retext(text: string, caret: number): void {
    this.save("");
    this.marks = realign(this.marks, this.text, text);
    this.text = text;
    this.start = this.end = caret;
    this.changed();
  }

  /** Vuelve a escribir donde se estaba. */
  focus(): void {
    this.el.focus();
    this.show();
  }

  select(start: number, end: number): void {
    this.start = start;
    this.end = end;
    this.backward = false;
    this.show();
  }

  /** Vuelve a escribir la página si cambió algo de lo que se ve. */
  paint(): void {
    if (this.composing) return;
    const key = JSON.stringify([this.text, this.marks, this.look]);
    if (key === this.painted) return;
    this.painted = key;
    this.el.replaceChildren(...runs(this.marks, 0, this.text.length).map((r) => {
      const span = document.createElement("span"), look = { ...this.look, ...r.style }, s = span.style;
      span.textContent = this.text.slice(r.from, r.to);
      s.fontFamily = familyOf(look);
      s.fontWeight = look.bold ? "700" : "400";
      s.fontStyle = look.italic ? "italic" : "normal";
      s.textDecoration = [look.under && "underline", look.strike && "line-through"].filter(Boolean).join(" ") || "none";
      return span;
    }));
    // Sin esto, una última línea vacía no se vería ni admitiría el cursor.
    if (!this.text || this.text.endsWith("\n")) this.el.append(document.createElement("br"));
    this.show();
  }

  private changed(typed = 0): void {
    this.paint();
    this.onChange(typed);
  }

  private save(kind: string): void {
    const at = performance.now(), { text, marks, look, start, end } = this;
    // Lo tecleado seguido se deshace de una vez, palabra a palabra.
    const joined = kind === "type" || kind === "delete" ? kind === this.last.kind && this.origin === this.last.caret && at - this.last.at < 1000 && !/\s/.test(text[start - 1] ?? " ") : false;
    this.last = { kind, at, caret: start };
    if (!joined) this.past.push({ text, marks, look, start, end });
    this.future = [];
  }

  private travel(by: 1 | -1): void {
    const [from, to] = by < 0 ? [this.past, this.future] : [this.future, this.past];
    const state = from.pop();
    if (!state) return;
    const { text, marks, look, start, end } = this;
    to.push({ text, marks, look, start, end });
    Object.assign(this, state, { pending: null });
    this.last.kind = "";
    this.changed();
  }

  private input(e: InputEvent): void {
    if (this.composing || !e.cancelable || e.inputType === "insertCompositionText") return;
    e.preventDefault();
    this.read();
    this.origin = this.start;
    if (e.inputType.startsWith("delete")) {
      // Sin nada seleccionado, el navegador sabe hasta dónde llega la letra, la palabra o el renglón.
      if (this.start === this.end) {
        const unit = /Word/.test(e.inputType) ? "word" : /Line/.test(e.inputType) ? "lineboundary" : "character";
        getSelection()?.modify("extend", /Forward/.test(e.inputType) ? "forward" : "backward", unit);
        this.read();
      }
      if (this.start < this.end) this.replace(this.start, this.end, "", "delete");
      return;
    }
    if (!e.inputType.startsWith("insert")) return;
    const line = e.inputType === "insertParagraph" || e.inputType === "insertLineBreak";
    const put = line ? "\n" : (e.data ?? e.dataTransfer?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
    if (put) this.replace(this.start, this.end, put, "type", put.length);
  }

  private sync(): void {
    const text = this.el.textContent ?? "";
    if (text === this.text) return;
    const before = this.text, grown = text.length - before.length + this.end - this.start;
    this.origin = this.start;
    this.save("type");
    this.marks = this.pending ? splice(this.marks, before.length, this.start, this.end, Math.max(0, grown), this.pending) : realign(this.marks, before, text);
    this.text = text;
    this.read();
    this.last.caret = this.start;
    if (!this.composing) this.pending = null;
    this.changed(this.composing ? 0 : Math.max(0, grown));
  }

  private copy(e: ClipboardEvent): boolean {
    this.read();
    const { start, end } = this;
    if (start === end || !e.clipboardData) return false;
    e.preventDefault();
    e.clipboardData.setData("text/plain", this.text.slice(start, end));
    const marks = runs(this.marks, start, end).map((r) => ({ ...r.style, from: r.from - start, to: r.to - start }));
    e.clipboardData.setData(CLIP, JSON.stringify(marks));
    return true;
  }

  private paste(e: ClipboardEvent): void {
    e.preventDefault();
    this.read();
    const text = e.clipboardData?.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!text) return;
    let marks: Marks;
    try { marks = JSON.parse(e.clipboardData!.getData(CLIP)); } catch { /* Viene de otro programa. */ }
    this.replace(this.start, this.end, text, "", text.length, marks);
  }

  /** Lee la selección de la página; devuelve si cambió. */
  private read(): boolean {
    const s = getSelection();
    if (!s?.anchorNode || !s.focusNode || !this.el.contains(s.anchorNode) || !this.el.contains(s.focusNode)) return false;
    const a = this.offset(s.anchorNode, s.anchorOffset), b = this.offset(s.focusNode, s.focusOffset);
    const start = Math.min(a, b), end = Math.max(a, b);
    this.backward = b < a;
    if (start === this.start && end === this.end) return false;
    this.start = start;
    this.end = end;
    this.pending = null;
    return true;
  }

  private show(): void {
    const s = getSelection();
    // Mover la selección le quitaría el teclado a quien lo tenga, como el tamaño de letra.
    if (!s || document.activeElement !== this.el) return;
    const a = this.point(this.start), b = this.point(this.end);
    if (this.backward) s.setBaseAndExtent(...b, ...a);
    else s.setBaseAndExtent(...a, ...b);
  }

  private offset(node: Node, at: number): number {
    const r = document.createRange();
    r.setStart(this.el, 0);
    r.setEnd(node, at);
    return r.toString().length;
  }

  private point(at: number): [Node, number] {
    const nodes = [...this.el.childNodes].flatMap((n) => (n.firstChild ? [n.firstChild as Text] : []));
    for (const [n, node] of nodes.entries()) {
      // Tras un salto de línea, el cursor va al principio del tramo siguiente.
      if (at < node.length || (at === node.length && (n === nodes.length - 1 || !node.data.endsWith("\n")))) return [node, at];
      at -= node.length;
    }
    return [this.el, 0];
  }
}
