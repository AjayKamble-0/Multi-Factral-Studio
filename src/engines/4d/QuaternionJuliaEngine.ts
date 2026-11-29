import {
  type Quaternion,
  quatAbsSq,
  quatAdd,
  quatSquare,
} from './types4d';

export interface QJuliaParams {
  c: Quaternion;
  maxIterations: number;
  bailout: number;
  sliceW: number;
}

export interface QJuliaPreset {
  name: string;
  c: Quaternion;
  description: string;
}

const QJULIA_PRESETS: readonly QJuliaPreset[] = [
  {
    name: 'Classic',
    c: { w: -0.2, x: 0.6, y: 0.2, z: 0 },
    description: 'Iconic balanced quaternion Julia with twisting coral-like ridges and deep spirals.',
  },
  {
    name: 'Coral',
    c: { w: -0.213, x: 0, y: -0.6, z: -0.34 },
    description: 'Organic asymmetric branching formations resembling deep-sea staghorn coral.',
  },
  {
    name: 'Mushroom',
    c: { w: -0.2, x: 0.4, y: 0, z: 0 },
    description: 'Smooth bulbous cap and fluted stem formed by symmetric axial revolution.',
  },
  {
    name: 'Tentacle',
    c: { w: -0.1, x: 0.6, y: 0.3, z: -0.2 },
    description: 'Coiling hyperdimensional tendrils sweeping asymmetrically across 4D space.',
  },
  {
    name: 'Jewel',
    c: { w: 0, x: 0.4, y: 0.4, z: 0 },
    description: 'Purely imaginary seed generating crystalline faceted lobes and sharp symmetry.',
  },
] as const;

/**
 * 4D Quaternion Julia Set Engine
 *
 * Evaluates the quadratic quaternion recurrence q_{n+1} = q_n^2 + c
 * on 3D hyperplane slices parameterized by w = sliceW.
 */
export class QuaternionJuliaEngine {
  /**
   * Computes the conservative distance estimator (SDF) from a 3D point (x, y, z)
   * on the sliceW hyperplane to the 4D quaternion Julia set boundary.
   *
   * Uses the Hart / Crane running-derivative distance bound:
   *   DE = 0.5 * |q| * ln(|q|) / |dq|
   */
  computeSDF(
    x: number,
    y: number,
    z: number,
    params: QJuliaParams,
  ): { distance: number; iterations: number } {
    const maxIter = Math.max(1, Math.floor(params.maxIterations));
    const bailout = Math.max(1.01, params.bailout);
    const bailoutSq = bailout * bailout;

    // Map 3D slice coordinate (x, y, z) and fixed 4th coordinate sliceW into H:
    // q = x + y*i + z*j + sliceW*k
    let q: Quaternion = { w: x, x: y, y: z, z: params.sliceW };
    let dr = 1.0;
    let r2 = quatAbsSq(q);
    let iterations = 0;

    for (let i = 0; i < maxIter; i++) {
      if (r2 > bailoutSq) {
        break;
      }
      const r = Math.sqrt(r2);
      dr = 2.0 * r * dr;
      q = quatAdd(quatSquare(q), params.c);
      r2 = quatAbsSq(q);
      iterations = i + 1;
    }

    if (r2 <= bailoutSq) {
      return { distance: 0.0, iterations };
    }

    const r = Math.sqrt(r2);
    const distance = (0.5 * r * Math.log(r)) / Math.max(dr, 1e-8);
    return { distance, iterations };
  }

  /**
   * Tests whether a full 4D quaternion point q remains bounded under q_{n+1} = q_n^2 + c.
   */
  isInSet(
    q: Quaternion,
    c: Quaternion,
    maxIter: number,
    bailout: number,
  ): { inSet: boolean; iterations: number } {
    const limit = Math.max(1, Math.floor(maxIter));
    const bailoutSq = bailout * bailout;
    let z: Quaternion = { w: q.w, x: q.x, y: q.y, z: q.z };

    for (let i = 0; i < limit; i++) {
      if (quatAbsSq(z) > bailoutSq) {
        return { inSet: false, iterations: i };
      }
      z = quatAdd(quatSquare(z), c);
    }

    return { inSet: true, iterations: limit };
  }

  getName(): string {
    return 'Quaternion Julia (4D)';
  }

  getPresets(): Array<{ name: string; c: Quaternion; description: string }> {
    return QJULIA_PRESETS.map((preset) => ({
      name: preset.name,
      c: { ...preset.c },
      description: preset.description,
    }));
  }
}
