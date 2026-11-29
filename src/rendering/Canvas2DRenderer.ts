import {
  type Canvas2DRendererOptions,
  type FractalParams,
  FractalType,
  type RendererInterface,
  type RenderStats,
} from './types';
import { calculateViewportBounds } from '../utils/math';
import { getColorFromPalette, smoothColor } from '../utils/color';

/**
 * High-performance 2D Canvas Fractal Renderer.
 * Utilizes direct 32-bit Uint32Array pixel buffer manipulation for maximum throughput.
 */
export class Canvas2DRenderer implements RendererInterface {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private imageData: ImageData | null = null;
  private pixelBuffer: Uint32Array | null = null;

  private stats: RenderStats = {
    renderTime: 0,
    pixelsRendered: 0,
    iterationsComputed: 0,
  };

  private options: Required<Canvas2DRendererOptions>;

  constructor(options: Canvas2DRendererOptions = {}) {
    this.options = {
      enableSmoothColoring: options.enableSmoothColoring ?? true,
      supersampling: options.supersampling ?? 1,
    };
  }

  public init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', {
      alpha: false,
      desynchronized: true,
      willReadFrequently: false,
    });

    if (!ctx) {
      throw new Error('Canvas2DRenderer: Unable to acquire 2D rendering context.');
    }

    this.ctx = ctx;
    this.allocateBuffer(canvas.width, canvas.height);
  }

  public resize(width: number, height: number): void {
    if (!this.canvas) return;
    const validWidth = Math.max(1, Math.floor(width));
    const validHeight = Math.max(1, Math.floor(height));

    if (this.canvas.width !== validWidth || this.canvas.height !== validHeight) {
      this.canvas.width = validWidth;
      this.canvas.height = validHeight;
      this.allocateBuffer(validWidth, validHeight);
    }
  }

  private allocateBuffer(width: number, height: number): void {
    if (!this.ctx) return;
    this.imageData = this.ctx.createImageData(width, height);
    this.pixelBuffer = new Uint32Array(this.imageData.data.buffer);
  }

  public render(params: FractalParams): void {
    if (!this.canvas || !this.ctx || !this.imageData || !this.pixelBuffer) {
      return;
    }

    const startTime = performance.now();
    const width = this.canvas.width;
    const height = this.canvas.height;
    const totalPixels = width * height;

    const bounds = calculateViewportBounds(params.center, params.zoom, width, height);
    const stepX = (bounds.xMax - bounds.xMin) / width;
    const stepY = (bounds.yMax - bounds.yMin) / height;

    let totalIterations = 0;
    const buffer = this.pixelBuffer;
    const maxIter = params.maxIterations;
    const escapeRadius = params.escapeRadius;
    const escapeRadiusSq = escapeRadius * escapeRadius;
    const power = params.power || 2;
    const type = params.type;
    const palette = params.colorScheme;
    const useSmooth = this.options.enableSmoothColoring;

    // Palette cache for integer iterations (pre-quantized 1024 discrete colors for high speed)
    const LUT_SIZE = 1024;
    const colorLut = new Uint32Array(LUT_SIZE);
    for (let k = 0; k < LUT_SIZE; k++) {
      const [r, g, b] = getColorFromPalette(k / LUT_SIZE, palette);
      // 0xAABBGGRR for little-endian Uint32
      colorLut[k] = (255 << 24) | (b << 16) | (g << 8) | r;
    }

    // Deep cosmic interior color
    const interiorColor = (255 << 24) | (8 << 16) | (4 << 8) | 3;

    // Pixel scan loop
    let pixelIndex = 0;
    let currIm = bounds.yMax;

    for (let py = 0; py < height; py++) {
      let currRe = bounds.xMin;

      for (let px = 0; px < width; px++) {
        let iter = 0;
        let smoothIter = -1;
        let escaped = false;
        let zRe = 0;
        let zIm = 0;

        switch (type) {
          case FractalType.Mandelbrot: {
            if (power === 2) {
              const q = (currRe - 0.25) * (currRe - 0.25) + currIm * currIm;
              if (
                q * (q + (currRe - 0.25)) <= 0.25 * currIm * currIm ||
                (currRe + 1.0) * (currRe + 1.0) + currIm * currIm <= 0.0625
              ) {
                iter = maxIter;
                break;
              }
            }

            zRe = 0;
            zIm = 0;
            let zReSq = 0;
            let zImSq = 0;

            if (power === 2) {
              while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
                zIm = 2.0 * zRe * zIm + currIm;
                zRe = zReSq - zImSq + currRe;
                zReSq = zRe * zRe;
                zImSq = zIm * zIm;
                iter++;
              }
            } else {
              while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
                const r = Math.sqrt(zReSq + zImSq);
                const theta = Math.atan2(zIm, zRe);
                const rPow = Math.pow(r, power);
                zRe = rPow * Math.cos(power * theta) + currRe;
                zIm = rPow * Math.sin(power * theta) + currIm;
                zReSq = zRe * zRe;
                zImSq = zIm * zIm;
                iter++;
              }
            }

            if (iter < maxIter) {
              escaped = true;
              smoothIter = useSmooth
                ? smoothColor(iter, zRe, zIm, maxIter, escapeRadius, power)
                : iter;
            }
            break;
          }

          case FractalType.Julia: {
            const cr = params.juliaConstant ? params.juliaConstant.re : -0.7;
            const ci = params.juliaConstant ? params.juliaConstant.im : 0.27015;

            zRe = currRe;
            zIm = currIm;
            let zReSq = zRe * zRe;
            let zImSq = zIm * zIm;

            if (power === 2) {
              while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
                zIm = 2.0 * zRe * zIm + ci;
                zRe = zReSq - zImSq + cr;
                zReSq = zRe * zRe;
                zImSq = zIm * zIm;
                iter++;
              }
            } else {
              while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
                const r = Math.sqrt(zReSq + zImSq);
                const theta = Math.atan2(zIm, zRe);
                const rPow = Math.pow(r, power);
                zRe = rPow * Math.cos(power * theta) + cr;
                zIm = rPow * Math.sin(power * theta) + ci;
                zReSq = zRe * zRe;
                zImSq = zIm * zIm;
                iter++;
              }
            }

            if (iter < maxIter) {
              escaped = true;
              smoothIter = useSmooth
                ? smoothColor(iter, zRe, zIm, maxIter, escapeRadius, power)
                : iter;
            }
            break;
          }

          case FractalType.BurningShip: {
            zRe = 0;
            zIm = 0;
            let zReSq = 0;
            let zImSq = 0;

            while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
              zIm = 2.0 * Math.abs(zRe * zIm) + currIm;
              zRe = zReSq - zImSq + currRe;
              zReSq = zRe * zRe;
              zImSq = zIm * zIm;
              iter++;
            }

            if (iter < maxIter) {
              escaped = true;
              smoothIter = useSmooth
                ? smoothColor(iter, zRe, zIm, maxIter, escapeRadius, 2)
                : iter;
            }
            break;
          }

          case FractalType.Tricorn: {
            zRe = 0;
            zIm = 0;
            let zReSq = 0;
            let zImSq = 0;

            while (zReSq + zImSq <= escapeRadiusSq && iter < maxIter) {
              zIm = -2.0 * zRe * zIm + currIm;
              zRe = zReSq - zImSq + currRe;
              zReSq = zRe * zRe;
              zImSq = zIm * zIm;
              iter++;
            }

            if (iter < maxIter) {
              escaped = true;
              smoothIter = useSmooth
                ? smoothColor(iter, zRe, zIm, maxIter, escapeRadius, 2)
                : iter;
            }
            break;
          }

          case FractalType.Newton: {
            zRe = currRe;
            zIm = currIm;
            const toleranceSq = 1e-8;

            while (iter < maxIter) {
              const r2 = zRe * zRe;
              const i2 = zIm * zIm;
              const denom = 3.0 * ((r2 - i2) * (r2 - i2) + 4.0 * r2 * i2);
              if (denom === 0) break;

              const z3Re = zRe * (r2 - 3.0 * i2);
              const z3Im = zIm * (3.0 * r2 - i2);

              const numRe = 2.0 * z3Re + 1.0;
              const numIm = 2.0 * z3Im;

              const dRe = 3.0 * (r2 - i2);
              const dIm = 6.0 * zRe * zIm;
              const dMagSq = dRe * dRe + dIm * dIm;

              const nextRe = (numRe * dRe + numIm * dIm) / dMagSq;
              const nextIm = (numIm * dRe - numRe * dIm) / dMagSq;

              const diffRe = nextRe - zRe;
              const diffIm = nextIm - zIm;
              zRe = nextRe;
              zIm = nextIm;
              iter++;

              if (diffRe * diffRe + diffIm * diffIm < toleranceSq) {
                escaped = true;
                break;
              }
            }

            if (escaped) {
              let rootAngle = Math.atan2(zIm, zRe);
              if (rootAngle < 0) rootAngle += 2 * Math.PI;
              const phase = rootAngle / (2 * Math.PI);
              smoothIter = iter * 2.0 + phase * 10.0;
            }
            break;
          }

          case FractalType.Phoenix: {
            const pRe = params.juliaConstant?.re ?? 0.5667;
            const pIm = params.juliaConstant?.im ?? -0.5;

            zRe = currRe;
            zIm = currIm;
            let prevRe = 0;
            let prevIm = 0;

            while (zRe * zRe + zIm * zIm <= escapeRadiusSq && iter < maxIter) {
              const nextRe = zRe * zRe - zIm * zIm + pRe + pIm * prevRe;
              const nextIm = 2.0 * zRe * zIm + pIm * prevIm;
              prevRe = zRe;
              prevIm = zIm;
              zRe = nextRe;
              zIm = nextIm;
              iter++;
            }

            if (iter < maxIter) {
              escaped = true;
              smoothIter = useSmooth
                ? smoothColor(iter, zRe, zIm, maxIter, escapeRadius, 2)
                : iter;
            }
            break;
          }
        }

        totalIterations += iter;

        if (!escaped || smoothIter < 0) {
          buffer[pixelIndex++] = interiorColor;
        } else {
          const frequency = 0.035;
          const t = (smoothIter * frequency) % 1.0;
          const lutIndex = Math.min(LUT_SIZE - 1, Math.max(0, Math.floor(t * LUT_SIZE)));
          buffer[pixelIndex++] = colorLut[lutIndex];
        }

        currRe += stepX;
      }

      currIm -= stepY;
    }

    this.ctx.putImageData(this.imageData, 0, 0);

    const endTime = performance.now();
    this.stats = {
      renderTime: Math.round((endTime - startTime) * 100) / 100,
      pixelsRendered: totalPixels,
      iterationsComputed: totalIterations,
    };
  }

  public getStats(): RenderStats {
    return { ...this.stats };
  }

  public destroy(): void {
    this.canvas = null;
    this.ctx = null;
    this.imageData = null;
    this.pixelBuffer = null;
  }
}
