import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarnsleyFernEngine } from '../../engines/2d/BarnsleyFernEngine';
import { DragonCurveEngine } from '../../engines/2d/DragonCurveEngine';
import { FractalTreeEngine } from '../../engines/2d/FractalTreeEngine';
import { KochSnowflakeEngine } from '../../engines/2d/KochSnowflakeEngine';
import { LSystemEngine, type LSystemPreset, type LSystemRule } from '../../engines/2d/LSystemEngine';
import { SierpinskiCarpetEngine } from '../../engines/2d/SierpinskiCarpetEngine';
import { SierpinskiTriangleEngine } from '../../engines/2d/SierpinskiTriangleEngine';

export type Geometric2DMode =
  | 'barnsley_fern'
  | 'sierpinski_triangle'
  | 'sierpinski_carpet'
  | 'koch_snowflake'
  | 'dragon_curve'
  | 'fractal_tree'
  | 'lsystem';

export interface Canvas2DGeometricProps {
  initialMode?: Geometric2DMode;
  mode?: Geometric2DMode;
  onModeChange?: (mode: Geometric2DMode) => void;
  className?: string;
}

interface Point2D {
  x: number;
  y: number;
}

interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth?: number;
}

interface Square2D {
  x: number;
  y: number;
  size: number;
}

interface Bounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface ViewTransform {
  centerX: number;
  centerY: number;
  pixelsPerUnit: number;
}

type GeometryData =
  | {
      kind: 'points';
      points: Point2D[];
      bounds: Bounds2D;
    }
  | {
      kind: 'segments';
      segments: Segment2D[];
      maxDepth: number;
      bounds: Bounds2D;
    }
  | {
      kind: 'squares';
      levels: Square2D[][];
      maxDepth: number;
      bounds: Bounds2D;
    };

const MODE_LIST: Array<{ id: Geometric2DMode; label: string }> = [
  { id: 'barnsley_fern', label: 'Barnsley Fern' },
  { id: 'sierpinski_triangle', label: 'Sierpinski Chaos' },
  { id: 'sierpinski_carpet', label: 'Sierpinski Carpet' },
  { id: 'koch_snowflake', label: 'Koch Snowflake' },
  { id: 'dragon_curve', label: 'Dragon Curve' },
  { id: 'fractal_tree', label: 'Fractal Tree' },
  { id: 'lsystem', label: 'L-System' },
];

const LSYSTEM_PRESET_DEFAULT_DEPTH: Record<string, number> = {
  'Koch Curve': 3,
  'Koch Snowflake': 3,
  'Dragon Curve': 10,
  'Sierpinski Triangle': 6,
  Plant: 5,
  Weed: 4,
  'Hilbert Curve': 5,
  'Gosper Curve': 3,
  'Penrose Tiling (Approx)': 3,
};

