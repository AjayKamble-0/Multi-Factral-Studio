import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QuaternionJuliaEngine } from '../../engines/4d/QuaternionJuliaEngine';
import type { Quaternion } from '../../engines/4d/types4d';

export interface Canvas4DProps {
  className?: string;
}

interface OrbitCameraState {
  yaw: number;      // radians around Y
  pitch: number;    // radians above XZ plane
  distance: number; // radial distance from origin
}

interface RenderStats4D {
  fps: number;
  renderTimeMs: number;
  resolution: [number, number];
}

type Palette4DId = 'cosmic_cyan' | 'nebula_violet' | 'solar_amber' | 'prismatic';

const PALETTES_4D: Record<
  Palette4DId,
  {
    label: string;
    a: [number, number, number];
    b: [number, number, number];
    c: [number, number, number];
    d: [number, number, number];
  }
> = {
  cosmic_cyan: {
    label: 'Cosmic Cyan',
    a: [0.46, 0.54, 0.64],
    b: [0.42, 0.36, 0.36],
    c: [1.0, 1.0, 1.0],
    d: [0.05, 0.25, 0.55],
  },
  nebula_violet: {
    label: 'Nebula Violet',
    a: [0.55, 0.42, 0.68],
    b: [0.42, 0.38, 0.32],
    c: [1.0, 1.0, 1.0],
    d: [0.35, 0.2, 0.75],
  },
  solar_amber: {
    label: 'Solar Ember',
    a: [0.55, 0.45, 0.38],
    b: [0.45, 0.4, 0.35],
    c: [1.0, 1.0, 0.8],
    d: [0.0, 0.15, 0.4],
  },
  prismatic: {
    label: 'Prismatic',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [1.0, 1.0, 1.0],
    d: [0.0, 0.33, 0.67],
  },
};

