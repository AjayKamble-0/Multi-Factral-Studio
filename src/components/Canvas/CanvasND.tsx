import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_SCHEMES, getColorRgb } from '../../engines/colorSchemes';
import { NDimensionalEngine } from '../../engines/nd/NDimensionalEngine';
import type { ColorSchemeId } from '../../engines/types';

export interface CanvasNDProps {
  initialColorScheme?: ColorSchemeId;
  className?: string;
}

const AXIS_NAMES = ['X₀', 'X₁', 'X₂', 'X₃', 'X₄', 'X₅', 'X₆', 'X₇', 'X₈', 'X₉', 'X₁₀', 'X₁₁'];

export const CanvasND: React.FC<CanvasNDProps> = ({
  initialColorScheme = 'electric_blue',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useMemo(() => new NDimensionalEngine(), []);

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [numDims, setNumDims] = useState<number>(4);
  const [power, setPower] = useState<number>(2);
  const [maxIterations, setMaxIterations] = useState<number>(80);
  const [axisX, setAxisX] = useState<number>(0);
  const [axisY, setAxisY] = useState<number>(1);
  const [sliceOffsets, setSliceOffsets] = useState<number[]>(() => Array.from({ length: 12 }, () => 0));
  const [juliaMode, setJuliaMode] = useState<boolean>(false);
  const [juliaSeed, setJuliaSeed] = useState<number[]>([-0.4, 0.6, 0.1, -0.1, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [colorScheme, setColorScheme] = useState<ColorSchemeId>(initialColorScheme);

  const [centerX, setCenterX] = useState<number>(-0.4);
  const [centerY, setCenterY] = useState<number>(0.0);
  const [zoom, setZoom] = useState<number>(1.0);
  const [isInteracting, setIsInteracting] = useState<boolean>(false);
  const [renderTimeMs, setRenderTimeMs] = useState<number>(0);

  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ screenX: 0, screenY: 0, centerX: 0, centerY: 0 });
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 0 && h > 0) {
          setDimensions({ width: w, height: h });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Ensure axisX and axisY stay within [0, numDims - 1] and distinct
  useEffect(() => {
    if (axisX >= numDims) setAxisX(0);
    if (axisY >= numDims || axisY === axisX) {
      setAxisY(axisX === 0 ? 1 : 0);
    }
  }, [numDims, axisX, axisY]);

  const renderSlice = useCallback(
    (fastMode: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width, height } = dimensions;
      if (width <= 0 || height <= 0) return;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      const t0 = performance.now();
      const scaleStep = fastMode ? 3 : 2; // 2x downscale for responsive CPU N-D hyperspherical math
      const rw = Math.max(1, Math.floor(width / scaleStep));
      const rh = Math.max(1, Math.floor(height / scaleStep));

      if (canvas.width !== rw || canvas.height !== rh) {
        canvas.width = rw;
        canvas.height = rh;
      }

      const aspect = rw / rh;
      const viewHeight = 3.0 / zoom;
      const viewWidth = viewHeight * aspect;

      const bounds = {
        xMin: centerX - viewWidth * 0.5,
        xMax: centerX + viewWidth * 0.5,
        yMin: centerY - viewHeight * 0.5,
        yMax: centerY + viewHeight * 0.5,
      };

      const result = engine.compute2DSlice(bounds, rw, rh, {
        dimensions: numDims,
        power,
        maxIterations,
        bailout: 4.0,
        sliceAxes: [axisX, axisY],
        sliceOffsets: sliceOffsets.slice(0, numDims),
        juliaC: juliaMode ? juliaSeed.slice(0, numDims) : undefined,
      });

      const imgData = ctx.createImageData(rw, rh);
      const pixels = imgData.data;
      const buf = result.data;

      let p = 0;
      for (let i = 0; i < buf.length; i++) {
        const val = buf[i];
        const inSet = val < 0;
        const [r, g, b] = getColorRgb(colorScheme, val, maxIterations, inSet);
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = 255;
        p += 4;
      }

      ctx.putImageData(imgData, 0, 0);
      setRenderTimeMs(Math.round((performance.now() - t0) * 10) / 10);
    },
    [
      dimensions,
      engine,
      numDims,
      power,
      maxIterations,
      axisX,
      axisY,
      sliceOffsets,
      juliaMode,
      juliaSeed,
      colorScheme,
      centerX,
      centerY,
      zoom,
    ],
  );

  useEffect(() => {
    renderSlice(isInteracting);
  }, [renderSlice, isInteracting]);

  useEffect(() => {
    if (isInteracting) {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => setIsInteracting(false), 90);
    }
  }, [centerX, centerY, zoom, isInteracting]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width, height } = dimensions;
      const aspect = width / height;
      const scaleY = 3.0 / zoom;
      const scaleX = scaleY * aspect;

      const wx = centerX + (mx / width - 0.5) * scaleX;
      const wy = centerY + (0.5 - my / height) * scaleY;

      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      const newZoom = Math.max(0.2, Math.min(1e6, zoom * factor));
      const newScaleY = 3.0 / newZoom;
      const newScaleX = newScaleY * aspect;

      setIsInteracting(true);
      setZoom(newZoom);
      setCenterX(wx - (mx / width - 0.5) * newScaleX);
      setCenterY(wy - (0.5 - my / height) * newScaleY);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [dimensions, centerX, centerY, zoom]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragStartRef.current = { screenX: e.clientX, screenY: e.clientY, centerX, centerY };
    setIsInteracting(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.screenX;
    const dy = e.clientY - dragStartRef.current.screenY;
    const { width, height } = dimensions;
    const scaleY = 3.0 / zoom;
    const scaleX = scaleY * (width / height);
    setCenterX(dragStartRef.current.centerX - (dx / width) * scaleX);
    setCenterY(dragStartRef.current.centerY + (dy / height) * scaleY);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    setIsInteracting(false);
  };

  const handleOffsetChange = (dimIdx: number, val: number) => {
    setSliceOffsets((prev) => {
      const next = [...prev];
      next[dimIdx] = val;
      return next;
    });
  };

  const handleReset = () => {
    setCenterX(juliaMode ? 0.0 : -0.4);
    setCenterY(0.0);
    setZoom(1.0);
    setSliceOffsets(Array.from({ length: 12 }, () => 0));
  };

  const nonSliceAxes = Array.from({ length: numDims }, (_, i) => i).filter(
    (i) => i !== axisX && i !== axisY,
  );

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden bg-zinc-950 select-none ${className}`}>
      <canvas
        ref={canvasRef}
        className={`w-full h-full block ${isInteracting ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ imageRendering: 'auto' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* Left Floating N-D Controls */}
      <div className="absolute top-4 left-4 w-72 max-h-[calc(100%-2rem)] overflow-y-auto p-3.5 rounded-xl bg-zinc-900/85 backdrop-blur-xl border border-white/10 shadow-2xl flex flex-col gap-3 text-xs text-zinc-200">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div>
            <div className="font-bold text-rose-300">ℝ^{numDims} Hyperspace Slice</div>
            <div className="text-[10px] text-zinc-400">
              Math Dim: {numDims}D • Visual: 2D ({AXIS_NAMES[axisX]} × {AXIS_NAMES[axisY]})
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 cursor-pointer"
          >
            ⟲ Reset
          </button>
        </div>

        {/* Dimension N */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-zinc-400">Dimensions (N)</span>
            <span className="font-mono text-rose-300 font-semibold">{numDims}D</span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            step={1}
            value={numDims}
            onChange={(e) => setNumDims(Number(e.target.value))}
            className="w-full accent-rose-500 cursor-pointer h-1.5"
          />
        </div>

        {/* Power p */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-zinc-400">Power (z^p + c)</span>
            <span className="font-mono text-cyan-300">p = {power}</span>
          </div>
          <input
            type="range"
            min={2}
            max={8}
            step={1}
            value={power}
            onChange={(e) => setPower(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer h-1.5"
          />
        </div>

        {/* Max Iterations */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-zinc-400">Iterations</span>
            <span className="font-mono text-purple-300">{maxIterations}</span>
          </div>
          <input
            type="range"
            min={20}
            max={300}
            step={10}
            value={maxIterations}
            onChange={(e) => setMaxIterations(Number(e.target.value))}
            className="w-full accent-purple-500 cursor-pointer h-1.5"
          />
        </div>

        {/* Slice Axes */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-zinc-400">Horizontal Axis</span>
            <select
              value={axisX}
              onChange={(e) => setAxisX(Number(e.target.value))}
              className="px-2 py-1 rounded bg-zinc-800 border border-white/10 text-zinc-100 cursor-pointer"
            >
              {Array.from({ length: numDims }, (_, i) => (
                <option key={i} value={i} disabled={i === axisY}>
                  {AXIS_NAMES[i]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-zinc-400">Vertical Axis</span>
            <select
              value={axisY}
              onChange={(e) => setAxisY(Number(e.target.value))}
              className="px-2 py-1 rounded bg-zinc-800 border border-white/10 text-zinc-100 cursor-pointer"
            >
              {Array.from({ length: numDims }, (_, i) => (
                <option key={i} value={i} disabled={i === axisX}>
                  {AXIS_NAMES[i]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Julia Mode Toggle */}
        <label className="flex items-center justify-between cursor-pointer py-1">
          <span className="text-zinc-300">N-D Julia Mode</span>
          <input
            type="checkbox"
            checked={juliaMode}
            onChange={(e) => {
              setJuliaMode(e.target.checked);
              setCenterX(e.target.checked ? 0.0 : -0.4);
              setCenterY(0.0);
              setZoom(1.0);
            }}
            className="accent-rose-500 cursor-pointer"
          />
        </label>

        {juliaMode && (
          <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-zinc-950/60 border border-white/5">
            <span className="text-[10px] text-zinc-400 uppercase tracking-wider">Julia Seed (c₀, c₁)</span>
            <div className="flex gap-2">
              <input
                type="range"
                min={-1.5}
                max={1.5}
                step={0.02}
                value={juliaSeed[0]}
                onChange={(e) =>
                  setJuliaSeed((prev) => {
                    const n = [...prev];
                    n[0] = Number(e.target.value);
                    return n;
                  })
                }
                className="w-full accent-amber-400"
              />
              <input
                type="range"
                min={-1.5}
                max={1.5}
                step={0.02}
                value={juliaSeed[1]}
                onChange={(e) =>
                  setJuliaSeed((prev) => {
                    const n = [...prev];
                    n[1] = Number(e.target.value);
                    return n;
                  })
                }
                className="w-full accent-amber-400"
              />
            </div>
          </div>
        )}

        {/* Hyperplane Slice Offsets */}
        {nonSliceAxes.length > 0 && (
          <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Fixed Coordinate Slices
            </span>
            {nonSliceAxes.map((dimIdx) => (
              <div key={dimIdx} className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">{AXIS_NAMES[dimIdx]}</span>
                  <span className="font-mono text-zinc-200">{sliceOffsets[dimIdx].toFixed(3)}</span>
                </div>
                <input
                  type="range"
                  min={-1.5}
                  max={1.5}
                  step={0.01}
                  value={sliceOffsets[dimIdx]}
                  onChange={(e) => handleOffsetChange(dimIdx, Number(e.target.value))}
                  className="w-full accent-rose-400 cursor-pointer h-1"
                />
              </div>
            ))}
          </div>
        )}

        {/* Color Palette */}
        <div className="flex flex-col gap-1 pt-1 border-t border-white/10">
          <span className="text-[10px] text-zinc-400 uppercase tracking-wider">Palette</span>
          <select
            value={colorScheme}
            onChange={(e) => setColorScheme(e.target.value as ColorSchemeId)}
            className="px-2 py-1.5 rounded bg-zinc-800 border border-white/10 text-zinc-100 cursor-pointer"
          >
            {Object.values(COLOR_SCHEMES).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top Right Render Stats */}
      <div className="absolute top-4 right-4 px-3 py-2 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-[11px] text-zinc-300 shadow-xl">
        <div className="font-semibold text-zinc-100 mb-1">N-D CPU Slice</div>
        <div className="flex justify-between gap-4">
          <span className="text-zinc-400">Render:</span>
          <span className="font-mono text-cyan-300">{renderTimeMs.toFixed(1)} ms</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-zinc-400">Zoom:</span>
          <span className="font-mono text-purple-300">{zoom.toFixed(2)}×</span>
        </div>
      </div>
    </div>
  );
};
