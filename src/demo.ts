import type { Folder, Note } from "./files";

/** Imita los comandos de Rust para desarrollar la interfaz en un navegador. No va en la app. */
const notes = new Map<string, { note: Note; contents: string; deleted: boolean }>();
let active: string | null = null;
let count = 0;
let folders: Folder[] = [];

export async function demo(cmd: string, a: any): Promise<unknown> {
  if (cmd === "create_folder") { const f = { id: `f${++count}`, name: a.name }; folders.push(f); return { ...f }; }
  if (cmd === "rename_folder") { const f = folders.find((o) => o.id === a.id)!; f.name = a.name; return { ...f }; }
  if (cmd === "delete_folder") { folders = folders.filter((o) => o.id !== a.id); for (const n of notes.values()) if (n.note.folder === a.id) n.note.folder = null; return; }
  const own = a.id && notes.get(a.id);
  if (a.id && !own) throw "La nota ya no existe.";
  switch (cmd) {
    case "load_library": {
      const list = (deleted: boolean) => [...notes.values()].filter((n) => n.deleted === deleted).map((n) => ({ ...n.note }));
      return { notes: list(false), trash: list(true), folders: [...folders], active };
    }
    case "read_note": return own.contents;
    case "create_note": {
      const note = { id: String(++count), name: a.name ?? "", custom: a.name !== null, edited: Date.now(), deleted_at: 0, pinned: false };
      notes.set(note.id, { note, contents: a.contents, deleted: false });
      active = note.id;
      return { ...note };
    }
    case "save_note":
      own.contents = a.contents;
      if (a.touched) own.note.edited = Date.now();
      if (!own.note.custom) own.note.name = a.title;
      return { ...own.note };
    case "rename_note": Object.assign(own.note, { name: a.name, custom: true }); return { ...own.note };
    case "set_note_deleted": own.deleted = a.deleted; own.note.deleted_at = a.deleted ? Date.now() : 0; return { ...own.note };
    case "set_note_pinned": own.note.pinned = a.pinned; return { ...own.note };
    case "set_note_folder": own.note.folder = a.folder; return { ...own.note };
    case "purge_note": notes.delete(a.id); return;
    case "set_active_note": active = a.id; return;
    case "check_update": return new URLSearchParams(location.search).get("nueva");
    case "download_update": return new Promise((r) => setTimeout(r, 1500));
    default: throw "Los archivos solo funcionan en la app de escritorio.";
  }
}
