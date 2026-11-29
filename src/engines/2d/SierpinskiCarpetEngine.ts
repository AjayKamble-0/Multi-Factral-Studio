/**
 * Sierpinski Carpet Engine
 *
 * Generates the Sierpiński carpet by recursively subdividing each square
 * into a 3×3 grid and removing the center square.
 *
 * Returns the remaining filled squares at the specified depth.
 *
 * Hausdorff dimension: ln(8)/ln(3) ≈ 1.8928
 */
export class SierpinskiCarpetEngine {
  /**
   * Generates all filled squares remaining at the given depth.
   *
   * Depth 0: a single unit square at (0, 0) with size 1.
   * Each subsequent depth subdivides every square into 9 sub-squares
   * and removes the center one, yielding 8^depth squares of size (1/3)^depth.
   *
   * @param depth - Recursion depth (clamped to 0–7, since 8^7 = 2,097,152 squares).
   * @returns Array of {x, y, size} where (x, y) is the bottom-left corner.
   */
  generateSquares(depth: number): Array<{ x: number; y: number; size: number }> {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(Math.floor(depth), 7)) : 0;

    const squares: Array<{ x: number; y: number; size: number }> = [];
    this.subdivide(0, 0, 1, d, squares);
    return squares;
  }

  /**
   * Recursively subdivides a square into a 3×3 grid, keeping 8 of 9 sub-squares.
   */
  private subdivide(
    x: number,
    y: number,
    size: number,
    depth: number,
    result: Array<{ x: number; y: number; size: number }>,
  ): void {
    if (depth === 0) {
      result.push({ x, y, size });
      return;
    }

    const subSize = size / 3;

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        // Skip the center cell (row=1, col=1)
        if (row === 1 && col === 1) continue;

        this.subdivide(x + col * subSize, y + row * subSize, subSize, depth - 1, result);
      }
    }
  }

  getName(): string {
    return 'Sierpinski Carpet';
  }

  getDescription(): string {
    return (
      'The Sierpiński carpet is a plane fractal formed by recursively subdividing a square ' +
      'into a 3×3 grid and removing the center square at every level. It is the two-dimensional ' +
      'analogue of the Cantor set. Its Hausdorff dimension is ln(8)/ln(3) ≈ 1.8928.'
    );
  }
}
