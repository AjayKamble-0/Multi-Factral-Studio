import { evaluateFormulaAST, type ComplexValue, type ParsedFormula } from '../command/FormulaInterpreter';
import { CantorSetEngine } from '../engines/1d/CantorSetEngine';
import { DragonCurveEngine } from '../engines/2d/DragonCurveEngine';
import { FractalTreeEngine } from '../engines/2d/FractalTreeEngine';
import { KochSnowflakeEngine } from '../engines/2d/KochSnowflakeEngine';
import { SierpinskiCarpetEngine } from '../engines/2d/SierpinskiCarpetEngine';
import { SierpinskiTriangleEngine } from '../engines/2d/SierpinskiTriangleEngine';
import { getColorRgb } from '../engines/colorSchemes';
import type { Dimension } from '../engines/dimensions';
import { getEngine } from '../engines/EngineRegistry';
import type { FractalParams } from '../engines/types';

export const VECTOR_COMPATIBLE_ALGORITHMS = new Set<string>([
  'cantor_set',
  'koch_snowflake',
  'dragon_curve',
  'fractal_tree',
  'sierpinski_carpet',
  'sierpinski_triangle',
]);

export interface StudioConfigSnapshot {
  version: number;
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  customFormula?: string | null;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCurrentCanvasPNG(filename: string): boolean {
  const canvas = document.querySelector('canvas');
  if (!canvas) return false;
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
    return true;
  } catch {
    return false;
  }
}

/**
 * Renders a fresh high-resolution PNG offscreen for 2D escape-time fractals or custom formulas.
 * For WebGL-only 3D/4D canvases, scales the active canvas cleanly.
 */
