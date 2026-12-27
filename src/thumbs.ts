import { readNote } from "./files";
import { linesOf, type Line } from "./find";
import { boundsOf, lookupIn, union } from "./geometry";
import { parseBoard, type Assets, type Items } from "./model";
import { Renderer } from "./render";

const W = 72, H = 52;
type Paint = (items: Items, assets: Assets) => void;
const made = new Map<string, { canvas: HTMLCanvasElement; paint?: Paint }>();
const texts = new Map<string, readonly Line[]>();
/** Textos de una nota ya leída, para buscar en ella sin volver al disco. */
export const textsOf = (id: string): readonly Line[] => texts.get(id) ?? [];
let read = () => {};
/** Avisa cuando se conocen los textos de otra nota. */
export const onRead = (f: () => void) => { read = f; };
let queue: Promise<unknown> = Promise.resolve();

/** Miniatura de una nota. La primera vez se lee del disco, de una en una para no frenar el tablero. */
export function thumbOf(id: string): HTMLCanvasElement {
  let t = made.get(id);
  if (!t) {
    const canvas = document.createElement("canvas");
    const scale = Math.max(1, devicePixelRatio);
    canvas.width = W * scale;
    canvas.height = H * scale;
    canvas.setAttribute("aria-hidden", "true");
    made.set(id, (t = { canvas }));
    queue = queue.then(async () => {
      if (made.get(id)!.paint) return;
      const b = parseBoard(await readNote(id));
      if (!made.get(id)!.paint) paintThumb(id, b.items, b.assets);
      read();
    }).catch(() => {});
  }
  return t.canvas;
}

export function paintThumb(id: string, items: Items, assets: Assets): void {
  const canvas = thumbOf(id), t = made.get(id)!;
  texts.set(id, linesOf(items));
  t.paint ??= painter(canvas);
  t.paint(items, assets);
}

function painter(canvas: HTMLCanvasElement): Paint {
  let draw = () => {};
  const renderer = new Renderer(canvas, () => draw());
  return (items, assets) => {
    const lookup = lookupIn(items);
    const b = union(items.map((i) => boundsOf(i, lookup))) ?? { x: 0, y: 0, w: 1, h: 1 };
    const { width, height } = canvas;
    const zoom = Math.min(width / W * 0.5, (width * 0.86) / Math.max(1, b.w), (height * 0.86) / Math.max(1, b.h));
    const camera = { zoom, x: b.x + b.w / 2 - width / 2 / zoom, y: b.y + b.h / 2 - height / 2 / zoom };
    draw = () => renderer.draw(items, assets, { camera, selection: new Set(), marquee: null, target: null, editing: null, small: true });
    draw();
  };
}
