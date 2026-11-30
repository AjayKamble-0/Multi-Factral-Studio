import { DIMENSIONS, type Dimension } from '../engines/dimensions';
import type { ColorSchemeId, RenderMode } from '../engines/types';
import { parseFormula, type ParsedFormula } from './FormulaInterpreter';

export type ParsedCommand =
  | { type: 'generate'; dimension: Dimension; algorithmId: string; formulaText: string }
  | { type: 'set_dimension'; dimension: Dimension }
  | { type: 'set_iterations'; value: number }
  | { type: 'set_zoom'; value: number }
  | { type: 'set_escape_radius'; value: number }
  | { type: 'set_power'; value: number }
  | { type: 'set_color_palette'; palette: ColorSchemeId }
  | { type: 'set_julia_c'; re: number; im: number }
  | { type: 'set_center'; x: number; y: number }
  | { type: 'set_rendering'; mode: RenderMode }
  | { type: 'set_simulation_speed'; speed: number }
  | { type: 'set_simulation_mode'; mode: 'animated' | 'instant' }
  | { type: 'set_branching_angle'; angle: number }
  | { type: 'set_recursion_depth'; depth: number }
  | { type: 'formula'; formula: ParsedFormula }
  | { type: 'reset_view' }
  | { type: 'clear' }
  | { type: 'help' };

export type CommandParseResult =
  | { ok: true; command: ParsedCommand }
  | { ok: false; error: string };

const PALETTE_ALIASES: Record<string, ColorSchemeId> = {
  electric_blue: 'electric_blue',
  electric: 'electric_blue',
  ocean: 'electric_blue',
  fire_inferno: 'fire_inferno',
  inferno: 'fire_inferno',
  magma: 'fire_inferno',
  fire: 'fire_inferno',
  cyberpunk_neon: 'cyberpunk_neon',
  neon: 'cyberpunk_neon',
  cyberpunk: 'cyberpunk_neon',
  plasma: 'cyberpunk_neon',
  spectral_rainbow: 'spectral_rainbow',
  rainbow: 'spectral_rainbow',
  spectral: 'spectral_rainbow',
  obsidian_monochrome: 'obsidian_monochrome',
  monochrome: 'obsidian_monochrome',
  mono: 'obsidian_monochrome',
  emerald_matrix: 'emerald_matrix',
  emerald: 'emerald_matrix',
  viridis: 'emerald_matrix',
  matrix: 'emerald_matrix',
  twilight_violet: 'twilight_violet',
  violet: 'twilight_violet',
  twilight: 'twilight_violet',
};

const ALGO_LOOKUP = new Map<string, { dimension: Dimension; algorithmId: string; description: string }>();
for (const dim of DIMENSIONS) {
  for (const algo of dim.algorithms) {
    ALGO_LOOKUP.set(algo.id, {
      dimension: dim.id,
      algorithmId: algo.id,
      description: algo.description,
    });
  }
}

// Helpful aliases for generate command
const ALGO_ALIASES: Record<string, string> = {
  cantor: 'cantor_set',
  logistic: 'logistic_map',
  tent: 'tent_map',
  fern: 'barnsley_fern',
  sierpinski: 'sierpinski_triangle',
  carpet: 'sierpinski_carpet',
  koch: 'koch_snowflake',
  dragon: 'dragon_curve',
  tree: 'fractal_tree',
  attractor: 'strange_attractor',
  lorenz: 'strange_attractor',
  quaternion: 'quaternion_julia',
  nd: 'nd_mandelbrot',
};

function parseComplexString(raw: string): { re: number; im: number } | null {
  const cleaned = raw.replace(/\s+/g, '').toLowerCase();
  // Match a+bi, a-bi, -a+bi, -a-bi
  const match = cleaned.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)([+-]\d*\.?\d+(?:e[+-]?\d+)?)i$/);
  if (match) {
    const re = Number(match[1]);
    const im = Number(match[2]);
    if (Number.isFinite(re) && Number.isFinite(im)) return { re, im };
  }
  // Match pure real or two space-separated numbers
  const parts = raw.trim().split(/[\s,]+/);
  if (parts.length === 2) {
    const re = Number(parts[0]);
    const im = Number(parts[1].replace(/i$/i, ''));
    if (Number.isFinite(re) && Number.isFinite(im)) return { re, im };
  }
  return null;
}

