import React, { useEffect, useRef, useState } from 'react';
import type { Dimension } from '../../engines/dimensions';
import { getAlgorithm, getDimension } from '../../engines/dimensions';
import type { FractalParams, RenderStats } from '../../engines/types';

interface AppShellProps {
  children: React.ReactNode;
  leftSidebarContent: React.ReactNode;
  rightSidebarContent?: React.ReactNode;
  bottomPanel?: React.ReactNode;
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  renderStats?: RenderStats;
  onResetView?: () => void;
  onOpenExportModal?: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  leftSidebarContent,
  rightSidebarContent,
  bottomPanel,
  dimension,
  algorithmId,
  params,
  renderStats,
  onResetView,
  onOpenExportModal,
}) => {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(300);
  const [rightWidth, setRightWidth] = useState(310);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const resizingRef = useRef<'left' | 'right' | null>(null);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      if (resizingRef.current === 'left') {
        setLeftWidth(Math.max(240, Math.min(460, e.clientX)));
      } else {
        setRightWidth(Math.max(250, Math.min(480, window.innerWidth - e.clientX)));
      }
    };
    const onMouseUp = () => {
      resizingRef.current = null;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const startResize = (side: 'left' | 'right') => {
    resizingRef.current = side;
    document.body.style.cursor = 'col-resize';
  };

  const dimInfo = getDimension(dimension);
  const algoInfo = getAlgorithm(dimension, algorithmId);

  const handleExportScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `fractal-${algorithmId}-z${Math.round(params.zoom)}.png`;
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

  const isDark = theme === 'dark';

  return (
    <div
      className={`flex flex-col w-screen h-screen overflow-hidden font-sans select-none transition-colors duration-200 ${
        isDark ? 'bg-zinc-950 text-zinc-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* 1. Top Navigation Bar */}
      <header
        className={`h-13 px-4 border-b backdrop-blur-xl flex items-center justify-between shrink-0 z-20 ${
          isDark
            ? 'border-white/10 bg-zinc-950/85 text-zinc-100'
            : 'border-slate-300 bg-white/90 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {/* Toggle Left Sidebar */}
          <button
            type="button"
            onClick={() => setLeftOpen((prev) => !prev)}
            className={`p-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
              isDark
                ? 'bg-zinc-900/80 hover:bg-zinc-800 border-white/10 text-zinc-300 hover:text-white'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
            title={leftOpen ? 'Collapse Categories' : 'Open Categories'}
          >
            ☰
          </button>

          {/* Logo & Studio Title */}
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-500 via-pink-500 to-cyan-500 flex items-center justify-center shadow-[0_0_16px_rgba(168,85,247,0.45)] border border-white/20">
              <span className="text-white text-sm font-black italic">ƒ</span>
            </div>
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight bg-gradient-to-r from-purple-400 via-pink-400 to-cyan-400 bg-clip-text text-transparent">
              Multi-Fractal Studio
            </h1>
            <span className="hidden sm:inline-block text-[10px] font-mono tracking-wider px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-400 border border-purple-500/25">
              {dimInfo.shortLabel} • Phase 6
            </span>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          {onResetView && (
            <button
              type="button"
              onClick={onResetView}
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                isDark
                  ? 'bg-zinc-900/80 hover:bg-zinc-800 border-white/10 text-zinc-300 hover:text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
              }`}
            >
              <span>⟲</span> Reset
            </button>
          )}

          {/* Theme Toggle (Dark / Light) */}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
              isDark
                ? 'bg-zinc-900/80 hover:bg-zinc-800 border-white/10 text-amber-300'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
            }`}
            title="Toggle Dark / Light Theme"
          >
            {isDark ? '☀ Light' : '☾ Dark'}
          </button>

          {/* Snapshot PNG */}
          <button
            type="button"
            onClick={handleExportScreenshot}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/35 text-xs font-medium text-purple-300 hover:text-white transition-all cursor-pointer"
            title="Download PNG snapshot"
          >
            <span className="hidden sm:inline">Snapshot</span>
            <span className="sm:hidden">📷</span>
          </button>

          {onOpenExportModal && (
            <button
              type="button"
              onClick={onOpenExportModal}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/35 text-xs font-semibold text-cyan-300 hover:text-white transition-all cursor-pointer"
              title="Export, Save Presets, or Share Link"
            >
              <span>Export / Share</span>
            </button>
          )}

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className={`p-1.5 rounded-lg border text-xs transition-all cursor-pointer ${
              isDark
                ? 'bg-zinc-900/80 hover:bg-zinc-800 border-white/10 text-zinc-300 hover:text-white'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
            title="Toggle Fullscreen"
          >
            ⛶
          </button>

          {/* Toggle Right Sidebar */}
          {rightSidebarContent && (
            <button
              type="button"
              onClick={() => setRightOpen((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                isDark
                  ? 'bg-zinc-900/80 hover:bg-zinc-800 border-white/10 text-zinc-300 hover:text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
              }`}
              title={rightOpen ? 'Collapse Parameters' : 'Open Parameters'}
            >
              ⚙
            </button>
          )}
        </div>
      </header>

      {/* 2. Main 3-Column Workspace (Left Sidebar + Center Viewport + Right Sidebar) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar (Categories & Dimension) */}
        {leftOpen && (
          <>
            <aside
              style={{ width: `${leftWidth}px`, scrollbarWidth: 'thin' }}
              className={`shrink-0 z-10 backdrop-blur-2xl border-r flex flex-col h-full overflow-y-auto ${
                isDark
                  ? 'bg-zinc-950/85 border-white/10 text-zinc-100'
                  : 'bg-white/90 border-slate-300 text-slate-900'
              }`}
            >
              {leftSidebarContent}
            </aside>
            <div
              onMouseDown={() => startResize('left')}
              className="w-1 cursor-col-resize bg-transparent hover:bg-cyan-500/50 transition-colors shrink-0 z-20"
              title="Drag to resize left sidebar"
            />
          </>
        )}

        {/* Center Interactive Rendering Viewport */}
        <main className="flex-1 relative overflow-hidden h-full bg-zinc-950">{children}</main>

        {/* Right Sidebar (Parameters & Color Customization) */}
        {rightSidebarContent && rightOpen && (
          <>
            <div
              onMouseDown={() => startResize('right')}
              className="w-1 cursor-col-resize bg-transparent hover:bg-purple-500/50 transition-colors shrink-0 z-20"
              title="Drag to resize right sidebar"
            />
            <aside
              style={{ width: `${rightWidth}px`, scrollbarWidth: 'thin' }}
              className={`shrink-0 z-10 backdrop-blur-2xl border-l flex flex-col h-full overflow-y-auto ${
                isDark
                  ? 'bg-zinc-950/85 border-white/10 text-zinc-100'
                  : 'bg-white/90 border-slate-300 text-slate-900'
              }`}
            >
              {rightSidebarContent}
            </aside>
          </>
        )}
      </div>

      {/* 2.5 Bottom Panel (Command Console & Simulation Progress) */}
      {bottomPanel}

      {/* 3. Bottom Status Bar */}
      <footer
        className={`h-8 px-4 border-t backdrop-blur-xl flex items-center justify-between text-[11px] shrink-0 z-20 ${
          isDark
            ? 'border-white/10 bg-zinc-950/90 text-zinc-400'
            : 'border-slate-300 bg-white/95 text-slate-600'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-bold text-cyan-300 border border-white/10">
            {dimInfo.shortLabel}
          </span>
          <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
            {algoInfo?.name ?? dimInfo.label}
          </span>
          {algoInfo?.canvasType === 'fractal2d' && (
            <>
              <span className="opacity-40 hidden sm:inline">•</span>
              <span className="font-mono hidden sm:inline">
                Re: {formatCoord(params.centerX)}, Im: {formatCoord(params.centerY)}
              </span>
              <span className="opacity-40 hidden md:inline">•</span>
              <span className="font-mono text-purple-400 hidden md:inline">
                Zoom: {params.zoom >= 1e4 ? params.zoom.toExponential(2) : params.zoom.toFixed(2)}x
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {renderStats && (
            <>
              <span className="font-mono">{renderStats.renderTimeMs.toFixed(1)}ms</span>
              <span className="opacity-40">•</span>
              <span className="font-mono text-emerald-500 font-medium">{renderStats.fps} FPS</span>
              <span className="opacity-40 hidden sm:inline">•</span>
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
            <span className="uppercase text-[10px] tracking-wider font-semibold">
              {params.renderMode === 'webgl' ? 'WebGL' : '2D'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
