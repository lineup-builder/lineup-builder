import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guards against dark-on-dark / light-on-light text: every text token must meet
// WCAG AA (4.5:1) on the surfaces it is drawn on, in light and dark mode.
const css = readFileSync(join(__dirname, "index.css"), "utf8");

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(hsl\([^)]+\))/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(css.match(/@theme\s*{([^}]*)}/)![1]);
const dark = { ...light, ...tokens(css.match(/\.dark\s*{([^}]*)}/)![1]) };

function luminance(hsl: string): number {
  const [h, s, l] = hsl.match(/[\d.]+/g)!.map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const SURFACES = ["background", "card", "popover", "muted", "secondary", "accent"];
const PAIRS: [fg: string, bg: string][] = [
  ...["primary", "brand", "secondary", "muted", "accent", "card", "popover"].map((t) => [`${t}-foreground`, t] as [string, string]),
  ...["foreground", "muted-foreground", "primary", "destructive"].flatMap((fg) =>
    SURFACES.map((bg) => [fg, bg] as [string, string]),
  ),
  ["destructive-foreground", "destructive"],
  // Brand is a sparing accent: as text it only sits on page/card/popover surfaces.
  ...["background", "card", "popover"].map((bg) => ["brand", bg] as [string, string]),
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast", (_mode, t) => {
  it.each(PAIRS)("%s on %s >= 4.5", (fg, bg) => {
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

it("body sets theme text and background (portals render outside the app wrapper)", () => {
  expect(css).toMatch(/body\s*{[^}]*color:\s*var\(--color-foreground\)/);
  expect(css).toMatch(/body\s*{[^}]*background-color:\s*var\(--color-background\)/);
});

describe("components use semantic tokens only", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
    });
  // Raw palette colors bypass the theme; `text-accent` treats the hover surface as a text color.
  const BANNED =
    /\b(?:text|bg|border|ring|fill|stroke)-(?:navy|gold|slate|gray|zinc|neutral|stone|red|green|blue|amber|yellow)-\d+|\btext-accent\b(?!-)/;

  it.each(files(__dirname).map((f) => [f.slice(__dirname.length + 1), f]))("%s", (_name, file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(BANNED);
  });
});
