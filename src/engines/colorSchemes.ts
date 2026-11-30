import type { ColorSchemeId, CustomGradient } from './types';

export interface CosinePalette {
  a: [number, number, number]; // offset
  b: [number, number, number]; // amplitude
  c: [number, number, number]; // frequency
  d: [number, number, number]; // phase
}

export interface ColorSchemeConfig {
  id: ColorSchemeId;
  name: string;
  description: string;
  palette: CosinePalette;
  // CSS preview gradient string for UI buttons
  previewGradient: string;
}

export const COLOR_SCHEMES: Record<ColorSchemeId, ColorSchemeConfig> = {
  electric_blue: {
    id: 'electric_blue',
    name: 'Electric Blue',
    description: 'Deep oceanic blues, electric cyan, and frosty highlights',
    palette: {
      a: [0.5, 0.5, 0.5],
      b: [0.5, 0.5, 0.5],
      c: [1.0, 1.0, 1.0],
      d: [0.0, 0.33, 0.67],
    },
    previewGradient: 'linear-gradient(90deg, #020b1e 0%, #0077b6 50%, #90e0ef 100%)',
  },
  fire_inferno: {
    id: 'fire_inferno',
    name: 'Fire Inferno',
    description: 'Molten magma, fiery scarlet, incandescent gold and amber',
    palette: {
      a: [0.5, 0.5, 0.5],
      b: [0.5, 0.5, 0.5],
      c: [2.0, 1.0, 0.0],
      d: [0.5, 0.2, 0.25],
    },
    previewGradient: 'linear-gradient(90deg, #180000 0%, #d90429 45%, #ffb703 85%, #fff 100%)',
  },
  cyberpunk_neon: {
    id: 'cyberpunk_neon',
    name: 'Cyberpunk Neon',
    description: 'Vivid magenta, neon violet, electric turquoise',
    palette: {
      a: [0.8, 0.5, 0.4],
      b: [0.2, 0.4, 0.2],
      c: [2.0, 1.0, 1.0],
      d: [0.0, 0.25, 0.25],
    },
    previewGradient: 'linear-gradient(90deg, #15002a 0%, #ff007f 45%, #7928ca 75%, #00f0ff 100%)',
  },
  spectral_rainbow: {
    id: 'spectral_rainbow',
    name: 'Spectral Rainbow',
    description: 'Smooth continuous spectrum across full optical hues',
    palette: {
      a: [0.5, 0.5, 0.5],
      b: [0.5, 0.5, 0.5],
      c: [1.0, 1.0, 1.0],
      d: [0.0, 0.333, 0.667],
    },
    previewGradient: 'linear-gradient(90deg, #ff0000, #ff7f00, #ffff00, #00ff00, #0000ff, #8b00ff)',
  },
  obsidian_monochrome: {
    id: 'obsidian_monochrome',
    name: 'Obsidian Chrome',
    description: 'Luminous metallic chrome, gunmetal, and deep obsidian',
    palette: {
      a: [0.5, 0.5, 0.5],
      b: [0.5, 0.5, 0.5],
      c: [1.0, 1.0, 1.0],
      d: [0.0, 0.0, 0.0],
    },
    previewGradient: 'linear-gradient(90deg, #09090b 0%, #52525b 50%, #fafafa 100%)',
  },
  emerald_matrix: {
    id: 'emerald_matrix',
    name: 'Emerald Matrix',
    description: 'Subterranean emerald, phosphorescent lime, and teal',
    palette: {
      a: [0.5, 0.6, 0.5],
      b: [0.5, 0.4, 0.5],
      c: [0.5, 1.0, 0.5],
      d: [0.1, 0.15, 0.2],
    },
    previewGradient: 'linear-gradient(90deg, #001208 0%, #059669 50%, #34d399 80%, #a7f3d0 100%)',
  },
  twilight_violet: {
    id: 'twilight_violet',
    name: 'Twilight Violet',
    description: 'Cosmic twilight, deep amethyst, and radiant nebula dust',
    palette: {
      a: [0.6, 0.4, 0.7],
      b: [0.4, 0.4, 0.3],
      c: [1.0, 1.0, 1.0],
      d: [0.3, 0.2, 0.8],
    },
    previewGradient: 'linear-gradient(90deg, #0d061a 0%, #6d28d9 45%, #c084fc 80%, #fbcfe8 100%)',
  },
  viridis: {
    id: 'viridis',
    name: 'Viridis',
    description: 'Perceptually uniform scientific indigo-teal-yellow ramp',
    palette: {
      a: [0.45, 0.52, 0.48],
      b: [0.42, 0.42, 0.36],
      c: [0.85, 0.9, 0.8],
      d: [0.65, 0.45, 0.18],
    },
    previewGradient: 'linear-gradient(90deg, #440154 0%, #31688e 35%, #35b779 70%, #fde725 100%)',
  },
  magma: {
    id: 'magma',
    name: 'Magma',
    description: 'Deep volcanic black, crimson-violet, and incandescent cream',
    palette: {
      a: [0.55, 0.38, 0.46],
      b: [0.45, 0.38, 0.38],
      c: [1.0, 1.1, 0.9],
      d: [0.75, 0.65, 0.45],
    },
    previewGradient: 'linear-gradient(90deg, #000004 0%, #721f81 40%, #f1605d 75%, #fcfdbf 100%)',
  },
  plasma: {
    id: 'plasma',
    name: 'Plasma',
    description: 'High-contrast violet, magenta-orange, and bright gold',
    palette: {
      a: [0.58, 0.42, 0.52],
      b: [0.42, 0.42, 0.42],
      c: [1.0, 1.0, 1.0],
      d: [0.72, 0.52, 0.15],
    },
    previewGradient: 'linear-gradient(90deg, #0d0887 0%, #9c179e 40%, #ed7953 75%, #f0f921 100%)',
  },
};

