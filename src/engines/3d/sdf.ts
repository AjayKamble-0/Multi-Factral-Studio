import type { SDFResult, Vec3 } from './types3d';

// ─────────────────────────────────────────────────────────────
// Vector math helpers
// ─────────────────────────────────────────────────────────────

function v3add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function v3sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function v3scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function v3dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function v3length(a: Vec3): number {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

function v3normalize(a: Vec3): Vec3 {
  const len = v3length(a);
  if (len < 1e-12) return { x: 0, y: 1, z: 0 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function v3abs(a: Vec3): Vec3 {
  return { x: Math.abs(a.x), y: Math.abs(a.y), z: Math.abs(a.z) };
}

function v3max(a: Vec3, s: number): Vec3 {
  return { x: Math.max(a.x, s), y: Math.max(a.y, s), z: Math.max(a.z, s) };
}

function v3min(a: Vec3, s: number): Vec3 {
  return { x: Math.min(a.x, s), y: Math.min(a.y, s), z: Math.min(a.z, s) };
}

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

// ─────────────────────────────────────────────────────────────
// Mandelbulb SDF
//
// Uses the standard distance estimator (DE) formula from Inigo Quilez.
// The Mandelbulb iterates z → z^power + c in spherical coordinates.
// DE = 0.5 * |z| * ln(|z|) / |z'|   (derivative-based estimator)
// ─────────────────────────────────────────────────────────────

export function mandelbulbSDF(
  pos: Vec3,
  power: number,
  maxIter: number,
  bailout: number
): SDFResult {
  let z: Vec3 = { x: pos.x, y: pos.y, z: pos.z };
  let dr = 1.0; // running derivative
  let r = 0.0;
  let iterations = 0;

  for (let i = 0; i < maxIter; i++) {
    r = v3length(z);
    if (r > bailout) break;
    iterations = i;

    // Convert to spherical coordinates
    const theta = Math.acos(z.y / r);
    const phi = Math.atan2(z.z, z.x);

    // Update running derivative:  dr = power * r^(power-1) * dr + 1
    dr = Math.pow(r, power - 1.0) * power * dr + 1.0;

    // Scale and rotate the point (z = z^power + c)
    const zr = Math.pow(r, power);
    const newTheta = theta * power;
    const newPhi = phi * power;

    z = {
      x: zr * Math.sin(newTheta) * Math.cos(newPhi) + pos.x,
      y: zr * Math.cos(newTheta) + pos.y,
      z: zr * Math.sin(newTheta) * Math.sin(newPhi) + pos.z,
    };
  }

  // DE = 0.5 * ln(r) * r / dr
  const distance = 0.5 * Math.log(r) * r / dr;
  return { distance, iterations };
}

// ─────────────────────────────────────────────────────────────
// Mandelbox SDF
//
// Uses the standard box-fold + ball-fold + scale iteration.
// Box fold: clamp each component to [-1,1] and reflect
// Ball fold: if |z| < minRadius, scale by fixedRadius²/minRadius²
//            else if |z| < fixedRadius, scale by fixedRadius²/|z|²
// Then z = scale * z + c
// ─────────────────────────────────────────────────────────────

export function mandelboxSDF(
  pos: Vec3,
  scale: number,
  maxIter: number
): SDFResult {
  const fixedRadius2 = 1.0;
  const minRadius2 = 0.25;
  const foldingLimit = 1.0;

  let z: Vec3 = { x: pos.x, y: pos.y, z: pos.z };
  let dr = 1.0;
  let iterations = 0;

  for (let i = 0; i < maxIter; i++) {
    // Box fold: for each component, if > foldingLimit, reflect to 2*limit - val
    z = {
      x: z.x > foldingLimit ? 2.0 * foldingLimit - z.x : (z.x < -foldingLimit ? -2.0 * foldingLimit - z.x : z.x),
      y: z.y > foldingLimit ? 2.0 * foldingLimit - z.y : (z.y < -foldingLimit ? -2.0 * foldingLimit - z.y : z.y),
      z: z.z > foldingLimit ? 2.0 * foldingLimit - z.z : (z.z < -foldingLimit ? -2.0 * foldingLimit - z.z : z.z),
    };

    // Ball fold
    const r2 = v3dot(z, z);
    if (r2 < minRadius2) {
      // Inner sphere fold
      const factor = fixedRadius2 / minRadius2;
      z = v3scale(z, factor);
      dr *= factor;
    } else if (r2 < fixedRadius2) {
      // Outer sphere fold (between minRadius and fixedRadius)
      const factor = fixedRadius2 / r2;
      z = v3scale(z, factor);
      dr *= factor;
    }

    // Scale and translate
    z = v3add(v3scale(z, scale), pos);
    dr = dr * Math.abs(scale) + 1.0;

    iterations = i;
    if (v3dot(z, z) > 10000.0) break;
  }

  const r = v3length(z);
  return { distance: r / Math.abs(dr), iterations };
}

// ─────────────────────────────────────────────────────────────
// Menger Sponge SDF
//
// Recursive cross subtraction: at each iteration, fold the
// point into the positive octant, scale by 3, translate by -2,
// and subtract cross-shaped holes.
// ─────────────────────────────────────────────────────────────

export function mengerSpongeSDF(
  pos: Vec3,
  maxIter: number
): SDFResult {
  let z: Vec3 = { x: pos.x, y: pos.y, z: pos.z };
  let iterations = 0;

  // Start with a box of size 1
  // DE for Menger sponge uses scaling factor 3^n
  let scale = 1.0;

  for (let i = 0; i < maxIter; i++) {
    // Fold into positive octant and reflect
    z = v3abs(z);

    // Conditional swaps to sort components (bring smallest component to z.z)
    if (z.x < z.y) { const tmp = z.x; z = { x: z.y, y: tmp, z: z.z }; }
    if (z.x < z.z) { const tmp = z.x; z = { x: z.z, y: z.y, z: tmp }; }
    if (z.y < z.z) { const tmp = z.y; z = { x: z.x, y: z.z, z: tmp }; }

    // Scale by 3
    z = v3scale(z, 3.0);
    scale *= 3.0;

    // Translate
    z = v3sub(z, { x: 2.0, y: 2.0, z: 0.0 });

    // Conditional fold for the cross subtraction
    if (z.z < -1.0) {
      z = { x: z.x, y: z.y, z: z.z + 2.0 };
    }

    iterations = i;
  }

  // Distance to the box [-1,1]^3, divided by scale
  const d = v3sub(v3abs(z), { x: 1.0, y: 1.0, z: 1.0 });
  const outer = v3length(v3max(d, 0.0));
  const inner = Math.min(Math.max(d.x, Math.max(d.y, d.z)), 0.0);
  const distance = (outer + inner) / scale;

  return { distance, iterations };
}

// ─────────────────────────────────────────────────────────────
// Sierpinski Tetrahedron SDF
//
// Iterated Function System using 4 tetrahedral vertices.
// At each iteration, fold the point toward the nearest vertex
// and scale by 2 centered on vertex.
// ─────────────────────────────────────────────────────────────

export function sierpinskiTetrahedronSDF(
  pos: Vec3,
  maxIter: number
): SDFResult {
  // Regular tetrahedron vertices (centered at origin, edge length 2)
  const v0: Vec3 = { x: 1.0, y: 1.0, z: 1.0 };
  const v1: Vec3 = { x: -1.0, y: -1.0, z: 1.0 };
  const v2: Vec3 = { x: -1.0, y: 1.0, z: -1.0 };
  const v3val: Vec3 = { x: 1.0, y: -1.0, z: -1.0 };

  let z: Vec3 = { x: pos.x, y: pos.y, z: pos.z };
  let iterations = 0;
  let scale = 1.0;

  for (let i = 0; i < maxIter; i++) {
    // Find nearest vertex and fold toward it
    // This is equivalent to the classic Sierpinski fold operations:

    // Fold 1: reflect across plane between v0 and v1
    if (z.x + z.y < 0.0) {
      z = { x: -z.y, y: -z.x, z: z.z };
    }
    // Fold 2: reflect across plane between v0 and v2
    if (z.x + z.z < 0.0) {
      z = { x: -z.z, y: z.y, z: -z.x };
    }
    // Fold 3: reflect across plane between v0 and v3
    if (z.y + z.z < 0.0) {
      z = { x: z.x, y: -z.z, z: -z.y };
    }

    // Scale by 2 centered on v0 = (1,1,1)
    z = v3sub(v3scale(z, 2.0), v0);
    scale *= 2.0;

    iterations = i;
  }

  // Suppress unused variable warnings by referencing vertices
  void v1;
  void v2;
  void v3val;

  // Distance estimate: distance to point divided by accumulated scale
  const distance = (v3length(z) - 1.0) / scale;
  return { distance, iterations };
}

// ─────────────────────────────────────────────────────────────
// Normal estimation via central differences (gradient of SDF)
// ─────────────────────────────────────────────────────────────

export function estimateNormal(
  pos: Vec3,
  sdfFn: (p: Vec3) => number,
  eps: number
): Vec3 {
  const nx =
    sdfFn({ x: pos.x + eps, y: pos.y, z: pos.z }) -
    sdfFn({ x: pos.x - eps, y: pos.y, z: pos.z });
  const ny =
    sdfFn({ x: pos.x, y: pos.y + eps, z: pos.z }) -
    sdfFn({ x: pos.x, y: pos.y - eps, z: pos.z });
  const nz =
    sdfFn({ x: pos.x, y: pos.y, z: pos.z + eps }) -
    sdfFn({ x: pos.x, y: pos.y, z: pos.z - eps });

  return v3normalize({ x: nx, y: ny, z: nz });
}

// ─────────────────────────────────────────────────────────────
// Re-export helpers for use in other modules
// ─────────────────────────────────────────────────────────────

export { v3add, v3sub, v3scale, v3dot, v3length, v3normalize, v3abs, v3max, v3min, clamp };
