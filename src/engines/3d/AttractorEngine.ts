import type { Attractor3DParams, Vec3 } from './types3d';

export type AttractorType = Attractor3DParams['type'];

export interface ExtendedAttractorParams extends Attractor3DParams {
  d?: number;
  e?: number;
  f?: number;
  warmupSteps?: number;
  initialState?: Vec3;
}

export interface AttractorMetricsResult {
  points: Vec3[];
  velocities: number[];
  minSpeed: number;
  maxSpeed: number;
  centroid: Vec3;
  boundingRadius: number;
}

export interface AttractorDefaults {
  type: AttractorType;
  name: string;
  description: string;
  dt: number;
  numPoints: number;
  warmupSteps: number;
  initialState: Vec3;
  sigma?: number;
  rho?: number;
  beta?: number;
  a?: number;
  b?: number;
  c?: number;
  d?: number;
  e?: number;
  f?: number;
}

export const ATTRACTOR_DEFAULTS: Record<AttractorType, AttractorDefaults> = {
  lorenz: {
    type: 'lorenz',
    name: 'Lorenz Attractor',
    description:
      'Classic atmospheric convection chaotic system exhibiting the iconic double-scroll butterfly manifold.',
    dt: 0.005,
    numPoints: 45000,
    warmupSteps: 1000,
    initialState: { x: 0.1, y: 0.0, z: 0.0 },
    sigma: 10.0,
    rho: 28.0,
    beta: 8.0 / 3.0,
  },
  rossler: {
    type: 'rossler',
    name: 'Rössler Attractor',
    description:
      'Continuous-time dynamical system with a single folding band that twists into a chaotic Möbius-like ribbon.',
    dt: 0.015,
    numPoints: 45000,
    warmupSteps: 1500,
    initialState: { x: 0.1, y: 0.0, z: 0.0 },
    a: 0.2,
    b: 0.2,
    c: 5.7,
  },
  thomas: {
    type: 'thomas',
    name: "Thomas' Cyclically Symmetric",
    description:
      'Dissipative 3D system with cyclical sinusoidal symmetry forming a tangled labyrinth of toroidal trajectories.',
    dt: 0.05,
    numPoints: 45000,
    warmupSteps: 1000,
    initialState: { x: 1.1, y: 1.1, z: -0.01 },
    b: 0.208186,
  },
  aizawa: {
    type: 'aizawa',
    name: 'Aizawa Attractor',
    description:
      'Axisymmetric toroidal strange attractor with a central polar jet spiraling back around a sphere.',
    dt: 0.01,
    numPoints: 45000,
    warmupSteps: 1000,
    initialState: { x: 0.1, y: 0.0, z: 0.0 },
    a: 0.95,
    b: 0.7,
    c: 0.6,
    d: 3.5,
    e: 0.25,
    f: 0.1,
  },
  halvorsen: {
    type: 'halvorsen',
    name: 'Halvorsen Attractor',
    description:
      'Three-fold cyclically symmetric chaotic system with quadratic feedback creating three intertwined lobes.',
    dt: 0.004,
    numPoints: 45000,
    warmupSteps: 1500,
    initialState: { x: -1.48, y: -1.51, z: 2.04 },
    a: 1.89,
  },
};

/**
 * Computes the instantaneous time derivative (dx/dt, dy/dt, dz/dt) for the
 * selected strange attractor ODE system at state p.
 */
