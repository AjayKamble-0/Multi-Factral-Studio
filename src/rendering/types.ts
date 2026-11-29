/**
 * Renderer types and re-exports from core types.
 */

export * from '../types/index';

import type { Complex, FractalParams } from '../types/index';

export type RendererStatus = 'uninitialized' | 'ready' | 'rendering' | 'destroyed' | 'error';

export interface OrbitTrapConfig {
  enabled: boolean;
  type: 'point' | 'cross' | 'ring' | 'axes';
  center?: Complex;
  radius?: number;
  weight?: number;
}

export interface WebGLUniformLocations {
  u_resolution: WebGLUniformLocation | null;
  u_center: WebGLUniformLocation | null;
  u_zoom: WebGLUniformLocation | null;
  u_maxIterations: WebGLUniformLocation | null;
  u_escapeRadius: WebGLUniformLocation | null;
  u_fractalType: WebGLUniformLocation | null;
  u_juliaConstant: WebGLUniformLocation | null;
  u_power: WebGLUniformLocation | null;
  u_paletteColors: WebGLUniformLocation | null;
  u_paletteColorCount: WebGLUniformLocation | null;
  u_interpolation: WebGLUniformLocation | null;
  u_orbitTrapWeight: WebGLUniformLocation | null;
  u_aspectRatio: WebGLUniformLocation | null;
}

export interface Canvas2DRendererOptions {
  enableSmoothColoring?: boolean;
  supersampling?: number;
}

export interface WebGLRendererOptions {
  preserveDrawingBuffer?: boolean;
  powerPreference?: 'high-performance' | 'default' | 'low-power';
  antialias?: boolean;
  orbitTrapWeight?: number;
}

export interface RenderTask {
  id: string;
  params: FractalParams;
  timestamp: number;
}
