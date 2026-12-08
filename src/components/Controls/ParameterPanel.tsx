import React, { useState } from 'react';
import { COLOR_SCHEMES } from '../../engines/colorSchemes';
import type { Dimension } from '../../engines/dimensions';
import { getAlgorithm, getDimension } from '../../engines/dimensions';
import type { ColorSchemeId, CustomGradient, FractalParams } from '../../engines/types';

interface ParameterPanelProps {
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  colorCycling: boolean;
  onColorCyclingChange: (enabled: boolean) => void;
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
  dimension,
  algorithmId,
  params,
  colorCycling,
  onColorCyclingChange,
  onParamsChange,
  onResetView,
}) => {
  const dimInfo = getDimension(dimension);
  const algoInfo = getAlgorithm(dimension, algorithmId);
  const isEscapeTime2D = algoInfo?.canvasType === 'fractal2d';

  const [draftGradient, setDraftGradient] = useState<CustomGradient>(
    params.customGradient ?? { start: '#090d1e', mid: '#06b6d4', end: '#f43f5e' },
  );

  const handleIterationsChange = (val: number) => {
    if (!Number.isFinite(val)) return;
    onParamsChange({ maxIterations: Math.max(10, Math.min(10000, Math.round(val))) });
  };

  const handleZoomChange = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    onParamsChange({ zoom: Math.max(0.1, Math.min(1e12, val)) });
  };

  const handleEscapeRadiusChange = (val: number) => {
    if (!Number.isFinite(val)) return;
    onParamsChange({ escapeRadius: Math.max(1.5, Math.min(100, val)) });
  };

  const handleJuliaReChange = (val: number) => {
    if (!Number.isFinite(val)) return;
    onParamsChange({
      juliaConstant: {
        re: val,
        im: params.juliaConstant ? params.juliaConstant.im : 0.27015,
      },
    });
  };

  const handleJuliaImChange = (val: number) => {
    if (!Number.isFinite(val)) return;
    onParamsChange({
      juliaConstant: {
        re: params.juliaConstant ? params.juliaConstant.re : -0.7,
        im: val,
      },
    });
  };

  const handlePowerChange = (val: number) => {
    if (!Number.isFinite(val)) return;
    onParamsChange({ power: Math.max(2, Math.min(12, Math.round(val))) });
  };

  // Logarithmic slider mapping for zoom [0.1 .. 1e6]
  const zoomSliderVal = Math.log10(Math.max(0.1, params.zoom));
  const handleZoomSlider = (logVal: number) => {
    onParamsChange({ zoom: Math.pow(10, logVal) });
  };

  return (
    <div className="flex flex-col gap-4 p-4 pb-12 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <span className="font-bold uppercase tracking-wider text-zinc-400">
          Parameters &amp; Color
        </span>
        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
          {algoInfo?.name ?? dimInfo.shortLabel}
        </span>
      </div>

      {!isEscapeTime2D && (
        <div className="flex flex-col gap-2 p-3 rounded-xl bg-zinc-900/40 border border-white/10">
          <div className="font-semibold text-cyan-400">{algoInfo?.name ?? dimInfo.label}</div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {algoInfo?.description ?? dimInfo.description}
          </p>
          <div className="text-[10px] text-zinc-500 pt-1 border-t border-white/5">
            This dimension uses its dedicated interactive viewport controls for camera, slicing, and recursion parameters.
          </div>
        </div>
      )}

      {isEscapeTime2D && (
        <>
          {/* 1. Render Pipeline */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Compute Pipeline
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-950/60 border border-white/10">
              <button
                type="button"
                onClick={() => onParamsChange({ renderMode: 'webgl' })}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  params.renderMode === 'webgl'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                WebGL GPU
              </button>
              <button
                type="button"
                onClick={() => onParamsChange({ renderMode: 'canvas2d' })}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  params.renderMode === 'canvas2d'
                    ? 'bg-zinc-800 text-amber-300 border border-amber-500/30'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Canvas 2D Worker (64-bit)
              </button>
            </div>
            <div className="flex flex-col gap-1 pt-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-400">Render Resolution Scale</span>
                <span className="font-mono text-cyan-300">
                  {(params.resolutionScale ?? 1.0).toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.0}
                step={0.25}
                value={params.resolutionScale ?? 1.0}
                onChange={(e) => onParamsChange({ resolutionScale: Number(e.target.value) })}
                className="w-full accent-cyan-400 h-1.5 cursor-pointer"
              />
            </div>
          </div>

          {/* 2. Max Iterations (Synchronized Slider + Input) */}
          <div className="flex flex-col gap-2 p-3 rounded-xl bg-zinc-900/40 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="max-iterations" className="font-semibold text-zinc-300">
                Max Iterations
              </label>
              <input
                type="number"
                min={10}
                max={10000}
                value={params.maxIterations}
                onChange={(e) => handleIterationsChange(Number(e.target.value))}
                className="w-20 px-2 py-0.5 rounded bg-zinc-950/80 border border-white/15 font-mono text-right text-purple-300"
              />
            </div>
            <input
              id="max-iterations"
              type="range"
              min={10}
              max={5000}
              step={10}
              value={Math.min(5000, params.maxIterations)}
              onChange={(e) => handleIterationsChange(Number(e.target.value))}
              className="w-full accent-purple-500 cursor-pointer h-1.5"
            />
          </div>

          {/* 3. Zoom & X/Y Pan (Synchronized) */}
          <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-zinc-900/40 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-300">Zoom</span>
              <input
                type="number"
                step="any"
                min={0.1}
                value={Number(params.zoom.toPrecision(5))}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                className="w-24 px-2 py-0.5 rounded bg-zinc-950/80 border border-white/15 font-mono text-right text-cyan-300"
              />
            </div>
            <input
              type="range"
              min={-1}
              max={6}
              step={0.02}
              value={Math.max(-1, Math.min(6, zoomSliderVal))}
              onChange={(e) => handleZoomSlider(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer h-1.5"
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-zinc-400">Pan X (Re)</span>
                <input
                  type="number"
                  step={0.01 / Math.max(1, params.zoom)}
                  value={Number(params.centerX.toFixed(6))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) onParamsChange({ centerX: v });
                  }}
                  className="w-full px-2 py-1 rounded bg-zinc-950/80 border border-white/15 font-mono text-zinc-200"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-zinc-400">Pan Y (Im)</span>
                <input
                  type="number"
                  step={0.01 / Math.max(1, params.zoom)}
                  value={Number(params.centerY.toFixed(6))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) onParamsChange({ centerY: v });
                  }}
                  className="w-full px-2 py-1 rounded bg-zinc-950/80 border border-white/15 font-mono text-zinc-200"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-zinc-400">Escape Radius</span>
              <input
                type="number"
                step={0.5}
                min={1.5}
                max={100}
                value={params.escapeRadius ?? 4}
                onChange={(e) => handleEscapeRadiusChange(Number(e.target.value))}
                className="w-20 px-2 py-0.5 rounded bg-zinc-950/80 border border-white/15 font-mono text-right text-zinc-200"
              />
            </div>

            <button
              type="button"
              onClick={onResetView}
              className="w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-white/10 font-semibold text-zinc-200 cursor-pointer"
            >
              ⟲ Reset Viewport
            </button>
          </div>

          {/* 4. Julia Constant (Synchronized Slider + Numeric Input) */}
          {params.type === 'julia' && (
            <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-purple-950/20 border border-purple-500/25">
              <span className="font-semibold text-purple-300">Julia Constant (c)</span>
              <div className="flex items-center gap-2">
                <span className="w-10 text-zinc-400">Re(c)</span>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.002}
                  value={params.juliaConstant?.re ?? -0.7}
                  onChange={(e) => handleJuliaReChange(Number(e.target.value))}
                  className="flex-1 accent-purple-400 h-1.5"
                />
                <input
                  type="number"
                  step={0.005}
                  value={Number((params.juliaConstant?.re ?? -0.7).toFixed(4))}
                  onChange={(e) => handleJuliaReChange(Number(e.target.value))}
                  className="w-16 px-1.5 py-0.5 rounded bg-zinc-950/80 border border-white/15 font-mono text-right"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="w-10 text-zinc-400">Im(c)</span>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.002}
                  value={params.juliaConstant?.im ?? 0.27015}
                  onChange={(e) => handleJuliaImChange(Number(e.target.value))}
                  className="flex-1 accent-purple-400 h-1.5"
                />
                <input
                  type="number"
                  step={0.005}
                  value={Number((params.juliaConstant?.im ?? 0.27015).toFixed(4))}
                  onChange={(e) => handleJuliaImChange(Number(e.target.value))}
                  className="w-16 px-1.5 py-0.5 rounded bg-zinc-950/80 border border-white/15 font-mono text-right"
                />
              </div>
              <div className="grid grid-cols-2 gap-1 pt-1">
                {JULIA_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => onParamsChange({ juliaConstant: { re: preset.re, im: preset.im } })}
                    className="px-2 py-1 rounded bg-zinc-900/80 hover:bg-purple-900/40 border border-white/5 text-[10px] text-zinc-300 text-left truncate cursor-pointer"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 5. Exponent Power */}
          {(params.type === 'mandelbrot' || params.type === 'julia') && (
            <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-zinc-900/40 border border-white/10">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-300">Power (zⁿ + c)</span>
                <span className="font-mono text-cyan-300">n = {params.power || 2}</span>
              </div>
              <input
                type="range"
                min={2}
                max={8}
                step={1}
                value={params.power || 2}
                onChange={(e) => handlePowerChange(Number(e.target.value))}
                className="w-full accent-cyan-400 h-1.5 cursor-pointer"
              />
            </div>
          )}
        </>
      )}

      {/* 6. Color Customization (P4-004) */}
      <div className="flex flex-col gap-3 p-3 rounded-xl bg-zinc-900/40 border border-white/10">
        <span className="font-semibold uppercase tracking-wider text-zinc-400">
          Color Customization
        </span>

        {/* Smooth Coloring & Color Cycling Toggles */}
        <div className="flex items-center justify-between">
          <span className="text-zinc-300">Smooth Coloring</span>
          <input
            type="checkbox"
            checked={params.smoothColoring !== false}
            onChange={(e) => onParamsChange({ smoothColoring: e.target.checked })}
            className="accent-cyan-400 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-300">Color Cycling</span>
          <input
            type="checkbox"
            checked={colorCycling}
            onChange={(e) => onColorCyclingChange(e.target.checked)}
            className="accent-purple-400 cursor-pointer"
          />
        </div>

        {/* Phase Shift */}
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Phase Shift</span>
            <span className="font-mono text-zinc-200">{(params.phaseShift ?? 0).toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={params.phaseShift ?? 0}
            onChange={(e) => onParamsChange({ phaseShift: Number(e.target.value) })}
            className="w-full accent-cyan-400 h-1.5 cursor-pointer"
          />
        </div>

        {/* Brightness & Contrast */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-zinc-400">Brightness</span>
              <span className="font-mono">{(params.brightness ?? 0).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-0.4}
              max={0.4}
              step={0.02}
              value={params.brightness ?? 0}
              onChange={(e) => onParamsChange({ brightness: Number(e.target.value) })}
              className="w-full accent-amber-400 h-1 cursor-pointer"
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-zinc-400">Contrast</span>
              <span className="font-mono">{(params.contrast ?? 1).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={params.contrast ?? 1}
              onChange={(e) => onParamsChange({ contrast: Number(e.target.value) })}
              className="w-full accent-amber-400 h-1 cursor-pointer"
            />
          </div>
        </div>

        {/* Interior / Background Color */}
        <div className="flex items-center justify-between">
          <span className="text-zinc-400">Interior / Background</span>
          <input
            type="color"
            value={params.backgroundColor || '#030408'}
            onChange={(e) => onParamsChange({ backgroundColor: e.target.value })}
            className="w-8 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
          />
        </div>

        {/* Custom Gradient Editor */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-300">Custom Gradient</span>
            {params.customGradient && (
              <button
                type="button"
                onClick={() => onParamsChange({ customGradient: null })}
                className="text-[10px] text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={draftGradient.start}
              onChange={(e) => setDraftGradient((g) => ({ ...g, start: e.target.value }))}
              className="w-7 h-6 rounded bg-transparent cursor-pointer"
              title="Start Color"
            />
            <input
              type="color"
              value={draftGradient.mid}
              onChange={(e) => setDraftGradient((g) => ({ ...g, mid: e.target.value }))}
              className="w-7 h-6 rounded bg-transparent cursor-pointer"
              title="Mid Color"
            />
            <input
              type="color"
              value={draftGradient.end}
              onChange={(e) => setDraftGradient((g) => ({ ...g, end: e.target.value }))}
              className="w-7 h-6 rounded bg-transparent cursor-pointer"
              title="End Color"
            />
            <button
              type="button"
              onClick={() => onParamsChange({ customGradient: { ...draftGradient } })}
              className="flex-1 py-1 rounded bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 text-[11px] font-semibold text-purple-200 cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>

        {/* Palette List */}
        <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-0.5" style={{ scrollbarWidth: 'thin' }}>
          {(Object.keys(COLOR_SCHEMES) as ColorSchemeId[]).map((schemeId) => {
            const scheme = COLOR_SCHEMES[schemeId];
            const isSelected = !params.customGradient && params.colorScheme === schemeId;
            return (
              <button
                key={schemeId}
                type="button"
                onClick={() => onParamsChange({ colorScheme: schemeId, customGradient: null })}
                className={`p-2 rounded-lg border text-left transition-all flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'border-purple-500 bg-purple-950/30 ring-1 ring-purple-500/40'
                    : 'border-white/5 bg-zinc-900/40 hover:border-white/15'
                }`}
              >
                <span className="text-[11px] font-medium text-zinc-200">{scheme.name}</span>
                <div
                  className="w-14 h-4 rounded border border-white/10 shrink-0"
                  style={{ background: scheme.previewGradient }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
