import { expect, it } from "vitest";
import { accentFrom, contrast, TURQUOISE } from "../src/theme";

it.each(["#000000", "#ffffff", "#0000ff", "#ffff00", "#7f7f7f", "#60a5fa", "#a78bfa", "#f472b6", "#f87171", "#fb923c", "#facc15", "#4ade80", "#1c1917", "#262321", TURQUOISE])("con %s todo se lee", (c) => {
  const a = accentFrom(c);
  expect(a.accent).toBe(c);
  for (const v of Object.values(a)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  expect(contrast(a.on, a.accent), "botón").toBeGreaterThanOrEqual(4.1);
  expect(contrast(a.on, a.hover), "botón con el cursor").toBeGreaterThanOrEqual(4.1);
  expect(contrast(a.ink, "#262321"), "líneas y texto").toBeGreaterThanOrEqual(4.5);
  expect(contrast(a.onActive, a.active), "elegido").toBeGreaterThanOrEqual(4.5);
  expect(contrast(a.active, "#262321"), "fondo elegido").toBeGreaterThanOrEqual(1.2);
  expect(contrast(a.deep, "#fafaf9"), "aviso").toBeGreaterThanOrEqual(4.5);
});
