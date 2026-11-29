/**
 * Core type definitions for Multi-Fractal Studio.
 */

export const FractalType = {
  Mandelbrot: 'Mandelbrot',
  Julia: 'Julia',
  BurningShip: 'BurningShip',
  Tricorn: 'Tricorn',
  Newton: 'Newton',
  Phoenix: 'Phoenix',
} as const;
export type FractalType = (typeof FractalType)[keyof typeof FractalType];

export const RenderMode = {
  Canvas2D: 'Canvas2D',
  WebGL: 'WebGL',
} as const;
export type RenderMode = (typeof RenderMode)[keyof typeof RenderMode];

export interface Complex {
  re: number;
  im: number;
}

export interface ViewportBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export type ColorInterpolation = 'linear' | 'cosine' | 'smoothstep';

export interface ColorScheme {
  name: string;
  colors: string[];
  interpolation: ColorInterpolation;
}

export interface FractalParams {
  type: FractalType;
  center: Complex;
  zoom: number;
  maxIterations: number;
  escapeRadius: number;
  juliaConstant?: Complex;
  colorScheme: ColorScheme;
  power: number;
}

export interface RenderStats {
  renderTime: number; // Duration in milliseconds
  pixelsRendered: number;
  iterationsComputed: number;
}

export interface RendererInterface {
  init(canvas: HTMLCanvasElement): Promise<void> | void;
  render(params: FractalParams): void;
  resize(width: number, height: number): void;
  destroy(): void;
  getStats(): RenderStats;
}
