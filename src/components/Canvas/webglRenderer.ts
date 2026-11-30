import { type ColorSchemeConfig, COLOR_SCHEMES, hexToRgbTuple } from '../../engines/colorSchemes';
import type { FractalParams } from '../../engines/types';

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
uniform int u_max_iterations;
uniform float u_power;
uniform float u_escape_radius;
uniform int u_fractal_type; // 0: Mandelbrot, 1: Julia, 2: Burning Ship, 3: Tricorn
uniform vec2 u_julia_c;

uniform vec3 u_pal_a;
uniform vec3 u_pal_b;
uniform vec3 u_pal_c;
uniform vec3 u_pal_d;

uniform float u_phase_shift;
uniform int u_smooth_coloring;
uniform float u_brightness;
uniform float u_contrast;
uniform vec3 u_bg_color;
uniform int u_use_custom_grad;
uniform vec3 u_grad_0;
uniform vec3 u_grad_1;
uniform vec3 u_grad_2;

#define M_PI 3.1415926535897932384626433832795

vec3 cosinePalette(float t) {
  return clamp(u_pal_a + u_pal_b * cos(2.0 * M_PI * (u_pal_c * t + u_pal_d)), 0.0, 1.0);
}

vec3 customGradient(float t) {
  float u = (t < 0.5) ? (t * 2.0) : ((1.0 - t) * 2.0);
  if (u < 0.5) {
    return mix(u_grad_0, u_grad_1, u * 2.0);
  }
  return mix(u_grad_1, u_grad_2, (u - 0.5) * 2.0);
}

