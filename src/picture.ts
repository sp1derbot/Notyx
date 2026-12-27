import { frameOf } from "./geometry";
import type { Assets, Items } from "./model";
import { Renderer } from "./render";

/** Dibuja el tablero entero, sin la selección ni los puntos de guía. */
export async function pictureOf(items: Items, assets: Assets): Promise<Blob> {
  const f = frameOf(items);
  if (!f) throw new Error("El tablero está vacío: añade algo antes de exportarlo.");
  const canvas = document.createElement("canvas");
  canvas.width = f.width;
  canvas.height = f.height;
  const renderer = new Renderer(canvas, () => {});
  canvas.getContext("2d")!.imageSmoothingQuality = "high";
  await renderer.loadImages(items, assets);
  renderer.draw(items, assets, { camera: { x: f.x, y: f.y, zoom: f.scale }, selection: new Set(), marquee: null, target: null, editing: null, small: true });
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("No se pudo crear la imagen.");
  return blob;
}
