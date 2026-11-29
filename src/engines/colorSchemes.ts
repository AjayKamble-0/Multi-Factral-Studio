import type { ColorSchemeId } from './types';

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

/**
 * Returns [r, g, b] for given smooth iteration value.
 * inSet = true means point never escaped (interior of fractal).
 */
export function getColorRgb(
  schemeId: ColorSchemeId,
  smoothIter: number,
  _maxIterations: number,
  inSet: boolean
): [number, number, number] {
  if (inSet || smoothIter < 0) {
    return [3, 4, 8]; // Very deep cosmic black
  }

  const config = COLOR_SCHEMES[schemeId] || COLOR_SCHEMES.electric_blue;
  // Apply a non-linear scaling for dramatic dynamic range at high iterations
  const frequency = 0.04;
  const phaseShift = 0.0;
  const t = (smoothIter * frequency + phaseShift) % 1.0;

  return evaluateCosinePalette(config.palette, t >= 0 ? t : t + 1.0);
}
