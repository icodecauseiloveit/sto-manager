import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Verifica WCAG 2.2 AA (4,5:1) para todo color de texto sobre toda superficie de cada tema.
 * La fuente de verdad es tokens.css: si alguien cambia un color, esta prueba lo vigila.
 */

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

const TEXT_TOKENS = [
  '--text',
  '--text-muted',
  '--interact',
  '--baseline',
  '--state-critical',
  '--state-warning',
  '--state-released',
] as const;
const SURFACE_TOKENS = ['--bg', '--surface-1', '--surface-2'] as const;
const THEMES = ['noche', 'campo'] as const;
const AA_NORMAL_TEXT = 4.5;

function themeBlock(theme: string): string {
  const start = css.indexOf(`[data-theme='${theme}'] {`);
  if (start === -1) throw new Error(`No se encontró el tema ${theme}`);
  return css.slice(start, css.indexOf('}', start));
}

function token(block: string, name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(block);
  if (!match?.[1]) throw new Error(`Falta el token ${name}`);
  return match[1];
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe.each(THEMES)('tema %s', (theme) => {
  const block = themeBlock(theme);

  for (const text of TEXT_TOKENS) {
    for (const surface of SURFACE_TOKENS) {
      it(`${text} sobre ${surface} cumple ${AA_NORMAL_TEXT}:1`, () => {
        expect(contrast(token(block, text), token(block, surface))).toBeGreaterThanOrEqual(
          AA_NORMAL_TEXT,
        );
      });
    }
  }
});

describe('cálculo de contraste', () => {
  it('reproduce el valor de referencia de blanco sobre negro (21:1)', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
  });
});
