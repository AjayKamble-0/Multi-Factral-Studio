import React from 'react';
import type { Dimension, DimensionInfo } from '../../engines/dimensions';
import { DIMENSIONS } from '../../engines/dimensions';

interface DimensionSelectorProps {
  currentDimension: Dimension;
  onDimensionChange: (dimension: Dimension) => void;
}

const DIMENSION_ICONS: Record<Dimension, string> = {
  '1d': '━',
  '2d': '◻',
  '3d': '◆',
  '4d': '✦',
  nd: '∞',
};

const DIMENSION_COLORS: Record<Dimension, { active: string; glow: string }> = {
  '1d': { active: 'from-emerald-500 to-teal-500', glow: 'shadow-emerald-500/40' },
  '2d': { active: 'from-cyan-500 to-blue-500', glow: 'shadow-cyan-500/40' },
  '3d': { active: 'from-purple-500 to-pink-500', glow: 'shadow-purple-500/40' },
  '4d': { active: 'from-amber-500 to-orange-500', glow: 'shadow-amber-500/40' },
  nd: { active: 'from-rose-500 to-red-500', glow: 'shadow-rose-500/40' },
};

export const DimensionSelector: React.FC<DimensionSelectorProps> = ({
  currentDimension,
  onDimensionChange,
}) => {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
        Dimension
      </label>
      <div className="flex gap-1.5 p-1 rounded-xl bg-zinc-950/60 border border-white/10">
        {DIMENSIONS.map((dim: DimensionInfo) => {
          const isActive = currentDimension === dim.id;
          const colors = DIMENSION_COLORS[dim.id];
          return (
            <button
              key={dim.id}
              type="button"
              onClick={() => onDimensionChange(dim.id)}
              title={dim.description}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? `bg-gradient-to-b ${colors.active} text-white shadow-lg ${colors.glow}`
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
            >
              <span className="text-base leading-none">{DIMENSION_ICONS[dim.id]}</span>
              <span className="text-[10px] font-bold tracking-wider">{dim.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
