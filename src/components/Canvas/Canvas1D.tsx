import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CantorSetEngine } from '../../engines/1d/CantorSetEngine';
import { LogisticMapEngine } from '../../engines/1d/LogisticMapEngine';
import { TentMapEngine } from '../../engines/1d/TentMapEngine';

export type Fractal1DMode = 'cantor' | 'bifurcation_logistic' | 'bifurcation_tent';

export interface Canvas1DProps {
  initialMode?: Fractal1DMode;
  mode?: Fractal1DMode;
  onModeChange?: (mode: Fractal1DMode) => void;
  className?: string;
}

interface Range2 {
  min: number;
  max: number;
}

interface DragSelection {
  active: boolean;
  startX: number;
  currentX: number;
}

interface HoverCoord {
  param: number;
  x: number;
  screenX: number;
  screenY: number;
}

const DEFAULT_LOGISTIC_RANGE: Range2 = { min: 2.5, max: 4.0 };
const DEFAULT_TENT_RANGE: Range2 = { min: 0.0, max: 2.0 };

const PADDING = {
  top: 28,
  right: 28,
  bottom: 44,
  left: 58,
};

const MODE_OPTIONS: Array<{ id: Fractal1DMode; label: string; badge: string }> = [
  { id: 'cantor', label: 'Cantor Set', badge: 'D ≈ 0.631' },
  { id: 'bifurcation_logistic', label: 'Logistic Map', badge: 'r·x(1−x)' },
  { id: 'bifurcation_tent', label: 'Tent Map', badge: 'μ·min(x,1−x)' },
];

function formatAxisTick(value: number, span: number): string {
  if (span < 1e-5) return value.toExponential(3);
  if (span < 0.005) return value.toFixed(5);
  if (span < 0.05) return value.toFixed(4);
  if (span < 0.5) return value.toFixed(3);
  return value.toFixed(2);
}

