/**
 * Tent Map Engine
 *
 * Implements the tent map x_{n+1} = μ · min(x_n, 1 − x_n),
 * a piecewise-linear map that exhibits chaotic behaviour for μ > 1.
 * It is topologically conjugate to the logistic map at r = 4 when μ = 2.
 */
export class TentMapEngine {
  /**
   * Computes a single orbit of the tent map.
   *
   * @param mu         - Control parameter (typically 0–2).
   * @param x0         - Initial condition in (0, 1).
   * @param iterations - Total number of iterations to compute.
   * @param skip       - Number of initial transient iterations to discard.
   * @returns Array of x values after the transient period.
   */
  computeOrbit(mu: number, x0: number, iterations: number, skip: number): number[] {
    if (!Number.isFinite(mu) || !Number.isFinite(x0)) return [];
    const totalIter = Number.isFinite(iterations) ? Math.max(0, Math.floor(iterations)) : 0;
    const skipIter = Number.isFinite(skip)
      ? Math.max(0, Math.min(Math.floor(skip), totalIter))
      : 0;

    let x = x0;

    // Burn through transient
    for (let i = 0; i < skipIter; i++) {
      x = mu * Math.min(x, 1 - x);
    }

    // Collect steady-state orbit
    const orbit: number[] = [];
    const collectCount = totalIter - skipIter;
    for (let i = 0; i < collectCount; i++) {
      orbit.push(x);
      x = mu * Math.min(x, 1 - x);
    }

    return orbit;
  }

  /**
   * Computes the bifurcation diagram: for each μ in [muMin, muMax],
   * iterates the map and collects steady-state x values.
   *
   * @param muMin      - Minimum μ value.
   * @param muMax      - Maximum μ value.
   * @param numMu      - Number of μ sample points.
   * @param x0         - Initial condition for every μ.
   * @param iterations - Total iterations per μ value.
   * @param skip       - Transient iterations to discard per μ value.
   * @returns Array of {r, x} points (r = μ) for plotting the bifurcation diagram.
   */
  computeBifurcation(
    muMin: number,
    muMax: number,
    numMu: number,
    x0: number,
    iterations: number,
    skip: number,
  ): Array<{ r: number; x: number }> {
    if (!Number.isFinite(muMin) || !Number.isFinite(muMax) || !Number.isFinite(x0)) {
      return [];
    }
    const n = Number.isFinite(numMu) ? Math.max(1, Math.floor(numMu)) : 1;
    const totalIter = Number.isFinite(iterations) ? Math.max(0, Math.floor(iterations)) : 0;
    const skipIter = Number.isFinite(skip)
      ? Math.max(0, Math.min(Math.floor(skip), totalIter))
      : 0;
    const collectCount = totalIter - skipIter;

    const points: Array<{ r: number; x: number }> = [];

    for (let i = 0; i < n; i++) {
      const mu = n === 1 ? muMin : muMin + (muMax - muMin) * (i / (n - 1));

      let x = x0;

      // Transient
      for (let j = 0; j < skipIter; j++) {
        x = mu * Math.min(x, 1 - x);
      }

      // Collect
      for (let j = 0; j < collectCount; j++) {
        points.push({ r: mu, x });
        x = mu * Math.min(x, 1 - x);
      }
    }

    return points;
  }

  getName(): string {
    return 'Tent Map';
  }

  getDescription(): string {
    return (
      'The tent map x_{n+1} = μ·min(x_n, 1 − x_n) is a piecewise-linear recurrence ' +
      'that exhibits period-doubling and chaos. At μ = 2 it is topologically conjugate ' +
      'to the logistic map at r = 4, producing fully chaotic dynamics with a uniform ' +
      'invariant measure on [0, 1].'
    );
  }
}
