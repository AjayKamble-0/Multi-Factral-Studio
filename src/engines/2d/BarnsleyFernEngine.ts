/**
 * Barnsley Fern Engine
 *
 * Generates points of the Barnsley fern using an Iterated Function System (IFS)
 * with four affine transformations, selected stochastically according to their
 * assigned probabilities.
 *
 * The resulting attractor closely resembles a Black Spleenwort fern
 * (Asplenium adiantum-nigrum).
 */

interface AffineTransform {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  probability: number;
}

/** The four canonical Barnsley fern IFS transformations. */
const FERN_TRANSFORMS: readonly AffineTransform[] = [
  // f1: Stem (maps to the base of the stem)
  { a: 0, b: 0, c: 0, d: 0.16, e: 0, f: 0, probability: 0.01 },
  // f2: Successively smaller leaflets
  { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0, f: 1.6, probability: 0.85 },
  // f3: Largest left-hand leaflet
  { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0, f: 1.6, probability: 0.07 },
  // f4: Largest right-hand leaflet
  { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0, f: 0.44, probability: 0.07 },
] as const;

export class BarnsleyFernEngine {
  /**
   * Generates points on the Barnsley fern attractor using the chaos game
   * (random iteration algorithm).
   *
   * @param numPoints - Number of points to generate (clamped to 1–10,000,000).
   * @returns Array of {x, y} coordinates on the fern.
   */
  generatePoints(numPoints: number): Array<{ x: number; y: number }> {
    const count = Number.isFinite(numPoints)
      ? Math.max(0, Math.min(Math.floor(numPoints), 10_000_000))
      : 0;
    if (count === 0) return [];

    // Pre-compute cumulative probabilities for efficient selection
    const cumulative: number[] = [];
    let sum = 0;
    for (const t of FERN_TRANSFORMS) {
      sum += t.probability;
      cumulative.push(sum);
    }

    const points: Array<{ x: number; y: number }> = [];
    let x = 0;
    let y = 0;

    // Skip the first few iterations to converge onto the attractor
    const warmup = 20;
    for (let i = 0; i < warmup; i++) {
      const t = this.selectTransform(cumulative);
      const nx = FERN_TRANSFORMS[t].a * x + FERN_TRANSFORMS[t].b * y + FERN_TRANSFORMS[t].e;
      const ny = FERN_TRANSFORMS[t].c * x + FERN_TRANSFORMS[t].d * y + FERN_TRANSFORMS[t].f;
      x = nx;
      y = ny;
    }

    for (let i = 0; i < count; i++) {
      const t = this.selectTransform(cumulative);
      const tf = FERN_TRANSFORMS[t];
      const nx = tf.a * x + tf.b * y + tf.e;
      const ny = tf.c * x + tf.d * y + tf.f;
      x = nx;
      y = ny;
      points.push({ x, y });
    }

    return points;
  }

  /**
   * Selects a transform index based on cumulative probability thresholds.
   */
  private selectTransform(cumulative: number[]): number {
    const r = Math.random();
    for (let i = 0; i < cumulative.length; i++) {
      if (r <= cumulative[i]) return i;
    }
    return cumulative.length - 1;
  }

  getName(): string {
    return 'Barnsley Fern';
  }

  getDescription(): string {
    return (
      'The Barnsley fern is an Iterated Function System (IFS) fractal created by ' +
      'Michael Barnsley. Four affine transformations are applied stochastically to ' +
      'produce a self-similar set that closely resembles a natural fern. Its ' +
      'Hausdorff dimension is approximately 1.45.'
    );
  }
}