export function exportHighResPNG(
  dimension: Dimension,
  algorithmId: string,
  params: FractalParams,
  width: number,
  height: number,
  activeFormula: ParsedFormula | null,
  filename: string,
): boolean {
  const isEscape2D =
    dimension === '2d' &&
    (algorithmId === 'mandelbrot' ||
      algorithmId === 'julia' ||
      algorithmId === 'burning_ship' ||
      algorithmId === 'tricorn');

  if (!isEscape2D && !activeFormula) {
    // Capture and upscale existing canvas
    const src = document.querySelector('canvas');
    if (!src) return false;
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(src, 0, 0, width, height);
    offscreen.toBlob((blob) => {
      if (blob) triggerDownload(blob, filename);
    }, 'image/png');
    return true;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d', { alpha: false });
  if (!ctx) return false;

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;
  const minDim = Math.min(width, height);
  const viewScale = (activeFormula ? 3.5 : 3.0) / params.zoom;
  const maxIter = params.maxIterations;
  const escapeRadius = params.escapeRadius ?? 4.0;
  const rSqLimit = escapeRadius * escapeRadius;
  const useSmooth = params.smoothColoring !== false;
  const adj = {
    phaseShift: params.phaseShift,
    brightness: params.brightness,
    contrast: params.contrast,
    backgroundColor: params.backgroundColor,
    customGradient: params.customGradient,
  };
  const engine = activeFormula ? null : getEngine(params.type);

  let idx = 0;
  for (let py = 0; py < height; py++) {
    const cy = params.centerY + (height * 0.5 - py) * (viewScale / minDim);
    for (let px = 0; px < width; px++) {
      const cx = params.centerX + (px - width * 0.5) * (viewScale / minDim);

      let rawIter = -1;
      if (activeFormula) {
        let z: ComplexValue = { re: 0, im: 0 };
        const c: ComplexValue = { re: cx, im: cy };
        let escaped = false;
        let iter = 0;
        let magSq = 0;
        for (iter = 0; iter < maxIter; iter++) {
          z = evaluateFormulaAST(activeFormula.ast, z, c);
          magSq = z.re * z.re + z.im * z.im;
          if (!Number.isFinite(magSq) || magSq > rSqLimit) {
            escaped = true;
            break;
          }
        }
        if (escaped) {
          const logZn = Math.log(Math.max(magSq, 1.0001)) * 0.5;
          const nu = Math.log(Math.max(logZn / Math.LN2, 1e-6)) / Math.LN2;
          rawIter = Math.max(0, iter + 1 - nu);
        }
      } else if (engine) {
        rawIter = engine.compute(cx, cy, params);
      }

      const inSet = rawIter < 0;
      const iterVal = inSet ? rawIter : useSmooth ? rawIter : Math.floor(rawIter);
      const [r, g, b] = getColorRgb(params.colorScheme, iterVal, maxIter, inSet, adj);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
      idx += 4;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  offscreen.toBlob((blob) => {
    if (blob) triggerDownload(blob, filename);
  }, 'image/png');
  return true;
}

/**
 * Generates authentic vector SVG geometry for mathematically vector-compatible fractals.
 * Raster-only fractals are rejected honestly.
 */
export function exportVectorSVG(
  algorithmId: string,
  filename: string,
): { ok: boolean; error?: string } {
  if (!VECTOR_COMPATIBLE_ALGORITHMS.has(algorithmId)) {
    return {
      ok: false,
      error: `"${algorithmId}" is a raster/ray-marched fractal and cannot be exported as true vector SVG. Use High-Res PNG instead.`,
    };
  }

  const width = 1000;
  const height = 1000;
  const pad = 60;
  const elements: string[] = [];

  if (algorithmId === 'cantor_set') {
    const engine = new CantorSetEngine();
    const maxDepth = 7;
    const rowH = (height - 2 * pad) / (maxDepth + 1);
    for (let d = 0; d <= maxDepth; d++) {
      const intervals = engine.computeIntervals(d);
      const y = pad + d * rowH;
      for (const [s, e] of intervals) {
        const x = pad + s * (width - 2 * pad);
        const w = Math.max(0.5, (e - s) * (width - 2 * pad));
        elements.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${(rowH * 0.55).toFixed(2)}" fill="#06b6d4" />`);
      }
    }
  } else if (algorithmId === 'sierpinski_carpet') {
    const squares = new SierpinskiCarpetEngine().generateSquares(4);
    const span = width - 2 * pad;
    for (const sq of squares) {
      const x = pad + sq.x * span;
      const y = pad + sq.y * span;
      const s = sq.size * span;
      elements.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" fill="#22d3ee" />`);
    }
  } else if (algorithmId === 'sierpinski_triangle') {
    const tris = new SierpinskiTriangleEngine().generateTriangles(6);
    const scale = width - 2 * pad;
    for (const t of tris) {
      const pts = `${(pad + t.ax * scale).toFixed(2)},${(height - pad - t.ay * scale).toFixed(2)} ${(pad + t.bx * scale).toFixed(2)},${(height - pad - t.by * scale).toFixed(2)} ${(pad + t.cx * scale).toFixed(2)},${(height - pad - t.cy * scale).toFixed(2)}`;
      elements.push(`<polygon points="${pts}" fill="#a855f7" />`);
    }
  } else {
    let segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    if (algorithmId === 'koch_snowflake') {
      segments = new KochSnowflakeEngine().generateSegments(4);
    } else if (algorithmId === 'dragon_curve') {
      segments = new DragonCurveEngine().generateSegments(11);
    } else if (algorithmId === 'fractal_tree') {
      segments = new FractalTreeEngine().generateBranches({
        branchAngle: 25,
        lengthRatio: 0.72,
        maxDepth: 10,
      });
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const seg of segments) {
      if (seg.x1 < minX) minX = seg.x1;
      if (seg.x2 < minX) minX = seg.x2;
      if (seg.x1 > maxX) maxX = seg.x1;
      if (seg.x2 > maxX) maxX = seg.x2;
      if (seg.y1 < minY) minY = seg.y1;
      if (seg.y2 < minY) minY = seg.y2;
      if (seg.y1 > maxY) maxY = seg.y1;
      if (seg.y2 > maxY) maxY = seg.y2;
    }
    const span = Math.max(maxX - minX, maxY - minY, 1e-6);
    const scale = (width - 2 * pad) / span;
    const ox = pad + ((width - 2 * pad) - (maxX - minX) * scale) * 0.5;
    const oy = pad + ((height - 2 * pad) - (maxY - minY) * scale) * 0.5;

    for (const seg of segments) {
      const x1 = ox + (seg.x1 - minX) * scale;
      const y1 = height - (oy + (seg.y1 - minY) * scale);
      const x2 = ox + (seg.x2 - minX) * scale;
      const y2 = height - (oy + (seg.y2 - minY) * scale);
      elements.push(
        `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="#22d3ee" stroke-width="1.2" stroke-linecap="round" />`,
      );
    }
  }

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `<rect width="100%" height="100%" fill="#09090b" />`,
    ...elements,
    `</svg>`,
  ].join('\n');

  triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
  return { ok: true };
}

export function exportConfigJSON(snapshot: StudioConfigSnapshot, filename: string): void {
  const json = JSON.stringify(snapshot, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), filename);
}
