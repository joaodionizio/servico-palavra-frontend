import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../src/app/tokens.css", import.meta.url), "utf8");
function declarations(selector) {
  const block = css.slice(css.indexOf(selector + " {")).split("}")[0];
  return Object.fromEntries([...block.matchAll(/(--sp-[\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value.trim()]));
}
const light = declarations(":root");
const dark = { ...light, ...declarations(".dark") };
function color(tokens, name) {
  const value = tokens["--sp-" + name];
  const reference = value?.match(/^var\(--sp-([\w-]+)\)$/);
  if (reference) return color(tokens, reference[1]);
  assert.match(value ?? "", /^#[\da-f]{3}(?:[\da-f]{3})?$/i, name);
  let hex = value.slice(1);
  if (hex.length === 3) hex = [...hex].map(c => c + c).join("");
  return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
}
function luminance(rgb) {
  const [r, g, b] = rgb.map(n => {
    const x = n / 255;
    return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
function contrast(tokens, a, b) {
  const x = luminance(color(tokens, a)), y = luminance(color(tokens, b));
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
for (const [theme, tokens] of [["claro", light], ["escuro", dark]]) {
  test(`Pares semânticos do tema ${theme} atendem ao contraste de texto`, () => {
    for (const [a, b] of [
      ["text", "canvas"], ["text", "surface"], ["text-muted", "surface"],
      ["text-muted", "surface-muted"], ["brand-strong", "navigation-current"],
      ["action-primary-fg", "action-primary-bg"], ["action-primary-fg", "action-primary-bg-hover"],
      ["action-secondary-fg", "action-secondary-bg"], ["action-gold-fg", "action-gold-bg"],
      ["success", "success-surface"], ["danger", "danger-surface"],
      ["info", "info-surface"], ["auth-text-gold", "surface"]
    ]) assert.ok(contrast(tokens, a, b) >= 4.5, `${a} / ${b}`);
  });
  test(`Foco do tema ${theme} tem contraste visível na superfície`, () => {
    assert.ok(contrast(tokens, "focus", "surface") >= 3);
  });
}
test("Identidade institucional permanece estável", () => {
  assert.equal(light["--sp-brand-navy"], "#003366");
  assert.equal(light["--sp-brand-blue"], "#004b87");
  assert.equal(light["--sp-accent"], "#ffcc00");
});