export function parseCommand(rawInput: string): CommandParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty command. Type "help" or try "generate mandelbrot".' };
  }

  // Direct formula entry: starts with "z =" or "formula ..."
  if (/^z\s*=/i.test(trimmed)) {
    const res = parseFormula(trimmed);
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, command: { type: 'formula', formula: res.formula } };
  }

  if (/^formula\s+/i.test(trimmed)) {
    const expr = trimmed.replace(/^formula\s+/i, '');
    const res = parseFormula(expr);
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, command: { type: 'formula', formula: res.formula } };
  }

  const tokens = trimmed.split(/\s+/);
  const verb = tokens[0].toLowerCase();

  if (verb === 'reset_view' || verb === 'reset') {
    return { ok: true, command: { type: 'reset_view' } };
  }

  if (verb === 'clear' || verb === 'cls') {
    return { ok: true, command: { type: 'clear' } };
  }

  if (verb === 'help' || verb === '?') {
    return { ok: true, command: { type: 'help' } };
  }

  if (verb === 'generate' || verb === 'gen') {
    if (tokens.length < 2) {
      return {
        ok: false,
        error: 'Missing fractal name. Example: generate mandelbrot, generate barnsley_fern, generate mandelbulb',
      };
    }
    const rawTarget = tokens[1].toLowerCase();
    const resolvedId = ALGO_ALIASES[rawTarget] ?? rawTarget;
    const found = ALGO_LOOKUP.get(resolvedId);
    if (!found) {
      return {
        ok: false,
        error: `Unknown fractal "${tokens[1]}". Available: ${Array.from(ALGO_LOOKUP.keys()).join(', ')}`,
      };
    }
    return {
      ok: true,
      command: {
        type: 'generate',
        dimension: found.dimension,
        algorithmId: found.algorithmId,
        formulaText: found.description,
      },
    };
  }

  if (verb === 'set') {
    if (tokens.length < 3) {
      return {
        ok: false,
        error: 'Usage: set <variable> <value>. Example: set iterations 500, set zoom 2.5, set dimension 3',
      };
    }
    const key = tokens[1].toLowerCase();
    const rest = tokens.slice(2).join(' ');

    switch (key) {
      case 'dimension':
      case 'dim': {
        const val = tokens[2].toLowerCase();
        const map: Record<string, Dimension> = {
          '1': '1d',
          '1d': '1d',
          '2': '2d',
          '2d': '2d',
          '3': '3d',
          '3d': '3d',
          '4': '4d',
          '4d': '4d',
          nd: 'nd',
          n: 'nd',
        };
        const dim = map[val];
        if (!dim) {
          return { ok: false, error: `Invalid dimension "${tokens[2]}". Use 1, 2, 3, 4, or nd.` };
        }
        return { ok: true, command: { type: 'set_dimension', dimension: dim } };
      }

      case 'iterations':
      case 'iter':
      case 'max_iterations': {
        const n = Number(tokens[2]);
        if (!Number.isFinite(n) || n < 10 || n > 10000) {
          return { ok: false, error: 'Iterations must be a number between 10 and 10000.' };
        }
        return { ok: true, command: { type: 'set_iterations', value: Math.round(n) } };
      }

      case 'zoom': {
        const z = Number(tokens[2]);
        if (!Number.isFinite(z) || z <= 0 || z > 1e12) {
          return { ok: false, error: 'Zoom must be a positive number (e.g. set zoom 2.5).' };
        }
        return { ok: true, command: { type: 'set_zoom', value: z } };
      }

      case 'escape_radius':
      case 'bailout': {
        const r = Number(tokens[2]);
        if (!Number.isFinite(r) || r < 1.5 || r > 1000) {
          return { ok: false, error: 'Escape radius must be between 1.5 and 1000.' };
        }
        return { ok: true, command: { type: 'set_escape_radius', value: r } };
      }

      case 'power':
      case 'exponent': {
        const p = Number(tokens[2]);
        if (!Number.isFinite(p) || p < 2 || p > 12) {
          return { ok: false, error: 'Power must be between 2 and 12.' };
        }
        return { ok: true, command: { type: 'set_power', value: Math.round(p) } };
      }

      case 'color_palette':
      case 'palette':
      case 'color': {
        const alias = PALETTE_ALIASES[tokens[2].toLowerCase()];
        if (!alias) {
          return {
            ok: false,
            error: `Unknown palette "${tokens[2]}". Try: electric_blue, inferno, viridis, neon, monochrome, rainbow, violet.`,
          };
        }
        return { ok: true, command: { type: 'set_color_palette', palette: alias } };
      }

      case 'julia_c':
      case 'c': {
        const c = parseComplexString(rest);
        if (!c) {
          return {
            ok: false,
            error: 'Invalid complex number. Example: set julia_c -0.7 + 0.27i',
          };
        }
        return { ok: true, command: { type: 'set_julia_c', re: c.re, im: c.im } };
      }

      case 'center': {
        if (tokens.length < 4) {
          return { ok: false, error: 'Usage: set center <x> <y>' };
        }
        const x = Number(tokens[2]);
        const y = Number(tokens[3]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          return { ok: false, error: 'Center coordinates must be finite numbers.' };
        }
        return { ok: true, command: { type: 'set_center', x, y } };
      }

      case 'rendering':
      case 'renderer': {
        const m = tokens[2].toLowerCase();
        if (m === 'gpu' || m === 'webgl') {
          return { ok: true, command: { type: 'set_rendering', mode: 'webgl' } };
        }
        if (m === 'cpu' || m === 'canvas2d' || m === '2d') {
          return { ok: true, command: { type: 'set_rendering', mode: 'canvas2d' } };
        }
        return { ok: false, error: 'Rendering must be "gpu" (webgl) or "cpu" (canvas2d).' };
      }

      case 'simulation_speed':
      case 'speed': {
        const s = Number(tokens[2]);
        if (!Number.isFinite(s) || s < 0.1 || s > 10) {
          return { ok: false, error: 'Simulation speed must be between 0.1 and 10.' };
        }
        return { ok: true, command: { type: 'set_simulation_speed', speed: s } };
      }

      case 'simulation_mode':
      case 'sim_mode': {
        const mode = tokens[2].toLowerCase();
        if (mode !== 'animated' && mode !== 'instant') {
          return { ok: false, error: 'Simulation mode must be "animated" or "instant".' };
        }
        return { ok: true, command: { type: 'set_simulation_mode', mode } };
      }

      case 'branching_angle':
      case 'angle': {
        const a = Number(tokens[2]);
        if (!Number.isFinite(a) || a < 1 || a > 120) {
          return { ok: false, error: 'Branching angle must be between 1 and 120 degrees.' };
        }
        return { ok: true, command: { type: 'set_branching_angle', angle: a } };
      }

      case 'recursion_depth':
      case 'depth': {
        const d = Number(tokens[2]);
        if (!Number.isFinite(d) || d < 1 || d > 16) {
          return { ok: false, error: 'Recursion depth must be between 1 and 16.' };
        }
        return { ok: true, command: { type: 'set_recursion_depth', depth: Math.round(d) } };
      }

      default:
        return {
          ok: false,
          error: `Unknown variable "${tokens[1]}". Try: dimension, iterations, zoom, escape_radius, power, color_palette, julia_c, rendering, simulation_speed.`,
        };
    }
  }

  return {
    ok: false,
    error: `Unrecognized command "${trimmed}". Try "generate mandelbrot", "set iterations 500", or a formula like "z = sin(z) + c".`,
  };
}

