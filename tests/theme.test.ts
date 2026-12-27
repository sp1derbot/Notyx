import { describe, expect, it } from "vitest";
import { BOARD, dotStep, INK, inkOn, paper, SHAPE_FILL } from "../src/theme";
import { INK_COLORS, NOTE_COLORS } from "../src/ui";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("contraste", () => {
  it.each(INK_COLORS)("tinta %s (%s) se lee sobre la mesa y las formas", (color) => {
    expect(contrast(inkOn(color, "dark"), BOARD)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(inkOn(color, "dark"), SHAPE_FILL)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(NOTE_COLORS)("el texto se lee sobre la nota %s (%s)", (color) => {
    expect(contrast(INK, paper(color))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("puntos del tablero", () => {
  it.each([[1, 20], [0.84, 50], [2, 10], [0.5, 50], [0.05, 500], [8, 5]])(
    "con zoom %d hay uno cada %d", (zoom, step) => expect(dotStep(zoom)).toBeCloseTo(step));
  it("nunca se amontonan ni se separan demasiado", () => {
    for (let z = 0.05; z <= 8; z *= 1.07) {
      const px = dotStep(z) * z;
      expect(px).toBeGreaterThanOrEqual(19.9);
      expect(px).toBeLessThanOrEqual(50.1);
    }
  });
});
