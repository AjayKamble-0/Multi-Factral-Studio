import React from 'react';
import type { Dimension } from '../../engines/dimensions';
import type { FractalParams } from '../../engines/types';
import { AlgorithmSelector } from './AlgorithmSelector';
import { DimensionSelector } from './DimensionSelector';

interface CategorySidebarProps {
  dimension: Dimension;
  algorithmId: string;
  onDimensionChange: (dimension: Dimension) => void;
  onAlgorithmChange: (algorithmId: string) => void;
  onApplyPreset: (dimension: Dimension, algorithmId: string, paramsPatch: Partial<FractalParams>) => void;
}

const STUDIO_PRESETS: Array<{
  label: string;
  dimension: Dimension;
  algorithmId: string;
  patch: Partial<FractalParams>;
}> = [
  {
    label: 'Seahorse Valley',
    dimension: '2d',
    algorithmId: 'mandelbrot',
    patch: { type: 'mandelbrot', centerX: -0.743643887, centerY: 0.131825904, zoom: 1200, maxIterations: 600, colorScheme: 'electric_blue' },
  },
  {
    label: 'Elephant Valley',
    dimension: '2d',
    algorithmId: 'mandelbrot',
    patch: { type: 'mandelbrot', centerX: 0.275, centerY: 0.006, zoom: 85, maxIterations: 400, colorScheme: 'fire_inferno' },
  },
  {
    label: 'Julia Dendrite',
    dimension: '2d',
    algorithmId: 'julia',
    patch: { type: 'julia', centerX: 0, centerY: 0, zoom: 1.1, juliaConstant: { re: 0, im: 1 }, maxIterations: 300, colorScheme: 'plasma' },
  },
  {
    label: 'Burning Ship Harbor',
    dimension: '2d',
    algorithmId: 'burning_ship',
    patch: { type: 'burning_ship', centerX: -1.755, centerY: -0.028, zoom: 35, maxIterations: 350, colorScheme: 'magma' },
  },
  {
    label: '3D Mandelbulb',
    dimension: '3d',
    algorithmId: 'mandelbulb',
    patch: {},
  },
  {
    label: '4D Quaternion Slice',
    dimension: '4d',
    algorithmId: 'quaternion_julia',
    patch: {},
  },
];

export const CategorySidebar: React.FC<CategorySidebarProps> = ({
  dimension,
  algorithmId,
  onDimensionChange,
  onAlgorithmChange,
  onApplyPreset,
}) => {
  return (
    <div className="flex flex-col gap-5 p-4 pb-10">
      <DimensionSelector
        currentDimension={dimension}
        onDimensionChange={onDimensionChange}
      />

      <AlgorithmSelector
        dimension={dimension}
        currentAlgorithm={algorithmId}
        onAlgorithmChange={onAlgorithmChange}
      />

      {/* Curated Presets */}
      <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Quick Presets
        </span>
        <div className="grid grid-cols-1 gap-1.5">
          {STUDIO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onApplyPreset(preset.dimension, preset.algorithmId, preset.patch)}
              className="px-3 py-1.5 rounded-lg bg-zinc-900/50 hover:bg-purple-950/40 border border-white/10 hover:border-purple-500/40 text-left text-xs font-medium text-zinc-200 hover:text-white flex items-center justify-between cursor-pointer transition-all"
            >
              <span>{preset.label}</span>
              <span className="text-[10px] font-mono uppercase text-cyan-400">
                {preset.dimension}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
