import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_SCHEMES } from '../../engines/colorSchemes';
import type { ColorSchemeId } from '../../engines/types';
import {
  ATTRACTOR_DEFAULTS,
  AttractorEngine,
  type AttractorType,
  type ExtendedAttractorParams,
} from '../../engines/3d/AttractorEngine';
import type { Vec3 } from '../../engines/3d/types3d';

export interface Canvas3DAttractorStats {
  fps: number;
  renderTimeMs: number;
  computeTimeMs: number;
  pointCount: number;
  resolution: [number, number];
  attractorType: AttractorType;
  minSpeed: number;
  maxSpeed: number;
}

export interface Canvas3DAttractorProps {
  initialType?: AttractorType;
  initialColorScheme?: ColorSchemeId;
  onStatsUpdate?: (stats: Canvas3DAttractorStats) => void;
}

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

const ATTRACTOR_TYPES: AttractorType[] = ['lorenz', 'rossler', 'thomas', 'aizawa', 'halvorsen'];

// ─────────────────────────────────────────────────────────────
// WebGL2 Point Cloud Shaders (GLSL ES 3.00)
// ─────────────────────────────────────────────────────────────

const POINT_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_position;
in float a_speed;

uniform mat4 u_viewProj;
uniform float u_pointSize;

out float v_speed;