const VERTEX_SHADER_300 = `#version 300 es
precision highp float;

in vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_300 = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec3 u_camPos;
uniform vec3 u_camTarget;
uniform vec4 u_c;
uniform float u_sliceW;
uniform int u_maxIter;
uniform float u_bailout;
uniform vec3 u_palA;
uniform vec3 u_palB;
uniform vec3 u_palC;
uniform vec3 u_palD;

out vec4 fragColor;

// Quaternion squaring: q = (scalar, i, j, k)
vec4 quatSq(vec4 q) {
  return vec4(
    q.x * q.x - dot(q.yzw, q.yzw),
    2.0 * q.x * q.yzw
  );
}

// Distance estimator for 4D quaternion Julia set on the hyperplane w = u_sliceW
float mapJulia(vec3 p, out float orbitTrap, out float smoothIter) {
  vec4 z = vec4(p, u_sliceW);
  float dr = 1.0;
  float r2 = dot(z, z);
  orbitTrap = 1.0e6;
  float bail2 = u_bailout * u_bailout;
  int escapedAt = u_maxIter;

  for (int i = 0; i < 48; i++) {
    if (i >= u_maxIter) break;
    if (r2 > bail2) {
      escapedAt = i;
      break;
    }
    float r = sqrt(r2);
    dr = 2.0 * r * dr;
    z = quatSq(z) + u_c;
    r2 = dot(z, z);
    orbitTrap = min(orbitTrap, r2);
  }

  if (r2 <= bail2) {
    smoothIter = float(u_maxIter);
    return 0.0;
  }

  float r = sqrt(max(r2, 1.0e-12));
  float logR = log(max(r, 1.0001));
  smoothIter = float(escapedAt) + 1.0 - log(max(logR, 1.0e-6)) / log(2.0);
  return 0.5 * r * logR / max(dr, 1.0e-8);
}

// Tetrahedral finite-difference normal with zero-gradient guard
vec3 calcNormal(vec3 p, float eps) {
  float e = max(eps * 1.5, 0.0008);
  const vec2 k = vec2(1.0, -1.0);
  float d1;
  float d2;
  vec3 n =
    k.xyy * mapJulia(p + k.xyy * e, d1, d2) +
    k.yyx * mapJulia(p + k.yyx * e, d1, d2) +
    k.yxy * mapJulia(p + k.yxy * e, d1, d2) +
    k.xxx * mapJulia(p + k.xxx * e, d1, d2);
  float len = length(n);
  return len > 1e-7 ? n / len : vec3(0.0, 1.0, 0.0);
}

// 4-tap SDF ambient occlusion
float calcAO(vec3 pos, vec3 nor) {
  float occ = 0.0;
  float sca = 1.0;
  float d1;
  float d2;
  for (int i = 0; i < 4; i++) {
    float h = 0.02 + 0.055 * float(i * i);
    float d = mapJulia(pos + h * nor, d1, d2);
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 1.55 * occ, 0.08, 1.0);
}

vec2 intersectSphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float disc = b * b - c;
  if (disc < 0.0) return vec2(-1.0);
  float s = sqrt(disc);
  return vec2(-b - s, -b + s);
}

vec3 cosinePalette(float t) {
  return clamp(u_palA + u_palB * cos(6.2831853 * (u_palC * t + u_palD)), 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);

  // Build camera basis
  vec3 forward = normalize(u_camTarget - u_camPos);
  vec3 worldUp = abs(forward.y) > 0.99 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(forward, worldUp));
  vec3 up = cross(right, forward);

  float fovFactor = 1.35;
  vec3 rd = normalize(forward * fovFactor + uv.x * right + uv.y * up);
  vec3 ro = u_camPos;

  // Deep zinc-950 backdrop with subtle radial depth
  vec3 bg = vec3(0.015, 0.016, 0.024) + vec3(0.01, 0.02, 0.035) * max(0.0, 1.0 - length(uv));

  float boundRadius = max(2.3, length(u_c) + 1.45);
  vec2 sphereHit = intersectSphere(ro, rd, boundRadius);
  if (sphereHit.y < 0.0) {
    fragColor = vec4(pow(bg, vec3(1.0 / 2.2)), 1.0);
    return;
  }

  float t = max(0.0, sphereHit.x);
  float tMax = sphereHit.y;
  bool hitSurface = false;
  float minDist = 1.0e6;
  float hitTrap = 1.0;
  float hitSmooth = 0.0;
  float hitEps = 0.0012;

  const int MAX_STEPS = 128;
  for (int step = 0; step < MAX_STEPS; step++) {
    if (t > tMax) break;
    vec3 pos = ro + rd * t;
    float trap = 0.0;
    float sm = 0.0;
    float d = mapJulia(pos, trap, sm);
    minDist = min(minDist, d);

    hitEps = 0.0011 * max(1.0, t * 0.42);
    if (d < hitEps) {
      hitSurface = true;
      hitTrap = trap;
      hitSmooth = sm;
      break;
    }

    t += clamp(d * 0.85, hitEps * 0.5, 0.25);
  }

  vec3 col = bg;

  if (hitSurface) {
    vec3 pos = ro + rd * t;
    vec3 N = calcNormal(pos, hitEps);
    vec3 V = -rd;
    float ao = calcAO(pos, N);

    // Smooth coloring combining orbit-trap distance and fractional escape count
    float trapFeature = 0.28 * log(max(hitTrap, 1.0e-4)) + 0.045 * hitSmooth;
    vec3 baseAlbedo = cosinePalette(fract(trapFeature * 0.35 + 0.2));

    // Key & rim Phong lighting
    vec3 L1 = normalize(vec3(0.65, 0.82, 0.52));
    vec3 L2 = normalize(vec3(-0.72, -0.35, -0.58));
    vec3 H1 = normalize(L1 + V);

    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    float spec1 = pow(max(dot(N, H1), 1.0e-5), 42.0);
    float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 1.0e-5), 3.0);

    vec3 ambient = baseAlbedo * 0.24 * ao;
    vec3 keyLight = baseAlbedo * diff1 * 0.92 * (0.4 + 0.6 * ao) + vec3(0.95, 0.98, 1.0) * spec1 * 0.65 * ao;
    vec3 fillLight = vec3(0.18, 0.52, 0.78) * baseAlbedo * diff2 * 0.35 * ao;
    vec3 rimLight = mix(vec3(0.13, 0.83, 0.93), vec3(0.75, 0.52, 0.99), 0.45) * fresnel * 0.42 * ao;

    col = ambient + keyLight + fillLight + rimLight;

    // Gentle distance fog into backdrop
    float fog = exp(-0.045 * max(0.0, t - 1.2) * max(0.0, t - 1.2));
    col = mix(bg, col, fog);
  } else {
    // Atmospheric glow around fractal silhouette
    float glow = exp(-minDist * 14.0);
    vec3 glowColor = mix(vec3(0.06, 0.55, 0.72), vec3(0.55, 0.28, 0.82), 0.45);
    col += glowColor * glow * 0.38;
  }

  col = pow(max(clamp(col, 0.0, 1.0), vec3(1.0e-5)), vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;

const DEFAULT_CAMERA: OrbitCameraState = {
  yaw: 0.62,
  pitch: 0.32,
  distance: 3.15,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL2 shader object.');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

export const Canvas4D: React.FC<Canvas4DProps> = ({ className = '' }) => {
  const engine = useMemo(() => new QuaternionJuliaEngine(), []);
  const presets = useMemo(() => engine.getPresets(), [engine]);

  // Quaternion c and sliceW controls
  const [selectedPreset, setSelectedPreset] = useState<string>(presets[0].name);
  const [quatC, setQuatC] = useState<Quaternion>({ ...presets[0].c });
  const [sliceW, setSliceW] = useState<number>(0.0);
  const [maxIter, setMaxIter] = useState<number>(18);
  const [paletteId, setPaletteId] = useState<Palette4DId>('cosmic_cyan');

  // Auto-animate sliceW sweep through the 4th dimension
  const [autoSweepW, setAutoSweepW] = useState<boolean>(false);
  const [sweepSpeed, setSweepSpeed] = useState<number>(1.0);

  // Orbit camera state
  const [camera, setCamera] = useState<OrbitCameraState>(DEFAULT_CAMERA);

  // DOM & WebGL2 refs
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glStateRef = useRef<{
    gl: WebGL2RenderingContext;
    program: WebGLProgram;
    vao: WebGLVertexArrayObject;
    vbo: WebGLBuffer;
    uniforms: {
      resolution: WebGLUniformLocation | null;
      camPos: WebGLUniformLocation | null;
      camTarget: WebGLUniformLocation | null;
      c: WebGLUniformLocation | null;
      sliceW: WebGLUniformLocation | null;
      maxIter: WebGLUniformLocation | null;
      bailout: WebGLUniformLocation | null;
      palA: WebGLUniformLocation | null;
      palB: WebGLUniformLocation | null;
      palC: WebGLUniformLocation | null;
      palD: WebGLUniformLocation | null;
    };
  } | null>(null);

  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });
  const [webglError, setWebglError] = useState<string | null>(null);
  const [stats, setStats] = useState<RenderStats4D>({
    fps: 60,
    renderTimeMs: 0,
    resolution: [800, 600],
  });

  // Live refs for smooth 60fps RAF without tearing down GL or restarting loops
  const paramsRef = useRef({
    quatC,
    sliceW,
    maxIter,
    paletteId,
    camera,
    dimensions,
    autoSweepW,
    sweepSpeed,
  });
  paramsRef.current = {
    quatC,
    sliceW,
    maxIter,
    paletteId,
    camera,
    dimensions,
    autoSweepW,
    sweepSpeed,
  };

  const sweepPhaseRef = useRef<number>(0);
  const needsRenderRef = useRef<boolean>(true);
  const frameTimesRef = useRef<number[]>([]);
  const lastStatsUpdateRef = useRef<number>(0);

  // Interaction refs
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number }>({
    x: 0,
    y: 0,
    yaw: DEFAULT_CAMERA.yaw,
    pitch: DEFAULT_CAMERA.pitch,
  });
  const touchStateRef = useRef<{
    mode: 'none' | 'orbit' | 'pinch';
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
    startDist: number;
    startCamDist: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startYaw: DEFAULT_CAMERA.yaw,
    startPitch: DEFAULT_CAMERA.pitch,
    startDist: 0,
    startCamDist: DEFAULT_CAMERA.distance,
  });

  // Mark dirty whenever reactive uniforms change
  useEffect(() => {
    needsRenderRef.current = true;
  }, [quatC, sliceW, maxIter, paletteId, camera, dimensions, autoSweepW]);

  // ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 0 && h > 0) {
          setDimensions((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Initialize WebGL2 pipeline once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      setWebglError('WebGL2 is not supported or is disabled in this browser.');
      return;
    }

    let vertShader: WebGLShader | null = null;
    let fragShader: WebGLShader | null = null;
    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let vbo: WebGLBuffer | null = null;

    try {
      vertShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_300);
      fragShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_300);

      program = gl.createProgram();
      if (!program) throw new Error('Failed to create WebGL2 program.');
      gl.attachShader(program, vertShader);
      gl.attachShader(program, fragShader);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program link failed.');
      }

      // Shaders can be detached/deleted once linked into program
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
      vertShader = null;
      fragShader = null;

      vao = gl.createVertexArray();
      vbo = gl.createBuffer();
      if (!vao || !vbo) throw new Error('Failed to allocate WebGL2 buffers.');

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const quad = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      glStateRef.current = {
        gl,
        program,
        vao,
        vbo,
        uniforms: {
          resolution: gl.getUniformLocation(program, 'u_resolution'),
          camPos: gl.getUniformLocation(program, 'u_camPos'),
          camTarget: gl.getUniformLocation(program, 'u_camTarget'),
          c: gl.getUniformLocation(program, 'u_c'),
          sliceW: gl.getUniformLocation(program, 'u_sliceW'),
          maxIter: gl.getUniformLocation(program, 'u_maxIter'),
          bailout: gl.getUniformLocation(program, 'u_bailout'),
          palA: gl.getUniformLocation(program, 'u_palA'),
          palB: gl.getUniformLocation(program, 'u_palB'),
          palC: gl.getUniformLocation(program, 'u_palC'),
          palD: gl.getUniformLocation(program, 'u_palD'),
        },
      };

      setWebglError(null);
      needsRenderRef.current = true;
    } catch (err) {
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
      if (vbo) gl.deleteBuffer(vbo);
      if (vao) gl.deleteVertexArray(vao);
      if (program) gl.deleteProgram(program);
      setWebglError(err instanceof Error ? err.message : 'WebGL2 shader initialization failed.');
      return;
    }

    return () => {
      const state = glStateRef.current;
      if (state) {
        state.gl.deleteBuffer(state.vbo);
        state.gl.deleteVertexArray(state.vao);
        state.gl.deleteProgram(state.program);
        glStateRef.current = null;
      }
    };
  }, []);

  // Main render & 4D W-sweep animation loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
      lastFrameTs = now;

      const current = paramsRef.current;

      // Advance sliceW sweep through the 4th dimension when enabled
      if (current.autoSweepW) {
        sweepPhaseRef.current += dt * current.sweepSpeed * 0.95;
        const nextW = Number((1.45 * Math.sin(sweepPhaseRef.current)).toFixed(3));
        paramsRef.current.sliceW = nextW;
        setSliceW(nextW);
        needsRenderRef.current = true;
      }

      const glState = glStateRef.current;
      const canvas = canvasRef.current;

      if (glState && canvas && needsRenderRef.current) {
        needsRenderRef.current = false;
        const renderStart = performance.now();

        const { gl, program, vao, uniforms } = glState;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const renderW = Math.max(1, Math.floor(current.dimensions.width * dpr));
        const renderH = Math.max(1, Math.floor(current.dimensions.height * dpr));

        if (canvas.width !== renderW || canvas.height !== renderH) {
          canvas.width = renderW;
          canvas.height = renderH;
        }

        gl.viewport(0, 0, renderW, renderH);
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        const { yaw, pitch, distance } = current.camera;
        const cosP = Math.cos(pitch);
        const camX = distance * cosP * Math.sin(yaw);
        const camY = distance * Math.sin(pitch);
        const camZ = distance * cosP * Math.cos(yaw);

        const pal = PALETTES_4D[current.paletteId];

        gl.uniform2f(uniforms.resolution, renderW, renderH);
        gl.uniform3f(uniforms.camPos, camX, camY, camZ);
        gl.uniform3f(uniforms.camTarget, 0.0, 0.0, 0.0);
        gl.uniform4f(uniforms.c, current.quatC.w, current.quatC.x, current.quatC.y, current.quatC.z);
        gl.uniform1f(uniforms.sliceW, current.sliceW);
        gl.uniform1i(uniforms.maxIter, current.maxIter);
        gl.uniform1f(uniforms.bailout, 4.0);
        gl.uniform3f(uniforms.palA, pal.a[0], pal.a[1], pal.a[2]);
        gl.uniform3f(uniforms.palB, pal.b[0], pal.b[1], pal.b[2]);
        gl.uniform3f(uniforms.palC, pal.c[0], pal.c[1], pal.c[2]);
        gl.uniform3f(uniforms.palD, pal.d[0], pal.d[1], pal.d[2]);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindVertexArray(null);

        const renderTimeMs = performance.now() - renderStart;
        if (dt > 0) {
          frameTimesRef.current.push(1 / dt);
          if (frameTimesRef.current.length > 20) {
            frameTimesRef.current.shift();
          }
        }
        const avgFps =
          frameTimesRef.current.length > 0
            ? Math.round(
                frameTimesRef.current.reduce((sum, val) => sum + val, 0) /
                  frameTimesRef.current.length,
              )
            : 60;

        if (!current.autoSweepW || now - lastStatsUpdateRef.current > 120) {
          lastStatsUpdateRef.current = now;
          setStats({
            fps: avgFps,
            renderTimeMs,
            resolution: [renderW, renderH],
          });
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Native wheel zoom on orbit distance
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.09 : 1 / 1.09;
      setCamera((prev) => ({
        ...prev,
        distance: clamp(prev.distance * factor, 1.25, 8.0),
      }));
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  // Mouse orbit handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: camera.yaw,
      pitch: camera.pitch,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = 0.0065;
    setCamera((prev) => ({
      ...prev,
      yaw: dragStartRef.current.yaw - dx * sensitivity,
      pitch: clamp(dragStartRef.current.pitch + dy * sensitivity, -Math.PI * 0.48, Math.PI * 0.48),
    }));
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  // Touch orbit & pinch zoom
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStateRef.current = {
        mode: 'orbit',
        startX: t.clientX,
        startY: t.clientY,
        startYaw: camera.yaw,
        startPitch: camera.pitch,
        startDist: 0,
        startCamDist: camera.distance,
      };
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      touchStateRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startYaw: camera.yaw,
        startPitch: camera.pitch,
        startDist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
        startCamDist: camera.distance,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const state = touchStateRef.current;
    if (state.mode === 'orbit' && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - state.startX;
      const dy = t.clientY - state.startY;
      setCamera((prev) => ({
        ...prev,
        yaw: state.startYaw - dx * 0.0065,
        pitch: clamp(state.startPitch + dy * 0.0065, -Math.PI * 0.48, Math.PI * 0.48),
      }));
    } else if (state.mode === 'pinch' && e.touches.length === 2 && state.startDist > 0) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      setCamera((prev) => ({
        ...prev,
        distance: clamp(state.startCamDist * (state.startDist / dist), 1.25, 8.0),
      }));
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current.mode = 'none';
  };

  const handleSelectPreset = (name: string) => {
    const found = presets.find((p) => p.name === name);
    if (!found) return;
    setSelectedPreset(found.name);
    setQuatC({ ...found.c });
  };

  const handleQuatChange = (component: keyof Quaternion, value: number) => {
    setSelectedPreset('Custom');
    setQuatC((prev) => ({ ...prev, [component]: value }));
  };

  const handleSliceWChange = (val: number) => {
    setSliceW(val);
    // Keep sweep phase aligned if user scrubs manually
    sweepPhaseRef.current = Math.asin(clamp(val / 1.45, -1, 1));
  };

  const toggleSweepW = () => {
    setAutoSweepW((prev) => {
      if (!prev) {
        sweepPhaseRef.current = Math.asin(clamp(sliceW / 1.45, -1, 1));
      }
      return !prev;
    });
  };

  const cNorm = Math.hypot(quatC.w, quatC.x, quatC.y, quatC.z);

  return (
    <div className={`relative w-full h-full flex flex-col lg:flex-row bg-zinc-950 text-zinc-100 select-none overflow-hidden ${className}`}>
      {/* Control Sidebar / Drawer */}
      <aside className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-zinc-900/75 backdrop-blur-xl p-4 overflow-y-auto flex flex-col gap-4 z-10 max-h-[45vh] lg:max-h-full">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-zinc-100">{engine.getName()}</h2>
            <p className="text-[11px] font-mono text-zinc-400">qₙ₊₁ = qₙ² + c • w = sliceW</p>
          </div>
          <button
            type="button"
            onClick={() => setCamera(DEFAULT_CAMERA)}
            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            ⟲ Camera
          </button>
        </div>

        {/* Preset Selector */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="q4d-preset" className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Quaternion Presets
          </label>
          <select
            id="q4d-preset"
            value={selectedPreset}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/15 text-xs font-medium text-zinc-100 cursor-pointer focus:border-cyan-400 outline-none"
          >
            {presets.map((p) => (
              <option key={p.name} value={p.name} className="bg-zinc-900">
                {p.name}
              </option>
            ))}
            {selectedPreset === 'Custom' && (
              <option value="Custom" className="bg-zinc-900">
                Custom Quaternion
              </option>
            )}
          </select>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {presets.find((p) => p.name === selectedPreset)?.description ??
              'Custom 4D Julia seed constant c = w + xi + yj + zk.'}
          </p>
        </div>

        {/* 4th Dimension Slice W + Auto Sweep */}
        <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-zinc-950/70 border border-cyan-500/20">
          <div className="flex items-center justify-between">
            <label htmlFor="slice-w" className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              4D Slice (sliceW)
            </label>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/25">
              {sliceW.toFixed(2)}
            </span>
          </div>
          <input
            id="slice-w"
            type="range"
            min={-2}
            max={2}
            step={0.01}
            value={sliceW}
            onChange={(e) => handleSliceWChange(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={toggleSweepW}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                autoSweepW
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                  : 'bg-zinc-900 border-white/10 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <span>{autoSweepW ? '⏸' : '▶'}</span>
              <span>{autoSweepW ? 'Sweeping 4D W' : 'Auto-Sweep W'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <input
                type="range"
                aria-label="Sweep speed"
                min={0.25}
                max={3}
                step={0.25}
                value={sweepSpeed}
                onChange={(e) => setSweepSpeed(Number(e.target.value))}
                className="w-14 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono text-[10px] text-zinc-400 w-7">{sweepSpeed.toFixed(1)}×</span>
            </div>
          </div>
        </div>

        {/* Quaternion c Sliders (w, x, y, z each in [-1, 1]) */}
        <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-zinc-950/60 border border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-300">
              Seed Constant c
            </span>
            <span className="font-mono text-[11px] text-zinc-400">|c| = {cNorm.toFixed(3)}</span>
          </div>

          {(['w', 'x', 'y', 'z'] as const).map((comp) => (
            <div key={comp} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`quat-${comp}`} className="font-mono text-zinc-400">
                  c.{comp}
                </label>
                <span className="font-mono text-zinc-200">{quatC[comp].toFixed(3)}</span>
              </div>
              <input
                id={`quat-${comp}`}
                type="range"
                min={-1}
                max={1}
                step={0.005}
                value={quatC[comp]}
                onChange={(e) => handleQuatChange(comp, Number(e.target.value))}
                className="w-full accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
            </div>
          ))}
        </div>

        {/* Ray Marching & Shading Settings */}
        <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-zinc-950/60 border border-white/10">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="q4d-iter" className="text-zinc-400 font-medium">
              Iterations
            </label>
            <span className="font-mono text-zinc-200">{maxIter}</span>
          </div>
          <input
            id="q4d-iter"
            type="range"
            min={6}
            max={40}
            step={1}
            value={maxIter}
            onChange={(e) => setMaxIter(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
          />

          <div className="flex items-center justify-between pt-1">
            <label htmlFor="q4d-pal" className="text-xs text-zinc-400 font-medium">
              Color Theme
            </label>
            <select
              id="q4d-pal"
              value={paletteId}
              onChange={(e) => setPaletteId(e.target.value as Palette4DId)}
              className="px-2 py-1 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 cursor-pointer"
            >
              {(Object.keys(PALETTES_4D) as Palette4DId[]).map((id) => (
                <option key={id} value={id} className="bg-zinc-900">
                  {PALETTES_4D[id].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      {/* WebGL2 Ray-Marched Viewport */}
      <div ref={containerRef} className="relative flex-1 min-h-0 min-w-0 bg-zinc-950 overflow-hidden">
        {webglError ? (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div className="max-w-md p-5 rounded-2xl bg-zinc-900 border border-red-500/30 text-center flex flex-col gap-2">
              <span className="text-sm font-semibold text-red-400">WebGL2 Initialization Error</span>
              <p className="text-xs text-zinc-300 font-mono break-words">{webglError}</p>
            </div>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="w-full h-full block cursor-grab active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
          />
        )}

        {/* Floating Render Stats HUD */}
        <div className="absolute top-3 right-3 pointer-events-none px-3 py-2 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-300 shadow-2xl flex flex-col gap-1 min-w-[185px]">
          <div className="flex items-center justify-between pb-1 border-b border-white/10 font-semibold text-zinc-100">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
              WebGL2 Raymarcher
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-0.5">
            <span className="text-zinc-400">Render Time:</span>
            <span className="text-right text-cyan-300">{stats.renderTimeMs.toFixed(1)} ms</span>
            <span className="text-zinc-400">Framerate:</span>
            <span className="text-right text-emerald-400">{stats.fps} FPS</span>
            <span className="text-zinc-400">Resolution:</span>
            <span className="text-right text-zinc-200">
              {stats.resolution[0]}×{stats.resolution[1]}
            </span>
            <span className="text-zinc-400">Slice W:</span>
            <span className="text-right text-purple-300">{sliceW.toFixed(2)}</span>
          </div>
        </div>

        {/* Bottom-left Interaction Hint */}
        <div className="absolute bottom-3 left-3 pointer-events-none text-[11px] text-zinc-400 bg-zinc-950/75 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
          Drag to Orbit 3D Slice • Scroll to Zoom • Sweep sliceW for 4D Cross-Sections
        </div>
      </div>
    </div>
  );
};
