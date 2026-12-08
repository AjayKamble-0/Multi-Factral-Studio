/// <reference lib="webworker" />
import { BarnsleyFernEngine } from '../engines/2d/BarnsleyFernEngine';
import { LSystemEngine, type LSystemRule } from '../engines/2d/LSystemEngine';
import { SierpinskiTriangleEngine } from '../engines/2d/SierpinskiTriangleEngine';
import { getColorRgb } from '../engines/colorSchemes';
import { getEngine } from '../engines/EngineRegistry';
import { NDimensionalEngine, type NDimParams, type NDimSliceBounds } from '../engines/nd/NDimensionalEngine';
import type { FractalParams } from '../engines/types';

export type WorkerRequest =
  | {
      type: 'render_2d_escape';
      jobId: number;
      width: number;
      height: number;
      params: FractalParams;
    }
  | {
      type: 'compute_nd_slice';
      jobId: number;
      bounds: NDimSliceBounds;
      width: number;
      height: number;
      params: NDimParams;
    }
  | {
      type: 'compute_ifs_points';
      jobId: number;
      kind: 'barnsley_fern' | 'sierpinski_triangle';
      numPoints: number;
    }
  | {
      type: 'compute_lsystem';
      jobId: number;
      axiom: string;
      rules: LSystemRule;
      iterations: number;
      angle: number;
      stepLength: number;
    };

export type WorkerResponse =
  | {
      type: 'progress';
      jobId: number;
      percent: number;
    }
  | {
      type: 'render_2d_escape_done';
      jobId: number;
      width: number;
      height: number;
      buffer: ArrayBuffer;
      durationMs: number;
    }
  | {
      type: 'compute_nd_slice_done';
      jobId: number;
      width: number;
      height: number;
      data: Float32Array;
      durationMs: number;
    }
  | {
      type: 'compute_ifs_points_done';
      jobId: number;
      points: Array<{ x: number; y: number }>;
      durationMs: number;
    }
  | {
      type: 'compute_lsystem_done';
      jobId: number;
      segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
      expandedLength: number;
      durationMs: number;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
    };

let latestJobId = 0;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  latestJobId = Math.max(latestJobId, req.jobId);

  try {
    switch (req.type) {
      case 'render_2d_escape': {
        const t0 = performance.now();
        const { width, height, params, jobId } = req;
        const engine = getEngine(params.type);
        const buf = new Uint8ClampedArray(width * height * 4);

        const minDim = Math.min(width, height);
        const viewScale = 3.0 / params.zoom;
        const maxIter = params.maxIterations;
        const schemeId = params.colorScheme;
        const useSmooth = params.smoothColoring !== false;
        const colorAdjustments = {
          phaseShift: params.phaseShift,
          brightness: params.brightness,
          contrast: params.contrast,
          backgroundColor: params.backgroundColor,
          customGradient: params.customGradient,
        };

        let pixelIdx = 0;
        const reportEvery = Math.max(16, Math.floor(height / 8));

        for (let py = 0; py < height; py++) {
          // Cooperative cancellation check if a newer job arrived
          if (jobId < latestJobId) return;

          const cy = params.centerY + (height * 0.5 - py) * (viewScale / minDim);
          for (let px = 0; px < width; px++) {
            const cx = params.centerX + (px - width * 0.5) * (viewScale / minDim);
            const rawIter = engine.compute(cx, cy, params);
            const inSet = rawIter < 0;
            const iterVal = inSet ? rawIter : useSmooth ? rawIter : Math.floor(rawIter);
            const [r, g, b] = getColorRgb(schemeId, iterVal, maxIter, inSet, colorAdjustments);

            buf[pixelIdx] = r;
            buf[pixelIdx + 1] = g;
            buf[pixelIdx + 2] = b;
            buf[pixelIdx + 3] = 255;
            pixelIdx += 4;
          }

          if (py % reportEvery === 0 && py > 0) {
            self.postMessage({
              type: 'progress',
              jobId,
              percent: Math.round((py / height) * 100),
            } satisfies WorkerResponse);
          }
        }

        const durationMs = performance.now() - t0;
        const msg: WorkerResponse = {
          type: 'render_2d_escape_done',
          jobId,
          width,
          height,
          buffer: buf.buffer,
          durationMs,
        };
        self.postMessage(msg, [buf.buffer]);
        break;
      }

      case 'compute_nd_slice': {
        const t0 = performance.now();
        const ndEngine = new NDimensionalEngine();
        const res = ndEngine.compute2DSlice(req.bounds, req.width, req.height, req.params);
        const durationMs = performance.now() - t0;
        const msg: WorkerResponse = {
          type: 'compute_nd_slice_done',
          jobId: req.jobId,
          width: res.width,
          height: res.height,
          data: res.data,
          durationMs,
        };
        self.postMessage(msg, [res.data.buffer]);
        break;
      }

      case 'compute_ifs_points': {
        const t0 = performance.now();
        const points =
          req.kind === 'barnsley_fern'
            ? new BarnsleyFernEngine().generatePoints(req.numPoints)
            : new SierpinskiTriangleEngine().generatePoints(req.numPoints);
        const durationMs = performance.now() - t0;
        self.postMessage({
          type: 'compute_ifs_points_done',
          jobId: req.jobId,
          points,
          durationMs,
        } satisfies WorkerResponse);
        break;
      }

      case 'compute_lsystem': {
        const t0 = performance.now();
        const lsys = new LSystemEngine();
        const expanded = lsys.expand(req.axiom, req.rules, req.iterations);
        const segments = lsys.interpret(expanded, req.angle, req.stepLength);
        const durationMs = performance.now() - t0;
        self.postMessage({
          type: 'compute_lsystem_done',
          jobId: req.jobId,
          segments,
          expandedLength: expanded.length,
          durationMs,
        } satisfies WorkerResponse);
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      jobId: req.jobId,
      message: err instanceof Error ? err.message : 'Worker computation failed',
    } satisfies WorkerResponse);
  }
};
