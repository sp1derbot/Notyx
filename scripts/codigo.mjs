// Copia el código a descargas/, el repositorio público. No envía nada: eso lo hace git push.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const PUBLIC = "descargas";
// El público tiene su propio README, en inglés, y no necesita la configuración de este PC.
const skip = (f) => f === "README.md" || f === "notas.md" || /^\.\w+\//.test(f);
/** Carpetas que solo vienen de aquí: lo que ya no esté en el proyecto se quita también allí. */
const ours = /^(src|src-tauri|tests|scripts|logo)\//;
const list = (cwd) => execFileSync("git", ["ls-files", "-z"], { cwd, encoding: "utf8" }).split("\0").filter(Boolean);

export function copyCode() {
  const files = list(".").filter((f) => !skip(f));
  for (const f of list(PUBLIC)) if (ours.test(f) && !files.includes(f)) rmSync(join(PUBLIC, f), { force: true });
  for (const f of files) {
    mkdirSync(dirname(join(PUBLIC, f)), { recursive: true });
    copyFileSync(f, join(PUBLIC, f));
  }
  return files.length;
}
