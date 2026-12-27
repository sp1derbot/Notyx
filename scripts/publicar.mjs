// Compila la versión de package.json, la firma y la deja lista en descargas/, junto con el código. No envía nada: eso lo hace git push.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { copyCode } from "./codigo.mjs";

const REPO = "https://github.com/sp1derbot/Notyx";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const key = join(homedir(), ".tauri", "notyx.key");
const stop = (why) => { console.error(why); process.exit(1); };

if (conf.version !== version) stop(`package.json dice ${version} y tauri.conf.json, ${conf.version}.`);
if (!existsSync(key)) stop(`Falta la clave de firma: ${key}`);
if (!existsSync("descargas/.git")) stop(`Falta la carpeta descargas: git clone ${REPO} descargas`);
const notes = readFileSync("notas.md", "utf8").trim();
if (!notes.includes(version)) stop(`notas.md no habla de la versión ${version}. Escribe ahí las novedades, en inglés.`);
const name = `Notyx_${version}_x64-setup.exe`;
if (existsSync(join("descargas", name))) stop(`La versión ${version} ya está publicada. Sube el número.`);

execFileSync(process.execPath, ["node_modules/@tauri-apps/cli/tauri.js", "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    TAURI_SIGNING_PRIVATE_KEY: readFileSync(key, "utf8").trim(),
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "",
    // El programa es público: que no lleve dentro las rutas ni el nombre de usuario de este PC.
    CARGO_ENCODED_RUSTFLAGS: `--remap-path-prefix=${homedir()}=~`,
  },
});

const built = join("src-tauri/target/release/bundle/nsis", name);
const signature = readFileSync(`${built}.sig`, "utf8").trim();
copyFileSync(built, join("descargas", name));
const url = `${REPO}/raw/main/${name}`;
writeFileSync("descargas/latest.json", JSON.stringify({
  version, notes, pub_date: new Date().toISOString(), platforms: { "windows-x86_64": { signature, url } },
}, null, 2) + "\n");
copyCode();
console.log(`Notyx ${version} listo en descargas/`);
