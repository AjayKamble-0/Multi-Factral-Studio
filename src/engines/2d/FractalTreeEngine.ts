/**
 * Fractal Tree Engine
 *
 * Generates a recursive binary-branching fractal tree.
 * Starting from a vertical trunk, each branch splits into two child branches
 * at angles ±branchAngle from the parent direction, with length scaled by
 * lengthRatio. Each segment carries its recursion depth for colour coding.
 */

export interface TreeParams {
  /** Angle (radians) between child branch and parent direction. */
  branchAngle: number;
  /** Multiplicative factor applied to parent length for each child branch. */
  lengthRatio: number;
  /** Maximum recursion depth (number of branching levels). */
  maxDepth: number;
}

interface Branch {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Recursion depth of this branch (0 = trunk). */
  depth: number;
}

export class FractalTreeEngine {
  /**
   * Generates all branch segments of the fractal tree.
   *
   * The trunk starts at (0, 0) going upward (+y direction) with unit length.
   * Total segments: 2^0 + 2^1 + … + 2^maxDepth = 2^(maxDepth+1) − 1.
   *
   * @param params - Tree generation parameters.
   * @returns Array of branch segments with depth information.
   */
  generateBranches(params: TreeParams): Array<Branch> {
    const maxDepth = Number.isFinite(params.maxDepth)
      ? Math.max(0, Math.min(Math.floor(params.maxDepth), 18))
      : 0;
    const angle = Number.isFinite(params.branchAngle) ? params.branchAngle : 0;
    const ratio = Number.isFinite(params.lengthRatio) ? params.lengthRatio : 0;

    const branches: Branch[] = [];

    // Trunk: vertical, unit length, starting at origin
    const trunkLength = 1;
    const trunkAngle = Math.PI / 2; // straight up

    this.branch(0, 0, trunkAngle, trunkLength, 0, maxDepth, angle, ratio, branches);

    return branches;
  }

  /**
   * Recursively generates branches.
   *
   * @param x       - Start x of this branch.
   * @param y       - Start y of this branch.
   * @param dir     - Direction angle of this branch (radians, 0 = right, π/2 = up).
   * @param length  - Length of this branch.
   * @param depth   - Current recursion depth.
   * @param maxD    - Maximum recursion depth.
   * @param bAngle  - Branch spread angle.
   * @param ratio   - Length reduction ratio.
   * @param result  - Accumulator array.
   */
  private branch(
    x: number,
    y: number,
    dir: number,
    length: number,
    depth: number,
    maxD: number,
    bAngle: number,
    ratio: number,
    result: Branch[],
  ): void {
    // Compute end point
    const ex = x + Math.cos(dir) * length;
    const ey = y + Math.sin(dir) * length;

    result.push({ x1: x, y1: y, x2: ex, y2: ey, depth });

    if (depth >= maxD) return;

    const childLength = length * ratio;

    // Left branch
    this.branch(ex, ey, dir + bAngle, childLength, depth + 1, maxD, bAngle, ratio, result);
    // Right branch
    this.branch(ex, ey, dir - bAngle, childLength, depth + 1, maxD, bAngle, ratio, result);
  }

  getName(): string {
    return 'Fractal Tree';
  }

  getDescription(): string {
    return (
      'A recursive binary-branching fractal tree. Each branch splits into two child branches ' +
      'at symmetric angles, with length scaled by a constant ratio. By varying the branch ' +
      'angle and length ratio, a wide variety of tree-like forms can be produced, from ' +
      'symmetric botanical shapes to space-filling dendrites.'
    );
  }
}
