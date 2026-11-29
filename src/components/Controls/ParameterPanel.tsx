import React from 'react';
import { COLOR_SCHEMES } from '../../engines/colorSchemes';
import { getAllEngines } from '../../engines/EngineRegistry';
import type { ColorSchemeId, FractalParams, FractalType } from '../../engines/types';

interface ParameterPanelProps {
  params: FractalParams;
  onParamsChange: (newParams: Partial<FractalParams>) => void;
  onResetView: () => void;
}

const JULIA_PRESETS = [
  { name: 'Galaxy Spiral', re: -0.7, im: 0.27015 },
  { name: "Douady's Rabbit", re: -0.123, im: 0.745 },
  { name: 'San Marco', re: -0.75, im: 0.0 },
  { name: 'Siegel Disk', re: -0.391, im: -0.587 },
  { name: 'Dendrite', re: 0.0, im: 1.0 },
  { name: 'Dragon Tendrils', re: 0.36, im: 0.1 },
];

export const ParameterPanel: React.FC<ParameterPanelProps> = ({
  params,
  onParamsChange,
  onResetView,
}) => {
  const engines = getAllEngines();

  const handleTypeChange = (newType: FractalType) => {
    // When changing fractal type, set appropriate defaults if needed
    if (newType === 'burning_ship') {
      onParamsChange({
        type: newType,
        centerX: -0.45,
        centerY: -0.5,
        zoom: 1.0,
      });
    } else if (newType === 'julia') {
      onParamsChange({
        type: newType,
        centerX: 0.0,
        centerY: 0.0,
        zoom: 1.0,
        juliaConstant: params.juliaConstant || { re: -0.7, im: 0.27015 },
      });
    } else {
      onParamsChange({
        type: newType,
        centerX: newType === 'mandelbrot' ? -0.5 : 0.0,
        centerY: 0.0,
        zoom: 1.0,
      });
    }
  };

  const handleIterationsChange = (val: number) => {
    const clamped = Math.max(10, Math.min(10000, Math.round(val)));
    onParamsChange({ maxIterations: clamped });
  };

  const handleJuliaReChange = (val: number) => {
    onParamsChange({
      juliaConstant: {
        re: val,
        im: params.juliaConstant ? params.juliaConstant.im : 0.27015,
      },
    });
  };

  const handleJuliaImChange = (val: number) => {
    onParamsChange({
      juliaConstant: {
        re: params.juliaConstant ? params.juliaConstant.re : -0.7,
        im: val,
      },
    });
  };

  const handlePowerChange = (val: number) => {
    onParamsChange({ power: Math.max(2, Math.min(8, Math.round(val))) });
  };

  const formatCoordDisplay = (n: number) => {
    if (Math.abs(n) < 0.0001 && n !== 0) {
      return n.toExponential(4);
    }
    return n.toFixed(6);
  };

  const formatZoomDisplay = (z: number) => {
    if (z >= 1e6) {
      return z.toExponential(3) + '×';
    }
    if (z >= 100) {
      return Math.round(z).toLocaleString() + '×';
    }
    return z.toFixed(2) + '×';
  };

  return (
    <div className="flex flex-col gap-5 p-5 text-zinc-100 select-none pb-12">
      {/* 1. Fractal Type Selector */}
      <div className="flex flex-col gap-2">
        <label htmlFor="fractal-type" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Fractal Generator
        </label>
        <div className="relative">
          <select
            id="fractal-type"
            value={params.type}
            onChange={(e) => handleTypeChange(e.target.value as FractalType)}
            className="w-full appearance-none px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-white/10 hover:border-purple-500/50 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 text-sm font-medium text-white transition-all cursor-pointer shadow-inner"
          >
            {engines.map(({ type, engine }) => (
              <option key={type} value={type} className="bg-zinc-900 text-zinc-100 py-2">
                {engine.getName()}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 text-xs">
            ▼
          </div>
        </div>
      </div>

      {/* 2. Render Mode (Canvas2D vs WebGL) */}
      <div className="flex flex-col gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Compute Pipeline
        </label>
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-950/60 border border-white/10">
          <button
            type="button"
            onClick={() => onParamsChange({ renderMode: 'webgl' })}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              params.renderMode === 'webgl'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-900/30'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse" />
            WebGL GPU
          </button>
          <button
            type="button"
            onClick={() => onParamsChange({ renderMode: 'canvas2d' })}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              params.renderMode === 'canvas2d'
                ? 'bg-zinc-800 text-amber-300 border border-amber-500/30 shadow-md'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            Canvas 2D CPU
          </button>
        </div>
      </div>

      {/* 3. Max Iterations Slider */}
      <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-zinc-950/40 border border-white/5">
        <div className="flex items-center justify-between">
          <label htmlFor="max-iterations" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Detail Iterations
          </label>
          <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-zinc-800/80 text-purple-300 border border-purple-500/20">
            {params.maxIterations.toLocaleString()}
          </span>
        </div>
        <input
          id="max-iterations"
          type="range"
          min={10}
          max={5000}
          step={params.maxIterations > 1000 ? 50 : params.maxIterations > 200 ? 10 : 5}
          value={params.maxIterations}
          onChange={(e) => handleIterationsChange(Number(e.target.value))}
          className="w-full accent-purple-500 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
        />
        <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
          <span>10 (Fast)</span>
          <span>500</span>
          <span>1,500</span>
          <span>5,000 (Deep)</span>
        </div>
      </div>

      {/* 4. Julia Constant Controls (Only when Julia Set is selected) */}
      {params.type === 'julia' && (
        <div className="flex flex-col gap-3 p-3.5 rounded-xl bg-purple-950/20 border border-purple-500/20 shadow-inner">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-300">
              Julia Seed Constant (c)
            </span>
          </div>

          {/* Real component */}
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Re(c)</span>
              <span className="font-mono text-zinc-200">
                {(params.juliaConstant?.re ?? -0.7).toFixed(4)}
              </span>
            </div>
            <input
              type="range"
              min={-2.0}
              max={2.0}
              step={0.002}
              value={params.juliaConstant?.re ?? -0.7}
              onChange={(e) => handleJuliaReChange(parseFloat(e.target.value))}
              className="w-full accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
            />
          </div>

          {/* Imaginary component */}
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Im(c)</span>
              <span className="font-mono text-zinc-200">
                {(params.juliaConstant?.im ?? 0.27015).toFixed(4)}
              </span>
            </div>
            <input
              type="range"
              min={-2.0}
              max={2.0}
              step={0.002}
              value={params.juliaConstant?.im ?? 0.27015}
              onChange={(e) => handleJuliaImChange(parseFloat(e.target.value))}
              className="w-full accent-purple-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
            />
          </div>

          {/* Julia Presets */}
          <div className="flex flex-col gap-1.5 pt-1">
            <span className="text-[11px] font-medium text-purple-300/80">Curated Seeds:</span>
            <div className="grid grid-cols-2 gap-1.5">
              {JULIA_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    onParamsChange({
                      juliaConstant: { re: preset.re, im: preset.im },
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-zinc-900/80 hover:bg-purple-900/30 border border-white/5 hover:border-purple-500/40 text-[11px] text-zinc-300 hover:text-white transition-all text-left truncate cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Custom Power (z^n + c) for Multibrot and Julia */}
      {(params.type === 'mandelbrot' || params.type === 'julia') && (
        <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-zinc-950/40 border border-white/5">
          <div className="flex items-center justify-between">
            <label htmlFor="fractal-power" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Exponent Power (zⁿ + c)
            </label>
            <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-zinc-800/80 text-cyan-300">
              n = {params.power || 2}
            </span>
          </div>
          <input
            id="fractal-power"
            type="range"
            min={2}
            max={8}
            step={1}
            value={params.power || 2}
            onChange={(e) => handlePowerChange(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer h-1.5 rounded-lg bg-zinc-800"
          />
          <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
            <span>2 (Classic)</span>
            <span>3</span>
            <span>4</span>
            <span>5</span>
            <span>6</span>
            <span>7</span>
            <span>8</span>
          </div>
        </div>
      )}

      {/* 6. Color Scheme Palette Selector */}
      <div className="flex flex-col gap-2.5">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Color Palette
        </label>
        <div className="grid grid-cols-1 gap-2">
          {(Object.keys(COLOR_SCHEMES) as ColorSchemeId[]).map((schemeId) => {
            const scheme = COLOR_SCHEMES[schemeId];
            const isSelected = params.colorScheme === schemeId;
            return (
              <button
                key={schemeId}
                type="button"
                onClick={() => onParamsChange({ colorScheme: schemeId })}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'border-purple-500 bg-purple-950/30 ring-1 ring-purple-500/50 shadow-md'
                    : 'border-white/5 bg-zinc-900/40 hover:bg-zinc-850 hover:border-white/10'
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium text-zinc-200">{scheme.name}</span>
                  <span className="text-[10px] text-zinc-400 truncate max-w-[170px]">
                    {scheme.description}
                  </span>
                </div>
                {/* Visual gradient swatch */}
                <div
                  className="w-16 h-5 rounded-md shadow-inner border border-white/10 shrink-0"
                  style={{ background: scheme.previewGradient }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* 7. Viewport Coordinates & Quick Reset */}
      <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-zinc-950/40 border border-white/5">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Viewport Status
        </span>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-zinc-400">Zoom Factor</span>
            <span className="font-mono text-zinc-200 font-medium">
              {formatZoomDisplay(params.zoom)}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-zinc-400">Real (Re)</span>
            <span className="font-mono text-zinc-200 font-medium truncate">
              {formatCoordDisplay(params.centerX)}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 col-span-2">
            <span className="text-[10px] text-zinc-400">Imaginary (Im)</span>
            <span className="font-mono text-zinc-200 font-medium truncate">
              {formatCoordDisplay(params.centerY)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetView}
          className="mt-1 w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700/80 active:scale-[0.98] border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
        >
          <span>⟲</span> Reset Center & Zoom
        </button>
      </div>
    </div>
  );
};
