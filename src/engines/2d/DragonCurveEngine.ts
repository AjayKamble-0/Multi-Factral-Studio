/**
 * Dragon Curve Engine
 *
 * Generates the Heighway dragon curve using the fold-sequence algorithm:
 *   1. Maintain a sequence of turn directions (R or L).
 *   2. At each iteration, append the reversed complement of the current
 *      sequence around a central R turn. This doubles the length + 1 turn.
 *   3. Convert the turn sequence into unit-length segments via 90° turns.
 *
 * The curve is space-filling in the limit with Hausdorff dimension 2.
 */

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Turn direction: 1 = right (clockwise), 0 = left (counter-clockwise). */
type TurnBit = 0 | 1;

export class DragonCurveEngine {
  /**
   * Generates line segments of the dragon curve at the specified depth.
   *
   * Depth 0: 1 segment (a straight line).
   * Depth n: 2^n segments.
   *
   * @param depth - Recursion depth (clamped to 0–20, since 2^20 ≈ 1M segments).
   * @returns Array of line segments {x1, y1, x2, y2}.
   */
  generateSegments(depth: number): Array<Segment> {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(Math.floor(depth), 20)) : 0;

    if (d === 0) {
      return [{ x1: 0, y1: 0, x2: 1, y2: 0 }];
    }

    // Build turn sequence using the fold algorithm
    const turns = this.buildTurnSequence(d);

    // Convert turns to segments
    return this.turnsToSegments(turns);
  }

  /**
   * Builds the turn sequence for depth d.
   *
   * The sequence has 2^d − 1 turns (for 2^d segments).
   * Uses the bit-counting method: for the n-th turn (1-indexed),
   * find the lowest set bit of n. If the bit above it is 0, turn right (R=1);
   * if 1, turn left (L=0).
   */
  private buildTurnSequence(depth: number): TurnBit[] {
    const numTurns = (1 << depth) - 1;
    const turns: TurnBit[] = [];

    for (let i = 1; i <= numTurns; i++) {
      // Isolate the lowest set bit, then check the bit above it
      // ((i & -i) << 1) & i — if zero → right turn (1), else left turn (0)
      turns.push((((i & -i) << 1) & i) === 0 ? 1 : 0);
    }

    return turns;
  }

  /**
   * Converts a turn sequence into line segments in standard Cartesian (+y up) coordinates.
   *
   * Directions: 0 = +x, 1 = +y, 2 = −x, 3 = −y
   * Right turn (CW):  direction = (direction + 3) % 4
   * Left turn (CCW):  direction = (direction + 1) % 4
   */
  private turnsToSegments(turns: TurnBit[]): Segment[] {
    // Direction vectors for 0=+x, 1=+y, 2=−x, 3=−y
    const dx = [1, 0, -1, 0];
    const dy = [0, 1, 0, -1];

    const segments: Segment[] = [];
    let x = 0;
    let y = 0;
    let dir = 0; // Start heading in +x direction

    // First segment (before any turn)
    const nx0 = x + dx[dir];
    const ny0 = y + dy[dir];
    segments.push({ x1: x, y1: y, x2: nx0, y2: ny0 });
    x = nx0;
    y = ny0;

    for (const turn of turns) {
      // Apply turn in +y-up coordinates: right (1, CW) → +3 (mod 4), left (0, CCW) → +1 (mod 4)
      if (turn === 1) {
        dir = (dir + 3) % 4;
      } else {
        dir = (dir + 1) % 4;
      }

      const nx = x + dx[dir];
      const ny = y + dy[dir];
      segments.push({ x1: x, y1: y, x2: nx, y2: ny });
      x = nx;
      y = ny;
    }

    return segments;
  }

  getName(): string {
    return 'Dragon Curve';
  }

  getDescription(): string {
    return (
      'The Heighway dragon curve is a self-similar fractal constructed by repeatedly ' +
      'folding a strip of paper in half and unfolding each fold to a right angle. ' +
      'It tiles the plane and is space-filling in the limit, with Hausdorff dimension 2. ' +
      'At depth n the curve consists of 2^n unit-length segments.'
    );
  }
}
