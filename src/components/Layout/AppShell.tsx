import React, { useState } from 'react';
import type { Dimension } from '../../engines/dimensions';
import { getAlgorithm, getDimension } from '../../engines/dimensions';
import type { FractalParams, RenderStats } from '../../engines/types';

interface AppShellProps {
  children: React.ReactNode;
  sidebarContent: React.ReactNode;
  bottomPanel?: React.ReactNode;
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  renderStats?: RenderStats;
  onResetView?: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  sidebarContent,
  bottomPanel,
  dimension,
  algorithmId,
  params,
  renderStats,
  onResetView,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const dimInfo = getDimension(dimension);
  const algoInfo = getAlgorithm(dimension, algorithmId);

  // Take screenshot of the currently visible canvas
  const handleExportScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `fractal-${params.type}-z${Math.round(params.zoom)}.png`;
      a.click();
    } catch (err) {
      console.error('Screenshot export failed:', err);
    }
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const formatCoord = (n: number) => {
    if (Math.abs(n) < 0.0001 && n !== 0) {
      return n.toExponential(4);
    }
    return n.toFixed(5);
  };

  return (
    <div className="flex flex-col w-screen h-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans select-none">
      {/* 1. Header Bar */}
      <header className="h-14 px-4 border-b border-white/10 bg-zinc-950/80 backdrop-blur-xl flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          {/* Toggle Sidebar Button */}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="p-2 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white transition-all cursor-pointer shadow-sm"
            title={sidebarOpen ? 'Collapse Controls' : 'Open Controls'}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d={sidebarOpen ? 'M4 6h16M4 12h10M4 18h16' : 'M4 6h16M4 12h16M4 18h16'}
              />
            </svg>
          </button>

          {/* Logo & Studio Title with Glow Effect */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 via-pink-500 to-cyan-500 flex items-center justify-center shadow-[0_0_20px_rgba(168,85,247,0.5)] border border-white/20">
              <span className="text-white text-base font-black italic">ƒ</span>
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight bg-gradient-to-r from-purple-400 via-pink-400 to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(192,132,252,0.3)]">
                Multi-Fractal Studio
              </h1>
            </div>
            <span className="hidden sm:inline-block text-[10px] font-mono tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
              {dimInfo.shortLabel} • Phase 3
            </span>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          {onResetView && (
            <button
              type="button"
              onClick={onResetView}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-zinc-300 hover:text-white transition-all cursor-pointer"
            >
              <span>⟲</span> Reset
            </button>
          )}

          {/* Screenshot / Snapshot PNG */}
          <button
            type="button"
            onClick={handleExportScreenshot}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-xs font-medium text-purple-200 hover:text-white transition-all cursor-pointer shadow-sm"
            title="Download PNG snapshot"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="hidden sm:inline">Snapshot</span>
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="p-2 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white transition-all cursor-pointer"
            title="Toggle Fullscreen"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
          </button>
        </div>
      </header>

      {/* 2. Main Content Area (Sidebar + Canvas) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar */}
        <aside
          className={`shrink-0 z-10 transition-all duration-300 ease-in-out bg-zinc-950/80 backdrop-blur-2xl border-r border-white/10 flex flex-col h-full overflow-y-auto ${
            sidebarOpen
              ? 'w-80 md:w-88 translate-x-0'
              : 'w-0 -translate-x-full border-r-0 pointer-events-none'
          }`}
          style={{ scrollbarWidth: 'thin' }}
        >
          <div className="min-w-[320px] md:min-w-[350px]">
            {sidebarContent}
          </div>
        </aside>

        {/* Main Canvas Container */}
        <main className="flex-1 relative overflow-hidden h-full">
          {children}
        </main>
      </div>

      {/* 2.5 Bottom Panel (Command Console & Simulation Progress) */}
      {bottomPanel}

      {/* 3. Bottom Status Bar */}
      <footer className="h-9 px-4 border-t border-white/10 bg-zinc-950/90 backdrop-blur-xl flex items-center justify-between text-[11px] text-zinc-400 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-bold text-cyan-300 border border-white/10">
            {dimInfo.shortLabel}
          </span>
          <span className="font-semibold text-zinc-200">{algoInfo?.name ?? dimInfo.label}</span>
          {algoInfo?.canvasType === 'fractal2d' && (
            <>
              <span className="text-zinc-600 hidden sm:inline">•</span>
              <span className="font-mono text-zinc-400 hidden sm:inline">
                Re: {formatCoord(params.centerX)}, Im: {formatCoord(params.centerY)}
              </span>
              <span className="text-zinc-600 hidden md:inline">•</span>
              <span className="font-mono text-purple-300 hidden md:inline">
                Zoom: {params.zoom >= 1e4 ? params.zoom.toExponential(2) : params.zoom.toFixed(2)}x
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {renderStats && (
            <>
              <span className="font-mono text-zinc-300">
                {renderStats.renderTimeMs.toFixed(1)}ms
              </span>
              <span className="text-zinc-600">•</span>
              <span className="font-mono text-emerald-400 font-medium">
                {renderStats.fps} FPS
              </span>
              <span className="text-zinc-600 hidden sm:inline">•</span>
            </>
          )}

          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                params.renderMode === 'webgl'
                  ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]'
                  : 'bg-amber-400'
              }`}
            />
            <span className="uppercase text-[10px] tracking-wider font-semibold text-zinc-300">
              {params.renderMode === 'webgl' ? 'WebGL' : '2D'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