export const Canvas1D: React.FC<Canvas1DProps> = ({
  initialMode = 'cantor',
  mode: controlledMode,
  onModeChange,
  className = '',
}) => {
  const [internalMode, setInternalMode] = useState<Fractal1DMode>(initialMode);
  const mode = controlledMode ?? internalMode;

  const setMode = useCallback(
    (nextMode: Fractal1DMode) => {
      if (controlledMode === undefined) {
        setInternalMode(nextMode);
      }
      onModeChange?.(nextMode);
    },
    [controlledMode, onModeChange],
  );

  // Cantor controls
  const [cantorDepth, setCantorDepth] = useState<number>(7);

  // Bifurcation controls
  const [iterations, setIterations] = useState<number>(400);
  const [skip, setSkip] = useState<number>(150);
  const [logisticRange, setLogisticRange] = useState<Range2>(DEFAULT_LOGISTIC_RANGE);
  const [tentRange, setTentRange] = useState<Range2>(DEFAULT_TENT_RANGE);

  // Viewport & interactive overlay state
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cachedBitmapRef = useRef<HTMLCanvasElement | null>(null);
  const animTaskRef = useRef<number | null>(null);

  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 500,
  });
  const [renderTimeMs, setRenderTimeMs] = useState<number>(0);
  const [isComputing, setIsComputing] = useState<boolean>(false);
  const [dragSelection, setDragSelection] = useState<DragSelection>({
    active: false,
    startX: 0,
    currentX: 0,
  });
  const [hoverCoord, setHoverCoord] = useState<HoverCoord | null>(null);

  // Engines (stateless, memoized once)
  const cantorEngine = useMemo(() => new CantorSetEngine(), []);
  const logisticEngine = useMemo(() => new LogisticMapEngine(), []);
  const tentEngine = useMemo(() => new TentMapEngine(), []);

  const activeRange = mode === 'bifurcation_logistic' ? logisticRange : tentRange;
  const setActiveRange = useCallback(
    (next: Range2) => {
      if (mode === 'bifurcation_logistic') {
        setLogisticRange(next);
      } else if (mode === 'bifurcation_tent') {
        setTentRange(next);
      }
    },
    [mode],
  );

  const handleResetRange = useCallback(() => {
    if (mode === 'bifurcation_logistic') {
      setLogisticRange(DEFAULT_LOGISTIC_RANGE);
    } else if (mode === 'bifurcation_tent') {
      setTentRange(DEFAULT_TENT_RANGE);
    }
  }, [mode]);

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

  // Draw the lightweight UI overlay (axes/selection/crosshair) on top of the cached fractal bitmap
  const compositeDisplay = useCallback(
    (selection: DragSelection, hover: HoverCoord | null) => {
      const canvas = canvasRef.current;
      const bitmap = cachedBitmapRef.current;
      if (!canvas || !bitmap) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height } = dimensions;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(width * dpr));
      const targetH = Math.max(1, Math.floor(height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);

      if (mode === 'cantor') return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const plotLeft = PADDING.left;
      const plotTop = PADDING.top;
      const plotW = Math.max(1, width - PADDING.left - PADDING.right);
      const plotH = Math.max(1, height - PADDING.top - PADDING.bottom);

      // Hover crosshair
      if (hover && !selection.active) {
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(hover.screenX, plotTop);
        ctx.lineTo(hover.screenX, plotTop + plotH);
        ctx.moveTo(plotLeft, hover.screenY);
        ctx.lineTo(plotLeft + plotW, hover.screenY);
        ctx.stroke();
        ctx.restore();
      }

      // Click-drag r-range selection band
      if (selection.active) {
        const x1 = Math.max(plotLeft, Math.min(plotLeft + plotW, selection.startX));
        const x2 = Math.max(plotLeft, Math.min(plotLeft + plotW, selection.currentX));
        const left = Math.min(x1, x2);
        const selW = Math.abs(x2 - x1);

        ctx.save();
        ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
        ctx.fillRect(left, plotTop, selW, plotH);

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(left, plotTop);
        ctx.lineTo(left, plotTop + plotH);
        ctx.moveTo(left + selW, plotTop);
        ctx.lineTo(left + selW, plotTop + plotH);
        ctx.stroke();

        const r1 = activeRange.min + ((left - plotLeft) / plotW) * (activeRange.max - activeRange.min);
        const r2 = activeRange.min + ((left + selW - plotLeft) / plotW) * (activeRange.max - activeRange.min);
        const span = activeRange.max - activeRange.min;
        const label = `[${formatAxisTick(r1, span)}, ${formatAxisTick(r2, span)}]`;

        ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
        const textW = ctx.measureText(label).width;
        const pillX = Math.max(plotLeft, Math.min(plotLeft + plotW - textW - 14, left + selW / 2 - (textW + 14) / 2));
        const pillY = plotTop + 8;

        ctx.fillStyle = 'rgba(9, 9, 11, 0.9)';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, textW + 14, 22, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#67e8f9';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + 7, pillY + 11);
        ctx.restore();
      }
    },
    [activeRange, dimensions, mode],
  );

  // Render Cantor Set into cached offscreen bitmap
  const renderCantor = useCallback(() => {
    const { width, height } = dimensions;
    if (width <= 0 || height <= 0) return;

    const startTime = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.floor(width * dpr));
    const targetH = Math.max(1, Math.floor(height * dpr));

    if (!cachedBitmapRef.current) {
      cachedBitmapRef.current = document.createElement('canvas');
    }
    const bitmap = cachedBitmapRef.current;
    bitmap.width = targetW;
    bitmap.height = targetH;

    const ctx = bitmap.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Dark bg-zinc-950 background
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    const plotLeft = PADDING.left;
    const plotTop = PADDING.top;
    const plotW = Math.max(1, width - PADDING.left - PADDING.right);
    const plotH = Math.max(1, height - PADDING.top - PADDING.bottom);

    const levels = cantorDepth + 1; // Level 0 through cantorDepth
    const rowStep = plotH / levels;
    const barHeight = Math.max(2, Math.min(28, rowStep * 0.62));

    // Subtle vertical guides at 0, 1/3, 2/3, 1
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (const frac of [0, 1 / 3, 2 / 3, 1]) {
      const gx = plotLeft + frac * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, plotTop);
      ctx.lineTo(gx, plotTop + plotH);
      ctx.stroke();
    }
    ctx.restore();

    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';

    for (let level = 0; level <= cantorDepth; level++) {
      const intervals = cantorEngine.computeIntervals(level);
      const yCenter = plotTop + (level + 0.5) * rowStep;
      const barY = yCenter - barHeight * 0.5;

      // Subtle row track line
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(plotLeft, yCenter - 0.5, plotW, 1);

      // Left-side level label
      ctx.fillStyle = level === cantorDepth ? '#22d3ee' : '#71717a';
      ctx.textAlign = 'right';
      ctx.fillText(`n=${level}`, plotLeft - 10, yCenter);

      // Cyan color per depth level (bright aqua at top -> deep electric cyan at deeper dust)
      const t = cantorDepth > 0 ? level / cantorDepth : 0;
      const r = Math.round(103 - 97 * t);
      const g = Math.round(232 - 50 * t);
      const b = Math.round(249 - 37 * t);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

      // Coalesce overlapping sub-pixel bars at high depths to keep rendering crisp and fast
      let lastDrawnStart = -1;
      let lastDrawnEnd = -1;

      for (let i = 0; i < intervals.length; i++) {
        const [s, e] = intervals[i];
        const x1 = plotLeft + s * plotW;
        const x2 = plotLeft + e * plotW;
        const px1 = Math.floor(x1 * dpr) / dpr;
        const rawW = x2 - x1;
        const drawW = Math.max(1 / dpr, rawW);

        if (rawW < 1.0 && px1 <= lastDrawnEnd && px1 >= lastDrawnStart) {
          continue;
        }

        ctx.fillRect(x1, barY, drawW, barHeight);
        lastDrawnStart = px1;
        lastDrawnEnd = px1 + drawW;
      }
    }

    // Bottom axis [0, 1] ticks
    const axisY = plotTop + plotH + 6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, axisY);
    ctx.lineTo(plotLeft + plotW, axisY);
    ctx.stroke();

    const tickLabels: Array<[number, string]> = [
      [0, '0'],
      [1 / 3, '1/3'],
      [2 / 3, '2/3'],
      [1, '1'],
    ];

    ctx.fillStyle = '#a1a1aa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const [frac, text] of tickLabels) {
      const tx = plotLeft + frac * plotW;
      ctx.beginPath();
      ctx.moveTo(tx, axisY);
      ctx.lineTo(tx, axisY + 5);
      ctx.stroke();
      ctx.fillText(text, tx, axisY + 8);
    }

    setRenderTimeMs(performance.now() - startTime);
    setIsComputing(false);
    compositeDisplay(dragSelection, hoverCoord);
  }, [cantorDepth, cantorEngine, compositeDisplay, dimensions, dragSelection, hoverCoord]);

  // Render Bifurcation Diagram (Logistic or Tent) using progressive column density accumulation
  const renderBifurcation = useCallback(() => {
    if (animTaskRef.current !== null) {
      cancelAnimationFrame(animTaskRef.current);
      animTaskRef.current = null;
    }

    const { width, height } = dimensions;
    if (width <= 0 || height <= 0) return;

    const startTime = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.floor(width * dpr));
    const targetH = Math.max(1, Math.floor(height * dpr));

    if (!cachedBitmapRef.current) {
      cachedBitmapRef.current = document.createElement('canvas');
    }
    const bitmap = cachedBitmapRef.current;
    bitmap.width = targetW;
    bitmap.height = targetH;

    const ctx = bitmap.getContext('2d');
    if (!ctx) return;

    const plotLeft = PADDING.left;
    const plotTop = PADDING.top;
    const plotW = Math.max(1, width - PADDING.left - PADDING.right);
    const plotH = Math.max(1, height - PADDING.top - PADDING.bottom);

    const drawAxesAndBackground = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, width, height);

      // Subtle plot grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      const xTicks = 6;
      const yTicks = 5;

      for (let i = 0; i <= xTicks; i++) {
        const gx = plotLeft + (i / xTicks) * plotW;
        ctx.beginPath();
        ctx.moveTo(gx, plotTop);
        ctx.lineTo(gx, plotTop + plotH);
        ctx.stroke();
      }
      for (let i = 0; i <= yTicks; i++) {
        const gy = plotTop + (i / yTicks) * plotH;
        ctx.beginPath();
        ctx.moveTo(plotLeft, gy);
        ctx.lineTo(plotLeft + plotW, gy);
        ctx.stroke();
      }

      // Plot border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeRect(plotLeft, plotTop, plotW, plotH);

      // Axis ticks and labels
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const span = activeRange.max - activeRange.min;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let i = 0; i <= xTicks; i++) {
        const val = activeRange.min + (i / xTicks) * span;
        const tx = plotLeft + (i / xTicks) * plotW;
        ctx.fillText(formatAxisTick(val, span), tx, plotTop + plotH + 8);
      }

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= yTicks; i++) {
        const val = 1.0 - i / yTicks;
        const ty = plotTop + (i / yTicks) * plotH;
        ctx.fillText(val.toFixed(2), plotLeft - 8, ty);
      }

      // Axis titles
      ctx.fillStyle = '#71717a';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        mode === 'bifurcation_logistic' ? 'Growth parameter r' : 'Tent slope μ',
        plotLeft + plotW / 2,
        height - 6,
      );

      ctx.save();
      ctx.translate(16, plotTop + plotH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Steady-state x', 0, 0);
      ctx.restore();
    };

    drawAxesAndBackground();

    // Density buffer sized to device pixels of the plot region
    const devPlotLeft = Math.round(plotLeft * dpr);
    const devPlotTop = Math.round(plotTop * dpr);
    const devPlotW = Math.max(1, Math.round(plotW * dpr));
    const devPlotH = Math.max(1, Math.round(plotH * dpr));
    const density = new Uint16Array(devPlotW * devPlotH);

    const isLogistic = mode === 'bifurcation_logistic';
    const engine = isLogistic ? logisticEngine : tentEngine;
    const totalIter = iterations + skip;
    const x0 = 0.3712839; // Non-symmetric seed avoids trivial zero/center traps in tent map

    // Low per-hit opacity scaled smoothly with sample count for rich density contrast
    const baseOpacity = Math.max(0.035, Math.min(0.24, 38 / Math.max(100, iterations)));
    const imgData = ctx.getImageData(devPlotLeft, devPlotTop, devPlotW, devPlotH);
    const pixels = imgData.data;

    let col = 0;
    const colsPerSlice = iterations > 1500 ? 80 : 200;
    const totalOps = devPlotW * totalIter;
    const useChunked = totalOps > 500_000;

    if (useChunked) {
      setIsComputing(true);
    }

    const processColumns = (endCol: number) => {
      const span = activeRange.max - activeRange.min;
      for (; col < endCol; col++) {
        const param = devPlotW === 1 ? activeRange.min : activeRange.min + (span * col) / (devPlotW - 1);
        const orbit = engine.computeOrbit(param, x0, totalIter, skip);

        for (let j = 0; j < orbit.length; j++) {
          const xVal = orbit[j];
          if (xVal < 0 || xVal > 1 || Number.isNaN(xVal)) continue;

          const py = Math.min(devPlotH - 1, Math.max(0, Math.round((1 - xVal) * (devPlotH - 1))));
          const dIdx = py * devPlotW + col;
          const nextHit = density[dIdx] < 65535 ? density[dIdx] + 1 : 65535;
          density[dIdx] = nextHit;

          // Blend low-opacity cyan/white point over bg-zinc-950 (#09090b)
          const alpha = 1 - Math.pow(1 - baseOpacity, nextHit);
          // Shift hue subtly from electric cyan (#22d3ee) at low density toward pure white at high density
          const whiteMix = Math.min(1, alpha * alpha * 0.85);
          const pr = 34 + (255 - 34) * whiteMix;
          const pg = 211 + (255 - 211) * whiteMix;
          const pb = 238 + (255 - 238) * whiteMix;

          const pIdx = dIdx * 4;
          pixels[pIdx] = Math.round(9 * (1 - alpha) + pr * alpha);
          pixels[pIdx + 1] = Math.round(9 * (1 - alpha) + pg * alpha);
          pixels[pIdx + 2] = Math.round(11 * (1 - alpha) + pb * alpha);
          pixels[pIdx + 3] = 255;
        }
      }

      ctx.putImageData(imgData, devPlotLeft, devPlotTop);
      compositeDisplay(dragSelection, hoverCoord);
    };

    if (!useChunked) {
      processColumns(devPlotW);
      setRenderTimeMs(performance.now() - startTime);
      setIsComputing(false);
    } else {
      const step = () => {
        const nextEnd = Math.min(devPlotW, col + colsPerSlice);
        processColumns(nextEnd);
        if (col < devPlotW) {
          animTaskRef.current = requestAnimationFrame(step);
        } else {
          animTaskRef.current = null;
          setRenderTimeMs(performance.now() - startTime);
          setIsComputing(false);
        }
      };
      animTaskRef.current = requestAnimationFrame(step);
    }
  }, [
    activeRange,
    compositeDisplay,
    dimensions,
    dragSelection,
    hoverCoord,
    iterations,
    logisticEngine,
    mode,
    skip,
    tentEngine,
  ]);

  // Recompute fractal bitmap when primary parameters or dimensions change
  useEffect(() => {
    if (mode === 'cantor') {
      if (animTaskRef.current !== null) {
        cancelAnimationFrame(animTaskRef.current);
        animTaskRef.current = null;
      }
      renderCantor();
    } else {
      renderBifurcation();
    }

    return () => {
      if (animTaskRef.current !== null) {
        cancelAnimationFrame(animTaskRef.current);
        animTaskRef.current = null;
      }
    };
    // Intentionally exclude dragSelection & hoverCoord so dragging/hovering never recomputes orbits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cantorDepth, iterations, skip, activeRange, dimensions]);

  // Fast overlay redraw when dragging zoom box or moving hover crosshair
  useEffect(() => {
    compositeDisplay(dragSelection, hoverCoord);
  }, [compositeDisplay, dragSelection, hoverCoord]);

  // Mouse handlers for bifurcation click-drag zoom and hover coordinates
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode === 'cantor' || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const plotLeft = PADDING.left;
    const plotTop = PADDING.top;
    const plotW = dimensions.width - PADDING.left - PADDING.right;
    const plotH = dimensions.height - PADDING.top - PADDING.bottom;

    if (x < plotLeft || x > plotLeft + plotW || y < plotTop || y > plotTop + plotH) {
      return;
    }

    setDragSelection({ active: true, startX: x, currentX: x });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode === 'cantor') {
      if (hoverCoord !== null) setHoverCoord(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (dragSelection.active) {
      setDragSelection((prev) => ({ ...prev, currentX: x }));
      return;
    }

    const plotLeft = PADDING.left;
    const plotTop = PADDING.top;
    const plotW = Math.max(1, dimensions.width - PADDING.left - PADDING.right);
    const plotH = Math.max(1, dimensions.height - PADDING.top - PADDING.bottom);

    if (x >= plotLeft && x <= plotLeft + plotW && y >= plotTop && y <= plotTop + plotH) {
      const param = activeRange.min + ((x - plotLeft) / plotW) * (activeRange.max - activeRange.min);
      const xVal = 1.0 - (y - plotTop) / plotH;
      setHoverCoord({ param, x: xVal, screenX: x, screenY: y });
    } else if (hoverCoord !== null) {
      setHoverCoord(null);
    }
  };

  const handleMouseUp = () => {
    if (!dragSelection.active) return;

    const plotLeft = PADDING.left;
    const plotW = Math.max(1, dimensions.width - PADDING.left - PADDING.right);
    const clampedStart = Math.max(plotLeft, Math.min(plotLeft + plotW, dragSelection.startX));
    const clampedEnd = Math.max(plotLeft, Math.min(plotLeft + plotW, dragSelection.currentX));

    if (Math.abs(clampedEnd - clampedStart) >= 6) {
      const leftPx = Math.min(clampedStart, clampedEnd);
      const rightPx = Math.max(clampedStart, clampedEnd);
      const span = activeRange.max - activeRange.min;
      const newMin = activeRange.min + ((leftPx - plotLeft) / plotW) * span;
      const newMax = activeRange.min + ((rightPx - plotLeft) / plotW) * span;

      if (newMax - newMin > 1e-12) {
        setActiveRange({ min: newMin, max: newMax });
      }
    }

    setDragSelection({ active: false, startX: 0, currentX: 0 });
  };

  const handleMouseLeave = () => {
    if (dragSelection.active) {
      handleMouseUp();
    }
    setHoverCoord(null);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (mode !== 'cantor') {
      handleResetRange();
    }
  };

  const span = activeRange.max - activeRange.min;
  const isZoomed =
    mode === 'bifurcation_logistic'
      ? Math.abs(logisticRange.min - DEFAULT_LOGISTIC_RANGE.min) > 1e-9 ||
        Math.abs(logisticRange.max - DEFAULT_LOGISTIC_RANGE.max) > 1e-9
      : mode === 'bifurcation_tent'
        ? Math.abs(tentRange.min - DEFAULT_TENT_RANGE.min) > 1e-9 ||
          Math.abs(tentRange.max - DEFAULT_TENT_RANGE.max) > 1e-9
        : false;

  return (
    <div className={`relative w-full h-full flex flex-col bg-zinc-950 text-zinc-100 select-none overflow-hidden ${className}`}>
      {/* Top Control Bar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-white/10 bg-zinc-900/70 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 z-10">
        {/* Mode Selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-950/80 border border-white/10">
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 border border-transparent'
                }`}
              >
                <span>{opt.label}</span>
                <span className="hidden md:inline font-mono text-[10px] opacity-70">{opt.badge}</span>
              </button>
            );
          })}
        </div>

        {/* Mode-specific Controls */}
        {mode === 'cantor' ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <label htmlFor="cantor-depth" className="text-xs font-medium text-zinc-400">
                Depth
              </label>
              <input
                id="cantor-depth"
                type="range"
                min={1}
                max={15}
                step={1}
                value={cantorDepth}
                onChange={(e) => setCantorDepth(Number(e.target.value))}
                className="w-36 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/25 min-w-[2.5rem] text-center">
                {cantorDepth}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span>Intervals: {(2 ** cantorDepth).toLocaleString()}</span>
              <span className="text-zinc-700">•</span>
              <span>Length: (1/3)^{cantorDepth}</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="bif-iter" className="text-xs font-medium text-zinc-400">
                Iterations
              </label>
              <input
                id="bif-iter"
                type="range"
                min={100}
                max={5000}
                step={50}
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
                className="w-28 sm:w-32 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-cyan-500/25 min-w-[3.4rem] text-center">
                {iterations}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="bif-skip" className="text-xs font-medium text-zinc-400">
                Skip
              </label>
              <input
                id="bif-skip"
                type="range"
                min={50}
                max={500}
                step={10}
                value={skip}
                onChange={(e) => setSkip(Number(e.target.value))}
                className="w-24 sm:w-28 accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
              />
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 border border-white/10 min-w-[2.8rem] text-center">
                {skip}
              </span>
            </div>

            {isZoomed && (
              <button
                type="button"
                onClick={handleResetRange}
                className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-xs font-medium text-cyan-300 cursor-pointer"
              >
                ⟲ Reset Range
              </button>
            )}
          </div>
        )}
      </div>

      {/* Canvas Container */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden bg-zinc-950">
        <canvas
          ref={canvasRef}
          className={`w-full h-full block ${mode === 'cantor' ? 'cursor-default' : 'cursor-crosshair'}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onContextMenu={handleContextMenu}
        />

        {/* Top-right HUD */}
        <div className="absolute top-3 right-3 pointer-events-none flex flex-col items-end gap-1.5">
          <div className="px-2.5 py-1.5 rounded-lg bg-zinc-900/80 backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-300 flex items-center gap-2.5 shadow-lg">
            <span className={`w-2 h-2 rounded-full ${isComputing ? 'bg-amber-400 animate-pulse' : 'bg-cyan-400'}`} />
            <span>{dimensions.width}×{dimensions.height}</span>
            <span className="text-zinc-600">|</span>
            <span className="text-cyan-300">{renderTimeMs.toFixed(1)} ms</span>
          </div>

          {mode !== 'cantor' && (
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/80 backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-300 shadow-lg">
              {mode === 'bifurcation_logistic' ? 'r' : 'μ'} ∈ [{formatAxisTick(activeRange.min, span)},{' '}
              {formatAxisTick(activeRange.max, span)}]
            </div>
          )}

          {mode !== 'cantor' && hoverCoord && (
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/80 backdrop-blur-md border border-cyan-500/20 text-[11px] font-mono text-cyan-200 shadow-lg">
              {mode === 'bifurcation_logistic' ? 'r' : 'μ'} = {formatAxisTick(hoverCoord.param, span)}, x ={' '}
              {hoverCoord.x.toFixed(4)}
            </div>
          )}
        </div>

        {/* Bottom-left Interaction Hint */}
        {mode !== 'cantor' && (
          <div className="absolute bottom-3 left-3 pointer-events-none text-[11px] text-zinc-400 bg-zinc-950/75 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
            Click & Drag horizontally to zoom {mode === 'bifurcation_logistic' ? 'r' : 'μ'}-range • Right-click to reset
          </div>
        )}
      </div>
    </div>
  );
};
