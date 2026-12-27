import { invoke, isTauri } from "@tauri-apps/api/core";
import { t } from "./lang";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type Note = { id: string; name: string; custom: boolean; edited: number; deleted_at: number; pinned: boolean; folder?: string | null };
export type Folder = { id: string; name: string };
type Loaded = { notes: Note[]; trash: Note[]; folders: Folder[]; active: string | null };

/** En un navegador normal (desarrollo) las notas viven en memoria y no hay diálogos de archivo. */
const demo = import.meta.env.DEV && !isTauri() ? (await import("./demo")).demo : null;
const call = <T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> =>
  demo ? (demo(cmd, args) as Promise<T>) : invoke<T>(cmd, args);

let queue: Promise<unknown> = Promise.resolve();
/** Los cambios se escriben de uno en uno, en orden: nunca gana una versión antigua ni reaparece una nota eliminada. */
function write<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const run = queue.then(() => call<T>(cmd, args));
  queue = run.catch(() => {});
  return run;
}
/** Espera a que no quede nada por escribir. */
export const settled = () => queue;

export const loadLibrary = () => call<Loaded>("load_library");
export const readNote = (id: string) => call<string>("read_note", { id });
export const createNote = (contents: string, name: string | null) => write<Note>("create_note", { contents, name });
export const renameNote = (id: string, name: string) => write<Note>("rename_note", { id, name });
export const setDeleted = (id: string, deleted: boolean) => write<Note>("set_note_deleted", { id, deleted });
export const setPinned = (id: string, pinned: boolean) => write<Note>("set_note_pinned", { id, pinned });
export const setFolder = (id: string, folder: string | null) => write<Note>("set_note_folder", { id, folder });
export const createFolder = (name: string) => write<Folder>("create_folder", { name });
export const renameFolder = (id: string, name: string) => write<Folder>("rename_folder", { id, name });
export const deleteFolder = (id: string) => write<void>("delete_folder", { id });
export const purgeNote = (id: string) => write<void>("purge_note", { id });
export const setActive = (id: string) => write<void>("set_active_note", { id });
export const importFile = () => call<{ name: string; contents: string } | null>("import_file", { kind: t("Nota de Notyx") });
export const exportFile = (name: string, contents: string) => call<boolean>("export_file", { name, contents, kind: t("Nota de Notyx") });
/** Los bytes van sin convertir a texto; el nombre viaja en una cabecera, que solo admite ASCII. */
export const exportImage = async (name: string, image: Blob): Promise<boolean> =>
  demo ? (demo("export_image", {}) as Promise<boolean>)
    : invoke<boolean>("export_image", await image.arrayBuffer(), { headers: { name: encodeURIComponent(name), kind: encodeURIComponent(t("Imagen PNG")) } });

export const saveNote = (id: string, contents: string, title: string, touched: boolean) => write<Note>("save_note", { id, contents, title, touched });

export const checkUpdate = () => call<string | null>("check_update");
export const downloadUpdate = () => call<void>("download_update");
/** Si sale bien no vuelve: Notyx se cierra y el instalador lo abre de nuevo. */
export const installUpdate = () => call<void>("install_update");

export const setTitle = (title: string) => {
  if (title === document.title) return;
  document.title = title;
  if (isTauri()) void getCurrentWindow().setTitle(title);
};

export function onClose(before: () => Promise<boolean>): void {
  if (!isTauri()) return;
  void getCurrentWindow().onCloseRequested(async (e) => {
    if (!(await before())) e.preventDefault();
  });
}
