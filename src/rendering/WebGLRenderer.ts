import {
  type FractalParams,
  FractalType,
  type RendererInterface,
  type RenderStats,
  type WebGLRendererOptions,
  type WebGLUniformLocations,
} from './types';
import { Canvas2DRenderer } from './Canvas2DRenderer';
import { hexToRgb } from '../utils/color';

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_zoom;
uniform int u_maxIterations;
uniform float u_escapeRadius;
uniform int u_fractalType;
uniform vec2 u_juliaConstant;
uniform float u_power;
uniform vec3 u_paletteColors[16];
uniform int u_paletteColorCount;
uniform int u_interpolation; // 0: linear, 1: cosine, 2: smoothstep
uniform float u_orbitTrapWeight;

// Complex number squaring
vec2 complexSq(vec2 z) {
  return vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y);
}

// Complex power for arbitrary exponent
vec2 complexPow(vec2 z, float p) {
  float r = length(z);
  if (r == 0.0) return vec2(0.0);
  float theta = atan(z.y, z.x);
  return pow(r, p) * vec2(cos(p * theta), sin(p * theta));
}

// Interpolation functions
float applyInterpolation(float t, int mode) {
  float ct = clamp(t, 0.0, 1.0);
  if (mode == 2) {
    // Smoothstep
    return ct * ct * (3.0 - 2.0 * ct);
  } else if (mode == 1) {
    // Cosine
    return 0.5 * (1.0 - cos(3.1415926535 * ct));
  }
  // Linear
  return ct;
}

// Palette color sampler
vec3 samplePalette(float t) {
  if (u_paletteColorCount <= 0) return vec3(0.0);
  if (u_paletteColorCount == 1) return u_paletteColors[0];

  float normT = fract(t);
  if (normT < 0.0) normT += 1.0;

  float count = float(u_paletteColorCount - 1);
  float scaledT = normT * count;
  int idx = int(floor(scaledT));
  float fracT = scaledT - float(idx);

  float smoothFrac = applyInterpolation(fracT, u_interpolation);

  vec3 c1 = vec3(0.0);
  vec3 c2 = vec3(0.0);

  // Unrolled array access for GLSL ES 1.0 compatibility
  for (int i = 0; i < 16; i++) {
    if (i == idx) c1 = u_paletteColors[i];
    if (i == idx + 1) c2 = u_paletteColors[i];
  }

  return mix(c1, c2, smoothFrac);
}

