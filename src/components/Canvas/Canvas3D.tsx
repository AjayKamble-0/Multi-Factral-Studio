import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_SCHEMES } from '../../engines/colorSchemes';
import type { ColorSchemeId } from '../../engines/types';
import {
  DEFAULT_TREE_3D_PARAMS,
  type FractalTree3DParams,
  generateFractalTree3D,
} from '../../engines/3d/FractalTree3DEngine';
import type { Fractal3DType, Vec3 } from '../../engines/3d/types3d';

export interface Canvas3DStats {
  fps: number;
  renderTimeMs: number;
  resolution: [number, number];
  fractalType: Fractal3DType;
  radius: number;
  theta: number;
  phi: number;
  maxIter: number;
  maxSteps: number;
}

export interface Canvas3DProps {
  initialFractalType?: Exclude<Fractal3DType, 'strange_attractor'>;
  initialColorScheme?: ColorSchemeId;
  onStatsUpdate?: (stats: Canvas3DStats) => void;
}

type RaymarchFractalType = Exclude<Fractal3DType, 'strange_attractor'>;

interface Fractal3DOption {
  id: RaymarchFractalType;
  label: string;
  subtitle: string;
  defaultRadius: number;
  defaultTarget: Vec3;
}

const FRACTAL_3D_OPTIONS: Fractal3DOption[] = [
  {
    id: 'mandelbulb',
    label: 'Mandelbulb',
    subtitle: '3D Triplex Power Fractal',
    defaultRadius: 2.75,
    defaultTarget: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'mandelbox',
    label: 'Mandelbox',
    subtitle: 'Box & Sphere Fold IFS',
    defaultRadius: 7.5,
    defaultTarget: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'menger_sponge',
    label: 'Menger Sponge',
    subtitle: 'Recursive Cross Subtraction',
    defaultRadius: 3.3,
    defaultTarget: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'sierpinski_tetrahedron',
    label: 'Sierpinski Tetrahedron',
    subtitle: 'Tetrahedral IFS Polyhedron',
    defaultRadius: 3.3,
    defaultTarget: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'fractal_tree_3d',
    label: '3D Fractal Tree',
    subtitle: 'Recursive Botanical Canopy',
    defaultRadius: 4.2,
    defaultTarget: { x: 0, y: 1.35, z: 0 },
  },
];

const COLOR_SCHEME_LIST = Object.values(COLOR_SCHEMES);

const COLOR_SCHEME_INDEX: Record<ColorSchemeId, number> = {
  electric_blue: 0,
  fire_inferno: 1,
  cyberpunk_neon: 2,
  spectral_rainbow: 3,
  obsidian_monochrome: 4,
  emerald_matrix: 5,
  twilight_violet: 6,
  viridis: 5,
  magma: 1,
  plasma: 2,
};

const FRACTAL_TYPE_INT: Record<Exclude<RaymarchFractalType, 'fractal_tree_3d'>, number> = {
  mandelbulb: 0,
  mandelbox: 1,
  menger_sponge: 2,
  sierpinski_tetrahedron: 3,
};

// ─────────────────────────────────────────────────────────────
// WebGL2 Ray Marcher Shaders (GLSL ES 3.00)
// ─────────────────────────────────────────────────────────────

const RAYMARCH_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const RAYMARCH_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 u_resolution;
uniform vec3 u_cameraPos;
uniform vec3 u_cameraTarget;
uniform vec3 u_cameraUp;
uniform float u_fov;
uniform int u_fractalType; // 0: Mandelbulb, 1: Mandelbox, 2: Menger Sponge, 3: Sierpinski Tetrahedron
uniform float u_power;
uniform float u_scale;
uniform int u_maxIter;
uniform float u_bailout;
uniform float u_epsilon;
uniform int u_maxSteps;
uniform vec3 u_lightDir;
uniform int u_colorScheme;
uniform float u_time;

uniform int u_useAO;
uniform float u_shadowSoftness;

out vec4 fragColor;

#define PI 3.14159265359
#define TAU 6.28318530718

// ── Cosine Palette ──────────────────────────────────────────
vec3 evalCosinePalette(float t, int scheme) {
  vec3 a = vec3(0.5);
  vec3 b = vec3(0.5);
  vec3 c = vec3(1.0);
  vec3 d = vec3(0.0, 0.33, 0.67);

  if (scheme == 1) {
    // fire_inferno
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(2.0, 1.0, 0.0);
    d = vec3(0.5, 0.2, 0.25);
  } else if (scheme == 2) {
    // cyberpunk_neon
    a = vec3(0.8, 0.5, 0.4);
    b = vec3(0.2, 0.4, 0.2);
    c = vec3(2.0, 1.0, 1.0);
    d = vec3(0.0, 0.25, 0.25);
  } else if (scheme == 3) {
    // spectral_rainbow
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.0, 0.333, 0.667);
  } else if (scheme == 4) {
    // obsidian_monochrome
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.0, 0.0, 0.0);
  } else if (scheme == 5) {
    // emerald_matrix
    a = vec3(0.5, 0.6, 0.5);
    b = vec3(0.5, 0.4, 0.5);
    c = vec3(0.5, 1.0, 0.5);
    d = vec3(0.1, 0.15, 0.2);
  } else if (scheme == 6) {
    // twilight_violet
    a = vec3(0.6, 0.4, 0.7);
    b = vec3(0.4, 0.4, 0.3);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.3, 0.2, 0.8);
  }

  return clamp(a + b * cos(TAU * (c * t + d)), 0.0, 1.0);
}

// ── Mandelbulb SDF (Triplex Spherical Algebra) ──────────────
vec2 mandelbulbSDF(vec3 pos) {
  float bound = length(pos) - 2.3;
  if (bound > 0.25) {
    return vec2(bound, 0.0);
  }

  vec3 z = pos;
  float dr = 1.0;
  float r = 0.0;
  float trap = 1e10;
  float iter = 0.0;
  float n = max(u_power, 2.0);
  float bailout = max(u_bailout, 2.0);

  for (int i = 0; i < 64; i++) {
    if (i >= u_maxIter) break;
    r = length(z);
    if (r > bailout) break;

    trap = min(trap, r);

    float safeR = max(r, 1e-6);
    float theta = acos(clamp(z.z / safeR, -1.0, 1.0));
    float phi = (abs(z.x) + abs(z.y) > 1e-7) ? atan(z.y, z.x) : 0.0;

    float rPowM1 = pow(safeR, n - 1.0);
    dr = rPowM1 * n * dr + 1.0;

    float zr = rPowM1 * r;
    float nTheta = theta * n;
    float nPhi = phi * n;

    z = zr * vec3(
      sin(nTheta) * cos(nPhi),
      sin(nTheta) * sin(nPhi),
      cos(nTheta)
    ) + pos;

    iter += 1.0;
  }

  float dist = 0.5 * log(max(r, 1e-6)) * r / max(dr, 1e-6);
  float colorVal = clamp(0.12 + 0.65 * trap + 0.35 * (iter / float(max(u_maxIter, 1))), 0.0, 1.0);
  return vec2(dist, colorVal);
}