void main() {
  v_speed = a_speed;
  gl_Position = u_viewProj * vec4(a_position, 1.0);
  gl_PointSize = u_pointSize;
}
`;

const POINT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in float v_speed;

uniform int u_colorScheme;

out vec4 fragColor;

#define TAU 6.28318530718

vec3 evalCosinePalette(float t, int scheme) {
  vec3 a = vec3(0.5);
  vec3 b = vec3(0.5);
  vec3 c = vec3(1.0);
  vec3 d = vec3(0.0, 0.33, 0.67);

  if (scheme == 1) {
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(2.0, 1.0, 0.0);
    d = vec3(0.5, 0.2, 0.25);
  } else if (scheme == 2) {
    a = vec3(0.8, 0.5, 0.4);
    b = vec3(0.2, 0.4, 0.2);
    c = vec3(2.0, 1.0, 1.0);
    d = vec3(0.0, 0.25, 0.25);
  } else if (scheme == 3) {
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.0, 0.333, 0.667);
  } else if (scheme == 4) {
    a = vec3(0.5, 0.5, 0.5);
    b = vec3(0.5, 0.5, 0.5);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.0, 0.0, 0.0);
  } else if (scheme == 5) {
    a = vec3(0.5, 0.6, 0.5);
    b = vec3(0.5, 0.4, 0.5);
    c = vec3(0.5, 1.0, 0.5);
    d = vec3(0.1, 0.15, 0.2);
  } else if (scheme == 6) {
    a = vec3(0.6, 0.4, 0.7);
    b = vec3(0.4, 0.4, 0.3);
    c = vec3(1.0, 1.0, 1.0);
    d = vec3(0.3, 0.2, 0.8);
  }

  return clamp(a + b * cos(TAU * (c * t + d)), 0.0, 1.0);
}

void main() {
  float t = fract(v_speed * 0.85 + 0.05);
  vec3 col = evalCosinePalette(t, u_colorScheme);
  fragColor = vec4(col, 0.92);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL2 shader.');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Shader compilation error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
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
    const info = gl.getProgramInfoLog(program) || 'Program link error';
    gl.deleteProgram(program);
    throw new Error(info);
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
  let fx = target.x - eye.x;
  let fy = target.y - eye.y;
  let fz = target.z - eye.z;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  let rx = fy * up.z - fz * up.y;
  let ry = fz * up.x - fx * up.z;
  let rz = fx * up.y - fy * up.x;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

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

function makeDefaultParams(type: AttractorType): ExtendedAttractorParams {
  const def = ATTRACTOR_DEFAULTS[type];
  return {
    type,
    dt: def.dt,
    numPoints: def.numPoints,
    warmupSteps: def.warmupSteps,
    initialState: { ...def.initialState },
    sigma: def.sigma,
    rho: def.rho,
    beta: def.beta,
    a: def.a,
    b: def.b,
    c: def.c,
    d: def.d,
    e: def.e,
    f: def.f,
  };
}

export const Canvas3DAttractor: React.FC<Canvas3DAttractorProps> = ({
  initialType = 'lorenz',
  initialColorScheme = 'cyberpunk_neon',
  onStatsUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useMemo(() => new AttractorEngine(), []);

  const [attractorParams, setAttractorParams] = useState<ExtendedAttractorParams>(() =>
    makeDefaultParams(initialType)
  );
  const [colorScheme, setColorScheme] = useState<ColorSchemeId>(initialColorScheme);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  const [stats, setStats] = useState<Canvas3DAttractorStats>({
    fps: 60,
    renderTimeMs: 0,
    computeTimeMs: 0,
    pointCount: ATTRACTOR_DEFAULTS[initialType].numPoints,
    resolution: [800, 600],
    attractorType: initialType,
    minSpeed: 0,
    maxSpeed: 1,
  });

  const cameraRef = useRef<{
    theta: number;
    phi: number;
    radius: number;
    boundingRadius: number;
    target: Vec3;
    fov: number;
  }>({
    theta: 0.85,
    phi: 1.25,
    radius: 50,
    boundingRadius: 25,
    target: { x: 0, y: 0, z: 24 },
    fov: 45,
  });

  const liveRef = useRef({
    colorScheme,
    autoRotate,
    dimensions,
    attractorType: attractorParams.type,
    computeTimeMs: 0,
    minSpeed: 0,
    maxSpeed: 1,
  });
  liveRef.current.colorScheme = colorScheme;
  liveRef.current.autoRotate = autoRotate;
  liveRef.current.dimensions = dimensions;
  liveRef.current.attractorType = attractorParams.type;

  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const pinchDistRef = useRef<number | null>(null);
  const shouldReframeRef = useRef<boolean>(true);

  const glStateRef = useRef<{
    gl: WebGL2RenderingContext;
    program: WebGLProgram;
    vao: WebGLVertexArrayObject;
    vbo: WebGLBuffer;
    pointCount: number;
    uniforms: {
      viewProj: WebGLUniformLocation | null;
      pointSize: WebGLUniformLocation | null;
      colorScheme: WebGLUniformLocation | null;
    };
  } | null>(null);

  // ResizeObserver for responsive canvas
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

  // Initialize WebGL2 point renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });

    if (!gl) {
      setWebglError('WebGL2 is not supported in this browser or GPU context.');
      return;
    }

    try {
      const program = createProgram(gl, POINT_VERTEX_SHADER, POINT_FRAGMENT_SHADER);
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      if (!vao || !vbo) {
        throw new Error('Failed to create WebGL2 buffers for point cloud.');
      }

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);

      const stride = 4 * 4; // 4 floats: x, y, z, normalizedSpeed
      const posLoc = gl.getAttribLocation(program, 'a_position');
      const speedLoc = gl.getAttribLocation(program, 'a_speed');

      if (posLoc !== -1) {
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, stride, 0);
      }
      if (speedLoc !== -1) {
        gl.enableVertexAttribArray(speedLoc);
        gl.vertexAttribPointer(speedLoc, 1, gl.FLOAT, false, stride, 3 * 4);
      }
      gl.bindVertexArray(null);

      glStateRef.current = {
        gl,
        program,
        vao,
        vbo,
        pointCount: 0,
        uniforms: {
          viewProj: gl.getUniformLocation(program, 'u_viewProj'),
          pointSize: gl.getUniformLocation(program, 'u_pointSize'),
          colorScheme: gl.getUniformLocation(program, 'u_colorScheme'),
        },
      };
      setWebglError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setWebglError(`WebGL2 Point Renderer Error: ${msg}`);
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

  // Recompute attractor points on CPU and upload to VBO whenever params change
  useEffect(() => {
    const state = glStateRef.current;
    if (!state) return;

    const t0 = performance.now();
    const result = engine.generateWithMetrics(attractorParams);
    const computeMs = performance.now() - t0;

    const count = result.points.length;
    const bufferData = new Float32Array(count * 4);
    const speedSpan = Math.max(result.maxSpeed - result.minSpeed, 1e-6);

    for (let i = 0; i < count; i++) {
      const pt = result.points[i];
      const normSpeed = (result.velocities[i] - result.minSpeed) / speedSpan;
      const mappedSpeed = Math.pow(Math.max(0, Math.min(1, normSpeed)), 0.75);

      const base = i * 4;
      bufferData[base] = pt.x;
      bufferData[base + 1] = pt.y;
      bufferData[base + 2] = pt.z;
      bufferData[base + 3] = mappedSpeed;
    }

    const { gl } = state;
    gl.bindBuffer(gl.ARRAY_BUFFER, state.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, bufferData, gl.DYNAMIC_DRAW);
    state.pointCount = count;

    cameraRef.current.target = { ...result.centroid };
    cameraRef.current.boundingRadius = result.boundingRadius;
    if (shouldReframeRef.current) {
      cameraRef.current.radius = Math.max(result.boundingRadius * 2.15, 1.5);
      shouldReframeRef.current = false;
    }

    liveRef.current.computeTimeMs = computeMs;
    liveRef.current.minSpeed = result.minSpeed;
    liveRef.current.maxSpeed = result.maxSpeed;
  }, [attractorParams, engine]);

  // Non-passive wheel zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.09 : 1 / 1.09;
      const minR = Math.max(cameraRef.current.boundingRadius * 0.2, 0.25);
      const maxR = Math.max(cameraRef.current.boundingRadius * 12.0, 50.0);
      cameraRef.current.radius = Math.max(
        minR,
        Math.min(maxR, cameraRef.current.radius * factor)
      );
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  // Main requestAnimationFrame render loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastStatsFlush = lastFrameTime;
    const intervals: number[] = [];

    const renderLoop = (now: number) => {
      rafId = requestAnimationFrame(renderLoop);

      const state = glStateRef.current;
      const canvas = canvasRef.current;
      if (!state || !canvas) return;

      const dtMs = Math.max(0.1, now - lastFrameTime);
      lastFrameTime = now;
      const dtSec = Math.min(dtMs / 1000, 0.1);

      const live = liveRef.current;
      if (live.autoRotate && !dragRef.current.active) {
        cameraRef.current.theta += dtSec * 0.3;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(64, Math.floor(live.dimensions.width * dpr));
      const h = Math.max(64, Math.floor(live.dimensions.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const { gl } = state;
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0.02, 0.022, 0.036, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const drawStart = performance.now();

      if (state.pointCount > 0) {
        const { theta, phi, radius, target, fov, boundingRadius } = cameraRef.current;
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);
        const eye: Vec3 = {
          x: target.x + radius * sinPhi * Math.cos(theta),
          y: target.y + radius * cosPhi,
          z: target.z + radius * sinPhi * Math.sin(theta),
        };

        const near = Math.max(0.01, boundingRadius * 0.01);
        const far = Math.max(200, radius + boundingRadius * 10.0);
        const viewProj = buildViewProjMatrix(
          eye,
          target,
          { x: 0, y: 1, z: 0 },
          fov,
          w / Math.max(h, 1),
          near,
          far
        );

        gl.useProgram(state.program);
        gl.bindVertexArray(state.vao);

        if (state.uniforms.viewProj) {
          gl.uniformMatrix4fv(state.uniforms.viewProj, false, viewProj);
        }
        if (state.uniforms.pointSize) {
          gl.uniform1f(state.uniforms.pointSize, 2.0);
        }
        if (state.uniforms.colorScheme) {
          gl.uniform1i(state.uniforms.colorScheme, COLOR_SCHEME_INDEX[live.colorScheme] ?? 2);
        }

        gl.drawArrays(gl.POINTS, 0, state.pointCount);
        gl.bindVertexArray(null);
      }

      const drawEnd = performance.now();

      intervals.push(dtMs);
      if (intervals.length > 24) intervals.shift();

      if (now - lastStatsFlush > 180) {
        lastStatsFlush = now;
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const fps = Math.min(240, Math.max(1, Math.round(1000 / avg)));
        const nextStats: Canvas3DAttractorStats = {
          fps,
          renderTimeMs: drawEnd - drawStart,
          computeTimeMs: live.computeTimeMs,
          pointCount: state.pointCount,
          resolution: [w, h],
          attractorType: live.attractorType,
          minSpeed: live.minSpeed,
          maxSpeed: live.maxSpeed,
        };
        setStats(nextStats);
        onStatsUpdate?.(nextStats);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [onStatsUpdate]);

  const handleAttractorChange = (nextType: AttractorType) => {
    shouldReframeRef.current = true;
    setAttractorParams(makeDefaultParams(nextType));
  };

  const handleResetView = useCallback(() => {
    cameraRef.current.theta = 0.85;
    cameraRef.current.phi = 1.25;
    cameraRef.current.radius = Math.max(cameraRef.current.boundingRadius * 2.15, 1.5);
  }, []);

  const handleResetParams = useCallback(() => {
    shouldReframeRef.current = true;
    setAttractorParams(makeDefaultParams(attractorParams.type));
  }, [attractorParams.type]);

  // Mouse & Touch Orbit Controls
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
        const minR = Math.max(cameraRef.current.boundingRadius * 0.2, 0.25);
        const maxR = Math.max(cameraRef.current.boundingRadius * 12.0, 50.0);
        cameraRef.current.radius = Math.max(
          minR,
          Math.min(maxR, cameraRef.current.radius * (pinchDistRef.current / dist))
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

  const meta = ATTRACTOR_DEFAULTS[attractorParams.type];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-zinc-950 text-zinc-100 select-none"
    >
      {/* WebGL2 Point Cloud Canvas */}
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

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/90 p-6 z-30">
          <div className="max-w-md rounded-2xl bg-zinc-900 border border-red-500/40 p-5 text-sm text-red-200 shadow-2xl">
            <h3 className="font-bold text-red-400 mb-2">WebGL2 Renderer Unavailable</h3>
            <p className="text-zinc-300 leading-relaxed">{webglError}</p>
          </div>
        </div>
      )}

      {/* Floating Control Panel (Top Left) */}
      <div className="absolute top-4 left-4 z-20 w-76 max-h-[calc(100vh-2rem)] flex flex-col rounded-2xl bg-zinc-900/85 backdrop-blur-xl border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-pink-400">
              RK4 Strange Attractor
            </div>
            <h2 className="text-sm font-bold text-zinc-100">{meta.name}</h2>
          </div>
          <button
            type="button"
            onClick={() => setPanelCollapsed((v) => !v)}
            className="px-2 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-xs text-zinc-300 cursor-pointer"
          >
            {panelCollapsed ? '▼' : '▲'}
          </button>
        </div>

        {!panelCollapsed && (
          <div className="p-4 flex flex-col gap-3.5 overflow-y-auto text-xs">
            {/* Attractor Type Selector */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="attractor-type"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Dynamical System
              </label>
              <select
                id="attractor-type"
                value={attractorParams.type}
                onChange={(e) => handleAttractorChange(e.target.value as AttractorType)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950/90 border border-white/10 hover:border-pink-500/50 focus:border-pink-500 focus:outline-none text-xs font-medium text-zinc-100 cursor-pointer"
              >
                {ATTRACTOR_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-zinc-900 text-zinc-100">
                    {ATTRACTOR_DEFAULTS[t].name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-400 leading-relaxed">{meta.description}</p>
            </div>

            {/* System-Specific Parameter Sliders */}
            {attractorParams.type === 'lorenz' && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Sigma (σ)</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.sigma ?? 10).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={25}
                    step={0.25}
                    value={attractorParams.sigma ?? 10}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, sigma: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Rho (ρ)</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.rho ?? 28).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={55}
                    step={0.5}
                    value={attractorParams.rho ?? 28}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, rho: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Beta (β)</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.beta ?? 8 / 3).toFixed(3)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={6.0}
                    step={0.05}
                    value={attractorParams.beta ?? 8 / 3}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, beta: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {attractorParams.type === 'rossler' && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter a</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.a ?? 0.2).toFixed(3)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.4}
                    step={0.005}
                    value={attractorParams.a ?? 0.2}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, a: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter b</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.b ?? 0.2).toFixed(3)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1.0}
                    step={0.01}
                    value={attractorParams.b ?? 0.2}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, b: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter c</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.c ?? 5.7).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2.0}
                    max={12.0}
                    step={0.1}
                    value={attractorParams.c ?? 5.7}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, c: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {attractorParams.type === 'thomas' && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Dissipation (b)</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.b ?? 0.208186).toFixed(4)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.32}
                    step={0.002}
                    value={attractorParams.b ?? 0.208186}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, b: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {attractorParams.type === 'aizawa' && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter a</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.a ?? 0.95).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.25}
                    step={0.01}
                    value={attractorParams.a ?? 0.95}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, a: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter b</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.b ?? 0.7).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.1}
                    step={0.01}
                    value={attractorParams.b ?? 0.7}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, b: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter c</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.c ?? 0.6).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.0}
                    step={0.01}
                    value={attractorParams.c ?? 0.6}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, c: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {attractorParams.type === 'halvorsen' && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-300">Parameter a</span>
                    <span className="font-mono text-cyan-300">
                      {(attractorParams.a ?? 1.89).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.3}
                    max={2.2}
                    step={0.01}
                    value={attractorParams.a ?? 1.89}
                    onChange={(e) =>
                      setAttractorParams((p) => ({ ...p, a: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Integration Settings */}
            <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="text-zinc-300">Trajectory Points</span>
                  <span className="font-mono text-cyan-300">
                    {attractorParams.numPoints.toLocaleString()}
                  </span>
                </div>
                <input
                  type="range"
                  min={5000}
                  max={120000}
                  step={5000}
                  value={attractorParams.numPoints}
                  onChange={(e) =>
                    setAttractorParams((p) => ({
                      ...p,
                      numPoints: parseInt(e.target.value, 10),
                    }))
                  }
                  className="w-full accent-pink-400 cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="text-zinc-300">RK4 Time Step (dt)</span>
                  <span className="font-mono text-cyan-300">{attractorParams.dt.toFixed(4)}</span>
                </div>
                <input
                  type="range"
                  min={0.001}
                  max={attractorParams.type === 'thomas' ? 0.1 : 0.03}
                  step={0.001}
                  value={attractorParams.dt}
                  onChange={(e) =>
                    setAttractorParams((p) => ({ ...p, dt: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-pink-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Cosine Palette Color Scheme */}
            <div className="flex flex-col gap-1.5 pt-1 border-t border-white/10">
              <label
                htmlFor="attractor-color"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Velocity Cosine Palette
              </label>
              <select
                id="attractor-color"
                value={colorScheme}
                onChange={(e) => setColorScheme(e.target.value as ColorSchemeId)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950/90 border border-white/10 hover:border-pink-500/50 focus:border-pink-500 focus:outline-none text-xs font-medium text-zinc-100 cursor-pointer"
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

            {/* Action Buttons */}
            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`px-2 py-2 rounded-xl border text-[11px] font-medium cursor-pointer ${
                  autoRotate
                    ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                    : 'bg-zinc-950/60 border-white/10 text-zinc-300'
                }`}
              >
                {autoRotate ? '⏸ Orbit' : '▶ Orbit'}
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className="px-2 py-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
              >
                ⟲ Camera
              </button>
              <button
                type="button"
                onClick={handleResetParams}
                className="px-2 py-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
              >
                ↺ Params
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Render Stats Overlay (Top Right) */}
      <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        {showStats ? (
          <div className="px-3.5 py-2.5 rounded-xl bg-zinc-900/85 backdrop-blur-xl border border-white/10 text-xs text-zinc-300 shadow-2xl min-w-[210px]">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10 font-semibold text-zinc-100">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-pink-400 shadow-[0_0_8px_#f472b6]" />
                WebGL2 Point Cloud
              </span>
              <button
                type="button"
                onClick={() => setShowStats(false)}
                className="text-zinc-500 hover:text-zinc-200 text-xs cursor-pointer"
                title="Hide stats"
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

              <span className="text-zinc-400">RK4 Solve:</span>
              <span className="text-right font-mono text-pink-300 font-medium">
                {stats.computeTimeMs.toFixed(1)} ms
              </span>

              <span className="text-zinc-400">GL_POINTS:</span>
              <span className="text-right font-mono text-zinc-200">
                {stats.pointCount.toLocaleString()}
              </span>

              <span className="text-zinc-400">Speed Range:</span>
              <span className="text-right font-mono text-zinc-200">
                {stats.minSpeed.toFixed(1)}–{stats.maxSpeed.toFixed(1)}
              </span>

              <span className="text-zinc-400">Resolution:</span>
              <span className="text-right font-mono text-zinc-200">
                {stats.resolution[0]} × {stats.resolution[1]}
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
        Drag to Orbit • Scroll to Zoom • Point Size 2.0px
      </div>
    </div>
  );
};

export default Canvas3DAttractor;
