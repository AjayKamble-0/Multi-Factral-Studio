/**
 * Sierpinski Triangle Engine
 *
 * Provides two generation methods:
 * 1. Chaos Game – stochastic point generation via the random iteration algorithm.
 * 2. Recursive Subdivision – deterministic generation of filled triangles at a given depth.
 *
 * Hausdorff dimension: ln(3)/ln(2) ≈ 1.585
 */
export class SierpinskiTriangleEngine {
  /**
   * Generates points on the Sierpinski triangle using the chaos game.
   *
   * Algorithm: pick any starting point inside the triangle, then repeatedly
   * choose one of the three vertices at random and move halfway toward it.
   *
   * The vertices form an equilateral triangle with base on [0, 1].
   *
   * @param numPoints - Number of points to generate (clamped to 1–10,000,000).
   * @returns Array of {x, y} coordinates.
   */
  generatePoints(numPoints: number): Array<{ x: number; y: number }> {
    const count = Number.isFinite(numPoints)
      ? Math.max(0, Math.min(Math.floor(numPoints), 10_000_000))
      : 0;
    if (count === 0) return [];

    // Equilateral triangle vertices
    const vertices = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0.5, y: Math.sqrt(3) / 2 },
    ];

    const points: Array<{ x: number; y: number }> = [];

    // Start at the centroid
    let x = (vertices[0].x + vertices[1].x + vertices[2].x) / 3;
    let y = (vertices[0].y + vertices[1].y + vertices[2].y) / 3;

    // Warm up to converge onto the attractor
    const warmup = 20;
    for (let i = 0; i < warmup; i++) {
      const v = vertices[Math.floor(Math.random() * 3)];
      x = (x + v.x) / 2;
      y = (y + v.y) / 2;
    }

    for (let i = 0; i < count; i++) {
      const v = vertices[Math.floor(Math.random() * 3)];
      x = (x + v.x) / 2;
      y = (y + v.y) / 2;
      points.push({ x, y });
    }

    return points;
  }

  /**
   * Generates filled triangles via recursive subdivision.
   *
   * At depth 0, the entire equilateral triangle is returned.
   * At each subsequent depth, each triangle is subdivided into 4 smaller
   * triangles and the central one is removed (3 kept, 1 removed).
   *
   * @param depth - Recursion depth (clamped to 0–10, since 3^10 = 59049 triangles).
   * @returns Array of triangle vertex coordinates {ax, ay, bx, by, cx, cy}.
   */
  generateTriangles(
    depth: number,
  ): Array<{ ax: number; ay: number; bx: number; by: number; cx: number; cy: number }> {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(Math.floor(depth), 10)) : 0;

    const triangles: Array<{
      ax: number;
      ay: number;
      bx: number;
      by: number;
      cx: number;
      cy: number;
    }> = [];

    // Initial equilateral triangle
    const h = Math.sqrt(3) / 2;
    this.subdivide(0, 0, 1, 0, 0.5, h, d, triangles);

    return triangles;
  }

  /**
   * Recursively subdivides a triangle, keeping the three corner sub-triangles
   * and removing the central one.
   */
  private subdivide(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    depth: number,
    result: Array<{ ax: number; ay: number; bx: number; by: number; cx: number; cy: number }>,
  ): void {
    if (depth === 0) {
      result.push({ ax, ay, bx, by, cx, cy });
      return;
    }

    // Midpoints
    const abx = (ax + bx) / 2;
    const aby = (ay + by) / 2;
    const bcx = (bx + cx) / 2;
    const bcy = (by + cy) / 2;
    const acx = (ax + cx) / 2;
    const acy = (ay + cy) / 2;

    // Three corner triangles (central triangle [ab, bc, ac] is removed)
    this.subdivide(ax, ay, abx, aby, acx, acy, depth - 1, result);
    this.subdivide(abx, aby, bx, by, bcx, bcy, depth - 1, result);
    this.subdivide(acx, acy, bcx, bcy, cx, cy, depth - 1, result);
  }

  getName(): string {
    return 'Sierpinski Triangle';
  }

  getDescription(): string {
    return (
      'The Sierpiński triangle is a self-similar fractal formed by recursively ' +
      'removing the central triangle from an equilateral triangle. It can also be ' +
      'generated stochastically via the chaos game. Its Hausdorff dimension is ' +
      'ln(3)/ln(2) ≈ 1.585.'
    );
  }
}