const MAX_LSYSTEM_SEGMENTS = 250_000;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Smooth cyan (#22d3ee) -> indigo (#818cf8) -> purple (#c084fc) color ramp.
 */
function cyanToPurpleRgb(t: number): [number, number, number] {
  const u = clamp(t, 0, 1);
  if (u < 0.5) {
    const k = u * 2;
    return [
      Math.round(34 + (129 - 34) * k),
      Math.round(211 + (140 - 211) * k),
      Math.round(238 + (248 - 238) * k),
    ];
  }
  const k = (u - 0.5) * 2;
  return [
    Math.round(129 + (192 - 129) * k),
    Math.round(140 + (132 - 140) * k),
    Math.round(248 + (252 - 248) * k),
  ];
}

function cyanToPurpleCss(t: number, alpha = 1): string {
  const [r, g, b] = cyanToPurpleRgb(t);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Botanical emerald -> cyan -> violet ramp for y-colored point clouds.
 */
function pointCloudYColorCss(t: number, mode: Geometric2DMode): string {
  const u = clamp(t, 0, 1);
  if (mode === 'barnsley_fern') {
    if (u < 0.5) {
      const k = u * 2;
      const r = Math.round(16 + (34 - 16) * k);
      const g = Math.round(185 + (211 - 185) * k);
      const b = Math.round(129 + (238 - 129) * k);
      return `rgba(${r}, ${g}, ${b}, 0.85)`;
    }
    const k = (u - 0.5) * 2;
    const r = Math.round(34 + (167 - 34) * k);
    const g = Math.round(211 + (243 - 211) * k);
    const b = Math.round(238 + (208 - 238) * k);
    return `rgba(${r}, ${g}, ${b}, 0.85)`;
  }
  return cyanToPurpleCss(u, 0.85);
}

function formatRulesString(rules: LSystemRule): string {
  return Object.entries(rules)
    .map(([lhs, rhs]) => `${lhs}=${rhs}`)
    .join('\n');
}

function parseRulesString(input: string): LSystemRule {
  const rules: LSystemRule = {};
  const parts = input.split(/[\n,;]+/);
  for (const raw of parts) {
    const line = raw.trim();
    if (!line) continue;
    const arrowIdx = line.indexOf('->');
    const eqIdx = line.indexOf('=');
    const colonIdx = line.indexOf(':');
    let key = '';
    let val = '';
    if (arrowIdx > 0) {
      key = line.slice(0, arrowIdx).trim();
      val = line.slice(arrowIdx + 2).trim();
    } else if (eqIdx > 0) {
      key = line.slice(0, eqIdx).trim();
      val = line.slice(eqIdx + 1).trim();
    } else if (colonIdx > 0) {
      key = line.slice(0, colonIdx).trim();
      val = line.slice(colonIdx + 1).trim();
    }
    if (key.length > 0) {
      rules[key[0]] = val;
    }
  }
  return rules;
}

function computePointsBounds(points: Point2D[]): Bounds2D {
  if (points.length === 0) {
    return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function computeSegmentsBounds(segments: Segment2D[]): Bounds2D {
  if (segments.length === 0) {
    return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.x1 < minX) minX = s.x1;
    if (s.x1 > maxX) maxX = s.x1;
    if (s.x2 < minX) minX = s.x2;
    if (s.x2 > maxX) maxX = s.x2;
    if (s.y1 < minY) minY = s.y1;
    if (s.y1 > maxY) maxY = s.y1;
    if (s.y2 < minY) minY = s.y2;
    if (s.y2 > maxY) maxY = s.y2;
  }
  if (maxX - minX < 1e-6) {
    minX -= 0.5;
    maxX += 0.5;
  }
  if (maxY - minY < 1e-6) {
    minY -= 0.5;
    maxY += 0.5;
  }
  return { minX, maxX, minY, maxY };
}

function computeFitTransform(bounds: Bounds2D, width: number, height: number): ViewTransform {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanY = Math.max(1e-6, bounds.maxY - bounds.minY);
  const paddingFactor = 0.84;
  const ppuX = (width * paddingFactor) / spanX;
  const ppuY = (height * paddingFactor) / spanY;
  return {
    centerX: (bounds.minX + bounds.maxX) * 0.5,
    centerY: (bounds.minY + bounds.maxY) * 0.5,
    pixelsPerUnit: Math.max(1e-3, Math.min(ppuX, ppuY)),
  };
}

/**
 * Determines the subdivision birth depth of segment index `idx` in a Koch snowflake
 * of recursion depth `totalDepth` using base-4 digit decomposition.
 */
function kochSegmentDepth(idx: number, totalDepth: number): number {
  if (totalDepth <= 0) return 0;
  let n = idx;
  for (let level = totalDepth; level >= 1; level--) {
    const digit = n % 4;
    if (digit === 1 || digit === 2) {
      return level;
    }
    n = Math.floor(n / 4);
  }
  return 0;
}

export const Canvas2DGeometric: React.FC<Canvas2DGeometricProps> = ({
  initialMode = 'barnsley_fern',
  mode: controlledMode,
  onModeChange,
  className = '',
}) => {
  const [internalMode, setInternalMode] = useState<Geometric2DMode>(initialMode);
  const mode = controlledMode ?? internalMode;

  // Engines
  const fernEngine = useMemo(() => new BarnsleyFernEngine(), []);
  const triangleEngine = useMemo(() => new SierpinskiTriangleEngine(), []);
  const carpetEngine = useMemo(() => new SierpinskiCarpetEngine(), []);
  const kochEngine = useMemo(() => new KochSnowflakeEngine(), []);
  const dragonEngine = useMemo(() => new DragonCurveEngine(), []);
  const treeEngine = useMemo(() => new FractalTreeEngine(), []);
  const lsystemEngine = useMemo(() => new LSystemEngine(), []);
  const lsystemPresets = useMemo<LSystemPreset[]>(() => lsystemEngine.getPresets(), [lsystemEngine]);

  // Mode parameters
  const [pointCount, setPointCount] = useState<number>(40_000);
  const [carpetDepth, setCarpetDepth] = useState<number>(4);
  const [kochDepth, setKochDepth] = useState<number>(4);
  const [dragonDepth, setDragonDepth] = useState<number>(12);

  // Tree parameters
  const [treeAngleDeg, setTreeAngleDeg] = useState<number>(28);
  const [treeLengthRatio, setTreeLengthRatio] = useState<number>(0.72);
  const [treeDepth, setTreeDepth] = useState<number>(10);

  // L-System parameters
  const defaultLSystem = lsystemPresets[4] ?? lsystemPresets[0]; // Plant preset default
  const [lsPresetName, setLsPresetName] = useState<string>(defaultLSystem.name);
  const [lsAxiom, setLsAxiom] = useState<string>(defaultLSystem.axiom);
  const [lsRulesText, setLsRulesText] = useState<string>(formatRulesString(defaultLSystem.rules));
  const [lsAngle, setLsAngle] = useState<number>(defaultLSystem.angle);
  const [lsDepth, setLsDepth] = useState<number>(
    LSYSTEM_PRESET_DEFAULT_DEPTH[defaultLSystem.name] ?? 4,
  );

  // Animation controls
  const [isAnimating, setIsAnimating] = useState<boolean>(true);
  const [animSpeed, setAnimSpeed] = useState<number>(1.0);
  const [animProgress, setAnimProgress] = useState<number>(1.0); // 0..1

  // Viewport & Pan/Zoom state
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  const [view, setView] = useState<ViewTransform>({
    centerX: 0,
    centerY: 0,
    pixelsPerUnit: 80,
  });
  const baseFitScaleRef = useRef<number>(80);
  const userManipulatedViewRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; centerX: number; centerY: number }>({
    x: 0,
    y: 0,
    centerX: 0,
    centerY: 0,
  });
  const touchStateRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startDist: number;
    startCenterX: number;
    startCenterY: number;
    startScale: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startDist: 0,
    startCenterX: 0,
    startCenterY: 0,
    startScale: 80,
  });

  const [renderTimeMs, setRenderTimeMs] = useState<number>(0);

  const setMode = useCallback(
    (nextMode: Geometric2DMode) => {
      userManipulatedViewRef.current = false;
      if (controlledMode === undefined) {
        setInternalMode(nextMode);
      }
      onModeChange?.(nextMode);
    },
    [controlledMode, onModeChange],
  );

  const handleSelectLSystemPreset = useCallback(
    (name: string) => {
      const preset = lsystemPresets.find((p) => p.name === name);
      if (!preset) return;
      userManipulatedViewRef.current = false;
      setLsPresetName(preset.name);
      setLsAxiom(preset.axiom);
      setLsRulesText(formatRulesString(preset.rules));
      setLsAngle(preset.angle);
      setLsDepth(LSYSTEM_PRESET_DEFAULT_DEPTH[preset.name] ?? 4);
    },
    [lsystemPresets],
  );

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

  // Compute fractal geometry via src/engines/2d/*
  const { geometry, lsTruncated } = useMemo<{ geometry: GeometryData; lsTruncated: boolean }>(() => {
    switch (mode) {
      case 'barnsley_fern': {
        const points = fernEngine.generatePoints(pointCount);
        return {
          geometry: { kind: 'points', points, bounds: computePointsBounds(points) },
          lsTruncated: false,
        };
      }
      case 'sierpinski_triangle': {
        const points = triangleEngine.generatePoints(pointCount);
        return {
          geometry: { kind: 'points', points, bounds: computePointsBounds(points) },
          lsTruncated: false,
        };
      }
      case 'sierpinski_carpet': {
        const levels: Square2D[][] = [];
        for (let d = 0; d <= carpetDepth; d++) {
          levels.push(carpetEngine.generateSquares(d));
        }
        return {
          geometry: {
            kind: 'squares',
            levels,
            maxDepth: carpetDepth,
            bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
          },
          lsTruncated: false,
        };
      }
      case 'koch_snowflake': {
        const raw = kochEngine.generateSegments(kochDepth);
        const segments: Segment2D[] = raw.map((seg, i) => ({
          ...seg,
          depth: kochSegmentDepth(i, kochDepth),
        }));
        return {
          geometry: {
            kind: 'segments',
            segments,
            maxDepth: Math.max(1, kochDepth),
            bounds: computeSegmentsBounds(segments),
          },
          lsTruncated: false,
        };
      }
      case 'dragon_curve': {
        const raw = dragonEngine.generateSegments(dragonDepth);
        const maxD = Math.max(1, dragonDepth);
        // Assign hierarchical folding depth based on dyadic valuation of segment index
        const segments: Segment2D[] = raw.map((seg, i) => {
          let level = 0;
          if (dragonDepth > 0) {
            const bit = (i + 1) & -(i + 1);
            const tz = Math.round(Math.log2(bit));
            level = clamp(dragonDepth - tz, 0, dragonDepth);
          }
          return { ...seg, depth: level };
        });
        return {
          geometry: {
            kind: 'segments',
            segments,
            maxDepth: maxD,
            bounds: computeSegmentsBounds(segments),
          },
          lsTruncated: false,
        };
      }
      case 'fractal_tree': {
        const angleRad = (treeAngleDeg * Math.PI) / 180;
        const branches = treeEngine.generateBranches({
          branchAngle: angleRad,
          lengthRatio: treeLengthRatio,
          maxDepth: treeDepth,
        });
        // Sort by depth ascending so animation grows trunk -> twigs organically
        const sorted = [...branches].sort((a, b) => a.depth - b.depth);
        return {
          geometry: {
            kind: 'segments',
            segments: sorted,
            maxDepth: Math.max(1, treeDepth),
            bounds: computeSegmentsBounds(sorted),
          },
          lsTruncated: false,
        };
      }
      case 'lsystem': {
        const rules = parseRulesString(lsRulesText);
        const expanded = lsystemEngine.expand(lsAxiom || 'F', rules, lsDepth);
        const rawSegments = lsystemEngine.interpret(expanded, lsAngle, 1);
        const truncated = rawSegments.length > MAX_LSYSTEM_SEGMENTS;
        const clipped = truncated ? rawSegments.slice(0, MAX_LSYSTEM_SEGMENTS) : rawSegments;
        const total = Math.max(1, clipped.length - 1);
        const segments: Segment2D[] = clipped.map((seg, idx) => ({
          ...seg,
          depth: Math.round((idx / total) * Math.max(1, lsDepth)),
        }));
        return {
          geometry: {
            kind: 'segments',
            segments,
            maxDepth: Math.max(1, lsDepth),
            bounds: computeSegmentsBounds(segments),
          },
          lsTruncated: truncated,
        };
      }
    }
  }, [
    carpetDepth,
    carpetEngine,
    dragonDepth,
    dragonEngine,
    fernEngine,
    kochDepth,
    kochEngine,
    lsAngle,
    lsAxiom,
    lsDepth,
    lsRulesText,
    lsystemEngine,
    mode,
    pointCount,
    treeAngleDeg,
    treeDepth,
    treeEngine,
    treeLengthRatio,
    triangleEngine,
  ]);

  // Auto-fit helper
  const handleAutoFit = useCallback(() => {
    userManipulatedViewRef.current = false;
    const fitted = computeFitTransform(geometry.bounds, dimensions.width, dimensions.height);
    baseFitScaleRef.current = fitted.pixelsPerUnit;
    setView(fitted);
  }, [dimensions.height, dimensions.width, geometry.bounds]);

  // Auto-fit when geometry bounds or container size change (if user hasn't manually panned/zoomed)
  useEffect(() => {
    if (!userManipulatedViewRef.current) {
      const fitted = computeFitTransform(geometry.bounds, dimensions.width, dimensions.height);
      baseFitScaleRef.current = fitted.pixelsPerUnit;
      setView(fitted);
    }
  }, [dimensions.height, dimensions.width, geometry.bounds]);

  // Restart progressive animation when mode or primary geometry changes while animation is enabled
  useEffect(() => {
    if (isAnimating) {
      setAnimProgress(0);
    } else {
      setAnimProgress(1);
    }
  }, [
    isAnimating,
    mode,
    pointCount,
    carpetDepth,
    kochDepth,
    dragonDepth,
    treeDepth,
    lsDepth,
    lsPresetName,
  ]);

  // Animation RAF loop
  useEffect(() => {
    if (!isAnimating || animProgress >= 1) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      // Base duration ~3.2 seconds at speed = 1.0
      const step = (dt * animSpeed) / 3.2;
      setAnimProgress((prev) => {
        const next = Math.min(1, prev + step);
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animProgress, animSpeed, isAnimating]);

  // Render active fractal to Canvas 2D
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = dimensions;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.floor(width * dpr));
    const targetH = Math.max(1, Math.floor(height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const startTime = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Dark bg-zinc-950 backdrop
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const scale = view.pixelsPerUnit;
    const cx = view.centerX;
    const cy = view.centerY;

    const toScreenX = (wx: number) => halfW + (wx - cx) * scale;
    const toScreenY = (wy: number) => halfH - (wy - cy) * scale;

    if (geometry.kind === 'points') {
      const { points, bounds } = geometry;
      const visibleCount = isAnimating
        ? Math.max(1, Math.floor(points.length * animProgress))
        : points.length;

      const ySpan = Math.max(1e-6, bounds.maxY - bounds.minY);
      const bucketsCount = 32;
      const buckets: Path2D[] = Array.from({ length: bucketsCount }, () => new Path2D());
      const ptSize = points.length > 50_000 ? 1.2 : 1.6;
      const halfPt = ptSize * 0.5;

      for (let i = 0; i < visibleCount; i++) {
        const p = points[i];
        const sx = toScreenX(p.x);
        const sy = toScreenY(p.y);
        if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;

        const yNorm = (p.y - bounds.minY) / ySpan;
        const bIdx = Math.min(bucketsCount - 1, Math.max(0, Math.floor(yNorm * bucketsCount)));
        buckets[bIdx].rect(sx - halfPt, sy - halfPt, ptSize, ptSize);
      }

      for (let b = 0; b < bucketsCount; b++) {
        ctx.fillStyle = pointCloudYColorCss((b + 0.5) / bucketsCount, mode);
        ctx.fill(buckets[b]);
      }
    } else if (geometry.kind === 'squares') {
      const { levels, maxDepth } = geometry;
      const activeDepth = isAnimating
        ? Math.min(maxDepth, Math.floor(animProgress * (maxDepth + 0.999)))
        : maxDepth;

      const squares = levels[activeDepth] ?? [];
      const depthT = maxDepth > 0 ? activeDepth / maxDepth : 0;
      ctx.fillStyle = cyanToPurpleCss(depthT, 0.95);

      const path = new Path2D();
      for (let i = 0; i < squares.length; i++) {
        const sq = squares[i];
        const sx = toScreenX(sq.x);
        const sy = toScreenY(sq.y + sq.size);
        const sw = sq.size * scale;
        if (sx + sw < -2 || sx > width + 2 || sy + sw < -2 || sy > height + 2) continue;
        const drawSize = Math.max(0.8, sw);
        path.rect(sx, sy, drawSize, drawSize);
      }
      ctx.fill(path);

      // Subtle outline for low depths so grid subdivisions read sharply
      if (activeDepth <= 3 && scale > 30) {
        ctx.strokeStyle = 'rgba(9, 9, 11, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke(path);
      }
    } else if (geometry.kind === 'segments') {
      const { segments, maxDepth } = geometry;
      const visibleCount = isAnimating
        ? Math.max(0, Math.floor(segments.length * animProgress))
        : segments.length;

      const numLevels = Math.max(1, maxDepth);
      const levelPaths: Path2D[] = Array.from({ length: numLevels + 1 }, () => new Path2D());
      const hasSegmentDepth = visibleCount > 0 && segments[0].depth !== undefined;

      for (let i = 0; i < visibleCount; i++) {
        const seg = segments[i];
        const x1 = toScreenX(seg.x1);
        const y1 = toScreenY(seg.y1);
        const x2 = toScreenX(seg.x2);
        const y2 = toScreenY(seg.y2);

        if (
          Math.max(x1, x2) < -4 ||
          Math.min(x1, x2) > width + 4 ||
          Math.max(y1, y2) < -4 ||
          Math.min(y1, y2) > height + 4
        ) {
          continue;
        }

        const d = hasSegmentDepth ? clamp(seg.depth ?? 0, 0, numLevels) : numLevels;
        levelPaths[d].moveTo(x1, y1);
        levelPaths[d].lineTo(x2, y2);
      }

      const activeBaseDepth =
        mode === 'koch_snowflake'
          ? kochDepth
          : mode === 'dragon_curve'
            ? dragonDepth
            : mode === 'lsystem'
              ? lsDepth
              : treeDepth;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let d = 0; d <= numLevels; d++) {
        const t = numLevels > 0 ? d / numLevels : 0;
        // Decreasing line width with depth; also scales down gently when curve depth increases
        const widthFactor =
          mode === 'fractal_tree'
            ? Math.max(0.55, 4.2 * Math.pow(0.74, d))
            : Math.max(0.5, 3.2 * Math.pow(0.84, activeBaseDepth) * (1.2 - 0.35 * t));

        ctx.strokeStyle = cyanToPurpleCss(t, 0.95);
        ctx.lineWidth = widthFactor;
        ctx.stroke(levelPaths[d]);
      }

      // Glowing drawing head when animating line fractals
      if (isAnimating && animProgress < 1 && visibleCount > 0 && visibleCount <= segments.length) {
        const head = segments[visibleCount - 1];
        const hx = toScreenX(head.x2);
        const hy = toScreenY(head.y2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(hx, hy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    setRenderTimeMs(performance.now() - startTime);
  }, [
    animProgress,
    carpetDepth,
    dimensions,
    dragonDepth,
    geometry,
    isAnimating,
    kochDepth,
    lsDepth,
    mode,
    treeDepth,
    view,
  ]);

  // Native wheel handler for cursor-centered zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const halfW = dimensions.width * 0.5;
      const halfH = dimensions.height * 0.5;
      const zoomFactor = e.deltaY < 0 ? 1.18 : 1 / 1.18;

      userManipulatedViewRef.current = true;
      setView((prev) => {
        const worldX = prev.centerX + (mx - halfW) / prev.pixelsPerUnit;
        const worldY = prev.centerY - (my - halfH) / prev.pixelsPerUnit;
        const nextScale = clamp(prev.pixelsPerUnit * zoomFactor, 0.05, 5e6);
        return {
          centerX: worldX - (mx - halfW) / nextScale,
          centerY: worldY + (my - halfH) / nextScale,
          pixelsPerUnit: nextScale,
        };
      });
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [dimensions.height, dimensions.width]);

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      centerX: view.centerX,
      centerY: view.centerY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    userManipulatedViewRef.current = true;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setView((prev) => ({
      ...prev,
      centerX: dragStartRef.current.centerX - dx / prev.pixelsPerUnit,
      centerY: dragStartRef.current.centerY + dy / prev.pixelsPerUnit,
    }));
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  // Touch pan & pinch zoom
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStateRef.current = {
        mode: 'pan',
        startX: t.clientX,
        startY: t.clientY,
        startDist: 0,
        startCenterX: view.centerX,
        startCenterY: view.centerY,
        startScale: view.pixelsPerUnit,
      };
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      touchStateRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startDist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
        startCenterX: view.centerX,
        startCenterY: view.centerY,
        startScale: view.pixelsPerUnit,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const state = touchStateRef.current;
    if (state.mode === 'pan' && e.touches.length === 1) {
      userManipulatedViewRef.current = true;
      const t = e.touches[0];
      const dx = t.clientX - state.startX;
      const dy = t.clientY - state.startY;
      setView((prev) => ({
        ...prev,
        centerX: state.startCenterX - dx / prev.pixelsPerUnit,
        centerY: state.startCenterY + dy / prev.pixelsPerUnit,
      }));
    } else if (state.mode === 'pinch' && e.touches.length === 2 && state.startDist > 0) {
      userManipulatedViewRef.current = true;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const nextScale = clamp(state.startScale * (dist / state.startDist), 0.05, 5e6);
      setView((prev) => ({ ...prev, pixelsPerUnit: nextScale }));
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current.mode = 'none';
  };

  // Current depth and element count metrics for HUD
  const currentDepthDisplay = useMemo(() => {
    if (mode === 'barnsley_fern' || mode === 'sierpinski_triangle') {
      const drawn = isAnimating
        ? Math.max(1, Math.floor(pointCount * animProgress))
        : pointCount;
      return `Points: ${drawn.toLocaleString()} / ${pointCount.toLocaleString()}`;
    }
    if (mode === 'sierpinski_carpet') {
      const activeD = isAnimating
        ? Math.min(carpetDepth, Math.floor(animProgress * (carpetDepth + 0.999)))
        : carpetDepth;
      return `Depth: ${activeD} / ${carpetDepth}`;
    }
    const targetD =
      mode === 'koch_snowflake'
        ? kochDepth
        : mode === 'dragon_curve'
          ? dragonDepth
          : mode === 'fractal_tree'
            ? treeDepth
            : lsDepth;
    if (geometry.kind === 'segments') {
      const drawn = isAnimating
        ? Math.floor(geometry.segments.length * animProgress)
        : geometry.segments.length;
      return `Depth: ${targetD} • ${drawn.toLocaleString()} segs`;
    }
    return `Depth: ${targetD}`;
  }, [
    animProgress,
    carpetDepth,
    dragonDepth,
    geometry,
    isAnimating,
    kochDepth,
    lsDepth,
    mode,
    pointCount,
    treeDepth,
  ]);

  const relativeZoom = view.pixelsPerUnit / Math.max(1e-6, baseFitScaleRef.current);

  const handleReplay = () => {
    setAnimProgress(0);
    setIsAnimating(true);
  };

  return (
    <div className={`relative w-full h-full flex flex-col bg-zinc-950 text-zinc-100 select-none overflow-hidden ${className}`}>
      {/* Top Control Header */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 border-b border-white/10 bg-zinc-900/75 backdrop-blur-md flex flex-col gap-2.5 z-10">
        {/* Row 1: Mode Selector + Global Animation & View Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-950/80 border border-white/10">
            {MODE_LIST.map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/25 to-purple-500/25 text-cyan-200 border border-cyan-400/40 shadow-[0_0_12px_rgba(6,182,212,0.18)]'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isAnimating && animProgress >= 1) {
                  setAnimProgress(0);
                }
                setIsAnimating((prev) => !prev);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center gap-1.5 ${
                isAnimating
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                  : 'bg-zinc-800/90 border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <span>{isAnimating ? '⏸' : '▶'}</span>
              <span>{isAnimating ? 'Animating' : 'Animate'}</span>
            </button>

            <button
              type="button"
              onClick={handleReplay}
              title="Replay build animation"
              className="px-2.5 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700/80 border border-white/10 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
            >
              ↻ Replay
            </button>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/70 border border-white/10">
              <label htmlFor="geom-speed" className="text-[11px] text-zinc-400">
                Speed
              </label>
              <input
                id="geom-speed"
                type="range"
                min={0.25}
                max={4}
                step={0.25}
                value={animSpeed}
                onChange={(e) => setAnimSpeed(Number(e.target.value))}
                className="w-16 accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono text-[11px] text-purple-300 w-9 text-right">
                {animSpeed.toFixed(2)}×
              </span>
            </div>

            <button
              type="button"
              onClick={handleAutoFit}
              className="px-3 py-1.5 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
            >
              ⤢ Auto-Fit
            </button>
          </div>
        </div>

        {/* Row 2: Mode-Specific Parameter Controls */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          {(mode === 'barnsley_fern' || mode === 'sierpinski_triangle') && (
            <div className="flex items-center gap-2.5">
              <label htmlFor="cloud-count" className="text-zinc-400 font-medium">
                Point Count
              </label>
              <input
                id="cloud-count"
                type="range"
                min={2000}
                max={150000}
                step={2000}
                value={pointCount}
                onChange={(e) => setPointCount(Number(e.target.value))}
                className="w-40 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/20">
                {pointCount.toLocaleString()}
              </span>
            </div>
          )}

          {mode === 'sierpinski_carpet' && (
            <div className="flex items-center gap-2.5">
              <label htmlFor="carpet-depth" className="text-zinc-400 font-medium">
                Carpet Depth
              </label>
              <input
                id="carpet-depth"
                type="range"
                min={0}
                max={6}
                step={1}
                value={carpetDepth}
                onChange={(e) => setCarpetDepth(Number(e.target.value))}
                className="w-36 accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-purple-300 border border-purple-500/20">
                {carpetDepth} ({(8 ** carpetDepth).toLocaleString()} squares)
              </span>
            </div>
          )}

          {mode === 'koch_snowflake' && (
            <div className="flex items-center gap-2.5">
              <label htmlFor="koch-depth" className="text-zinc-400 font-medium">
                Snowflake Depth
              </label>
              <input
                id="koch-depth"
                type="range"
                min={0}
                max={7}
                step={1}
                value={kochDepth}
                onChange={(e) => setKochDepth(Number(e.target.value))}
                className="w-36 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/20">
                {kochDepth} ({(3 * 4 ** kochDepth).toLocaleString()} segs)
              </span>
            </div>
          )}

          {mode === 'dragon_curve' && (
            <div className="flex items-center gap-2.5">
              <label htmlFor="dragon-depth" className="text-zinc-400 font-medium">
                Fold Depth
              </label>
              <input
                id="dragon-depth"
                type="range"
                min={0}
                max={16}
                step={1}
                value={dragonDepth}
                onChange={(e) => setDragonDepth(Number(e.target.value))}
                className="w-40 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/20">
                {dragonDepth} ({(2 ** dragonDepth).toLocaleString()} segs)
              </span>
            </div>
          )}

          {mode === 'fractal_tree' && (
            <>
              <div className="flex items-center gap-2">
                <label htmlFor="tree-angle" className="text-zinc-400 font-medium">
                  Branch Angle
                </label>
                <input
                  id="tree-angle"
                  type="range"
                  min={5}
                  max={80}
                  step={1}
                  value={treeAngleDeg}
                  onChange={(e) => setTreeAngleDeg(Number(e.target.value))}
                  className="w-28 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
                />
                <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-cyan-300">
                  {treeAngleDeg}°
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="tree-ratio" className="text-zinc-400 font-medium">
                  Length Ratio
                </label>
                <input
                  id="tree-ratio"
                  type="range"
                  min={0.4}
                  max={0.9}
                  step={0.01}
                  value={treeLengthRatio}
                  onChange={(e) => setTreeLengthRatio(Number(e.target.value))}
                  className="w-28 accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
                />
                <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-purple-300">
                  {treeLengthRatio.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="tree-depth" className="text-zinc-400 font-medium">
                  Depth
                </label>
                <input
                  id="tree-depth"
                  type="range"
                  min={1}
                  max={15}
                  step={1}
                  value={treeDepth}
                  onChange={(e) => setTreeDepth(Number(e.target.value))}
                  className="w-28 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
                />
                <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-cyan-300">
                  {treeDepth}
                </span>
              </div>
            </>
          )}

          {mode === 'lsystem' && (
            <div className="flex flex-wrap items-center gap-3 w-full">
              <div className="flex items-center gap-1.5">
                <label htmlFor="ls-preset" className="text-zinc-400 font-medium">
                  Preset
                </label>
                <select
                  id="ls-preset"
                  value={lsPresetName}
                  onChange={(e) => handleSelectLSystemPreset(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100 cursor-pointer"
                >
                  {lsystemPresets.map((p) => (
                    <option key={p.name} value={p.name} className="bg-zinc-900">
                      {p.name}
                    </option>
                  ))}
                  {lsPresetName === 'Custom' && (
                    <option value="Custom" className="bg-zinc-900">
                      Custom
                    </option>
                  )}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="ls-axiom" className="text-zinc-400 font-medium">
                  Axiom
                </label>
                <input
                  id="ls-axiom"
                  type="text"
                  value={lsAxiom}
                  onChange={(e) => {
                    setLsPresetName('Custom');
                    setLsAxiom(e.target.value);
                  }}
                  className="w-28 px-2 py-1 rounded-lg bg-zinc-950 border border-white/15 font-mono text-xs text-cyan-200 focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="ls-rules" className="text-zinc-400 font-medium">
                  Rules
                </label>
                <input
                  id="ls-rules"
                  type="text"
                  value={lsRulesText.replace(/\n/g, '; ')}
                  onChange={(e) => {
                    setLsPresetName('Custom');
                    setLsRulesText(e.target.value.replace(/;\s*/g, '\n'));
                  }}
                  placeholder="F=F+F-F-F+F"
                  className="w-56 sm:w-64 px-2 py-1 rounded-lg bg-zinc-950 border border-white/15 font-mono text-xs text-purple-200 focus:border-purple-400 outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="ls-angle" className="text-zinc-400 font-medium">
                  Angle°
                </label>
                <input
                  id="ls-angle"
                  type="number"
                  min={0}
                  max={180}
                  step={0.5}
                  value={lsAngle}
                  onChange={(e) => {
                    setLsPresetName('Custom');
                    setLsAngle(Number(e.target.value) || 0);
                  }}
                  className="w-16 px-2 py-1 rounded-lg bg-zinc-950 border border-white/15 font-mono text-xs text-zinc-100 focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="ls-depth" className="text-zinc-400 font-medium">
                  Depth
                </label>
                <input
                  id="ls-depth"
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={lsDepth}
                  onChange={(e) => setLsDepth(Number(e.target.value))}
                  className="w-24 accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
                />
                <span className="font-mono px-2 py-0.5 rounded bg-zinc-800 text-purple-300">
                  {lsDepth}
                </span>
              </div>

              {lsTruncated && (
                <span className="text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                  Capped at {MAX_LSYSTEM_SEGMENTS.toLocaleString()} segments
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Viewport */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden bg-zinc-950">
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

        {/* Top-right Depth & Render Stats HUD */}
        <div className="absolute top-3 right-3 pointer-events-none flex flex-col items-end gap-1.5">
          <div className="px-3 py-1.5 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-200 shadow-lg flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <span className="text-cyan-300 font-semibold">{currentDepthDisplay}</span>
            <span className="text-zinc-600">|</span>
            <span>{relativeZoom >= 100 ? `${Math.round(relativeZoom)}×` : `${relativeZoom.toFixed(2)}×`}</span>
            <span className="text-zinc-600">|</span>
            <span className="text-purple-300">{renderTimeMs.toFixed(1)} ms</span>
          </div>
        </div>

        {/* Bottom-left Interaction Hint */}
        <div className="absolute bottom-3 left-3 pointer-events-none text-[11px] text-zinc-400 bg-zinc-950/75 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
          Drag to Pan • Scroll to Zoom • Auto-Fit resets framing
        </div>
      </div>
    </div>
  );
};
