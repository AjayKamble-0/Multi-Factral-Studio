import { DIMENSIONS, type Dimension } from '../engines/dimensions';
import type { FractalParams } from '../engines/types';
import type { StudioConfigSnapshot } from './exportUtils';

const MAX_URL_PARAM_LENGTH = 4096;
const VALID_DIMENSIONS = new Set<Dimension>(DIMENSIONS.map((d) => d.id));

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeConfigToShareUrl(
  snapshot: StudioConfigSnapshot,
): { ok: true; url: string; length: number } | { ok: false; error: string } {
  try {
    // Compact payload omitting null/default fields
    const compact = {
      v: 1,
      d: snapshot.dimension,
      a: snapshot.algorithmId,
      f: snapshot.customFormula || undefined,
      p: {
        t: snapshot.params.type,
        m: snapshot.params.maxIterations,
        z: snapshot.params.zoom,
        x: snapshot.params.centerX,
        y: snapshot.params.centerY,
        jc: snapshot.params.juliaConstant,
        pw: snapshot.params.power,
        er: snapshot.params.escapeRadius,
        cs: snapshot.params.colorScheme,
        rm: snapshot.params.renderMode,
        ps: snapshot.params.phaseShift,
        sc: snapshot.params.smoothColoring,
        br: snapshot.params.brightness,
        ct: snapshot.params.contrast,
        bg: snapshot.params.backgroundColor,
        cg: snapshot.params.customGradient,
      },
    };

    const encoded = toBase64Url(JSON.stringify(compact));
    if (encoded.length > MAX_URL_PARAM_LENGTH) {
      return {
        ok: false,
        error: `Configuration exceeds ${MAX_URL_PARAM_LENGTH}-character URL limit (${encoded.length} chars). Export as JSON instead.`,
      };
    }

    const url = new URL(window.location.href);
    url.searchParams.set('s', encoded);
    return { ok: true, url: url.toString(), length: encoded.length };
  } catch {
    return { ok: false, error: 'Failed to encode configuration into URL.' };
  }
}

export function decodeConfigFromUrl(): {
  dimension: Dimension;
  algorithmId: string;
  params: Partial<FractalParams>;
  customFormula?: string | null;
} | null {
  try {
    const search = new URLSearchParams(window.location.search);
    const raw = search.get('s');
    if (!raw || raw.length > MAX_URL_PARAM_LENGTH) return null;

    const parsed = JSON.parse(fromBase64Url(raw));
    if (!parsed || typeof parsed !== 'object') return null;

    const dim = parsed.d as Dimension;
    if (!VALID_DIMENSIONS.has(dim)) return null;
    if (typeof parsed.a !== 'string') return null;

    const p = (parsed.p && typeof parsed.p === 'object' ? parsed.p : {}) as Record<string, unknown>;
    const params: Partial<FractalParams> = {};

    if (typeof p.t === 'string') params.type = p.t as FractalParams['type'];
    if (typeof p.m === 'number' && Number.isFinite(p.m)) {
      params.maxIterations = Math.max(10, Math.min(10000, Math.round(p.m)));
    }
    if (typeof p.z === 'number' && Number.isFinite(p.z) && p.z > 0) params.zoom = p.z;
    if (typeof p.x === 'number' && Number.isFinite(p.x)) params.centerX = p.x;
    if (typeof p.y === 'number' && Number.isFinite(p.y)) params.centerY = p.y;
    if (p.jc && typeof p.jc === 'object') {
      const jc = p.jc as Record<string, unknown>;
      if (typeof jc.re === 'number' && typeof jc.im === 'number') {
        params.juliaConstant = { re: jc.re, im: jc.im };
      }
    }
    if (typeof p.pw === 'number' && Number.isFinite(p.pw)) params.power = p.pw;
    if (typeof p.er === 'number' && Number.isFinite(p.er)) params.escapeRadius = p.er;
    if (typeof p.cs === 'string') params.colorScheme = p.cs as FractalParams['colorScheme'];
    if (p.rm === 'webgl' || p.rm === 'canvas2d') params.renderMode = p.rm;
    if (typeof p.ps === 'number' && Number.isFinite(p.ps)) params.phaseShift = p.ps;
    if (typeof p.sc === 'boolean') params.smoothColoring = p.sc;
    if (typeof p.br === 'number' && Number.isFinite(p.br)) params.brightness = p.br;
    if (typeof p.ct === 'number' && Number.isFinite(p.ct)) params.contrast = p.ct;
    if (typeof p.bg === 'string') params.backgroundColor = p.bg;
    if (p.cg && typeof p.cg === 'object') {
      params.customGradient = p.cg as FractalParams['customGradient'];
    }

    return {
      dimension: dim,
      algorithmId: parsed.a,
      params,
      customFormula: typeof parsed.f === 'string' ? parsed.f : null,
    };
  } catch {
    return null;
  }
}
