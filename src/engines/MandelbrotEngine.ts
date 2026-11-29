import type { FractalEngine, FractalParams } from './types';

export class MandelbrotEngine implements FractalEngine {
  getName(): string {
    return 'Mandelbrot Set';
  }

  getDescription(): string {
    return 'The iconic boundary of complex dynamics defined by z = z^n + c, with smooth log-log escape coloring.';
  }

  getDefaultCenter(): { x: number; y: number } {
    return { x: -0.5, y: 0.0 };
  }

  getDefaultZoom(): number {
    return 1.0;
  }

  /**
   * Computes the smooth escape value for point (x, y).
   * Returns smooth iteration count >= 0 if point escapes, or -1 if in set.
   */
  compute(x: number, y: number, params: FractalParams): number {
    const maxIter = params.maxIterations;
    const power = params.power && params.power > 0 ? params.power : 2;
    const escapeRadius = params.escapeRadius || 4.0;
    const escapeRadiusSq = escapeRadius * escapeRadius;

    // Fast Cardioid and Period-2 Bulb early bailout for classic p=2
    if (power === 2) {
      const q = (x - 0.25) * (x - 0.25) + y * y;
      if (q * (q + (x - 0.25)) <= 0.25 * y * y) {
        return -1;
      }
      if ((x + 1) * (x + 1) + y * y <= 0.0625) {
        return -1;
      }
    }

    let zr = 0.0;
    let zi = 0.0;
    let zr2 = 0.0;
    let zi2 = 0.0;
    let i = 0;

    const logPower = Math.log(power);
    const logLogEscape = Math.log(Math.log(escapeRadius));

    if (power === 2) {
      // Optimized standard quadratic iteration z = z^2 + c
      while (zr2 + zi2 <= escapeRadiusSq && i < maxIter) {
        zi = 2.0 * zr * zi + y;
        zr = zr2 - zi2 + x;
        zr2 = zr * zr;
        zi2 = zi * zi;
        i++;
      }
    } else {
      // Generalized Multibrot iteration z = z^n + c using polar coordinates
      while (zr2 + zi2 <= escapeRadiusSq && i < maxIter) {
        const r = Math.sqrt(zr2 + zi2);
        const theta = Math.atan2(zi, zr);
        const rPow = Math.pow(r, power);
        zr = rPow * Math.cos(power * theta) + x;
        zi = rPow * Math.sin(power * theta) + y;
        zr2 = zr * zr;
        zi2 = zi * zi;
        i++;
      }
    }

    if (i >= maxIter) {
      return -1; // Interior point
    }

    // Continuous smooth coloring log-log formula
    const modulusSq = zr2 + zi2;
    const logMod = Math.log(modulusSq) * 0.5;
    if (logMod <= 0) {
      return i;
    }

    const nu = Math.log(logMod) - logLogEscape;
    const smooth = i + 1 - nu / logPower;
    return Math.max(0, smooth);
  }
}
