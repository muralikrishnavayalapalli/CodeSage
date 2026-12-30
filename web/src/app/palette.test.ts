import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "globals.css"), "utf8");
function tokens(start: string): Record<string, string> {
  const from = css.indexOf(start);
  const block = css.slice(css.indexOf("{", from) + 1, css.indexOf("}", from));
  return Object.fromEntries(Array.from(block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi), ([, name, hex]) => [name, hex.toLowerCase()]));
}
const dark = tokens(":root {");
const themes = { dark, light: { ...dark, ...tokens(':root[data-theme="light"]') } };

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
function hue(hex: string): number {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range === 0) return 0;
  const part = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return part * 60;
}

const surfaces = ["background", "surface", "surface-raised", "surface-hover"];
const text: [string, string][] = [
  ...["foreground", "muted-strong", "muted"].flatMap((ink) => surfaces.map((ground): [string, string] => [ink, ground])),
  ...["primary", "warning", "destructive"].flatMap((ink) => ["background", "surface", "surface-raised"].map((ground): [string, string] => [ink, ground])),
  ["primary-strong", "primary-soft"],
  ["foreground", "primary-soft"],
  ["muted-strong", "primary-soft"],
  ["on-accent", "accent-solid"],
  ["on-accent", "accent-hover"],
  ...["foreground", "muted-strong", "muted"].flatMap((ink) => ["sidebar", "sidebar-hover"].map((ground): [string, string] => [ink, ground])),
  ["foreground", "warning-soft"],
  ["warning", "warning-soft"],
  ["foreground", "destructive-soft"],
  ["destructive", "destructive-soft"],
  ...["code-text", "code-muted", "code-keyword", "code-string", "code-number", "code-title"].map((ink): [string, string] => [ink, "code"]),
];
const shapes: [string, string][] = ["control", "focus", "warning-line", "destructive-line"].flatMap((line) =>
  ["background", "surface", "surface-raised"].map((ground): [string, string] => [line, ground]),
);

shapes.push(["focus", "sidebar"], ["primary", "sidebar"]);

describe.each(Object.entries(themes))("%s palette", (_name, theme) => {
  it.each(text)("has readable text: %s on %s", (ink, ground) => {
    expect(contrast(theme[ink], theme[ground])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(shapes)("has visible edges: %s on %s", (line, ground) => {
    expect(contrast(theme[line], theme[ground])).toBeGreaterThanOrEqual(3);
  });
  it("makes a warning and an error clearly different", () => {
    const apart = Math.abs(hue(theme.warning) - hue(theme.destructive));
    expect(Math.min(apart, 360 - apart)).toBeGreaterThanOrEqual(35);
  });
  it("follows the theme with the sidebar and the code blocks", () => {
    for (const area of ["background", "sidebar", "code"]) {
      if (_name === "light") expect(luminance(theme[area]), area).toBeGreaterThan(0.75);
      else expect(luminance(theme[area]), area).toBeLessThan(0.03);
    }
  });
  it("has an amber warning and a crimson error", () => {
    expect(hue(theme.warning)).toBeGreaterThanOrEqual(35);
    expect(hue(theme.warning)).toBeLessThanOrEqual(48);
    expect(hue(theme.destructive)).toBeGreaterThanOrEqual(340);
  });
  it("has no pure black or white, and no purple", () => {
    for (const [name, hex] of Object.entries(theme)) {
      expect(["#000000", "#ffffff"], name).not.toContain(hex);
      const strong = Math.max(...channels(hex)) - Math.min(...channels(hex)) > 0.12;
      if (strong) expect(hue(hex) < 230 || hue(hex) > 330, `${name} ${hex}`).toBe(true);
    }
  });
});