export const COMMAND_SUGGESTIONS: string[] = [
  'generate mandelbrot',
  'generate julia',
  'generate burning_ship',
  'generate barnsley_fern',
  'generate sierpinski_triangle',
  'generate koch_snowflake',
  'generate dragon_curve',
  'generate fractal_tree',
  'generate cantor_set',
  'generate logistic_map',
  'generate mandelbulb',
  'generate mandelbox',
  'generate menger_sponge',
  'generate strange_attractor',
  'generate quaternion_julia',
  'generate nd_mandelbrot',
  'z = z^2 + c',
  'z = z^3 + c',
  'z = sin(z) + c',
  'z = cos(z) + c',
  'z = z^2 + c + a',
  'set dimension 1',
  'set dimension 2',
  'set dimension 3',
  'set dimension 4',
  'set iterations 500',
  'set zoom 2.5',
  'set escape_radius 4',
  'set power 3',
  'set color_palette inferno',
  'set color_palette viridis',
  'set color_palette neon',
  'set julia_c -0.7 + 0.27i',
  'set rendering gpu',
  'set rendering cpu',
  'set simulation_speed 1',
  'set simulation_mode animated',
  'set simulation_mode instant',
  'reset_view',
  'help',
  'clear',
];

export function getAutocompleteSuggestions(input: string, limit = 6): string[] {
  const q = input.trim().toLowerCase();
  if (!q) return COMMAND_SUGGESTIONS.slice(0, limit);
  return COMMAND_SUGGESTIONS.filter((cmd) => cmd.toLowerCase().startsWith(q)).slice(0, limit);
}
