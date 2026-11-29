import type { ColorInterpolation, ColorScheme } from '../types/index';
import { clamp, lerp } from './math';

/**
 * Converts HSL values to RGB [0-255, 0-255, 0-255].
 * @param h Hue in degrees [0, 360)
 * @param s Saturation in [0, 1]
 * @param l Lightness in [0, 1]
 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const normH = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((normH / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (normH < 60) {
    r1 = c;
    g1 = x;
    b1 = 0;
  } else if (normH < 120) {
    r1 = x;
    g1 = c;
    b1 = 0;
  } else if (normH < 180) {
    r1 = 0;
    g1 = c;
    b1 = x;
  } else if (normH < 240) {
    r1 = 0;
    g1 = x;
    b1 = c;
  } else if (normH < 300) {
    r1 = x;
    g1 = 0;
    b1 = c;
  } else {
    r1 = c;
    g1 = 0;
    b1 = x;
  }

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

/**
 * Converts RGB components to hexadecimal color string #RRGGBB.
 */
export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Converts a hex color string (#RGB, #RRGGBB, #RRGGBBAA) to RGB [0-255, 0-255, 0-255].
 */
export function hexToRgb(hex: string): [number, number, number] {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const num = parseInt(clean.substring(0, 6), 16);
  if (isNaN(num)) {
    return [0, 0, 0];
  }
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Continuous / smooth iteration count computation.
 * Removes banding artifacts in escape-time fractals.
 * Returns -1 if the point is in the interior set (did not escape).
 */
export function smoothColor(
  iter: number,
  zRe: number,
  zIm: number,
  maxIter: number,
  escapeRadius: number,
  power: number = 2
): number {
  if (iter >= maxIter) {
    return -1;
  }

  const modSq = zRe * zRe + zIm * zIm;
  if (modSq <= 0) {
    return iter;
  }

  const logMod = 0.5 * Math.log(modSq);
  const logEscape = Math.log(Math.max(escapeRadius, 1.0001));
  const effectivePower = Math.max(Math.abs(power), 1.0001);
  const logPower = Math.log(effectivePower);

  // If mod is very close to or below 1, return unadjusted iteration
  if (logMod <= 0) {
    return iter;
  }

  // Renormalized smooth iteration count
  const nu = (Math.log(logMod) - Math.log(logEscape)) / logPower;
  const smooth = iter + 1 - nu;

  return Math.max(0, smooth);
}

// -------------------------------------------------------------
// Predefined Color Palettes
// -------------------------------------------------------------

export const ElectricPalette: ColorScheme = {
  name: 'Electric',
  colors: [
    '#020b1e',
    '#032b69',
    '#0077b6',
    '#00b4d8',
    '#90e0ef',
    '#caf0f8',
    '#ffffff',
    '#90e0ef',
    '#0077b6',
  ],
  interpolation: 'smoothstep',
};

export const InfernoPalette: ColorScheme = {
  name: 'Inferno',
  colors: [
    '#000004',
    '#1f0c48',
    '#550f6d',
    '#88226a',
    '#bb3754',
    '#e35933',
    '#f98e09',
    '#fbc435',
    '#fcffa4',
  ],
  interpolation: 'cosine',
};

export const OceanPalette: ColorScheme = {
  name: 'Ocean',
  colors: [
    '#03071e',
    '#06283d',
    '#1363df',
    '#47b5ff',
    '#dff6ff',
    '#2563eb',
    '#0284c7',
    '#0f172a',
  ],
  interpolation: 'cosine',
};

export const NeonPalette: ColorScheme = {
  name: 'Neon',
  colors: [
    '#090014',
    '#2d004b',
    '#7928ca',
    '#ff007f',
    '#ff0055',
    '#ff5400',
    '#ffbd00',
    '#00f0ff',
    '#7000ff',
  ],
  interpolation: 'smoothstep',
};

export const MonochromePalette: ColorScheme = {
  name: 'Monochrome',
  colors: [
    '#000000',
    '#1a1a1a',
    '#333333',
    '#666666',
    '#999999',
    '#cccccc',
    '#ffffff',
    '#777777',
    '#222222',
  ],
  interpolation: 'linear',
};

export const PREDEFINED_PALETTES: Record<string, ColorScheme> = {
  Electric: ElectricPalette,
  Inferno: InfernoPalette,
  Ocean: OceanPalette,
  Neon: NeonPalette,
  Monochrome: MonochromePalette,
};

/**
 * Interpolates parameter t in [0, 1] using the specified interpolation curve.
 */
function applyInterpolation(t: number, mode: ColorInterpolation): number {
  const clampedT = clamp(t, 0, 1);
  switch (mode) {
    case 'smoothstep':
      return clampedT * clampedT * (3 - 2 * clampedT);
    case 'cosine':
      return 0.5 * (1 - Math.cos(Math.PI * clampedT));
    case 'linear':
    default:
      return clampedT;
  }
}

/**
 * Samples a color [r, g, b] from a ColorScheme given a normalized parameter t in [0, 1].
 */
export function getColorFromPalette(t: number, palette: ColorScheme): [number, number, number] {
  const { colors, interpolation } = palette;
  if (!colors || colors.length === 0) {
    return [0, 0, 0];
  }
  if (colors.length === 1) {
    return hexToRgb(colors[0]);
  }

  // Wrap t into positive range [0, 1)
  const normT = ((t % 1) + 1) % 1;
  const numSegments = colors.length - 1;
  const scaledT = normT * numSegments;
  const index = Math.floor(scaledT);
  const localT = scaledT - index;

  const color1 = hexToRgb(colors[index]);
  const color2 = hexToRgb(colors[Math.min(index + 1, colors.length - 1)]);

  const smoothedT = applyInterpolation(localT, interpolation);

  return [
    Math.round(lerp(color1[0], color2[0], smoothedT)),
    Math.round(lerp(color1[1], color2[1], smoothedT)),
    Math.round(lerp(color1[2], color2[2], smoothedT)),
  ];
}
