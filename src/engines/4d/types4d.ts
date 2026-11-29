/**
 * 4D Vector, Quaternion Arithmetic, and 4D-to-3D Projection Utilities
 */

export interface Vec4 {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Quaternion {
  w: number;
  x: number;
  y: number;
  z: number;
}

export type ProjectionMode = 'stereographic' | 'orthographic' | 'perspective';

/**
 * Multiplies two quaternions using the Hamilton product:
 * (a_w + a_x i + a_y j + a_z k) * (b_w + b_x i + b_y j + b_z k)
 */
export function quatMultiply(a: Quaternion, b: Quaternion): Quaternion {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

/**
 * Squares a quaternion: q^2 = (w^2 - x^2 - y^2 - z^2) + 2w(xi + yj + zk).
 */
export function quatSquare(q: Quaternion): Quaternion {
  const twoW = 2.0 * q.w;
  return {
    w: q.w * q.w - q.x * q.x - q.y * q.y - q.z * q.z,
    x: twoW * q.x,
    y: twoW * q.y,
    z: twoW * q.z,
  };
}

/**
 * Computes the squared Euclidean norm |q|^2 = w^2 + x^2 + y^2 + z^2.
 */
export function quatAbsSq(q: Quaternion): number {
  return q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z;
}

/**
 * Computes the Euclidean norm (magnitude) |q| = sqrt(w^2 + x^2 + y^2 + z^2).
 */
export function quatAbs(q: Quaternion): number {
  return Math.hypot(q.w, q.x, q.y, q.z);
}

/**
 * Adds two quaternions component-wise.
 */
export function quatAdd(a: Quaternion, b: Quaternion): Quaternion {
  return {
    w: a.w + b.w,
    x: a.x + b.x,
    y: a.y + b.y,
    z: a.z + b.z,
  };
}

/**
 * Scales a quaternion by a real scalar s.
 */
export function quatScale(q: Quaternion, s: number): Quaternion {
  return {
    w: q.w * s,
    x: q.x * s,
    y: q.y * s,
    z: q.z * s,
  };
}

/**
 * Computes the quaternion conjugate: conj(q) = w - xi - yj - zk.
 */
export function quatConjugate(q: Quaternion): Quaternion {
  return {
    w: q.w,
    x: -q.x,
    y: -q.y,
    z: -q.z,
  };
}

/**
 * Projects a 4D point into 3D space after rotating in the XW plane by viewAngle4D (radians).
 *
 * - orthographic: drops the rotated w coordinate.
 * - perspective: central projection from 4D eye distance d = 3.0 along the W axis.
 * - stereographic: conformal stereographic projection from the positive W pole of S^3(r).
 */
export function project4Dto3D(
  point: Vec4,
  mode: ProjectionMode,
  viewAngle4D: number,
): { x: number; y: number; z: number } {
  const cosA = Math.cos(viewAngle4D);
  const sinA = Math.sin(viewAngle4D);

  // Rotate in the XW plane (orthogonal 4D rotation preserving |point|)
  const rx = point.x * cosA - point.w * sinA;
  const ry = point.y;
  const rz = point.z;
  const rw = point.x * sinA + point.w * cosA;

  if (mode === 'orthographic') {
    return { x: rx, y: ry, z: rz };
  }

  if (mode === 'perspective') {
    const cameraDistanceW = 3.0;
    const denom = Math.max(0.15, cameraDistanceW - rw);
    const scale = cameraDistanceW / denom;
    return {
      x: rx * scale,
      y: ry * scale,
      z: rz * scale,
    };
  }

  // Stereographic projection from pole (0, 0, 0, r) on S^3(r) onto w = 0
  const r = Math.hypot(rx, ry, rz, rw);
  if (r < 1e-12) {
    return { x: 0, y: 0, z: 0 };
  }
  const denom = Math.max(1e-4 * r, r - rw);
  const scale = r / denom;
  return {
    x: rx * scale,
    y: ry * scale,
    z: rz * scale,
  };
}
