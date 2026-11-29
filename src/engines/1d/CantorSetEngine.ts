/**
 * Cantor Set Engine
 *
 * Generates the classic Cantor ternary set by recursively removing the
 * open middle third of each interval.
 *
 * Depth 0: single interval [0, 1]
 * Depth n: 2^n intervals, each of length (1/3)^n
 */
export class CantorSetEngine {
  /**
   * Computes all closed intervals remaining at the given recursion depth.
   *
   * @param depth - Non-negative integer recursion depth (clamped to 0–20).
   * @returns Array of [start, end] tuples representing the intervals.
   */
  computeIntervals(depth: number): Array<[number, number]> {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(Math.floor(depth), 20)) : 0;

    // Start with the unit interval
    let intervals: Array<[number, number]> = [[0, 1]];

    for (let i = 0; i < d; i++) {
      const next: Array<[number, number]> = [];
      for (const [start, end] of intervals) {
        const third = (end - start) / 3;
        // Keep left third and right third, discard the middle
        next.push([start, start + third]);
        next.push([end - third, end]);
      }
      intervals = next;
    }

    return intervals;
  }

  getName(): string {
    return 'Cantor Set';
  }

  getDescription(): string {
    return (
      'The Cantor ternary set is constructed by iteratively removing the open middle third ' +
      'of every remaining interval, starting from [0, 1]. It is an uncountable set with ' +
      'Lebesgue measure zero and Hausdorff dimension ln(2)/ln(3) ≈ 0.6309.'
    );
  }
}
