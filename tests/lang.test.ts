import { afterEach, describe, expect, it } from "vitest";
import page from "../index.html?raw";
import dictionary from "../src/lang.ts?raw";
import { setLang, t, translated } from "../src/lang";
import { when } from "../src/notes";
import { STEPS } from "../src/tour";

afterEach(() => setLang("en"));

const raw = (files: Record<string, unknown>) => Object.entries(files).filter(([f]) => !f.endsWith("/lang.ts")).map(([, text]) => String(text).split("#[cfg(test)]")[0]).join("\n");
const code = raw(import.meta.glob("../src/*.ts", { query: "?raw", import: "default", eager: true }));
const rust = raw(import.meta.glob("../src-tauri/src/*.rs", { query: "?raw", import: "default", eager: true }));
const all = (text: string, r: RegExp) => [...text.matchAll(r)].map((m) => m[1]);

describe("idioma", () => {
  it("empieza en inglés, cambia a español y pone los datos en su sitio", () => {
    expect(t("Quedan {n} días", { n: 3 })).toBe("3 days left");
    setLang("es");
    expect(t("Quedan {n} días", { n: 3 })).toBe("Quedan 3 días");
  });
  it("lo que escribe el usuario no se interpreta como un hueco", () =>
    expect(t("«{nota}» está en la papelera", { nota: "{nota} $& {n}" })).toBe("“{nota} $& {n}” is in the trash"));
  it("la fecha sigue el idioma", () => {
    const now = new Date(2026, 11, 27, 12), old = new Date(2026, 5, 3).getTime();
    expect(when(old, now)).toBe("Jun 3");
    setLang("es");
    expect(when(old, now)).toBe("3 jun");
  });
  it("no falta ninguna traducción", () => {
    const used = [
      ...all(code, /\bt\((?:[^"()`]*\? )?"([^"]+)"/g), ...all(code, /\bt\([^"()]*"[^"]+" : "([^"]+)"/g),
      ...all(code, /\b(?:label|short|name): "([^"]+)"/g).filter((s) => !["danger", "tasks", "letters"].includes(s)),
      ...all(code, /\["#[0-9a-f]{6}", "([^"]+)"\]/g), ...all(code, /\[\d+, "([^"]+)"\]/g), ...all(code, /\[TURQUOISE, "([^"]+)"\]/g),
      ...all(code, /(?:button|icon)\((?:"\w+", )?"([A-ZÁ][^"]+)"/g), ...all(code, /: \["([A-Z][^"]+)", '/g), ...all(code, /new Error\("([^"]+)"\)/g),
      ...all(rust, /"([A-ZÁÉ][^"]*\.)"/g),
      ...STEPS.flatMap((s) => [s.title, s.text, ...(s.empty ? [s.empty] : [])]),
    ];
    const html = page.slice(page.indexOf("<body"));
    const fixed = [...all(html, />([^<>]*[A-Za-zÁ-ú]{2}[^<>]*)</g).map((s) => s.trim()), ...all(html, /(?:data-tip|aria-label|placeholder)="([^"]+)"/g), ...all(html, /data-key="([^"]*Mayús[^"]*)"/g)];
    expect(used.length).toBeGreaterThan(110);
    expect(fixed.length).toBeGreaterThan(60);
    const free = ["Ctrl O", "English", "Español"];
    expect([...new Set([...used, ...fixed])].filter((s) => !translated(s) && !free.includes(s))).toEqual([]);
  });
  it("las traducciones conservan los huecos", () => {
    const pairs = all(dictionary, /("[^"\n]*\{[^"\n]*": "[^"\n]*")/g).map((s) => s.split('": "'));
    for (const [es, en] of pairs) expect(en.match(/\{\w+\}/g)?.sort(), es).toEqual(es.match(/\{\w+\}/g)?.sort());
  });
});
