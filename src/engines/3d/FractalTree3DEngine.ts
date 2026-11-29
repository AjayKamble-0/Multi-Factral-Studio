import { v3add, v3dot, v3normalize, v3scale, v3sub } from './sdf';
import type { Vec3 } from './types3d';

export interface Branch3D {
  start: Vec3;
  end: Vec3;
  radius: number;
  depth: number;
}

export interface FractalTree3DParams {
  /** Maximum recursion depth (0 = trunk only). */
  maxDepth: number;
  /** Number of child branches spawned at each split (typically 2 to 5). */
  branchCount: number;
  /** Polar spread angle (radians) between parent direction and child branches. */
  branchAngle: number;
  /** Length multiplier applied to each child generation. */
  lengthRatio: number;
  /** Radius multiplier applied to each child generation. */
  radiusRatio: number;
  /** Initial length of the trunk along +Y. */
  trunkLength: number;
  /** Initial radius of the trunk. */
  trunkRadius: number;
  /** Azimuthal twist angle (radians) added per depth level for 3D space filling. */
  twistAngle: number;
}

export const DEFAULT_TREE_3D_PARAMS: FractalTree3DParams = {
  maxDepth: 6,
  branchCount: 3,
  branchAngle: (34 * Math.PI) / 180,
  lengthRatio: 0.72,
  radiusRatio: 0.65,
  trunkLength: 1.0,
  trunkRadius: 0.085,
  twistAngle: Math.PI / 3,
};

const MAX_TOTAL_BRANCHES = 120000;

function v3cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * Generates an orthonormal tangent vector perpendicular to unit vector `dir`,
 * preserving continuity with `prevTangent` via Gram-Schmidt orthogonalization.
 */
function orthogonalTangent(dir: Vec3, prevTangent: Vec3): Vec3 {
  const proj = v3dot(prevTangent, dir);
  let candidate = v3sub(prevTangent, v3scale(dir, proj));
  const lenSq = v3dot(candidate, candidate);

  if (lenSq < 1e-8) {
    const fallback: Vec3 =
      Math.abs(dir.x) < 0.85 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
    candidate = v3cross(fallback, dir);
  }

  return v3normalize(candidate);
}

/**
 * Generates a 3D recursive branching fractal tree starting with a vertical trunk along +Y.
 */
export function generateFractalTree3D(
  partialParams?: Partial<FractalTree3DParams>
): Branch3D[] {
  const params: FractalTree3DParams = {
    ...DEFAULT_TREE_3D_PARAMS,
    ...partialParams,
  };

  const branchCount = Math.max(2, Math.min(6, Math.round(params.branchCount)));
  // Clamp depth dynamically based on branching factor to stay within memory limits
  const safeMaxDepthForBranching = Math.max(1, Math.floor(Math.log(MAX_TOTAL_BRANCHES) / Math.log(branchCount)));
  const maxDepth = Math.max(0, Math.min(Math.floor(params.maxDepth), safeMaxDepthForBranching, 12));

  const branches: Branch3D[] = [];
  const trunkStart: Vec3 = { x: 0, y: 0, z: 0 };
  const trunkDir: Vec3 = { x: 0, y: 1, z: 0 };
  const initialTangent: Vec3 = { x: 1, y: 0, z: 0 };

  const sinSpread = Math.sin(params.branchAngle);
  const cosSpread = Math.cos(params.branchAngle);

  function buildBranch(
    start: Vec3,
    dir: Vec3,
    tangentU: Vec3,
    length: number,
    radius: number,
    depth: number,
    azimuthOffset: number
  ): void {
    if (branches.length >= MAX_TOTAL_BRANCHES) {
      return;
    }

    const end = v3add(start, v3scale(dir, length));
    branches.push({
      start,
      end,
      radius,
      depth,
    });

    if (depth >= maxDepth) {
      return;
    }

    const u = orthogonalTangent(dir, tangentU);
    const v = v3normalize(v3cross(dir, u));

    const childLength = length * params.lengthRatio;
    const childRadius = radius * params.radiusRatio;
    const nextAzimuthOffset = azimuthOffset + params.twistAngle;

    for (let k = 0; k < branchCount; k++) {
      if (branches.length >= MAX_TOTAL_BRANCHES) {
        return;
      }

      const phi = azimuthOffset + (2.0 * Math.PI * k) / branchCount;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      // Child direction lies on the cone of angle `branchAngle` around `dir`
      const radial = v3add(v3scale(u, cosPhi), v3scale(v, sinPhi));
      const childDir = v3normalize(
        v3add(v3scale(dir, cosSpread), v3scale(radial, sinSpread))
      );

      buildBranch(
        end,
        childDir,
        radial,
        childLength,
        childRadius,
        depth + 1,
        nextAzimuthOffset
      );
    }
  }

  buildBranch(
    trunkStart,
    trunkDir,
    initialTangent,
    params.trunkLength,
    params.trunkRadius,
    0,
    0
  );

  return branches;
}

export class FractalTree3DEngine {
  generateBranches(params?: Partial<FractalTree3DParams>): Branch3D[] {
    return generateFractalTree3D(params);
  }

  getDefaultParams(): FractalTree3DParams {
    return { ...DEFAULT_TREE_3D_PARAMS };
  }

  getName(): string {
    return '3D Fractal Tree';
  }

  getDescription(): string {
    return (
      'A 3D recursive botanical tree whose trunk ascends along +Y and splits symmetrically ' +
      'in three dimensions along conical branching angles with progressive azimuthal twist.'
    );
  }
}
