import type { Complex, ViewportBounds } from '../types/index';

/**
 * Standard vertical height span in complex plane units at zoom = 1.0.
 */
export const BASE_COMPLEX_SPAN_Y = 3.0;

/**
 * Adds two complex numbers: (a + bi) + (c + di) = (a + c) + (b + d)i
 */
export function complexAdd(a: Complex, b: Complex): Complex {
  return {
    re: a.re + b.re,
    im: a.im + b.im,
  };
}

/**
 * Subtracts two complex numbers: (a + bi) - (c + di) = (a - c) + (b - d)i
 */
export function complexSubtract(a: Complex, b: Complex): Complex {
  return {
    re: a.re - b.re,
    im: a.im - b.im,
  };
}

/**
 * Multiplies two complex numbers: (a + bi)(c + di) = (ac - bd) + (ad + bc)i
 */
export function complexMultiply(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

/**
 * Squares a complex number: (a + bi)^2 = (a^2 - b^2) + 2abi
 */
export function complexSquare(a: Complex): Complex {
  return {
    re: a.re * a.re - a.im * a.im,
    im: 2.0 * a.re * a.im,
  };
}

/**
 * Computes the absolute value (modulus / magnitude) of a complex number: |a + bi| = sqrt(a^2 + b^2)
 */
export function complexAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

/**
 * Computes the squared magnitude: |z|^2 = re^2 + im^2 (faster than complexAbs)
 */
export function complexAbsSq(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

/**
 * Divides complex number a by complex number b: a / b
 */
export function complexDivide(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) {
    return { re: 0, im: 0 };
  }
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

/**
 * Computes complex number raised to arbitrary real power n: z^n
 */
export function complexPower(a: Complex, n: number): Complex {
  const r = Math.hypot(a.re, a.im);
  if (r === 0) {
    return { re: 0, im: 0 };
  }
  const theta = Math.atan2(a.im, a.re);
  const rPow = Math.pow(r, n);
  return {
    re: rPow * Math.cos(n * theta),
    im: rPow * Math.sin(n * theta),
  };
}

/**
 * Complex conjugate: conj(a + bi) = a - bi
 */
export function complexConjugate(a: Complex): Complex {
  return {
    re: a.re,
    im: -a.im,
  };
}

/**
 * Linearly maps a value from [inMin, inMax] to [outMin, outMax].
 */
export function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  if (inMax === inMin) {
    return outMin;
  }
  return ((value - inMin) / (inMax - inMin)) * (outMax - outMin) + outMin;
}

/**
 * Performs linear interpolation between start and end by parameter t in [0, 1].
 */
export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

/**
 * Clamps a number to the range [min, max].
 */
export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Calculates complex bounding box coordinates for a canvas viewport.
 */
export function calculateViewportBounds(
  center: Complex,
  zoom: number,
  width: number,
  height: number
): ViewportBounds {
  const effectiveZoom = Math.max(zoom, 1e-15);
  const spanY = BASE_COMPLEX_SPAN_Y / effectiveZoom;
  const spanX = spanY * (width / Math.max(height, 1));

  return {
    xMin: center.re - spanX * 0.5,
    xMax: center.re + spanX * 0.5,
    yMin: center.im - spanY * 0.5,
    yMax: center.im + spanY * 0.5,
  };
}

/**
 * Converts screen/canvas pixel coordinates (px, py) to complex plane coordinate (re, im).
 * Screen Y is inverted (top of screen is positive imaginary axis).
 */
export function viewportToComplex(
  px: number,
  py: number,
  width: number,
  height: number,
  center: Complex,
  zoom: number
): Complex {
  const safeHeight = Math.max(height, 1);
  const effectiveZoom = Math.max(zoom, 1e-15);
  const scale = BASE_COMPLEX_SPAN_Y / (safeHeight * effectiveZoom);

  return {
    re: center.re + (px - width * 0.5) * scale,
    im: center.im - (py - height * 0.5) * scale,
  };
}

/**
 * Converts complex plane coordinate (re, im) back to canvas pixel coordinate (x, y).
 */
export function complexToViewport(
  c: Complex,
  width: number,
  height: number,
  center: Complex,
  zoom: number
): { x: number; y: number } {
  const safeHeight = Math.max(height, 1);
  const effectiveZoom = Math.max(zoom, 1e-15);
  const scale = (safeHeight * effectiveZoom) / BASE_COMPLEX_SPAN_Y;

  return {
    x: width * 0.5 + (c.re - center.re) * scale,
    y: height * 0.5 - (c.im - center.im) * scale,
  };
}
