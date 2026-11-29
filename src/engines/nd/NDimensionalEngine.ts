/**
 * N-Dimensional Mandelbrot Engine
 *
 * Generalizes the complex Mandelbrot recurrence z_{n+1} = z_n^p + c to
 * arbitrary Euclidean dimension N >= 2 using hyperspherical polar coordinates
 * (White–Nylander generalization):
 *
 *   theta_1 = atan2(z_1, z_0)
 *   theta_k = atan2(z_k, sqrt(z_0^2 + ... + z_{k-1}^2))   for k = 2 .. N-1
 *   r       = sqrt(z_0^2 + ... + z_{N-1}^2)
 *
 * Raising z to power p scales r -> r^p and multiplies all (N - 1) angles by p:
 *   z^p_k = r^p * (prod_{j=k+1}^{N-1} cos(p * theta_j)) * sin(p * theta_k)  (k >= 1)
 *   z^p_0 = r^p * (prod_{j=1}^{N-1} cos(p * theta_j))
 *
 * When theta_2 = ... = theta_{N-1} = 0 (slicing along dimensions 0 and 1 with zero
 * offsets in higher dimensions), this reduces identically to the classic 2D
 * Mandelbrot / Multibrot set.
 */

export interface NDimParams {
  /** Number of spatial dimensions (N >= 2). */
  dimensions: number;
  /** Exponent p in z^p + c (typically 2 to 8). */
  power: number;
  /** Maximum escape-time iterations. */
  maxIterations: number;
  /** Escape radius threshold. */
  bailout: number;
  /** Pair of dimension indices [axisX, axisY] spanning the 2D cross-section plane. */
  sliceAxes: [number, number];
  /** Coordinate offsets along all N dimensions; dimensions not in sliceAxes remain fixed. */
  sliceOffsets: number[];
  /** Optional Julia seed vector in R^N; if provided, iterates z_0 = point, c = juliaC. */
  juliaC?: number[];
}

export interface NDimEvalResult {
  inSet: boolean;
  iterations: number;
  /** Continuous smooth escape iteration count (-1 for interior points). */
  smoothIterations: number;
  finalRadius: number;
}

export interface NDimSliceBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface NDimSliceResult {
  width: number;
  height: number;
  /** Smooth iteration buffer of length width * height (-1 indicates interior). */
  data: Float32Array;
  dimensions: number;
  sliceAxes: [number, number];
}

export class NDimensionalEngine {
  /**
   * Computes z^power in R^N using hyperspherical polar coordinates.
   * Writes the result into `out` (or allocates a new Float64Array if omitted).
   */
  powerStep(
    z: Float64Array | readonly number[],
    power: number,
    out?: Float64Array,
    angleScratch?: Float64Array,
  ): Float64Array {
    const n = z.length;
    const result = out ?? new Float64Array(n);

    if (n === 0) {
      return result;
    }

    if (n === 1) {
      const val = z[0];
      if (val === 0) {
        result[0] = 0;
      } else if (Number.isInteger(power)) {
        result[0] = Math.pow(val, power);
      } else {
        result[0] = Math.sign(val) * Math.pow(Math.abs(val), power);
      }
      return result;
    }

    const angles = angleScratch ?? new Float64Array(n);

    // Partial Euclidean norm from dimension 0..k
    let partialNorm = Math.hypot(z[0], z[1]);
    if (partialNorm === 0 && n === 2) {
      result.fill(0);
      return result;
    }

    angles[1] = Math.atan2(z[1], z[0]);

    for (let k = 2; k < n; k++) {
      const zk = z[k];
      angles[k] = Math.atan2(zk, partialNorm);
      partialNorm = Math.hypot(partialNorm, zk);
    }

    const r = partialNorm;
    if (r < 1e-15) {
      result.fill(0);
      return result;
    }

    let acc = Math.pow(r, power);
    for (let k = n - 1; k >= 1; k--) {
      const scaledAngle = power * angles[k];
      result[k] = acc * Math.sin(scaledAngle);
      acc *= Math.cos(scaledAngle);
    }
    result[0] = acc;

    return result;
  }

  /**
   * Evaluates a single point in R^N under the N-dimensional Mandelbrot (or Julia) iteration.
   */
  computePoint(
    point: readonly number[] | Float64Array,
    params: Pick<NDimParams, 'dimensions' | 'power' | 'maxIterations' | 'bailout' | 'juliaC'>,
  ): NDimEvalResult {
    const dim = Math.max(2, Math.floor(params.dimensions));
    const power = Math.max(1.001, params.power);
    const maxIter = Math.max(1, Math.floor(params.maxIterations));
    const bailout = Math.max(1.01, params.bailout);
    const bailoutSq = bailout * bailout;

    const z = new Float64Array(dim);
    const c = new Float64Array(dim);
    const next = new Float64Array(dim);
    const angles = new Float64Array(dim);

    if (params.juliaC) {
      for (let d = 0; d < dim; d++) {
        z[d] = d < point.length ? point[d] : 0;
        c[d] = d < params.juliaC.length ? params.juliaC[d] : 0;
      }
    } else {
      for (let d = 0; d < dim; d++) {
        c[d] = d < point.length ? point[d] : 0;
      }
    }

    return this.iteratePoint(z, c, next, angles, dim, power, maxIter, bailout, bailoutSq);
  }

