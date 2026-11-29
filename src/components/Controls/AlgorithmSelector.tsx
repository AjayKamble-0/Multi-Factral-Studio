import React from 'react';
import type { AlgorithmInfo, Dimension } from '../../engines/dimensions';
import { getDimension } from '../../engines/dimensions';

interface AlgorithmSelectorProps {
  dimension: Dimension;
  currentAlgorithm: string;
  onAlgorithmChange: (algorithmId: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  escape_time: 'Escape-Time',
  ifs: 'IFS',
  lsystem: 'L-System',
  recursive: 'Recursive',
  iterative_map: 'Iterative Map',
  ray_march: 'Ray Marching',
  attractor: 'Attractor',
  quaternion: 'Quaternion',
  nd_system: 'N-Dimensional',
};

const CATEGORY_COLORS: Record<string, string> = {
  escape_time: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  ifs: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  lsystem: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  recursive: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  iterative_map: 'text-teal-400 bg-teal-500/10 border-teal-500/20',
  ray_march: 'text-pink-400 bg-pink-500/10 border-pink-500/20',
  attractor: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  quaternion: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  nd_system: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
};

export const AlgorithmSelector: React.FC<AlgorithmSelectorProps> = ({
  dimension,
  currentAlgorithm,
  onAlgorithmChange,
}) => {
  const dimensionInfo = getDimension(dimension);
  const algorithms = dimensionInfo.algorithms;

  // Group by category
  const grouped = algorithms.reduce<Record<string, AlgorithmInfo[]>>((acc, algo) => {
    const cat = algo.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(algo);
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
        Algorithm
      </label>
      <div className="flex flex-col gap-1.5 max-h-[320px] overflow-y-auto pr-1" style={{ scrollbarWidth: 'thin' }}>
        {Object.entries(grouped).map(([category, algos]) => (
          <div key={category} className="flex flex-col gap-1">
            <span
              className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md border w-fit ${
                CATEGORY_COLORS[category] || 'text-zinc-400 bg-zinc-800/50 border-zinc-700/30'
              }`}
            >
              {CATEGORY_LABELS[category] || category}
            </span>
            {algos.map((algo) => {
              const isSelected = currentAlgorithm === algo.id;
              return (
                <button
                  key={algo.id}
                  type="button"
                  onClick={() => onAlgorithmChange(algo.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-purple-500/50 bg-purple-950/30 ring-1 ring-purple-500/30 shadow-sm'
                      : 'border-white/5 bg-zinc-900/30 hover:bg-zinc-800/50 hover:border-white/10'
                  }`}
                >
                  <div className="text-xs font-medium text-zinc-100">{algo.name}</div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">{algo.description}</div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