export function computeAttractorDerivative(
  type: AttractorType,
  p: Vec3,
  params?: Partial<ExtendedAttractorParams>
): Vec3 {
  const { x, y, z } = p;

  switch (type) {
    case 'lorenz': {
      const sigma = params?.sigma ?? ATTRACTOR_DEFAULTS.lorenz.sigma!;
      const rho = params?.rho ?? ATTRACTOR_DEFAULTS.lorenz.rho!;
      const beta = params?.beta ?? ATTRACTOR_DEFAULTS.lorenz.beta!;
      return {
        x: sigma * (y - x),
        y: x * (rho - z) - y,
        z: x * y - beta * z,
      };
    }

    case 'rossler': {
      const a = params?.a ?? ATTRACTOR_DEFAULTS.rossler.a!;
      const b = params?.b ?? ATTRACTOR_DEFAULTS.rossler.b!;
      const c = params?.c ?? ATTRACTOR_DEFAULTS.rossler.c!;
      return {
        x: -y - z,
        y: x + a * y,
        z: b + z * (x - c),
      };
    }

    case 'thomas': {
      const b = params?.b ?? ATTRACTOR_DEFAULTS.thomas.b!;
      return {
        x: Math.sin(y) - b * x,
        y: Math.sin(z) - b * y,
        z: Math.sin(x) - b * z,
      };
    }

    case 'aizawa': {
      const a = params?.a ?? ATTRACTOR_DEFAULTS.aizawa.a!;
      const b = params?.b ?? ATTRACTOR_DEFAULTS.aizawa.b!;
      const c = params?.c ?? ATTRACTOR_DEFAULTS.aizawa.c!;
      const d = params?.d ?? ATTRACTOR_DEFAULTS.aizawa.d!;
      const e = params?.e ?? ATTRACTOR_DEFAULTS.aizawa.e!;
      const f = params?.f ?? ATTRACTOR_DEFAULTS.aizawa.f!;
      return {
        x: (z - b) * x - d * y,
        y: d * x + (z - b) * y,
        z: c + a * z - (z * z * z) / 3.0 - (x * x + y * y) * (1.0 + e * z) + f * z * x * x * x,
      };
    }

    case 'halvorsen': {
      const a = params?.a ?? ATTRACTOR_DEFAULTS.halvorsen.a!;
      return {
        x: -a * x - 4.0 * y - 4.0 * z - y * y,
        y: -a * y - 4.0 * z - 4.0 * x - z * z,
        z: -a * z - 4.0 * x - 4.0 * y - x * x,
      };
    }
  }
}

/**
 * Advances a 3D state vector by one step of size dt using classic 4th-order Runge-Kutta (RK4).
 */
export function rk4Step(p: Vec3, dt: number, deriv: (state: Vec3) => Vec3): Vec3 {
  const halfDt = dt * 0.5;
  const k1 = deriv(p);

  const p2: Vec3 = {
    x: p.x + halfDt * k1.x,
    y: p.y + halfDt * k1.y,
    z: p.z + halfDt * k1.z,
  };
  const k2 = deriv(p2);

  const p3: Vec3 = {
    x: p.x + halfDt * k2.x,
    y: p.y + halfDt * k2.y,
    z: p.z + halfDt * k2.z,
  };
  const k3 = deriv(p3);

  const p4: Vec3 = {
    x: p.x + dt * k3.x,
    y: p.y + dt * k3.y,
    z: p.z + dt * k3.z,
  };
  const k4 = deriv(p4);

  const sixthDt = dt / 6.0;
  return {
    x: p.x + sixthDt * (k1.x + 2.0 * k2.x + 2.0 * k3.x + k4.x),
    y: p.y + sixthDt * (k1.y + 2.0 * k2.y + 2.0 * k3.y + k4.y),
    z: p.z + sixthDt * (k1.z + 2.0 * k2.z + 2.0 * k3.z + k4.z),
  };
}

function isFiniteBounded(p: Vec3, bound = 1e5): boolean {
  return (
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Number.isFinite(p.z) &&
    Math.abs(p.x) < bound &&
    Math.abs(p.y) < bound &&
    Math.abs(p.z) < bound
  );
}

/**
 * Generates trajectory points and instantaneous speed metrics for any supported
 * 3D strange attractor using RK4 integration.
 */
export function generateAttractorWithMetrics(
  params: ExtendedAttractorParams
): AttractorMetricsResult {
  const defaults = ATTRACTOR_DEFAULTS[params.type];
  const dt = Math.max(1e-5, Math.min(0.2, params.dt || defaults.dt));
  const numPoints = Math.max(100, Math.min(500000, Math.floor(params.numPoints || defaults.numPoints)));
  const warmupSteps = Math.max(0, Math.floor(params.warmupSteps ?? defaults.warmupSteps));

  let state: Vec3 = params.initialState
    ? { ...params.initialState }
    : { ...defaults.initialState };

  const deriv = (s: Vec3) => computeAttractorDerivative(params.type, s, params);

  // Burn-in transient phase so points settle onto the strange attractor manifold
  for (let i = 0; i < warmupSteps; i++) {
    const next = rk4Step(state, dt, deriv);
    if (!isFiniteBounded(next)) {
      break;
    }
    state = next;
  }

  const points: Vec3[] = [];
  const velocities: number[] = [];

  let minSpeed = Infinity;
  let maxSpeed = 0;
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (let i = 0; i < numPoints; i++) {
    const vel = deriv(state);
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z);
    const safeSpeed = Number.isFinite(speed) ? speed : 0;

    points.push(state);
    velocities.push(safeSpeed);

    if (safeSpeed < minSpeed) minSpeed = safeSpeed;
    if (safeSpeed > maxSpeed) maxSpeed = safeSpeed;

    sumX += state.x;
    sumY += state.y;
    sumZ += state.z;

    const next = rk4Step(state, dt, deriv);
    if (!isFiniteBounded(next)) {
      break;
    }
    state = next;
  }

  const count = points.length || 1;
  const centroid: Vec3 = {
    x: sumX / count,
    y: sumY / count,
    z: sumZ / count,
  };

  let maxDistSq = 0;
  for (let i = 0; i < points.length; i++) {
    const dx = points[i].x - centroid.x;
    const dy = points[i].y - centroid.y;
    const dz = points[i].z - centroid.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
    }
  }

  return {
    points,
    velocities,
    minSpeed: Number.isFinite(minSpeed) ? minSpeed : 0,
    maxSpeed: maxSpeed > minSpeed ? maxSpeed : minSpeed + 1e-5,
    centroid,
    boundingRadius: Math.max(Math.sqrt(maxDistSq), 0.5),
  };
}

