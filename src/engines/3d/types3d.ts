export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Camera3D {
  position: Vec3;
  target: Vec3;
  up: Vec3;
  fov: number; // degrees
  near: number;
  far: number;
}

export type Fractal3DType =
  | 'mandelbulb'
  | 'mandelbox'
  | 'sierpinski_tetrahedron'
  | 'menger_sponge'
  | 'fractal_tree_3d'
  | 'strange_attractor';

export interface Fractal3DParams {
  type: Fractal3DType;
  camera: Camera3D;
  maxIterations: number;
  power: number; // for Mandelbulb
  scale: number; // for Mandelbox
  bailout: number;
  epsilon: number; // ray march precision
  maxSteps: number; // ray march max steps
  lightDirection: Vec3;
  ambientOcclusion: boolean;
  shadowSoftness: number;
  colorScheme: string;
}

export interface Attractor3DParams {
  type: 'lorenz' | 'rossler' | 'thomas' | 'aizawa' | 'halvorsen';
  dt: number;
  numPoints: number;
  sigma?: number;
  rho?: number;
  beta?: number; // Lorenz params
  a?: number;
  b?: number;
  c?: number; // generic attractor params
}

export interface SDFResult {
  distance: number;
  iterations: number;
}
