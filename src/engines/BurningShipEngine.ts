import type { FractalEngine, FractalParams } from './types';

export class BurningShipEngine implements FractalEngine {
  getName(): string {
    return 'Burning Ship';
  }

  getDescription(): string {
    return 'Non-analytic fractal produced by taking absolute values of real and imaginary parts: z = (|Re(z)| + i|Im(z)|)² + c.';
  }

  getDefaultCenter(): { x: number; y: number } {
    return { x: -0.45, y: -0.5 };
  }

  getDefaultZoom(): number {
    return 1.0;
  }

  compute(x: number, y: number, params: FractalParams): number {
    const maxIter = params.maxIterations;
    const escapeRadius = params.escapeRadius || 4.0;
    const escapeRadiusSq = escapeRadius * escapeRadius;

    let zr = 0.0;
    let zi = 0.0;
    let zr2 = 0.0;
    let zi2 = 0.0;
    let i = 0;

    const logLogEscape = Math.log(Math.log(escapeRadius));
    const log2 = Math.LN2;

    while (zr2 + zi2 <= escapeRadiusSq && i < maxIter) {
      // In the Burning Ship: (|zr| + i|zi|)^2 = zr^2 - zi^2 + 2*i*|zr*zi|
      zi = 2.0 * Math.abs(zr * zi) + y;
      zr = zr2 - zi2 + x;
      zr2 = zr * zr;
      zi2 = zi * zi;
      i++;
    }

    if (i >= maxIter) {
      return -1;
    }

    const modulusSq = zr2 + zi2;
    const logMod = Math.log(modulusSq) * 0.5;
    if (logMod <= 0) {
      return i;
    }

    const nu = Math.log(logMod) - logLogEscape;
    const smooth = i + 1 - nu / log2;
    return Math.max(0, smooth);
  }
}
