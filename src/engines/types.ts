export type FractalType = 'mandelbrot' | 'julia' | 'burning_ship' | 'tricorn';

export type RenderMode = 'canvas2d' | 'webgl';

export type ColorSchemeId =
  | 'electric_blue'
  | 'fire_inferno'
  | 'cyberpunk_neon'
  | 'spectral_rainbow'
  | 'obsidian_monochrome'
  | 'emerald_matrix'
  | 'twilight_violet';

export interface JuliaConstant {
  re: number;
  im: number;
}

export interface FractalParams {
  type: FractalType;
  maxIterations: number;
  zoom: number;
  centerX: number;
  centerY: number;
  juliaConstant?: JuliaConstant;
  power?: number;
  escapeRadius?: number;
  colorScheme: ColorSchemeId;
  renderMode: RenderMode;
}

export interface FractalEngine {
  compute(x: number, y: number, params: FractalParams): number;
  getName(): string;
  getDescription(): string;
  getDefaultCenter(): { x: number; y: number };
  getDefaultZoom(): number;
  getDefaultJuliaConstant?(): JuliaConstant;
}

export type EngineRegistry = Map<FractalType, FractalEngine>;

export interface RenderStats {
  renderTimeMs: number;
  fps: number;
  resolution: [number, number];
  renderMode: RenderMode;
  iterationsComputed?: number;
}