// ── Mandelbox SDF (Box Fold + Ball Fold) ────────────────────
void boxFold(inout vec3 z) {
  const float foldingLimit = 1.0;
  z = clamp(z, -foldingLimit, foldingLimit) * 2.0 - z;
}

void ballFold(inout vec3 z, inout float dz) {
  const float fixedRadius2 = 1.0;
  const float minRadius2 = 0.25;
  float r2 = dot(z, z);
  if (r2 < minRadius2) {
    float temp = fixedRadius2 / minRadius2;
    z *= temp;
    dz *= temp;
  } else if (r2 < fixedRadius2) {
    float temp = fixedRadius2 / r2;
    z *= temp;
    dz *= temp;
  }
}

vec2 mandelboxSDF(vec3 pos) {
  float bound = length(pos) - 14.0;
  if (bound > 0.5) {
    return vec2(bound, 0.0);
  }

  vec3 c = pos;
  vec3 z = pos;
  float dr = 1.0;
  float trap = 1e10;
  float iter = 0.0;
  float s = (abs(u_scale) < 0.001) ? 0.001 : u_scale;

  for (int i = 0; i < 64; i++) {
    if (i >= u_maxIter) break;
    boxFold(z);
    ballFold(z, dr);
    z = s * z + c;
    dr = dr * abs(s) + 1.0;
    trap = min(trap, length(z));
    iter += 1.0;
    if (dot(z, z) > 1000.0) break;
  }

  float r = length(z);
  float dist = 0.85 * r / max(abs(dr), 1e-6);
  float colorVal = clamp(0.15 + 0.2 * trap + 0.45 * (iter / float(max(u_maxIter, 1))), 0.0, 1.0);
  return vec2(dist, colorVal);
}

// ── Menger Sponge SDF (Recursive Cross Subtraction) ─────────
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

vec2 mengerSpongeSDF(vec3 p) {
  float d = sdBox(p, vec3(1.0));
  float trap = 0.0;
  float s = 1.0;
  int iters = min(max(u_maxIter, 1), 8);

  for (int m = 0; m < 8; m++) {
    if (m >= iters) break;
    vec3 a = mod(p * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));

    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;

    if (c > d) {
      d = c;
      trap = float(m + 1) / float(iters);
    }
  }

  float colorVal = clamp(0.15 + 0.65 * trap + 0.2 * (0.5 + 0.5 * sin(3.0 * length(p))), 0.0, 1.0);
  return vec2(d, colorVal);
}

// ── Sierpinski Tetrahedron SDF (4-Vertex IFS Fold) ──────────
vec2 sierpinskiTetrahedronSDF(vec3 pos) {
  float bound = length(pos) - 2.4;
  if (bound > 0.25) {
    return vec2(bound, 0.0);
  }

  vec3 z = pos;
  float scale = 1.0;
  float trap = 1e10;
  int iters = min(max(u_maxIter, 1), 16);

  for (int i = 0; i < 16; i++) {
    if (i >= iters) break;
    if (z.x + z.y < 0.0) z.xy = -z.yx;
    if (z.x + z.z < 0.0) z.xz = -z.zx;
    if (z.y + z.z < 0.0) z.yz = -z.zy;
    z = z * 2.0 - vec3(1.0);
    scale *= 2.0;
    trap = min(trap, length(z));
  }

  float md = max(
    max(-z.x - z.y - z.z, z.x + z.y - z.z),
    max(z.x - z.y + z.z, -z.x + z.y + z.z)
  );
  float dist = (md - 1.0) / (1.7320508 * scale);
  float colorVal = clamp(0.18 + 0.35 * trap + 0.25 * length(pos), 0.0, 1.0);
  return vec2(dist, colorVal);
}

// ── Unified Scene SDF Dispatch ──────────────────────────────
vec2 mapScene(vec3 p) {
  if (u_fractalType == 1) {
    return mandelboxSDF(p);
  } else if (u_fractalType == 2) {
    return mengerSpongeSDF(p);
  } else if (u_fractalType == 3) {
    return sierpinskiTetrahedronSDF(p);
  }
  return mandelbulbSDF(p);
}

// ── Normal Estimation via Forward Differences ───────────────
vec3 estimateNormal(vec3 p) {
  float h = max(u_epsilon * 1.5, 0.0004);
  float d0 = mapScene(p).x;
  vec3 n = vec3(
    mapScene(p + vec3(h, 0.0, 0.0)).x - d0,
    mapScene(p + vec3(0.0, h, 0.0)).x - d0,
    mapScene(p + vec3(0.0, 0.0, h)).x - d0
  );
  float len = length(n);
  return (len > 1e-8) ? (n / len) : vec3(0.0, 1.0, 0.0);
}

// ── Soft Shadow Secondary Ray March ─────────────────────────
float calcSoftShadow(vec3 ro, vec3 rd, float mint, float maxt, float k) {
  if (k <= 0.0) return 1.0;
  float res = 1.0;
  float t = mint;
  for (int i = 0; i < 40; i++) {
    float h = mapScene(ro + rd * t).x;
    if (h < u_epsilon * 0.5) return 0.0;
    res = min(res, k * h / max(t, 1e-4));
    t += clamp(h, 0.015, 0.25);
    if (t > maxt) break;
  }
  return clamp(res, 0.0, 1.0);
}