/**
 * Evaluates the cosine palette at normalized parameter t in [0, 1].
 * Formula: color = a + b * cos(2 * pi * (c * t + d))
 */
export function evaluateCosinePalette(
  palette: CosinePalette,
  t: number
): [number, number, number] {
  const TAU = 2 * Math.PI;
  const r = Math.min(
    255,
    Math.max(
      0,
      Math.round(255 * (palette.a[0] + palette.b[0] * Math.cos(TAU * (palette.c[0] * t + palette.d[0]))))
    )
  );
  const g = Math.min(
    255,
    Math.max(
      0,
      Math.round(255 * (palette.a[1] + palette.b[1] * Math.cos(TAU * (palette.c[1] * t + palette.d[1]))))
    )
  );
  const b = Math.min(
    255,
    Math.max(
      0,
      Math.round(255 * (palette.a[2] + palette.b[2] * Math.cos(TAU * (palette.c[2] * t + palette.d[2]))))
    )
  );
  return [r, g, b];
}

export interface ColorAdjustments {
  phaseShift?: number;
  brightness?: number;
  contrast?: number;
  backgroundColor?: string;
  customGradient?: CustomGradient | null;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [3, 4, 8];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [3, 4, 8];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function evaluateCustomGradient(grad: CustomGradient, t: number): [number, number, number] {
  const c0 = hexToRgbTuple(grad.start);
  const c1 = hexToRgbTuple(grad.mid);
  const c2 = hexToRgbTuple(grad.end);
  // Triangle wave across 0..1 so cycling wraps seamlessly
  const u = t < 0.5 ? t * 2 : (1 - t) * 2;
  const [a, b, localT] = u < 0.5 ? [c0, c1, u * 2] : [c1, c2, (u - 0.5) * 2];
  return [
    Math.round(a[0] + (b[0] - a[0]) * localT),
    Math.round(a[1] + (b[1] - a[1]) * localT),
    Math.round(a[2] + (b[2] - a[2]) * localT),
  ];
}

function applyBrightnessContrast(
  rgb: [number, number, number],
  brightness = 0,
  contrast = 1,
): [number, number, number] {
  const adj = (v: number) => {
    const norm = (v / 255 - 0.5) * contrast + 0.5 + brightness;
    return Math.min(255, Math.max(0, Math.round(norm * 255)));
  };
  return [adj(rgb[0]), adj(rgb[1]), adj(rgb[2])];
}

/**
 * Returns [r, g, b] for given smooth iteration value with Phase 4 color adjustments.
 * inSet = true means point never escaped (interior of fractal).
 */
export function getColorRgb(
  schemeId: ColorSchemeId,
  smoothIter: number,
  _maxIterations: number,
  inSet: boolean,
  adjustments?: ColorAdjustments,
): [number, number, number] {
  if (inSet || smoothIter < 0) {
    return adjustments?.backgroundColor ? hexToRgbTuple(adjustments.backgroundColor) : [3, 4, 8];
  }

  const frequency = 0.04;
  const phaseShift = adjustments?.phaseShift ?? 0.0;
  const rawT = (smoothIter * frequency + phaseShift) % 1.0;
  const t = rawT >= 0 ? rawT : rawT + 1.0;

  let baseRgb: [number, number, number];
  if (adjustments?.customGradient) {
    baseRgb = evaluateCustomGradient(adjustments.customGradient, t);
  } else {
    const config = COLOR_SCHEMES[schemeId] || COLOR_SCHEMES.electric_blue;
    baseRgb = evaluateCosinePalette(config.palette, t);
  }

  const b = adjustments?.brightness ?? 0;
  const c = adjustments?.contrast ?? 1;
  if (b !== 0 || c !== 1) {
    return applyBrightnessContrast(baseRgb, b, c);
  }
  return baseRgb;
}
