/**
 * Pure, zero-dependency CSS Color Level 4 `oklch(...)` -> sRGB `#rrggbb` converter.
 * Uses Björn Ottosson's OKLab matrices with perceptual chroma gamut mapping and clamping.
 */

const OKLCH_RE =
  /^oklch\(\s*([+-]?(?:\d+\.?\d*|\.\d+)(%)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(%)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(deg|rad|grad|turn)?|none)(?:\s*\/\s*[^)]+)?\s*\)$/i;

const HEX6_RE = /^#[0-9a-f]{6}$/i;

function oklchToLinearSrgb(L: number, C: number, hRad: number): [number, number, number] {
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [r, g, bl];
}

function isInGamut(rgb: [number, number, number]): boolean {
  return (
    rgb[0] >= -1e-6 &&
    rgb[0] <= 1 + 1e-6 &&
    rgb[1] >= -1e-6 &&
    rgb[1] <= 1 + 1e-6 &&
    rgb[2] >= -1e-6 &&
    rgb[2] <= 1 + 1e-6
  );
}

function linearToSrgbByte(channel: number): number {
  const clamped = Math.min(1, Math.max(0, channel));
  const companded =
    clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, companded)) * 255);
}

function parseHueToRadians(raw: string, unit?: string): number {
  if (raw.toLowerCase() === 'none') return 0;
  const value = Number.parseFloat(raw);
  switch (unit?.toLowerCase()) {
    case 'rad':
      return value;
    case 'grad':
      return (value * Math.PI) / 200;
    case 'turn':
      return value * 2 * Math.PI;
    case 'deg':
    default:
      return (value * Math.PI) / 180;
  }
}

export function oklchToHex(input: string): string {
  const trimmed = input.trim();
  if (HEX6_RE.test(trimmed)) return trimmed.toLowerCase();

  const match = OKLCH_RE.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid oklch() color string: "${input}"`);
  }

  const rawL = Number.parseFloat(match[1]);
  const L = Math.min(1, Math.max(0, match[2] ? rawL / 100 : rawL));
  const rawC = Number.parseFloat(match[3]);
  const C = Math.max(0, match[4] ? (rawC / 100) * 0.4 : rawC);
  const hRad = parseHueToRadians(match[5], match[6]);

  let rgb = oklchToLinearSrgb(L, C, hRad);

  // Perceptual chroma reduction into sRGB gamut while preserving L and H
  if (!isInGamut(rgb) && C > 0) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 16; i += 1) {
      const mid = (low + high) / 2;
      const candidate = oklchToLinearSrgb(L, mid, hRad);
      if (isInGamut(candidate)) {
        low = mid;
        rgb = candidate;
      } else {
        high = mid;
      }
    }
  }

  const rHex = linearToSrgbByte(rgb[0]).toString(16).padStart(2, '0');
  const gHex = linearToSrgbByte(rgb[1]).toString(16).padStart(2, '0');
  const bHex = linearToSrgbByte(rgb[2]).toString(16).padStart(2, '0');
  return `#${rHex}${gHex}${bHex}`;
}