void main() {
  // Map pixel coords to complex plane with center & zoom
  // Standard span: 3.0 units vertically at zoom 1.0
  float scale = 3.0 / (u_resolution.y * u_zoom);
  vec2 coord = vec2(
    u_center.x + (gl_FragCoord.x - u_resolution.x * 0.5) * scale,
    u_center.y + (gl_FragCoord.y - u_resolution.y * 0.5) * scale
  );

  float escapeRadiusSq = u_escapeRadius * u_escapeRadius;
  float minTrapDist = 1e10;

  vec2 z = vec2(0.0);
  vec2 c = coord;
  int iter = 0;
  bool escaped = false;
  float smoothVal = -1.0;

  if (u_fractalType == 0) {
    // 0: Mandelbrot
    // Fast Cardioid and Bulb early bailout for power 2
    if (u_power == 2.0) {
      float q = (c.x - 0.25) * (c.x - 0.25) + c.y * c.y;
      if (q * (q + (c.x - 0.25)) <= 0.25 * c.y * c.y ||
          (c.x + 1.0) * (c.x + 1.0) + c.y * c.y <= 0.0625) {
        gl_FragColor = vec4(0.015, 0.02, 0.04, 1.0);
        return;
      }
    }

    z = vec2(0.0);
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      if (u_power == 2.0) {
        z = complexSq(z) + c;
      } else {
        z = complexPow(z, u_power) + c;
      }

      // Orbit trap: cross & point distance
      float trap = min(abs(z.x), abs(z.y));
      minTrapDist = min(minTrapDist, trap);

      if (dot(z, z) > escapeRadiusSq) {
        iter = i;
        escaped = true;
        break;
      }
    }
  } else if (u_fractalType == 1) {
    // 1: Julia
    z = c;
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      if (u_power == 2.0) {
        z = complexSq(z) + u_juliaConstant;
      } else {
        z = complexPow(z, u_power) + u_juliaConstant;
      }

      float trap = min(abs(z.x), abs(z.y));
      minTrapDist = min(minTrapDist, trap);

      if (dot(z, z) > escapeRadiusSq) {
        iter = i;
        escaped = true;
        break;
      }
    }
  } else if (u_fractalType == 2) {
    // 2: Burning Ship
    z = vec2(0.0);
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      vec2 absZ = vec2(abs(z.x), -abs(z.y));
      z = complexSq(absZ) + c;

      minTrapDist = min(minTrapDist, min(abs(z.x), abs(z.y)));

      if (dot(z, z) > escapeRadiusSq) {
        iter = i;
        escaped = true;
        break;
      }
    }
  } else if (u_fractalType == 3) {
    // 3: Tricorn
    z = vec2(0.0);
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      vec2 conjZ = vec2(z.x, -z.y);
      z = complexSq(conjZ) + c;

      minTrapDist = min(minTrapDist, min(abs(z.x), abs(z.y)));

      if (dot(z, z) > escapeRadiusSq) {
        iter = i;
        escaped = true;
        break;
      }
    }
  } else if (u_fractalType == 4) {
    // 4: Newton (z^3 - 1 = 0)
    z = c;
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      vec2 z2 = complexSq(z);
      vec2 z3 = vec2(z.x * (z2.x - z.y * z2.y) - z.y * (z.y * z2.x + z.x * z2.y),
                     z.y * (z2.x - z.y * z2.y) + z.x * (z.y * z2.x + z.x * z2.y));
      vec2 num = 2.0 * z3 + vec2(1.0, 0.0);
      vec2 den = 3.0 * z2;
      float dMag = dot(den, den);
      if (dMag < 1e-10) break;
      vec2 nextZ = vec2((num.x * den.x + num.y * den.y) / dMag,
                        (num.y * den.x - num.x * den.y) / dMag);
      vec2 diff = nextZ - z;
      z = nextZ;
      if (dot(diff, diff) < 1e-8) {
        iter = i;
        escaped = true;
        float angle = atan(z.y, z.x);
        smoothVal = float(i) * 2.0 + (angle / 6.2831853) * 8.0;
        break;
      }
    }
  } else if (u_fractalType == 5) {
    // 5: Phoenix
    vec2 prevZ = vec2(0.0);
    z = c;
    for (int i = 0; i < 2000; i++) {
      if (i >= u_maxIterations) break;
      vec2 nextZ = complexSq(z) + vec2(u_juliaConstant.x, 0.0) + u_juliaConstant.y * prevZ;
      prevZ = z;
      z = nextZ;
      minTrapDist = min(minTrapDist, length(z));

      if (dot(z, z) > escapeRadiusSq) {
        iter = i;
        escaped = true;
        break;
      }
    }
  }

  if (!escaped) {
    // Interior set color
    gl_FragColor = vec4(0.012, 0.016, 0.03, 1.0);
    return;
  }

  // Smooth escape calculation
  if (smoothVal < 0.0) {
    float modZ = length(z);
    float logEscape = log(max(u_escapeRadius, 1.001));
    float logPower = log(max(abs(u_power), 1.001));
    float nu = (log(log(modZ)) - log(logEscape)) / logPower;
    smoothVal = max(0.0, float(iter) + 1.0 - nu);
  }

  // Combine smooth escape time and orbit trap
  float escapeT = smoothVal * 0.035;
  float trapT = clamp(minTrapDist * 0.8, 0.0, 1.0);
  float finalT = mix(escapeT, trapT, u_orbitTrapWeight);

  vec3 rgb = samplePalette(finalT);
  gl_FragColor = vec4(rgb, 1.0);
}
`;

/**
 * Full GPU WebGL Renderer for Multi-Fractal Studio.
 * Renders Mandelbrot, Julia, and additional fractals on GPU with orbit trap coloring.
 * Automatically falls back to Canvas2D if WebGL is unavailable.
 */
export class WebGLRenderer implements RendererInterface {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private uniforms: WebGLUniformLocations | null = null;
  private fallbackRenderer: Canvas2DRenderer | null = null;
  private isFallback = false;

  private stats: RenderStats = {
    renderTime: 0,
    pixelsRendered: 0,
    iterationsComputed: 0,
  };

  private options: WebGLRendererOptions;

  constructor(options: WebGLRendererOptions = {}) {
    this.options = {
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      antialias: true,
      orbitTrapWeight: 0.15,
      ...options,
    };
  }

  public init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;

    const glContext =
      (canvas.getContext('webgl2', {
        powerPreference: this.options.powerPreference,
        antialias: this.options.antialias,
        preserveDrawingBuffer: this.options.preserveDrawingBuffer,
      }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', {
        powerPreference: this.options.powerPreference,
        antialias: this.options.antialias,
        preserveDrawingBuffer: this.options.preserveDrawingBuffer,
      }) as WebGLRenderingContext | null);

    if (!glContext) {
      console.warn('WebGLRenderer: WebGL context not supported, falling back to Canvas2D.');
      this.initFallback(canvas);
      return;
    }

    this.gl = glContext;

    try {
      this.initShaders();
      this.initQuad();
    } catch (err) {
      console.warn('WebGLRenderer shader initialization failed, falling back to Canvas2D:', err);
      this.initFallback(canvas);
    }
  }

  private initFallback(canvas: HTMLCanvasElement): void {
    this.isFallback = true;
    this.fallbackRenderer = new Canvas2DRenderer();
    this.fallbackRenderer.init(canvas);
  }

  private initShaders(): void {
    const gl = this.gl!;

    const vertexShader = this.compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);

    const program = gl.createProgram();
    if (!program) {
      throw new Error('WebGLRenderer: Failed to create WebGL program.');
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`WebGLRenderer: Program linking error: ${info}`);
    }

    this.program = program;

    // Uniform locations lookup
    this.uniforms = {
      u_resolution: gl.getUniformLocation(program, 'u_resolution'),
      u_center: gl.getUniformLocation(program, 'u_center'),
      u_zoom: gl.getUniformLocation(program, 'u_zoom'),
      u_maxIterations: gl.getUniformLocation(program, 'u_maxIterations'),
      u_escapeRadius: gl.getUniformLocation(program, 'u_escapeRadius'),
      u_fractalType: gl.getUniformLocation(program, 'u_fractalType'),
      u_juliaConstant: gl.getUniformLocation(program, 'u_juliaConstant'),
      u_power: gl.getUniformLocation(program, 'u_power'),
      u_paletteColors: gl.getUniformLocation(program, 'u_paletteColors'),
      u_paletteColorCount: gl.getUniformLocation(program, 'u_paletteColorCount'),
      u_interpolation: gl.getUniformLocation(program, 'u_interpolation'),
      u_orbitTrapWeight: gl.getUniformLocation(program, 'u_orbitTrapWeight'),
      u_aspectRatio: gl.getUniformLocation(program, 'u_aspectRatio'),
    };
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl!;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error('WebGLRenderer: Unable to create shader.');
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`WebGLRenderer shader compilation error: ${info}`);
    }

    return shader;
  }

  private initQuad(): void {
    const gl = this.gl!;
    const program = this.program!;

    const positions = new Float32Array([
      -1.0, -1.0,
       1.0, -1.0,
      -1.0,  1.0,
      -1.0,  1.0,
       1.0, -1.0,
       1.0,  1.0,
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const positionAttr = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionAttr);
    gl.vertexAttribPointer(positionAttr, 2, gl.FLOAT, false, 0, 0);

    this.quadBuffer = buffer;
  }

  public resize(width: number, height: number): void {
    if (this.isFallback && this.fallbackRenderer) {
      this.fallbackRenderer.resize(width, height);
      return;
    }

    if (!this.canvas || !this.gl) return;
    const validWidth = Math.max(1, Math.floor(width));
    const validHeight = Math.max(1, Math.floor(height));

    if (this.canvas.width !== validWidth || this.canvas.height !== validHeight) {
      this.canvas.width = validWidth;
      this.canvas.height = validHeight;
      this.gl.viewport(0, 0, validWidth, validHeight);
    }
  }

  public render(params: FractalParams): void {
    if (this.isFallback && this.fallbackRenderer) {
      this.fallbackRenderer.render(params);
      this.stats = this.fallbackRenderer.getStats();
      return;
    }

    if (!this.gl || !this.program || !this.uniforms || !this.canvas) {
      return;
    }

    const startTime = performance.now();
    const gl = this.gl;
    const width = this.canvas.width;
    const height = this.canvas.height;

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    gl.uniform2f(this.uniforms.u_resolution, width, height);
    gl.uniform2f(this.uniforms.u_center, params.center.re, params.center.im);
    gl.uniform1f(this.uniforms.u_zoom, params.zoom);
    gl.uniform1i(this.uniforms.u_maxIterations, params.maxIterations);
    gl.uniform1f(this.uniforms.u_escapeRadius, params.escapeRadius);

    let typeIndex = 0;
    switch (params.type) {
      case FractalType.Mandelbrot: typeIndex = 0; break;
      case FractalType.Julia: typeIndex = 1; break;
      case FractalType.BurningShip: typeIndex = 2; break;
      case FractalType.Tricorn: typeIndex = 3; break;
      case FractalType.Newton: typeIndex = 4; break;
      case FractalType.Phoenix: typeIndex = 5; break;
    }
    gl.uniform1i(this.uniforms.u_fractalType, typeIndex);

    const juliaRe = params.juliaConstant?.re ?? -0.7;
    const juliaIm = params.juliaConstant?.im ?? 0.27015;
    gl.uniform2f(this.uniforms.u_juliaConstant, juliaRe, juliaIm);
    gl.uniform1f(this.uniforms.u_power, params.power || 2.0);

    const palette = params.colorScheme;
    const colors = palette.colors || [];
    const colorCount = Math.min(16, colors.length);
    const colorFloats = new Float32Array(16 * 3);

    for (let i = 0; i < colorCount; i++) {
      const [r, g, b] = hexToRgb(colors[i]);
      colorFloats[i * 3 + 0] = r / 255.0;
      colorFloats[i * 3 + 1] = g / 255.0;
      colorFloats[i * 3 + 2] = b / 255.0;
    }

    gl.uniform3fv(this.uniforms.u_paletteColors, colorFloats);
    gl.uniform1i(this.uniforms.u_paletteColorCount, colorCount);

    let interpMode = 0;
    if (palette.interpolation === 'cosine') interpMode = 1;
    if (palette.interpolation === 'smoothstep') interpMode = 2;
    gl.uniform1i(this.uniforms.u_interpolation, interpMode);

    gl.uniform1f(this.uniforms.u_orbitTrapWeight, this.options.orbitTrapWeight ?? 0.15);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const endTime = performance.now();
    this.stats = {
      renderTime: Math.round((endTime - startTime) * 100) / 100,
      pixelsRendered: width * height,
      iterationsComputed: width * height * Math.min(params.maxIterations, 100),
    };
  }

  public getStats(): RenderStats {
    if (this.isFallback && this.fallbackRenderer) {
      return this.fallbackRenderer.getStats();
    }
    return { ...this.stats };
  }

  public destroy(): void {
    if (this.fallbackRenderer) {
      this.fallbackRenderer.destroy();
      this.fallbackRenderer = null;
    }

    if (this.gl) {
      if (this.quadBuffer) {
        this.gl.deleteBuffer(this.quadBuffer);
        this.quadBuffer = null;
      }
      if (this.program) {
        this.gl.deleteProgram(this.program);
        this.program = null;
      }
    }

    this.canvas = null;
    this.gl = null;
  }
}