// ── Ambient Occlusion Along Normal ──────────────────────────
float calcAO(vec3 pos, vec3 nor) {
  if (u_useAO == 0) return 1.0;
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.012 + 0.11 * float(i) / 4.0;
    float d = mapScene(pos + h * nor).x;
    occ += (h - d) * sca;
    sca *= 0.85;
  }
  return clamp(1.0 - 2.3 * occ, 0.0, 1.0);
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_resolution) / max(u_resolution.y, 1.0);

  // Camera ray basis
  vec3 forward = normalize(u_cameraTarget - u_cameraPos);
  vec3 worldUp = normalize(u_cameraUp);
  if (abs(dot(forward, worldUp)) > 0.999) {
    worldUp = vec3(0.0, 0.0, 1.0);
  }
  vec3 right = normalize(cross(forward, worldUp));
  vec3 up = cross(right, forward);

  float fovScale = tan(radians(u_fov) * 0.5);
  vec3 ro = u_cameraPos;
  vec3 rd = normalize(forward + (uv.x * right + uv.y * up) * fovScale);

  // Background gradient with subtle time shimmer
  float bgGrad = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 bgCol = mix(vec3(0.015, 0.018, 0.032), vec3(0.045, 0.06, 0.11), bgGrad);
  bgCol += vec3(0.004, 0.008, 0.014) * (0.5 + 0.5 * sin(u_time * 0.35 + uv.x * 2.0 + uv.y));

  // Ray marching loop
  float t = 0.0;
  float minDist = 1e10;
  float colorTrap = 0.0;
  int stepsTaken = 0;
  bool hit = false;
  float maxRayDist = (u_fractalType == 1) ? 50.0 : 30.0;

  for (int i = 0; i < 256; i++) {
    if (i >= u_maxSteps) break;
    vec3 p = ro + rd * t;
    vec2 res = mapScene(p);
    float d = res.x;
    colorTrap = res.y;
    minDist = min(minDist, max(d, 0.0));
    stepsTaken = i;

    if (d < u_epsilon) {
      hit = true;
      break;
    }

    t += d;
    if (t > maxRayDist) break;
  }

  vec3 col = bgCol;

  if (hit) {
    vec3 hitPos = ro + rd * t;
    vec3 n = estimateNormal(hitPos);
    vec3 lightDir = normalize(u_lightDir);
    vec3 viewDir = -rd;

    // Cosine palette base color from orbit trap / iterations + step density
    float stepRatio = float(stepsTaken) / float(max(u_maxSteps, 1));
    float paletteT = fract(colorTrap * 0.85 + stepRatio * 0.25);
    vec3 albedo = evalCosinePalette(paletteT, u_colorScheme);

    // Ambient occlusion & soft shadow
    float ao = calcAO(hitPos, n);
    float shadow = calcSoftShadow(hitPos + n * (u_epsilon * 4.0), lightDir, 0.02, 8.0, u_shadowSoftness);

    // Phong lighting (ambient 0.15, diffuse, specular)
    float ambient = 0.15;
    float diff = max(dot(n, lightDir), 0.0);
    vec3 reflectDir = reflect(-lightDir, n);
    float spec = pow(max(dot(viewDir, reflectDir), 0.0), 28.0);

    // Subtle secondary rim bounce light from opposite side for readable silhouettes
    float rim = pow(clamp(1.0 - max(dot(n, viewDir), 0.0), 0.0, 1.0), 3.0);

    vec3 lit = albedo * (ambient * ao + 0.85 * diff * shadow + 0.12 * rim * ao);
    lit += vec3(0.95, 0.98, 1.0) * (0.42 * spec * shadow * ao);

    // Exponential distance fog
    float fogDensity = (u_fractalType == 1) ? 0.0022 : 0.012;
    float fogFactor = 1.0 - exp(-fogDensity * t * t);
    col = mix(lit, bgCol, clamp(fogFactor, 0.0, 1.0));
  } else {
    // Atmospheric glow around fractal edge using step density
    float glowRatio = float(stepsTaken) / float(max(u_maxSteps, 1));
    vec3 glowPalette = evalCosinePalette(0.35 + 0.2 * glowRatio, u_colorScheme);
    float proximityGlow = exp(-12.0 * minDist) * 0.18 + pow(glowRatio, 2.2) * 0.35;
    col += glowPalette * proximityGlow;
  }

  // Gamma correction
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;

// ─────────────────────────────────────────────────────────────
// WebGL2 Mesh Shaders for 3D Fractal Tree
// ─────────────────────────────────────────────────────────────

const TREE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_position;
in vec3 a_normal;
in float a_depthNorm;

uniform mat4 u_viewProj;

out vec3 v_worldPos;
out vec3 v_normal;
out float v_depthNorm;

