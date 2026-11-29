/**
 * Logistic Map Engine
 *
 * Implements the logistic map x_{n+1} = r · x_n · (1 − x_n),
 * a canonical example of how complex, chaotic behaviour can arise
 * from a simple nonlinear recurrence relation.
 */
export class LogisticMapEngine {
  /**
   * Computes a single orbit of the logistic map.
   *
   * @param r          - Growth rate parameter (typically 0–4).
   * @param x0         - Initial condition in (0, 1).
   * @param iterations - Total number of iterations to compute.
   * @param skip       - Number of initial transient iterations to discard.
   * @returns Array of x values after the transient period.
   */
  computeOrbit(r: number, x0: number, iterations: number, skip: number): number[] {
    if (!Number.isFinite(r) || !Number.isFinite(x0)) return [];
    const totalIter = Number.isFinite(iterations) ? Math.max(0, Math.floor(iterations)) : 0;
    const skipIter = Number.isFinite(skip)
      ? Math.max(0, Math.min(Math.floor(skip), totalIter))
      : 0;

    let x = x0;

    // Burn through transient
    for (let i = 0; i < skipIter; i++) {
      x = r * x * (1 - x);
    }

    // Collect steady-state orbit
    const orbit: number[] = [];
    const collectCount = totalIter - skipIter;
    for (let i = 0; i < collectCount; i++) {
      orbit.push(x);
      x = r * x * (1 - x);
    }

    return orbit;
  }

  /**
   * Computes the bifurcation diagram: for each r value in [rMin, rMax],
   * iterates the map and collects steady-state x values.
   *
   * @param rMin       - Minimum r value.
   * @param rMax       - Maximum r value.
   * @param numR       - Number of r sample points.
   * @param x0         - Initial condition for every r.
   * @param iterations - Total iterations per r value.
   * @param skip       - Transient iterations to discard per r value.
   * @returns Array of {r, x} points for plotting the bifurcation diagram.
   */
  computeBifurcation(
    rMin: number,
    rMax: number,
    numR: number,
    x0: number,
    iterations: number,
    skip: number,
  ): Array<{ r: number; x: number }> {
    if (!Number.isFinite(rMin) || !Number.isFinite(rMax) || !Number.isFinite(x0)) {
      return [];
    }
    const n = Number.isFinite(numR) ? Math.max(1, Math.floor(numR)) : 1;
    const totalIter = Number.isFinite(iterations) ? Math.max(0, Math.floor(iterations)) : 0;
    const skipIter = Number.isFinite(skip)
      ? Math.max(0, Math.min(Math.floor(skip), totalIter))
      : 0;
    const collectCount = totalIter - skipIter;

    const points: Array<{ r: number; x: number }> = [];

    for (let i = 0; i < n; i++) {
      const r = n === 1 ? rMin : rMin + (rMax - rMin) * (i / (n - 1));

      let x = x0;

      // Transient
      for (let j = 0; j < skipIter; j++) {
        x = r * x * (1 - x);
      }

      // Collect
      for (let j = 0; j < collectCount; j++) {
        points.push({ r, x });
        x = r * x * (1 - x);
      }
    }

    return points;
  }

  getName(): string {
    return 'Logistic Map';
  }

  getDescription(): string {
    return (
      'The logistic map x_{n+1} = r·x_n·(1 − x_n) is a polynomial recurrence relation ' +
      'that exhibits period-doubling bifurcations leading to chaos as the parameter r ' +
      'increases from 0 to 4. Its bifurcation diagram reveals the Feigenbaum constants ' +
      'and self-similar fractal structure.'
    );
  }
}