/**
 * Generates an array of 3D points along the strange attractor trajectory.
 */
export function generateAttractor(params: ExtendedAttractorParams): Vec3[] {
  return generateAttractorWithMetrics(params).points;
}

export function integrateLorenz(
  params?: Partial<Omit<ExtendedAttractorParams, 'type'>>
): Vec3[] {
  const def = ATTRACTOR_DEFAULTS.lorenz;
  return generateAttractor({
    type: 'lorenz',
    dt: params?.dt ?? def.dt,
    numPoints: params?.numPoints ?? def.numPoints,
    sigma: params?.sigma ?? def.sigma,
    rho: params?.rho ?? def.rho,
    beta: params?.beta ?? def.beta,
    warmupSteps: params?.warmupSteps ?? def.warmupSteps,
    initialState: params?.initialState ?? def.initialState,
  });
}

export function integrateRossler(
  params?: Partial<Omit<ExtendedAttractorParams, 'type'>>
): Vec3[] {
  const def = ATTRACTOR_DEFAULTS.rossler;
  return generateAttractor({
    type: 'rossler',
    dt: params?.dt ?? def.dt,
    numPoints: params?.numPoints ?? def.numPoints,
    a: params?.a ?? def.a,
    b: params?.b ?? def.b,
    c: params?.c ?? def.c,
    warmupSteps: params?.warmupSteps ?? def.warmupSteps,
    initialState: params?.initialState ?? def.initialState,
  });
}

export function integrateThomas(
  params?: Partial<Omit<ExtendedAttractorParams, 'type'>>
): Vec3[] {
  const def = ATTRACTOR_DEFAULTS.thomas;
  return generateAttractor({
    type: 'thomas',
    dt: params?.dt ?? def.dt,
    numPoints: params?.numPoints ?? def.numPoints,
    b: params?.b ?? def.b,
    warmupSteps: params?.warmupSteps ?? def.warmupSteps,
    initialState: params?.initialState ?? def.initialState,
  });
}

export function integrateAizawa(
  params?: Partial<Omit<ExtendedAttractorParams, 'type'>>
): Vec3[] {
  const def = ATTRACTOR_DEFAULTS.aizawa;
  return generateAttractor({
    type: 'aizawa',
    dt: params?.dt ?? def.dt,
    numPoints: params?.numPoints ?? def.numPoints,
    a: params?.a ?? def.a,
    b: params?.b ?? def.b,
    c: params?.c ?? def.c,
    d: params?.d ?? def.d,
    e: params?.e ?? def.e,
    f: params?.f ?? def.f,
    warmupSteps: params?.warmupSteps ?? def.warmupSteps,
    initialState: params?.initialState ?? def.initialState,
  });
}

export function integrateHalvorsen(
  params?: Partial<Omit<ExtendedAttractorParams, 'type'>>
): Vec3[] {
  const def = ATTRACTOR_DEFAULTS.halvorsen;
  return generateAttractor({
    type: 'halvorsen',
    dt: params?.dt ?? def.dt,
    numPoints: params?.numPoints ?? def.numPoints,
    a: params?.a ?? def.a,
    warmupSteps: params?.warmupSteps ?? def.warmupSteps,
    initialState: params?.initialState ?? def.initialState,
  });
}

export class AttractorEngine {
  generate(params: ExtendedAttractorParams): Vec3[] {
    return generateAttractor(params);
  }

  generateWithMetrics(params: ExtendedAttractorParams): AttractorMetricsResult {
    return generateAttractorWithMetrics(params);
  }

  getDefaults(type: AttractorType): AttractorDefaults {
    return ATTRACTOR_DEFAULTS[type];
  }

  getAllTypes(): AttractorDefaults[] {
    return Object.values(ATTRACTOR_DEFAULTS);
  }
}