void main() {
  v_worldPos = a_position;
  v_normal = a_normal;
  v_depthNorm = a_depthNorm;
  gl_Position = u_viewProj * vec4(a_position, 1.0);
}
`;

const TREE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in vec3 v_worldPos;
in vec3 v_normal;
in float v_depthNorm;

uniform vec3 u_cameraPos;
uniform vec3 u_lightDir;
uniform int u_colorScheme;

out vec4 fragColor;

#define TAU 6.28318530718

vec3 evalCosinePalette(float t, int scheme) {
  vec3 a = vec3(0.5);
  vec3 b = vec3(0.5);
  vec3 c = vec3(1.0);
  vec3 d = vec3(0.0, 0.33, 0.67);

  if (scheme == 1) {
    a = vec3(0.5, 0.5, 0.5); b = vec3(0.5, 0.5, 0.5); c = vec3(2.0, 1.0, 0.0); d = vec3(0.5, 0.2, 0.25);
  } else if (scheme == 2) {
    a = vec3(0.8, 0.5, 0.4); b = vec3(0.2, 0.4, 0.2); c = vec3(2.0, 1.0, 1.0); d = vec3(0.0, 0.25, 0.25);
  } else if (scheme == 3) {
    a = vec3(0.5, 0.5, 0.5); b = vec3(0.5, 0.5, 0.5); c = vec3(1.0, 1.0, 1.0); d = vec3(0.0, 0.333, 0.667);
  } else if (scheme == 4) {
    a = vec3(0.5, 0.5, 0.5); b = vec3(0.5, 0.5, 0.5); c = vec3(1.0, 1.0, 1.0); d = vec3(0.0, 0.0, 0.0);
  } else if (scheme == 5) {
    a = vec3(0.5, 0.6, 0.5); b = vec3(0.5, 0.4, 0.5); c = vec3(0.5, 1.0, 0.5); d = vec3(0.1, 0.15, 0.2);
  } else if (scheme == 6) {
    a = vec3(0.6, 0.4, 0.7); b = vec3(0.4, 0.4, 0.3); c = vec3(1.0, 1.0, 1.0); d = vec3(0.3, 0.2, 0.8);
  }
  return clamp(a + b * cos(TAU * (c * t + d)), 0.0, 1.0);
}

void main() {
  vec3 n = normalize(v_normal);
  vec3 l = normalize(u_lightDir);
  vec3 v = normalize(u_cameraPos - v_worldPos);
  vec3 r = reflect(-l, n);

  vec3 albedo = evalCosinePalette(v_depthNorm * 0.8 + 0.1, u_colorScheme);
  float ambient = 0.22;
  float diff = max(dot(n, l), 0.0);
  float backDiff = max(dot(n, -l), 0.0) * 0.2;
  float spec = pow(max(dot(v, r), 0.0), 20.0);

  vec3 col = albedo * (ambient + 0.78 * diff + backDiff) + vec3(0.9) * (0.25 * spec);
  float dist = length(u_cameraPos - v_worldPos);
  float fog = 1.0 - exp(-0.004 * dist * dist);
  vec3 bg = vec3(0.02, 0.025, 0.045);
  col = mix(col, bg, clamp(fog, 0.0, 1.0));
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;

// ─────────────────────────────────────────────────────────────
// Matrix & Geometry Utilities
// ─────────────────────────────────────────────────────────────

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL2 shader object.');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Failed to create WebGL2 program.');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown shader link error';
    gl.deleteProgram(program);
    throw new Error(log);
  }
  return program;
}

function buildViewProjMatrix(
  eye: Vec3,
  target: Vec3,
  up: Vec3,
  fovDeg: number,
  aspect: number,
  near: number,
  far: number
): Float32Array {
  // Forward (f = normalize(target - eye))
  let fx = target.x - eye.x;
  let fy = target.y - eye.y;
  let fz = target.z - eye.z;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  // Right (r = normalize(cross(f, up)))
  let rx = fy * up.z - fz * up.y;
  let ry = fz * up.x - fx * up.z;
  let rz = fx * up.y - fy * up.x;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  // Recomputed Up (u = cross(r, f))
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const tx = -(rx * eye.x + ry * eye.y + rz * eye.z);
  const ty = -(ux * eye.x + uy * eye.y + uz * eye.z);
  const tz = fx * eye.x + fy * eye.y + fz * eye.z;

  const f = 1.0 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const nf = 1.0 / (near - far);

  const p00 = f / Math.max(aspect, 0.01);
  const p11 = f;
  const p22 = (far + near) * nf;
  const p32 = 2 * far * near * nf;

  // Multiply P * V in column-major order
  const out = new Float32Array(16);
  out[0] = p00 * rx;
  out[1] = p11 * ux;
  out[2] = p22 * -fx;
  out[3] = fx;

  out[4] = p00 * ry;
  out[5] = p11 * uy;
  out[6] = p22 * -fy;
  out[7] = fy;

  out[8] = p00 * rz;
  out[9] = p11 * uz;
  out[10] = p22 * -fz;
  out[11] = fz;

  out[12] = p00 * tx;
  out[13] = p11 * ty;
  out[14] = p22 * tz + p32;
  out[15] = -tz;

  return out;
}

/**
 * Converts 3D tree branches into an interleaved triangle mesh:
 * [px, py, pz, nx, ny, nz, depthNorm] per vertex (6 radial sides per branch).
 */
function buildTreeCylinderMesh(params: FractalTree3DParams): {
  vertices: Float32Array;
  vertexCount: number;
} {
  const branches = generateFractalTree3D(params);
  const sides = 6;
  const floatsPerVertex = 7;
  const verticesPerBranch = sides * 6;
  const data = new Float32Array(branches.length * verticesPerBranch * floatsPerVertex);
  const maxDepth = Math.max(params.maxDepth, 1);

  let offset = 0;

  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    const dx = br.end.x - br.start.x;
    const dy = br.end.y - br.start.y;
    const dz = br.end.z - br.start.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ax = dx / len;
    const ay = dy / len;
    const az = dz / len;

    // Reference axis for tangent frame
    const refX = Math.abs(ax) < 0.85 ? 1 : 0;
    const refY = 0;
    const refZ = Math.abs(ax) < 0.85 ? 0 : 1;

    let ux = refY * az - refZ * ay;
    let uy = refZ * ax - refX * az;
    let uz = refX * ay - refY * ax;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;

    const vx = ay * uz - az * uy;
    const vy = az * ux - ax * uz;
    const vz = ax * uy - ay * ux;

    const r0 = br.radius;
    const r1 = br.radius * params.radiusRatio;
    const depthNorm = br.depth / maxDepth;

    for (let s = 0; s < sides; s++) {
      const a0 = (2 * Math.PI * s) / sides;
      const a1 = (2 * Math.PI * ((s + 1) % sides)) / sides;

      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const n0x = ux * c0 + vx * s0;
      const n0y = uy * c0 + vy * s0;
      const n0z = uz * c0 + vz * s0;

      const n1x = ux * c1 + vx * s1;
      const n1y = uy * c1 + vy * s1;
      const n1z = uz * c1 + vz * s1;

      // 4 ring vertices for quad (p00, p01, p10, p11)
      const p00x = br.start.x + n0x * r0;
      const p00y = br.start.y + n0y * r0;
      const p00z = br.start.z + n0z * r0;

      const p01x = br.start.x + n1x * r0;
      const p01y = br.start.y + n1y * r0;
      const p01z = br.start.z + n1z * r0;

      const p10x = br.end.x + n0x * r1;
      const p10y = br.end.y + n0y * r1;
      const p10z = br.end.z + n0z * r1;

      const p11x = br.end.x + n1x * r1;
      const p11y = br.end.y + n1y * r1;
      const p11z = br.end.z + n1z * r1;

      const d0 = Math.max(0, depthNorm - 0.05);
      const d1 = Math.min(1, depthNorm + 0.05);

      // Triangle 1: p00, p01, p11
      data[offset++] = p00x; data[offset++] = p00y; data[offset++] = p00z;
      data[offset++] = n0x;  data[offset++] = n0y;  data[offset++] = n0z;
      data[offset++] = d0;

      data[offset++] = p01x; data[offset++] = p01y; data[offset++] = p01z;
      data[offset++] = n1x;  data[offset++] = n1y;  data[offset++] = n1z;
      data[offset++] = d0;

      data[offset++] = p11x; data[offset++] = p11y; data[offset++] = p11z;
      data[offset++] = n1x;  data[offset++] = n1y;  data[offset++] = n1z;
      data[offset++] = d1;

      // Triangle 2: p00, p11, p10
      data[offset++] = p00x; data[offset++] = p00y; data[offset++] = p00z;
      data[offset++] = n0x;  data[offset++] = n0y;  data[offset++] = n0z;
      data[offset++] = d0;

      data[offset++] = p11x; data[offset++] = p11y; data[offset++] = p11z;
      data[offset++] = n1x;  data[offset++] = n1y;  data[offset++] = n1z;
      data[offset++] = d1;

      data[offset++] = p10x; data[offset++] = p10y; data[offset++] = p10z;
      data[offset++] = n0x;  data[offset++] = n0y;  data[offset++] = n0z;
      data[offset++] = d1;
    }
  }

  return {
    vertices: data,
    vertexCount: branches.length * verticesPerBranch,
  };
}

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────

export const Canvas3D: React.FC<Canvas3DProps> = ({
  initialFractalType = 'mandelbulb',
  initialColorScheme = 'electric_blue',
  onStatsUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const initialOption = useMemo(
    () => FRACTAL_3D_OPTIONS.find((o) => o.id === initialFractalType) ?? FRACTAL_3D_OPTIONS[0],
    [initialFractalType]
  );

  // Fractal & rendering parameters
  const [fractalType, setFractalType] = useState<RaymarchFractalType>(initialFractalType);
  const [power, setPower] = useState<number>(8);
  const [scale, setScale] = useState<number>(2.0);
  const [maxIter, setMaxIter] = useState<number>(12);
  const [maxSteps, setMaxSteps] = useState<number>(128);
  const [colorScheme, setColorScheme] = useState<ColorSchemeId>(initialColorScheme);
  const [ambientOcclusion, setAmbientOcclusion] = useState<boolean>(true);
  const [softShadows, setSoftShadows] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [qualityScale, setQualityScale] = useState<number>(1.0);

  // 3D Fractal Tree parameters (when fractalType === 'fractal_tree_3d')
  const [treeParams, setTreeParams] = useState<FractalTree3DParams>({
    ...DEFAULT_TREE_3D_PARAMS,
  });

  // UI visibility
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  // Stats display state (throttled updates)
  const [stats, setStats] = useState<Canvas3DStats>({
    fps: 60,
    renderTimeMs: 0,
    resolution: [800, 600],
    fractalType: initialFractalType,
    radius: initialOption.defaultRadius,
    theta: 0.75,
    phi: 1.2,
    maxIter: 12,
    maxSteps: 128,
  });

  // Mutable camera ref for smooth 60fps orbit updates without React state churn
  const cameraRef = useRef<{
    theta: number;
    phi: number;
    radius: number;
    target: Vec3;
    fov: number;
  }>({
    theta: 0.75,
    phi: 1.2,
    radius: initialOption.defaultRadius,
    target: { ...initialOption.defaultTarget },
    fov: 45,
  });

  // Mutable live shader parameters ref read inside rAF loop
  const paramsRef = useRef({
    fractalType,
    power,
    scale,
    maxIter,
    maxSteps,
    colorScheme,
    ambientOcclusion,
    softShadows,
    autoRotate,
    qualityScale,
    dimensions,
  });

  paramsRef.current = {
    fractalType,
    power,
    scale,
    maxIter,
    maxSteps,
    colorScheme,
    ambientOcclusion,
    softShadows,
    autoRotate,
    qualityScale,
    dimensions,
  };

  // Drag / touch tracking refs
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const pinchDistRef = useRef<number | null>(null);

  // WebGL2 objects ref
  const glStateRef = useRef<{
    gl: WebGL2RenderingContext;
    rayProgram: WebGLProgram;
    quadVao: WebGLVertexArrayObject;
    quadVbo: WebGLBuffer;
    rayUniforms: Record<string, WebGLUniformLocation | null>;
    treeProgram: WebGLProgram;
    treeVao: WebGLVertexArrayObject;
    treeVbo: WebGLBuffer;
    treeVertexCount: number;
    treeUniforms: Record<string, WebGLUniformLocation | null>;
  } | null>(null);

  // Handle fractal type switch with optimal framing
  const handleSelectFractalType = useCallback((nextType: RaymarchFractalType) => {
    setFractalType(nextType);
    const opt = FRACTAL_3D_OPTIONS.find((o) => o.id === nextType);
    if (opt) {
      cameraRef.current.radius = opt.defaultRadius;
      cameraRef.current.target = { ...opt.defaultTarget };
      cameraRef.current.phi = nextType === 'fractal_tree_3d' ? 1.32 : 1.18;
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    const opt = FRACTAL_3D_OPTIONS.find((o) => o.id === paramsRef.current.fractalType);
    cameraRef.current.theta = 0.75;
    cameraRef.current.phi = paramsRef.current.fractalType === 'fractal_tree_3d' ? 1.32 : 1.18;
    cameraRef.current.radius = opt ? opt.defaultRadius : 2.75;
    cameraRef.current.target = opt ? { ...opt.defaultTarget } : { x: 0, y: 0, z: 0 };
  }, []);

  // Responsive ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Initialize WebGL2 context, shaders, and buffers
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });

    if (!gl) {
      setWebglError('WebGL2 is not supported in this browser or GPU context.');
      return;
    }

    try {
      // 1. Ray Marching Program & Fullscreen Quad VAO
      const rayProgram = createProgram(gl, RAYMARCH_VERTEX_SHADER, RAYMARCH_FRAGMENT_SHADER);

      const quadVao = gl.createVertexArray();
      const quadVbo = gl.createBuffer();
      if (!quadVao || !quadVbo) {
        throw new Error('Failed to allocate WebGL2 fullscreen quad buffers.');
      }

      gl.bindVertexArray(quadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
      const quadVerts = new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(rayProgram, 'a_position');
      if (posLoc !== -1) {
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      }

      const uniformNames = [
        'u_resolution',
        'u_cameraPos',
        'u_cameraTarget',
        'u_cameraUp',
        'u_fov',
        'u_fractalType',
        'u_power',
        'u_scale',
        'u_maxIter',
        'u_bailout',
        'u_epsilon',
        'u_maxSteps',
        'u_lightDir',
        'u_colorScheme',
        'u_time',
        'u_useAO',
        'u_shadowSoftness',
      ];
      const rayUniforms: Record<string, WebGLUniformLocation | null> = {};
      for (const name of uniformNames) {
        rayUniforms[name] = gl.getUniformLocation(rayProgram, name);
      }

      // 2. 3D Fractal Tree Mesh Program & VAO
      const treeProgram = createProgram(gl, TREE_VERTEX_SHADER, TREE_FRAGMENT_SHADER);
      const treeVao = gl.createVertexArray();
      const treeVbo = gl.createBuffer();
      if (!treeVao || !treeVbo) {
        throw new Error('Failed to allocate WebGL2 tree mesh buffers.');
      }

      gl.bindVertexArray(treeVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, treeVbo);

      const stride = 7 * 4;
      const tPosLoc = gl.getAttribLocation(treeProgram, 'a_position');
      const tNormLoc = gl.getAttribLocation(treeProgram, 'a_normal');
      const tDepthLoc = gl.getAttribLocation(treeProgram, 'a_depthNorm');

      if (tPosLoc !== -1) {
        gl.enableVertexAttribArray(tPosLoc);
        gl.vertexAttribPointer(tPosLoc, 3, gl.FLOAT, false, stride, 0);
      }
      if (tNormLoc !== -1) {
        gl.enableVertexAttribArray(tNormLoc);
        gl.vertexAttribPointer(tNormLoc, 3, gl.FLOAT, false, stride, 3 * 4);
      }
      if (tDepthLoc !== -1) {
        gl.enableVertexAttribArray(tDepthLoc);
        gl.vertexAttribPointer(tDepthLoc, 1, gl.FLOAT, false, stride, 6 * 4);
      }

      gl.bindVertexArray(null);

      const treeUniforms: Record<string, WebGLUniformLocation | null> = {
        u_viewProj: gl.getUniformLocation(treeProgram, 'u_viewProj'),
        u_cameraPos: gl.getUniformLocation(treeProgram, 'u_cameraPos'),
        u_lightDir: gl.getUniformLocation(treeProgram, 'u_lightDir'),
        u_colorScheme: gl.getUniformLocation(treeProgram, 'u_colorScheme'),
      };

      glStateRef.current = {
        gl,
        rayProgram,
        quadVao,
        quadVbo,
        rayUniforms,
        treeProgram,
        treeVao,
        treeVbo,
        treeVertexCount: 0,
        treeUniforms,
      };
      setWebglError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setWebglError(`WebGL2 Shader Error: ${msg}`);
      return;
    }

    return () => {
      const state = glStateRef.current;
      if (state) {
        const { gl: g } = state;
        g.deleteBuffer(state.quadVbo);
        g.deleteVertexArray(state.quadVao);
        g.deleteProgram(state.rayProgram);
        g.deleteBuffer(state.treeVbo);
        g.deleteVertexArray(state.treeVao);
        g.deleteProgram(state.treeProgram);
        glStateRef.current = null;
      }
    };
  }, []);

  // Upload 3D Fractal Tree VBO whenever treeParams change
  useEffect(() => {
    const state = glStateRef.current;
    if (!state) return;

    const { vertices, vertexCount } = buildTreeCylinderMesh(treeParams);
    state.gl.bindBuffer(state.gl.ARRAY_BUFFER, state.treeVbo);
    state.gl.bufferData(state.gl.ARRAY_BUFFER, vertices, state.gl.STATIC_DRAW);
    state.treeVertexCount = vertexCount;
  }, [treeParams]);

  // Non-passive wheel listener for smooth zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 1.09 : 1 / 1.09;
      const nextRadius = cameraRef.current.radius * zoomFactor;
      cameraRef.current.radius = Math.max(1.15, Math.min(28.0, nextRadius));
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  // Main requestAnimationFrame render loop
  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    let lastFrameTime = startTime;
    let lastStatsFlush = startTime;
    const frameIntervals: number[] = [];

    const renderLoop = (now: number) => {
      rafId = requestAnimationFrame(renderLoop);

      const state = glStateRef.current;
      const canvas = canvasRef.current;
      if (!state || !canvas) return;

      const dtMs = Math.max(0.1, now - lastFrameTime);
      lastFrameTime = now;
      const dtSec = Math.min(dtMs / 1000, 0.1);

      const live = paramsRef.current;

      // Gentle auto-orbit when not dragging
      if (live.autoRotate && !dragRef.current.active) {
        cameraRef.current.theta += dtSec * 0.25;
      }

      // Compute canvas resolution respecting qualityScale
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(64, Math.floor(live.dimensions.width * dpr * live.qualityScale));
      const targetHeight = Math.max(64, Math.floor(live.dimensions.height * dpr * live.qualityScale));

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      const { gl } = state;
      gl.viewport(0, 0, targetWidth, targetHeight);

      // Orbit camera math:
      // eye = target + radius * vec3(sin(phi)*cos(theta), cos(phi), sin(phi)*sin(theta))
      const { theta, phi, radius, target, fov } = cameraRef.current;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const eye: Vec3 = {
        x: target.x + radius * sinPhi * Math.cos(theta),
        y: target.y + radius * cosPhi,
        z: target.z + radius * sinPhi * Math.sin(theta),
      };

      const elapsedSec = (now - startTime) * 0.001;
      const lightDir: [number, number, number] = [0.65, 0.85, 0.45];
      const schemeInt = COLOR_SCHEME_INDEX[live.colorScheme] ?? 0;

      const drawStart = performance.now();

      if (live.fractalType === 'fractal_tree_3d') {
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0.02, 0.025, 0.045, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        if (state.treeVertexCount > 0) {
          gl.useProgram(state.treeProgram);
          gl.bindVertexArray(state.treeVao);

          const aspect = targetWidth / Math.max(targetHeight, 1);
          const viewProj = buildViewProjMatrix(
            eye,
            target,
            { x: 0, y: 1, z: 0 },
            fov,
            aspect,
            0.05,
            100.0
          );

          const u = state.treeUniforms;
          if (u.u_viewProj) gl.uniformMatrix4fv(u.u_viewProj, false, viewProj);
          if (u.u_cameraPos) gl.uniform3f(u.u_cameraPos, eye.x, eye.y, eye.z);
          if (u.u_lightDir) gl.uniform3f(u.u_lightDir, lightDir[0], lightDir[1], lightDir[2]);
          if (u.u_colorScheme) gl.uniform1i(u.u_colorScheme, schemeInt);

          gl.drawArrays(gl.TRIANGLES, 0, state.treeVertexCount);
          gl.bindVertexArray(null);
        }
      } else {
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(state.rayProgram);
        gl.bindVertexArray(state.quadVao);

        const u = state.rayUniforms;
        const typeInt = FRACTAL_TYPE_INT[live.fractalType];

        if (u.u_resolution) gl.uniform2f(u.u_resolution, targetWidth, targetHeight);
        if (u.u_cameraPos) gl.uniform3f(u.u_cameraPos, eye.x, eye.y, eye.z);
        if (u.u_cameraTarget) gl.uniform3f(u.u_cameraTarget, target.x, target.y, target.z);
        if (u.u_cameraUp) gl.uniform3f(u.u_cameraUp, 0.0, 1.0, 0.0);
        if (u.u_fov) gl.uniform1f(u.u_fov, fov);
        if (u.u_fractalType) gl.uniform1i(u.u_fractalType, typeInt);
        if (u.u_power) gl.uniform1f(u.u_power, live.power);
        if (u.u_scale) gl.uniform1f(u.u_scale, live.scale);
        if (u.u_maxIter) gl.uniform1i(u.u_maxIter, live.maxIter);
        if (u.u_bailout) gl.uniform1f(u.u_bailout, 4.0);
        if (u.u_epsilon) gl.uniform1f(u.u_epsilon, 0.001);
        if (u.u_maxSteps) gl.uniform1i(u.u_maxSteps, live.maxSteps);
        if (u.u_lightDir) gl.uniform3f(u.u_lightDir, lightDir[0], lightDir[1], lightDir[2]);
        if (u.u_colorScheme) gl.uniform1i(u.u_colorScheme, schemeInt);
        if (u.u_time) gl.uniform1f(u.u_time, elapsedSec);
        if (u.u_useAO) gl.uniform1i(u.u_useAO, live.ambientOcclusion ? 1 : 0);
        if (u.u_shadowSoftness) gl.uniform1f(u.u_shadowSoftness, live.softShadows ? 12.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindVertexArray(null);
      }

      const drawEnd = performance.now();

      frameIntervals.push(dtMs);
      if (frameIntervals.length > 24) {
        frameIntervals.shift();
      }

      // Throttle React HUD stats updates to ~5 Hz
      if (now - lastStatsFlush > 180) {
        lastStatsFlush = now;
        const avgInterval =
          frameIntervals.reduce((acc, v) => acc + v, 0) / frameIntervals.length;
        const fps = Math.min(240, Math.max(1, Math.round(1000 / avgInterval)));

        const nextStats: Canvas3DStats = {
          fps,
          renderTimeMs: drawEnd - drawStart,
          resolution: [targetWidth, targetHeight],
          fractalType: live.fractalType,
          radius: cameraRef.current.radius,
          theta: cameraRef.current.theta,
          phi: cameraRef.current.phi,
          maxIter: live.maxIter,
          maxSteps: live.maxSteps,
        };
        setStats(nextStats);
        onStatsUpdate?.(nextStats);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [onStatsUpdate]);

  // Mouse orbit interaction
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    cameraRef.current.theta -= dx * 0.008;
    cameraRef.current.phi = Math.max(
      0.1,
      Math.min(Math.PI - 0.1, cameraRef.current.phi - dy * 0.008)
    );
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
    setIsDragging(false);
  };

  // Touch orbit & pinch zoom
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      dragRef.current = {
        active: true,
        lastX: e.touches[0].clientX,
        lastY: e.touches[0].clientY,
      };
      pinchDistRef.current = null;
      setIsDragging(true);
    } else if (e.touches.length === 2) {
      dragRef.current.active = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1 && dragRef.current.active) {
      const dx = e.touches[0].clientX - dragRef.current.lastX;
      const dy = e.touches[0].clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.touches[0].clientX;
      dragRef.current.lastY = e.touches[0].clientY;

      cameraRef.current.theta -= dx * 0.008;
      cameraRef.current.phi = Math.max(
        0.1,
        Math.min(Math.PI - 0.1, cameraRef.current.phi - dy * 0.008)
      );
    } else if (e.touches.length === 2 && pinchDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const ratio = pinchDistRef.current / dist;
        cameraRef.current.radius = Math.max(
          1.15,
          Math.min(28.0, cameraRef.current.radius * ratio)
        );
        pinchDistRef.current = dist;
      }
    }
  };

  const handleTouchEnd = () => {
    dragRef.current.active = false;
    pinchDistRef.current = null;
    setIsDragging(false);
  };

  const currentOption = FRACTAL_3D_OPTIONS.find((o) => o.id === fractalType) ?? FRACTAL_3D_OPTIONS[0];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-zinc-950 text-zinc-100 select-none"
    >
      {/* WebGL2 Canvas */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      />

      {/* WebGL2 Error Banner */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/90 p-6 z-30">
          <div className="max-w-md rounded-2xl bg-zinc-900 border border-red-500/40 p-5 text-sm text-red-200 shadow-2xl">
            <h3 className="font-bold text-red-400 mb-2">WebGL2 Renderer Unavailable</h3>
            <p className="text-zinc-300 leading-relaxed">{webglError}</p>
          </div>
        </div>
      )}

      {/* Floating Control Panel (Top Left) */}
      <div className="absolute top-4 left-4 z-20 w-72 max-h-[calc(100vh-2rem)] flex flex-col rounded-2xl bg-zinc-900/85 backdrop-blur-xl border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
              WebGL2 Ray Marcher
            </div>
            <h2 className="text-sm font-bold text-zinc-100">{currentOption.label}</h2>
          </div>
          <button
            type="button"
            onClick={() => setPanelCollapsed((prev) => !prev)}
            className="px-2 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-xs text-zinc-300 cursor-pointer"
            title={panelCollapsed ? 'Expand panel' : 'Collapse panel'}
          >
            {panelCollapsed ? '▼' : '▲'}
          </button>
        </div>

        {!panelCollapsed && (
          <div className="p-4 flex flex-col gap-4 overflow-y-auto text-xs">
            {/* Fractal Type Selector */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="fractal-3d-type"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                3D Fractal Type
              </label>
              <select
                id="fractal-3d-type"
                value={fractalType}
                onChange={(e) => handleSelectFractalType(e.target.value as RaymarchFractalType)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950/90 border border-white/10 hover:border-cyan-500/50 focus:border-cyan-500 focus:outline-none text-xs font-medium text-zinc-100 cursor-pointer"
              >
                {FRACTAL_3D_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-zinc-900 text-zinc-100">
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-zinc-400">{currentOption.subtitle}</span>
            </div>

            {/* Mandelbulb Power Slider */}
            {fractalType === 'mandelbulb' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300 font-medium">Mandelbulb Power (n)</span>
                  <span className="font-mono text-cyan-300">{power.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={0.5}
                  value={power}
                  onChange={(e) => setPower(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            )}

            {/* Mandelbox Scale Slider */}
            {fractalType === 'mandelbox' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300 font-medium">Mandelbox Scale</span>
                  <span className="font-mono text-cyan-300">{scale.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.05}
                  value={scale}
                  onChange={(e) => setScale(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            )}

            {/* Raymarch Fractal Parameters */}
            {fractalType !== 'fractal_tree_3d' ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-300 font-medium">Max Iterations</span>
                    <span className="font-mono text-cyan-300">{maxIter}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    step={1}
                    value={maxIter}
                    onChange={(e) => setMaxIter(parseInt(e.target.value, 10))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-300 font-medium">Ray March Steps</span>
                    <span className="font-mono text-cyan-300">{maxSteps}</span>
                  </div>
                  <input
                    type="range"
                    min={32}
                    max={256}
                    step={16}
                    value={maxSteps}
                    onChange={(e) => setMaxSteps(parseInt(e.target.value, 10))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </>
            ) : (
              /* 3D Tree Parameters */
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300 font-medium">Recursion Depth</span>
                    <span className="font-mono text-cyan-300">{treeParams.maxDepth}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={treeParams.maxDepth}
                    onChange={(e) =>
                      setTreeParams((prev) => ({
                        ...prev,
                        maxDepth: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300 font-medium">Branches / Node</span>
                    <span className="font-mono text-cyan-300">{treeParams.branchCount}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={5}
                    step={1}
                    value={treeParams.branchCount}
                    onChange={(e) =>
                      setTreeParams((prev) => ({
                        ...prev,
                        branchCount: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300 font-medium">Branch Angle</span>
                    <span className="font-mono text-cyan-300">
                      {Math.round((treeParams.branchAngle * 180) / Math.PI)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={75}
                    step={1}
                    value={Math.round((treeParams.branchAngle * 180) / Math.PI)}
                    onChange={(e) =>
                      setTreeParams((prev) => ({
                        ...prev,
                        branchAngle: (parseFloat(e.target.value) * Math.PI) / 180,
                      }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Color Scheme Selector */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="fractal-3d-color"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Cosine Palette
              </label>
              <select
                id="fractal-3d-color"
                value={colorScheme}
                onChange={(e) => setColorScheme(e.target.value as ColorSchemeId)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950/90 border border-white/10 hover:border-cyan-500/50 focus:border-cyan-500 focus:outline-none text-xs font-medium text-zinc-100 cursor-pointer"
              >
                {COLOR_SCHEME_LIST.map((scheme) => (
                  <option key={scheme.id} value={scheme.id} className="bg-zinc-900 text-zinc-100">
                    {scheme.name}
                  </option>
                ))}
              </select>
              <div
                className="h-2 w-full rounded-full border border-white/10"
                style={{ background: COLOR_SCHEMES[colorScheme].previewGradient }}
              />
            </div>

            {/* Shading & Quality Toggles */}
            {fractalType !== 'fractal_tree_3d' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAmbientOcclusion((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    ambientOcclusion
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-zinc-950/60 border-white/10 text-zinc-400'
                  }`}
                >
                  AO: {ambientOcclusion ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setSoftShadows((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    softShadows
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-zinc-950/60 border-white/10 text-zinc-400'
                  }`}
                >
                  Shadows: {softShadows ? 'On' : 'Off'}
                </button>
              </div>
            )}

            {/* Resolution Scale */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Render Resolution
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: '0.5×', val: 0.5 },
                  { label: '0.75×', val: 0.75 },
                  { label: '1.0×', val: 1.0 },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setQualityScale(q.val)}
                    className={`py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${
                      qualityScale === q.val
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-zinc-950/60 border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium cursor-pointer ${
                  autoRotate
                    ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                    : 'bg-zinc-950/60 border-white/10 text-zinc-300'
                }`}
              >
                {autoRotate ? '⏸ Auto-Orbit' : '▶ Auto-Orbit'}
              </button>
              <button
                type="button"
                onClick={handleResetCamera}
                className="px-2.5 py-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
              >
                ⟲ Reset View
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Render Stats Overlay (Top Right) */}
      <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        {showStats ? (
          <div className="px-3.5 py-2.5 rounded-xl bg-zinc-900/85 backdrop-blur-xl border border-white/10 text-xs text-zinc-300 shadow-2xl min-w-[205px]">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10 font-semibold text-zinc-100">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
                WebGL2 3D Engine
              </span>
              <button
                type="button"
                onClick={() => setShowStats(false)}
                className="text-zinc-500 hover:text-zinc-200 text-xs cursor-pointer"
                title="Hide render stats"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 text-[11px]">
              <span className="text-zinc-400">Framerate:</span>
              <span className="text-right font-mono text-emerald-400 font-medium">
                {stats.fps} FPS
              </span>

              <span className="text-zinc-400">Draw Time:</span>
              <span className="text-right font-mono text-cyan-300 font-medium">
                {stats.renderTimeMs.toFixed(2)} ms
              </span>

              <span className="text-zinc-400">Resolution:</span>
              <span className="text-right font-mono text-zinc-200">
                {stats.resolution[0]} × {stats.resolution[1]}
              </span>

              <span className="text-zinc-400">Orbit Radius:</span>
              <span className="text-right font-mono text-purple-300">
                {stats.radius.toFixed(2)}
              </span>

              <span className="text-zinc-400">Azimuth (θ):</span>
              <span className="text-right font-mono text-zinc-200">
                {((stats.theta * 180) / Math.PI % 360).toFixed(0)}°
              </span>

              <span className="text-zinc-400">Elevation (φ):</span>
              <span className="text-right font-mono text-zinc-200">
                {((stats.phi * 180) / Math.PI).toFixed(0)}°
              </span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowStats(true)}
            className="px-3 py-1.5 rounded-lg bg-zinc-900/85 backdrop-blur-md border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer shadow-lg"
          >
            Show Stats
          </button>
        )}
      </div>

      {/* Interaction Hint */}
      <div className="absolute bottom-4 right-4 pointer-events-none hidden sm:block text-[11px] text-zinc-400 bg-zinc-950/70 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-white/10">
        Drag to Orbit • Scroll to Zoom
      </div>
    </div>
  );
};

export default Canvas3D;