  /**
   * Computes a 2D cross-section of the N-dimensional Mandelbrot (or Julia) set
   * along the hyperplane defined by `params.sliceAxes` and `params.sliceOffsets`.
   */
  compute2DSlice(
    bounds: NDimSliceBounds,
    width: number,
    height: number,
    params: NDimParams,
  ): NDimSliceResult {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const dim = Math.max(2, Math.floor(params.dimensions));
    const power = Math.max(1.001, params.power);
    const maxIter = Math.max(1, Math.floor(params.maxIterations));
    const bailout = Math.max(1.01, params.bailout);
    const bailoutSq = bailout * bailout;

    const axisX = Math.max(0, Math.min(dim - 1, Math.floor(params.sliceAxes[0])));
    const axisY = Math.max(0, Math.min(dim - 1, Math.floor(params.sliceAxes[1])));

    const data = new Float32Array(w * h);

    // Pre-allocated scratch buffers so the pixel loop produces zero heap garbage
    const z = new Float64Array(dim);
    const c = new Float64Array(dim);
    const next = new Float64Array(dim);
    const angles = new Float64Array(dim);
    const baseOffsets = new Float64Array(dim);
    const juliaVec = params.juliaC ? new Float64Array(dim) : null;

    for (let d = 0; d < dim; d++) {
      baseOffsets[d] = d < params.sliceOffsets.length ? params.sliceOffsets[d] : 0;
      if (juliaVec && params.juliaC) {
        juliaVec[d] = d < params.juliaC.length ? params.juliaC[d] : 0;
      }
    }

    const spanX = bounds.xMax - bounds.xMin;
    const spanY = bounds.yMax - bounds.yMin;
    const logEscape = Math.log(Math.max(bailout, 1.0001));
    const logPower = Math.log(power);

    let idx = 0;
    for (let py = 0; py < h; py++) {
      const wy = bounds.yMax - ((py + 0.5) / h) * spanY;
      for (let px = 0; px < w; px++) {
        const wx = bounds.xMin + ((px + 0.5) / w) * spanX;

        if (juliaVec) {
          z.set(baseOffsets);
          z[axisX] = wx;
          if (axisY !== axisX) z[axisY] = wy;
          c.set(juliaVec);
        } else {
          z.fill(0);
          c.set(baseOffsets);
          c[axisX] = wx;
          if (axisY !== axisX) c[axisY] = wy;
        }

        data[idx++] = this.iterateSmooth(
          z,
          c,
          next,
          angles,
          dim,
          power,
          maxIter,
          bailoutSq,
          logEscape,
          logPower,
        );
      }
    }

    return {
      width: w,
      height: h,
      data,
      dimensions: dim,
      sliceAxes: [axisX, axisY],
    };
  }

  /**
   * Creates a zero-initialized (or uniform-filled) offset vector of length `dimensions`.
   */
  createDefaultOffsets(dimensions: number, fill = 0): number[] {
    const dim = Math.max(2, Math.floor(dimensions));
    return Array.from({ length: dim }, () => fill);
  }

  getName(): string {
    return 'N-Dimensional Mandelbrot';
  }

  getDescription(): string {
    return (
      'Generalizes the Mandelbrot recurrence z_{n+1} = z_n^p + c to arbitrary dimension N ' +
      'using hyperspherical polar coordinates. By slicing along any two axes while holding ' +
      'the remaining N − 2 coordinates fixed, rich higher-dimensional cross-sections emerge.'
    );
  }

  private iteratePoint(
    z: Float64Array,
    c: Float64Array,
    next: Float64Array,
    angles: Float64Array,
    dim: number,
    power: number,
    maxIter: number,
    bailout: number,
    bailoutSq: number,
  ): NDimEvalResult {
    const logEscape = Math.log(Math.max(bailout, 1.0001));
    const logPower = Math.log(power);

    let rSq = 0;
    for (let d = 0; d < dim; d++) {
      rSq += z[d] * z[d];
    }

    for (let iter = 0; iter < maxIter; iter++) {
      if (rSq > bailoutSq) {
        const finalRadius = Math.sqrt(rSq);
        const logMod = 0.5 * Math.log(rSq);
        const smoothIterations =
          logMod > 0 ? Math.max(0, iter + 1 - (Math.log(logMod) - Math.log(logEscape)) / logPower) : iter;
        return {
          inSet: false,
          iterations: iter,
          smoothIterations,
          finalRadius,
        };
      }

      this.powerStep(z, power, next, angles);
      rSq = 0;
      for (let d = 0; d < dim; d++) {
        const val = next[d] + c[d];
        z[d] = val;
        rSq += val * val;
      }
    }

    return {
      inSet: true,
      iterations: maxIter,
      smoothIterations: -1,
      finalRadius: Math.sqrt(rSq),
    };
  }

  private iterateSmooth(
    z: Float64Array,
    c: Float64Array,
    next: Float64Array,
    angles: Float64Array,
    dim: number,
    power: number,
    maxIter: number,
    bailoutSq: number,
    logEscape: number,
    logPower: number,
  ): number {
    let rSq = 0;
    for (let d = 0; d < dim; d++) {
      rSq += z[d] * z[d];
    }

    for (let iter = 0; iter < maxIter; iter++) {
      if (rSq > bailoutSq) {
        const logMod = 0.5 * Math.log(rSq);
        if (logMod <= 0) {
          return iter;
        }
        const nu = (Math.log(logMod) - Math.log(logEscape)) / logPower;
        return Math.max(0, iter + 1 - nu);
      }

      this.powerStep(z, power, next, angles);
      rSq = 0;
      for (let d = 0; d < dim; d++) {
        const val = next[d] + c[d];
        z[d] = val;
        rSq += val * val;
      }
    }

    return -1;
  }
}
