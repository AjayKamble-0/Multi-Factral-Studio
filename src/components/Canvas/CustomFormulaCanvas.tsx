import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateFormulaAST,
  type ComplexValue,
  type ParsedFormula,
} from '../../command/FormulaInterpreter';
import { getColorRgb } from '../../engines/colorSchemes';
import type { ColorSchemeId } from '../../engines/types';

export interface SimulationProgressInfo {
  currentStep: number;
  totalSteps: number;
  intermediateText: string;
  finished: boolean;
}

export interface CustomFormulaCanvasProps {
  formula: ParsedFormula;
  maxIterations: number;
  escapeRadius: number;
  colorScheme: ColorSchemeId;
  centerX: number;
  centerY: number;
  zoom: number;
  simulationMode: 'animated' | 'instant';
  simulationSpeed: number;
  isPaused: boolean;
  runToken: number;
  onViewportChange: (next: { centerX?: number; centerY?: number; zoom?: number }) => void;
  onSimulationProgress?: (info: SimulationProgressInfo) => void;
}

export const CustomFormulaCanvas: React.FC<CustomFormulaCanvasProps> = ({
  formula,
  maxIterations,
  escapeRadius,
  colorScheme,
  centerX,
  centerY,
  zoom,
  simulationMode,
  simulationSpeed,
  isPaused,
  runToken,
  onViewportChange,
  onSimulationProgress,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [paramA, setParamA] = useState<ComplexValue>({ re: 0.1, im: -0.1 });
  const [renderTimeMs, setRenderTimeMs] = useState<number>(0);
  const [isInteracting, setIsInteracting] = useState<boolean>(false);
  const [currentPassIter, setCurrentPassIter] = useState<number>(
    simulationMode === 'animated' ? 1 : maxIterations,
  );
  const [hoverSample, setHoverSample] = useState<string>('');

  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ screenX: 0, screenY: 0, centerX: 0, centerY: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 0 && h > 0) setDimensions({ width: w, height: h });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Reset progressive iteration pass on new runToken, formula, or mode change
  useEffect(() => {
    if (simulationMode === 'instant') {
      setCurrentPassIter(maxIterations);
    } else {
      setCurrentPassIter(1);
    }
  }, [runToken, formula.normalized, simulationMode, maxIterations]);

  // Progressive animation loop
  useEffect(() => {
    if (simulationMode === 'instant' || isPaused || currentPassIter >= maxIterations) {
      return;
    }

    const stepSize = Math.max(1, Math.round((maxIterations / 40) * simulationSpeed));
    const timer = window.setTimeout(() => {
      setCurrentPassIter((prev) => Math.min(maxIterations, prev + stepSize));
    }, Math.max(25, Math.round(60 / simulationSpeed)));

    return () => window.clearTimeout(timer);
  }, [simulationMode, isPaused, currentPassIter, maxIterations, simulationSpeed]);

  const renderFormula = useCallback(
    (iterLimit: number, fastMode: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width, height } = dimensions;
      if (width <= 0 || height <= 0) return;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      const t0 = performance.now();
      // Downscale slightly for responsive CPU AST evaluation
      const scaleStep = fastMode ? 4 : 2;
      const rw = Math.max(1, Math.floor(width / scaleStep));
      const rh = Math.max(1, Math.floor(height / scaleStep));

      if (canvas.width !== rw || canvas.height !== rh) {
        canvas.width = rw;
        canvas.height = rh;
      }

      const imgData = ctx.createImageData(rw, rh);
      const data = imgData.data;

      const minDim = Math.min(rw, rh);
      const viewScale = 3.5 / zoom;
      const rSqLimit = escapeRadius * escapeRadius;

      let p = 0;
      for (let py = 0; py < rh; py++) {
        const cy = centerY + (rh * 0.5 - py) * (viewScale / minDim);
        for (let px = 0; px < rw; px++) {
          const cx = centerX + (px - rw * 0.5) * (viewScale / minDim);

          let z: ComplexValue = { re: 0, im: 0 };
          const c: ComplexValue = { re: cx, im: cy };

          let escaped = false;
          let iter = 0;
          let magSq = 0;

          for (iter = 0; iter < iterLimit; iter++) {
            z = evaluateFormulaAST(formula.ast, z, c, paramA);
            magSq = z.re * z.re + z.im * z.im;
            if (!Number.isFinite(magSq) || magSq > rSqLimit) {
              escaped = true;
              break;
            }
          }

          let smoothIter = -1;
          if (escaped) {
            const logZn = Math.log(Math.max(magSq, 1.0001)) * 0.5;
            const nu = Math.log(Math.max(logZn / Math.LN2, 1e-6)) / Math.LN2;
            smoothIter = Math.max(0, iter + 1 - nu);
          }

          const [r, g, b] = getColorRgb(colorScheme, smoothIter, iterLimit, !escaped);
          data[p] = r;
          data[p + 1] = g;
          data[p + 2] = b;
          data[p + 3] = 255;
          p += 4;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const dt = performance.now() - t0;
      setRenderTimeMs(Math.round(dt * 10) / 10);

      // Compute sample orbit at viewport center for intermediate mathematical readout
      let sampleZ: ComplexValue = { re: 0, im: 0 };
      const sampleC: ComplexValue = { re: centerX, im: centerY };
      const stepsToTrace = Math.min(iterLimit, 5);
      for (let k = 0; k < stepsToTrace; k++) {
        sampleZ = evaluateFormulaAST(formula.ast, sampleZ, sampleC, paramA);
        if (!Number.isFinite(sampleZ.re) || !Number.isFinite(sampleZ.im)) break;
      }

      onSimulationProgress?.({
        currentStep: iterLimit,
        totalSteps: maxIterations,
        intermediateText: `z_${stepsToTrace}(center) = ${
          Number.isFinite(sampleZ.re) ? sampleZ.re.toFixed(3) : '∞'
        } ${sampleZ.im >= 0 ? '+' : '−'} ${
          Number.isFinite(sampleZ.im) ? Math.abs(sampleZ.im).toFixed(3) : '∞'
        }i`,
        finished: iterLimit >= maxIterations,
      });
    },
    [
      dimensions,
      zoom,
      escapeRadius,
      centerY,
      centerX,
      formula.ast,
      paramA,
      colorScheme,
      maxIterations,
      onSimulationProgress,
    ],
  );

  useEffect(() => {
    renderFormula(currentPassIter, isInteracting);
  }, [renderFormula, currentPassIter, isInteracting]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width, height } = dimensions;
      const minDim = Math.min(width, height);
      const curScale = 3.5 / zoom;

      const targetX = centerX + (mx - width * 0.5) * (curScale / minDim);
      const targetY = centerY + (height * 0.5 - my) * (curScale / minDim);

      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      const newZoom = Math.max(0.1, Math.min(1e8, zoom * factor));
      const newScale = 3.5 / newZoom;

      onViewportChange({
        zoom: newZoom,
        centerX: targetX - (mx - width * 0.5) * (newScale / minDim),
        centerY: targetY - (height * 0.5 - my) * (newScale / minDim),
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [dimensions, zoom, centerX, centerY, onViewportChange]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragStartRef.current = { screenX: e.clientX, screenY: e.clientY, centerX, centerY };
    setIsInteracting(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const minDim = Math.min(dimensions.width, dimensions.height);
      const scale = 3.5 / zoom;
      const cx = centerX + (mx - dimensions.width * 0.5) * (scale / minDim);
      const cy = centerY + (dimensions.height * 0.5 - my) * (scale / minDim);
      setHoverSample(`c = ${cx.toFixed(4)} ${cy >= 0 ? '+' : '−'} ${Math.abs(cy).toFixed(4)}i`);
    }

    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.screenX;
    const dy = e.clientY - dragStartRef.current.screenY;
    const minDim = Math.min(dimensions.width, dimensions.height);
    const scale = 3.5 / zoom;
    onViewportChange({
      centerX: dragStartRef.current.centerX - dx * (scale / minDim),
      centerY: dragStartRef.current.centerY + dy * (scale / minDim),
    });
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    setIsInteracting(false);
  };

  const usesParamA = formula.usedVariables.includes('a');

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-zinc-950 select-none">
      <canvas
        ref={canvasRef}
        className={`w-full h-full block ${isInteracting ? 'cursor-grabbing' : 'cursor-grab'}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* Top Left Formula HUD */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 p-3 rounded-xl bg-zinc-900/85 backdrop-blur-xl border border-cyan-500/30 shadow-2xl max-w-xs text-xs">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold text-[10px] uppercase">
            Custom Formula
          </span>
          <span className="font-mono text-zinc-100 font-semibold truncate">{formula.normalized}</span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span>
            Pass: <span className="font-mono text-cyan-300">{currentPassIter}</span> / {maxIterations}
          </span>
          <span className="font-mono text-emerald-400">{renderTimeMs.toFixed(1)} ms</span>
        </div>

        {usesParamA && (
          <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
            <span className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
              Parameter a = {paramA.re.toFixed(2)} {paramA.im >= 0 ? '+' : '−'}{' '}
              {Math.abs(paramA.im).toFixed(2)}i
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-400 w-6">Re</span>
              <input
                type="range"
                min={-1.5}
                max={1.5}
                step={0.02}
                value={paramA.re}
                onChange={(e) => setParamA((p) => ({ ...p, re: Number(e.target.value) }))}
                className="w-full accent-amber-400 h-1 cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-400 w-6">Im</span>
              <input
                type="range"
                min={-1.5}
                max={1.5}
                step={0.02}
                value={paramA.im}
                onChange={(e) => setParamA((p) => ({ ...p, im: Number(e.target.value) }))}
                className="w-full accent-amber-400 h-1 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {hoverSample && (
        <div className="absolute bottom-4 left-4 px-2.5 py-1 rounded-md bg-zinc-950/75 border border-white/10 font-mono text-[11px] text-zinc-300 pointer-events-none">
          {hoverSample}
        </div>
      )}
    </div>
  );
};