void main() {
  vec2 coord = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  float scale = 3.0 / u_zoom;
  vec2 c = u_center + coord * scale;

  float escapeRadiusSq = u_escape_radius * u_escape_radius;
  float logLogEscape = log(log(u_escape_radius));
  float logPower = log(u_power);

  float zr = 0.0;
  float zi = 0.0;

  // Initialize starting z based on fractal type
  if (u_fractal_type == 1) {
    // Julia: initial z is the pixel coordinate, c is fixed
    zr = c.x;
    zi = c.y;
  } else {
    // Mandelbrot, Burning Ship, Tricorn: initial z is 0, c is the pixel coordinate
    zr = 0.0;
    zi = 0.0;
  }

  // Early bailout for Mandelbrot cardioid and period-2 bulb (when power == 2)
  if (u_fractal_type == 0 && abs(u_power - 2.0) < 0.001) {
    float q = (c.x - 0.25) * (c.x - 0.25) + c.y * c.y;
    if (q * (q + (c.x - 0.25)) <= 0.25 * c.y * c.y) {
      gl_FragColor = vec4(0.012, 0.016, 0.031, 1.0);
      return;
    }
    if ((c.x + 1.0) * (c.x + 1.0) + c.y * c.y <= 0.0625) {
      gl_FragColor = vec4(0.012, 0.016, 0.031, 1.0);
      return;
    }
  }

  int escapedIter = -1;
  float lastModSq = 0.0;

  for (int i = 0; i < 5000; i++) {
    if (i >= u_max_iterations) {
      break;
    }

    float zr2 = zr * zr;
    float zi2 = zi * zi;

    if (zr2 + zi2 > escapeRadiusSq) {
      escapedIter = i;
      lastModSq = zr2 + zi2;
      break;
    }

    if (u_fractal_type == 0) {
      // Mandelbrot
      if (abs(u_power - 2.0) < 0.001) {
        float nextZr = zr2 - zi2 + c.x;
        zi = 2.0 * zr * zi + c.y;
        zr = nextZr;
      } else {
        float r = sqrt(zr2 + zi2);
        float theta = atan(zi, zr);
        float rPow = pow(r, u_power);
        zr = rPow * cos(u_power * theta) + c.x;
        zi = rPow * sin(u_power * theta) + c.y;
      }
    } else if (u_fractal_type == 1) {
      // Julia
      if (abs(u_power - 2.0) < 0.001) {
        float nextZr = zr2 - zi2 + u_julia_c.x;
        zi = 2.0 * zr * zi + u_julia_c.y;
        zr = nextZr;
      } else {
        float r = sqrt(zr2 + zi2);
        float theta = atan(zi, zr);
        float rPow = pow(r, u_power);
        zr = rPow * cos(u_power * theta) + u_julia_c.x;
        zi = rPow * sin(u_power * theta) + u_julia_c.y;
      }
    } else if (u_fractal_type == 2) {
      // Burning Ship: z = (|Re(z)| + i|Im(z)|)^2 + c
      float nextZr = zr2 - zi2 + c.x;
      zi = 2.0 * abs(zr * zi) + c.y;
      zr = nextZr;
    } else if (u_fractal_type == 3) {
      // Tricorn: z = conj(z)^2 + c = (zr - i*zi)^2 + c = zr^2 - zi^2 - 2*i*zr*zi + c
      float nextZr = zr2 - zi2 + c.x;
      zi = -2.0 * zr * zi + c.y;
      zr = nextZr;
    }
  }

  if (escapedIter == -1) {
    // Interior point
    gl_FragColor = vec4(u_bg_color, 1.0);
  } else {
    float iterVal = float(escapedIter);
    if (u_smooth_coloring == 1) {
      float logMod = log(lastModSq) * 0.5;
      float nu = (logMod > 0.0) ? (log(logMod) - logLogEscape) : 0.0;
      iterVal = float(escapedIter) + 1.0 - nu / logPower;
    }

    float t = fract(iterVal * 0.04 + u_phase_shift);
    vec3 color = (u_use_custom_grad == 1) ? customGradient(t) : cosinePalette(t);
    color = clamp((color - 0.5) * u_contrast + 0.5 + u_brightness, 0.0, 1.0);
    gl_FragColor = vec4(color, 1.0);
  }
}
`;

export class WebGLFractalRenderer {
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private positionBuffer: WebGLBuffer | null = null;

  // Cached uniform locations
  private locations: {
    resolution?: WebGLUniformLocation | null;
    center?: WebGLUniformLocation | null;
    zoom?: WebGLUniformLocation | null;
    maxIterations?: WebGLUniformLocation | null;
    power?: WebGLUniformLocation | null;
    escapeRadius?: WebGLUniformLocation | null;
    fractalType?: WebGLUniformLocation | null;
    juliaC?: WebGLUniformLocation | null;
    palA?: WebGLUniformLocation | null;
    palB?: WebGLUniformLocation | null;
    palC?: WebGLUniformLocation | null;
    palD?: WebGLUniformLocation | null;
    phaseShift?: WebGLUniformLocation | null;
    smoothColoring?: WebGLUniformLocation | null;
    brightness?: WebGLUniformLocation | null;
    contrast?: WebGLUniformLocation | null;
    bgColor?: WebGLUniformLocation | null;
    useCustomGrad?: WebGLUniformLocation | null;
    grad0?: WebGLUniformLocation | null;
    grad1?: WebGLUniformLocation | null;
    grad2?: WebGLUniformLocation | null;
  } = {};

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      throw new Error('WebGL not supported on this device/browser.');
    }

    this.gl = gl;
    this.initShaders();
    this.initBuffers();
  }

  private initShaders(): void {
    const gl = this.gl!;
    const vertShader = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vertShader, VERTEX_SHADER_SOURCE);
    gl.compileShader(vertShader);

    if (!gl.getShaderParameter(vertShader, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(vertShader);
      gl.deleteShader(vertShader);
      throw new Error(`Vertex shader failed: ${err}`);
    }

    const fragShader = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fragShader, FRAGMENT_SHADER_SOURCE);
    gl.compileShader(fragShader);

    if (!gl.getShaderParameter(fragShader, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(fragShader);
      gl.deleteShader(fragShader);
      throw new Error(`Fragment shader failed: ${err}`);
    }

    const program = gl.createProgram()!;
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Shader program link failed: ${err}`);
    }

    this.program = program;
    gl.useProgram(program);

    // Cache uniforms
    this.locations = {
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      center: gl.getUniformLocation(program, 'u_center'),
      zoom: gl.getUniformLocation(program, 'u_zoom'),
      maxIterations: gl.getUniformLocation(program, 'u_max_iterations'),
      power: gl.getUniformLocation(program, 'u_power'),
      escapeRadius: gl.getUniformLocation(program, 'u_escape_radius'),
      fractalType: gl.getUniformLocation(program, 'u_fractal_type'),
      juliaC: gl.getUniformLocation(program, 'u_julia_c'),
      palA: gl.getUniformLocation(program, 'u_pal_a'),
      palB: gl.getUniformLocation(program, 'u_pal_b'),
      palC: gl.getUniformLocation(program, 'u_pal_c'),
      palD: gl.getUniformLocation(program, 'u_pal_d'),
      phaseShift: gl.getUniformLocation(program, 'u_phase_shift'),
      smoothColoring: gl.getUniformLocation(program, 'u_smooth_coloring'),
      brightness: gl.getUniformLocation(program, 'u_brightness'),
      contrast: gl.getUniformLocation(program, 'u_contrast'),
      bgColor: gl.getUniformLocation(program, 'u_bg_color'),
      useCustomGrad: gl.getUniformLocation(program, 'u_use_custom_grad'),
      grad0: gl.getUniformLocation(program, 'u_grad_0'),
      grad1: gl.getUniformLocation(program, 'u_grad_1'),
      grad2: gl.getUniformLocation(program, 'u_grad_2'),
    };
  }

  private initBuffers(): void {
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

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    this.positionBuffer = positionBuffer;

    const aPosition = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);
  }

  public render(params: FractalParams, width: number, height: number): number {
    const gl = this.gl;
    if (!gl || !this.program) return 0;

    const startTime = performance.now();

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    gl.uniform2f(this.locations.resolution!, width, height);
    gl.uniform2f(this.locations.center!, params.centerX, params.centerY);
    gl.uniform1f(this.locations.zoom!, params.zoom);
    gl.uniform1i(this.locations.maxIterations!, Math.min(params.maxIterations, 5000));
    gl.uniform1f(this.locations.power!, params.power && params.power > 0 ? params.power : 2.0);
    gl.uniform1f(this.locations.escapeRadius!, params.escapeRadius || 4.0);

    const typeInt =
      params.type === 'mandelbrot' ? 0 :
      params.type === 'julia' ? 1 :
      params.type === 'burning_ship' ? 2 : 3;
    gl.uniform1i(this.locations.fractalType!, typeInt);

    const jc = params.juliaConstant || { re: -0.7, im: 0.27015 };
    gl.uniform2f(this.locations.juliaC!, jc.re, jc.im);

    // Color palette & Phase 4 color adjustments
    const scheme: ColorSchemeConfig = COLOR_SCHEMES[params.colorScheme] || COLOR_SCHEMES.electric_blue;
    gl.uniform3f(this.locations.palA!, scheme.palette.a[0], scheme.palette.a[1], scheme.palette.a[2]);
    gl.uniform3f(this.locations.palB!, scheme.palette.b[0], scheme.palette.b[1], scheme.palette.b[2]);
    gl.uniform3f(this.locations.palC!, scheme.palette.c[0], scheme.palette.c[1], scheme.palette.c[2]);
    gl.uniform3f(this.locations.palD!, scheme.palette.d[0], scheme.palette.d[1], scheme.palette.d[2]);

    gl.uniform1f(this.locations.phaseShift!, params.phaseShift ?? 0.0);
    gl.uniform1i(this.locations.smoothColoring!, params.smoothColoring === false ? 0 : 1);
    gl.uniform1f(this.locations.brightness!, params.brightness ?? 0.0);
    gl.uniform1f(this.locations.contrast!, params.contrast ?? 1.0);

    const bg = hexToRgbTuple(params.backgroundColor || '#030408');
    gl.uniform3f(this.locations.bgColor!, bg[0] / 255, bg[1] / 255, bg[2] / 255);

    if (params.customGradient) {
      gl.uniform1i(this.locations.useCustomGrad!, 1);
      const g0 = hexToRgbTuple(params.customGradient.start);
      const g1 = hexToRgbTuple(params.customGradient.mid);
      const g2 = hexToRgbTuple(params.customGradient.end);
      gl.uniform3f(this.locations.grad0!, g0[0] / 255, g0[1] / 255, g0[2] / 255);
      gl.uniform3f(this.locations.grad1!, g1[0] / 255, g1[1] / 255, g1[2] / 255);
      gl.uniform3f(this.locations.grad2!, g2[0] / 255, g2[1] / 255, g2[2] / 255);
    } else {
      gl.uniform1i(this.locations.useCustomGrad!, 0);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const renderTime = performance.now() - startTime;
    return renderTime;
  }

  public destroy(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.positionBuffer) gl.deleteBuffer(this.positionBuffer);
    if (this.program) gl.deleteProgram(this.program);
    this.gl = null;
  }
}
