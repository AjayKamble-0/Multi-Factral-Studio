/**
 * Koch Snowflake Engine
 *
 * Generates the Koch snowflake by starting with an equilateral triangle
 * and recursively replacing each line segment with the Koch construction:
 *   segment AB → A, P, Q, R, B
 * where P is 1/3 along, R is 2/3 along, and Q is the apex of the equilateral
 * triangle built outward on segment PR.
 *
 * Uses pure vector math — no L-system strings.
 *
 * Hausdorff dimension: ln(4)/ln(3) ≈ 1.2619
 */

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export class KochSnowflakeEngine {
  /**
   * Generates all line segments of the Koch snowflake at the given depth.
   *
   * Depth 0: 3 segments forming the initial equilateral triangle.
   * Depth n: 3·4^n segments.
   *
   * @param depth - Recursion depth (clamped to 0–8, since 3·4^8 = 196608 segments).
   * @returns Array of line segments {x1, y1, x2, y2}.
   */
  generateSegments(depth: number): Array<Segment> {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(Math.floor(depth), 8)) : 0;

    // Equilateral triangle of side length 1 with base on [0, 1].
    const h = Math.sqrt(3) / 2;

    const v0 = { x: 0, y: 0 };
    const v1 = { x: 1, y: 0 };
    const v2 = { x: 0.5, y: h };

    // We wind clockwise so the outward normal (left-hand turn for the
    // equilateral bump) points away from the triangle centre.
    let segments: Segment[] = [
      { x1: v0.x, y1: v0.y, x2: v2.x, y2: v2.y },
      { x1: v2.x, y1: v2.y, x2: v1.x, y2: v1.y },
      { x1: v1.x, y1: v1.y, x2: v0.x, y2: v0.y },
    ];

    for (let i = 0; i < d; i++) {
      segments = this.kochSubdivide(segments);
    }

    return segments;
  }

  /**
   * Replaces each segment with the four Koch sub-segments.
   *
   * For segment A→B:
   *   P = A + (B − A)/3
   *   R = A + 2(B − A)/3
   *   Q = midpoint(P, R) + perpendicular outward · |PR|·√3/2
   *
   * Result: A→P, P→Q, Q→R, R→B
   */
  private kochSubdivide(segments: Segment[]): Segment[] {
    const result: Segment[] = [];

    for (const seg of segments) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;

      // Points at 1/3 and 2/3
      const px = seg.x1 + dx / 3;
      const py = seg.y1 + dy / 3;
      const rx = seg.x1 + (2 * dx) / 3;
      const ry = seg.y1 + (2 * dy) / 3;

      // Apex of equilateral triangle on segment P→R, pointing left of direction P→R
      // Rotate P→R by +60° around P
      const prx = rx - px;
      const pry = ry - py;
      const cos60 = Math.cos(Math.PI / 3);
      const sin60 = Math.sin(Math.PI / 3);
      const qx = px + prx * cos60 - pry * sin60;
      const qy = py + prx * sin60 + pry * cos60;

      result.push(
        { x1: seg.x1, y1: seg.y1, x2: px, y2: py },
        { x1: px, y1: py, x2: qx, y2: qy },
        { x1: qx, y1: qy, x2: rx, y2: ry },
        { x1: rx, y1: ry, x2: seg.x2, y2: seg.y2 },
      );
    }

    return result;
  }

  getName(): string {
    return 'Koch Snowflake';
  }

  getDescription(): string {
    return (
      'The Koch snowflake is constructed by starting with an equilateral triangle and ' +
      'recursively replacing each line segment with four segments forming an outward-pointing ' +
      'equilateral bump. The resulting curve has infinite length but encloses a finite area. ' +
      'Its Hausdorff dimension is ln(4)/ln(3) ≈ 1.2619.'
    );
  }
}
