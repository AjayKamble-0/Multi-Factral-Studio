import type { EngineRegistry, FractalEngine, FractalType } from './types';
import { MandelbrotEngine } from './MandelbrotEngine';
import { JuliaEngine } from './JuliaEngine';
import { BurningShipEngine } from './BurningShipEngine';
import { TricornEngine } from './TricornEngine';

export const engineRegistry: EngineRegistry = new Map<FractalType, FractalEngine>([
  ['mandelbrot', new MandelbrotEngine()],
  ['julia', new JuliaEngine()],
  ['burning_ship', new BurningShipEngine()],
  ['tricorn', new TricornEngine()],
]);

export function getEngine(type: FractalType): FractalEngine {
  const engine = engineRegistry.get(type);
  if (!engine) {
    const fallback = engineRegistry.get('mandelbrot');
    if (!fallback) {
      throw new Error(`Engine for fractal type "${type}" not found and fallback failed.`);
    }
    return fallback;
  }
  return engine;
}

export function getAllEngines(): Array<{ type: FractalType; engine: FractalEngine }> {
  const result: Array<{ type: FractalType; engine: FractalEngine }> = [];
  for (const [type, engine] of engineRegistry.entries()) {
    result.push({ type, engine });
  }
  return result;
}

export function registerEngine(type: FractalType, engine: FractalEngine): void {
  engineRegistry.set(type, engine);
}
