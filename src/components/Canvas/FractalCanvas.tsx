import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getColorRgb } from '../../engines/colorSchemes';
import { getEngine } from '../../engines/EngineRegistry';
import type { FractalParams, RenderStats } from '../../engines/types';
import { FractalWorkerClient } from '../../workers/workerClient';
import { WebGLFractalRenderer } from './webglRenderer';

interface FractalCanvasProps {
  params: FractalParams;
  onParamsChange: (newParams: Partial<FractalParams>) => void;
  onStatsUpdate?: (stats: RenderStats) => void;
  onResetView?: () => void;
}

export const FractalCanvas: React.FC<FractalCanvasProps> = ({
  params,
  onParamsChange,
  onStatsUpdate,
  onResetView,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const webglRendererRef = useRef<WebGLFractalRenderer | null>(null);
  const workerClientRef = useRef<FractalWorkerClient | null>(null);

  const [workerProgress, setWorkerProgress] = useState<number | null>(null);

  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  const [isInteracting, setIsInteracting] = useState(false);
  const [stats, setStats] = useState<RenderStats>({
    renderTimeMs: 0,
    fps: 60,
    resolution: [800, 600],
    renderMode: params.renderMode,
  });
  const [showStats, setShowStats] = useState(true);
  const [hoverCoord, setHoverCoord] = useState<{ re: number; im: number } | null>(null);
  const [inspectedPoint, setInspectedPoint] = useState<{
    re: number;
    im: number;
    smoothIter: number;
    inSet: boolean;
  } | null>(null);

  // Interaction tracking refs
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ screenX: number; screenY: number; centerX: number; centerY: number }>({
    screenX: 0,
    screenY: 0,
    centerX: 0,
    centerY: 0,
  });

  const touchStateRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startDistance: number;
    startCenterX: number;
    startCenterY: number;
    startZoom: number;
    midpointX: number;
    midpointY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startDistance: 0,
    startCenterX: 0,
    startCenterY: 0,
    startZoom: 1,
    midpointX: 0,
    midpointY: 0,
  });

  // FPS calculation
  const frameTimesRef = useRef<number[]>([]);
  const lastRenderTimeRef = useRef<number>(performance.now());
  const debounceTimerRef = useRef<number | null>(null);

  // Resize observer to track container dimensions
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          const w = Math.floor(width);
          const h = Math.floor(height);
          setDimensions({ width: w, height: h });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Initialize or teardown WebGL renderer when in WebGL mode
  useEffect(() => {
    if (params.renderMode !== 'webgl') {
      if (webglRendererRef.current) {
        webglRendererRef.current.destroy();
        webglRendererRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      webglRendererRef.current = new WebGLFractalRenderer(canvas);
    } catch (err) {
      console.warn('WebGL init failed, falling back to Canvas2D:', err);
      onParamsChange({ renderMode: 'canvas2d' });
    }

    return () => {
      if (webglRendererRef.current) {
        webglRendererRef.current.destroy();
        webglRendererRef.current = null;
      }
    };
  }, [params.renderMode, onParamsChange]);

  // Cleanup Web Worker on unmount
  useEffect(() => {
    const client = new FractalWorkerClient();
    workerClientRef.current = client;
    return () => {
      client.terminate();
      workerClientRef.current = null;
    };
  }, []);

  // Main rendering routine
  const renderFrame = useCallback(
    (fastMode = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const { width, height } = dimensions;
      if (width <= 0 || height <= 0) return;

      const resScale = Math.max(0.25, Math.min(2.0, params.resolutionScale ?? 1.0));

      // Update FPS tracking
      const now = performance.now();
      const delta = now - lastRenderTimeRef.current;
      lastRenderTimeRef.current = now;

      if (delta > 0) {
        frameTimesRef.current.push(1000 / delta);
        if (frameTimesRef.current.length > 20) {
          frameTimesRef.current.shift();
        }
      }
      const avgFps =
        frameTimesRef.current.length > 0
          ? Math.round(
              frameTimesRef.current.reduce((a, b) => a + b, 0) / frameTimesRef.current.length
            )
          : 60;

      if (params.renderMode === 'webgl' && webglRendererRef.current) {
        setWorkerProgress(null);
        const renderW = Math.max(1, Math.floor(width * resScale));
        const renderH = Math.max(1, Math.floor(height * resScale));
        canvas.width = renderW;
        canvas.height = renderH;
        const renderDuration = webglRendererRef.current.render(params, renderW, renderH);

        const updatedStats: RenderStats = {
          renderTimeMs: Math.round(renderDuration * 10) / 10,
          fps: avgFps,
          resolution: [renderW, renderH],
          renderMode: params.renderMode,
        };
        setStats(updatedStats);
        onStatsUpdate?.(updatedStats);
        return;
      }

      // CPU Canvas2D rendering:
      // During active drag/zoom (fastMode), do a quick downscaled pass on main thread for instant 60fps feedback.
      // When settled (!fastMode), offload full-resolution 64-bit computation to Web Worker with cancellation!
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      if (!fastMode && workerClientRef.current) {
        const renderW = Math.max(1, Math.floor(width * resScale));
        const renderH = Math.max(1, Math.floor(height * resScale));
        setWorkerProgress(5);
        workerClientRef.current.submit(
          {
            type: 'render_2d_escape',
            width: renderW,
            height: renderH,
            params,
          },
          {
            onProgress: (pct) => setWorkerProgress(pct),
            onComplete: (res) => {
              if (res.type !== 'render_2d_escape_done') return;
              const targetCanvas = canvasRef.current;
              if (!targetCanvas) return;
              const targetCtx = targetCanvas.getContext('2d', { alpha: false });
              if (!targetCtx) return;

              if (targetCanvas.width !== res.width || targetCanvas.height !== res.height) {
                targetCanvas.width = res.width;
                targetCanvas.height = res.height;
              }
              const clamped = new Uint8ClampedArray(res.buffer);
              const imgData = new ImageData(clamped, res.width, res.height);
              targetCtx.putImageData(imgData, 0, 0);
              setWorkerProgress(null);

              const updatedStats: RenderStats = {
                renderTimeMs: Math.round(res.durationMs * 10) / 10,
                fps: avgFps,
                resolution: [res.width, res.height],
                renderMode: params.renderMode,
              };
              setStats(updatedStats);
              onStatsUpdate?.(updatedStats);
            },
            onError: () => {
              setWorkerProgress(null);
            },
          },
        );
        return;
      }

      // Fast interactive preview pass (downscaled)
      const startTime = performance.now();
      const engine = getEngine(params.type);
      const scaleStep = 3;
      const renderW = Math.max(1, Math.floor((width * resScale) / scaleStep));
      const renderH = Math.max(1, Math.floor((height * resScale) / scaleStep));

      if (canvas.width !== renderW || canvas.height !== renderH) {
        canvas.width = renderW;
        canvas.height = renderH;
      }

      const imgData = ctx.createImageData(renderW, renderH);
      const data = imgData.data;

      const minDim = Math.min(renderW, renderH);
      const viewScale = 3.0 / params.zoom;
      const maxIter = params.maxIterations;
      const schemeId = params.colorScheme;
      const useSmooth = params.smoothColoring !== false;
      const colorAdjustments = {
        phaseShift: params.phaseShift,
        brightness: params.brightness,
        contrast: params.contrast,
        backgroundColor: params.backgroundColor,
        customGradient: params.customGradient,
      };

      let pixelIdx = 0;
      for (let py = 0; py < renderH; py++) {
        const cy = params.centerY + (renderH * 0.5 - py) * (viewScale / minDim);
        for (let px = 0; px < renderW; px++) {
          const cx = params.centerX + (px - renderW * 0.5) * (viewScale / minDim);

          const rawIter = engine.compute(cx, cy, params);
          const inSet = rawIter < 0;
          const iterVal = inSet ? rawIter : useSmooth ? rawIter : Math.floor(rawIter);
          const [r, g, b] = getColorRgb(schemeId, iterVal, maxIter, inSet, colorAdjustments);

          data[pixelIdx] = r;
          data[pixelIdx + 1] = g;
          data[pixelIdx + 2] = b;
          data[pixelIdx + 3] = 255;
          pixelIdx += 4;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const renderDuration = performance.now() - startTime;

      const updatedStats: RenderStats = {
        renderTimeMs: Math.round(renderDuration * 10) / 10,
        fps: avgFps,
        resolution: [renderW, renderH],
        renderMode: params.renderMode,
      };
      setStats(updatedStats);
      onStatsUpdate?.(updatedStats);
    },
    [dimensions, params, onStatsUpdate],
  );

  // Trigger render on params or dimension change
  useEffect(() => {
    renderFrame(isInteracting && params.renderMode === 'canvas2d');
  }, [renderFrame, isInteracting, params.renderMode]);

  // Handle interaction finish debounce for Canvas2D crisp rerender
  useEffect(() => {
    if (isInteracting && params.renderMode === 'canvas2d') {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        setIsInteracting(false);
      }, 80);
    }
  }, [params, isInteracting]);

  // Native wheel handler to support cursor-centered zoom without page scroll
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheelNative = (e: WheelEvent) => {
      e.preventDefault();

      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const { width, height } = dimensions;
      const minDim = Math.min(width, height);
      const currentScale = 3.0 / params.zoom;

      // Complex coordinate under mouse
      const targetX = params.centerX + (mouseX - width * 0.5) * (currentScale / minDim);
      const targetY = params.centerY + (height * 0.5 - mouseY) * (currentScale / minDim);

      const zoomFactor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      const newZoom = Math.max(0.1, Math.min(1e12, params.zoom * zoomFactor));
      const newScale = 3.0 / newZoom;

      // Adjust center to keep target coordinate under mouse cursor
      const newCenterX = targetX - (mouseX - width * 0.5) * (newScale / minDim);
      const newCenterY = targetY - (height * 0.5 - mouseY) * (newScale / minDim);

      setIsInteracting(true);
      onParamsChange({
        zoom: newZoom,
        centerX: newCenterX,
        centerY: newCenterY,
      });
    };

    canvas.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheelNative);
    };
  }, [dimensions, params, onParamsChange]);

  // Mouse pan event handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return; // Only primary mouse button
    isDraggingRef.current = true;
    dragStartRef.current = {
      screenX: e.clientX,
      screenY: e.clientY,
      centerX: params.centerX,
      centerY: params.centerY,
    };
    setIsInteracting(true);
  };

  const screenToComplex = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const { width, height } = dimensions;
      const minDim = Math.min(width, height);
      const scale = 3.0 / params.zoom;
      return {
        re: params.centerX + (mx - width * 0.5) * (scale / minDim),
        im: params.centerY + (height * 0.5 - my) * (scale / minDim),
      };
    },
    [dimensions, params.zoom, params.centerX, params.centerY],
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const complex = screenToComplex(e.clientX, e.clientY);
    if (complex) setHoverCoord(complex);

    if (!isDraggingRef.current) return;

    const deltaX = e.clientX - dragStartRef.current.screenX;
    const deltaY = e.clientY - dragStartRef.current.screenY;

    const { width, height } = dimensions;
    const minDim = Math.min(width, height);
    const scale = 3.0 / params.zoom;

    const cDeltaX = -deltaX * (scale / minDim);
    const cDeltaY = deltaY * (scale / minDim);

    onParamsChange({
      centerX: dragStartRef.current.centerX + cDeltaX,
      centerY: dragStartRef.current.centerY + cDeltaY,
    });
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const complex = screenToComplex(e.clientX, e.clientY);
    if (!complex) return;
    const engine = getEngine(params.type);
    const smoothIter = engine.compute(complex.re, complex.im, params);
    setInspectedPoint({
      re: complex.re,
      im: complex.im,
      smoothIter,
      inSet: smoothIter < 0,
    });
  };

  const handleMouseUp = () => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsInteracting(false);
    }
  };

  // Touch event handlers for mobile gestures
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (e.touches.length === 1) {
      // Single finger pan
      const touch = e.touches[0];
      touchStateRef.current = {
        mode: 'pan',
        startX: touch.clientX,
        startY: touch.clientY,
        startDistance: 0,
        startCenterX: params.centerX,
        startCenterY: params.centerY,
        startZoom: params.zoom,
        midpointX: touch.clientX,
        midpointY: touch.clientY,
      };
      setIsInteracting(true);
    } else if (e.touches.length === 2) {
      // Two-finger pinch to zoom
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      const distance = Math.hypot(dx, dy);

      touchStateRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startDistance: distance,
        startCenterX: params.centerX,
        startCenterY: params.centerY,
        startZoom: params.zoom,
        midpointX: (t1.clientX + t2.clientX) * 0.5,
        midpointY: (t1.clientY + t2.clientY) * 0.5,
      };
      setIsInteracting(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const state = touchStateRef.current;
    const canvas = canvasRef.current;
    if (!canvas || state.mode === 'none') return;

    const { width, height } = dimensions;
    const minDim = Math.min(width, height);
    const scale = 3.0 / params.zoom;

    if (state.mode === 'pan' && e.touches.length === 1) {
      const touch = e.touches[0];
      const deltaX = touch.clientX - state.startX;
      const deltaY = touch.clientY - state.startY;

      const cDeltaX = -deltaX * (scale / minDim);
      const cDeltaY = deltaY * (scale / minDim);

      onParamsChange({
        centerX: state.startCenterX + cDeltaX,
        centerY: state.startCenterY + cDeltaY,
      });
    } else if (state.mode === 'pinch' && e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      const currentDistance = Math.hypot(dx, dy);

      if (state.startDistance > 0) {
        const factor = currentDistance / state.startDistance;
        const newZoom = Math.max(0.1, Math.min(1e12, state.startZoom * factor));
        onParamsChange({ zoom: newZoom });
      }
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current.mode = 'none';
    setIsInteracting(false);
  };

  // Quick zoom action buttons
  const zoomIn = () => {
    onParamsChange({ zoom: Math.min(1e12, params.zoom * 1.5) });
  };

  const zoomOut = () => {
    onParamsChange({ zoom: Math.max(0.1, params.zoom / 1.5) });
  };

  const formatCoordinate = (n: number) => {
    if (Math.abs(n) < 0.0001 && n !== 0) {
      return n.toExponential(4);
    }
    return n.toFixed(5);
  };

  const formatZoom = (z: number) => {
    if (z >= 1e6) {
      return z.toExponential(2) + 'x';
    }
    if (z >= 100) {
      return Math.round(z) + 'x';
    }
    return z.toFixed(2) + 'x';
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-zinc-950 flex items-center justify-center"
    >
      {/* Canvas Element with dynamic key based on renderMode to cleanly handle WebGL vs 2D context */}
      <canvas
        key={params.renderMode}
        ref={canvasRef}
        className={`w-full h-full block ${isInteracting ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          imageRendering: params.renderMode === 'canvas2d' && isInteracting ? 'pixelated' : 'auto',
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onDoubleClick={handleDoubleClick}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          handleMouseUp();
          setHoverCoord(null);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      />

      {/* Floating HUD / Overlay Controls */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2 pointer-events-auto">
        {/* Render Stats Card */}
        {showStats && (
          <div className="px-3 py-2 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-xs text-zinc-300 shadow-2xl flex flex-col gap-1 min-w-[200px] transition-all duration-200">
            <div className="flex items-center justify-between pb-1 border-b border-white/10 font-semibold text-zinc-100">
              <span className="flex items-center gap-1.5">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    params.renderMode === 'webgl' ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'bg-amber-400'
                  }`}
                />
                {params.renderMode === 'webgl' ? 'WebGL GPU' : 'Canvas 2D CPU'}
              </span>
              <button
                type="button"
                onClick={() => setShowStats(false)}
                className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded cursor-pointer"
                title="Hide statistics"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 text-[11px]">
              <span className="text-zinc-400">Render Time:</span>
              <span className="text-right font-mono text-cyan-300 font-medium">
                {stats.renderTimeMs.toFixed(1)} ms
              </span>

              <span className="text-zinc-400">Framerate:</span>
              <span className="text-right font-mono text-emerald-400 font-medium">{stats.fps} FPS</span>

              <span className="text-zinc-400">Resolution:</span>
              <span className="text-right font-mono text-zinc-200">
                {stats.resolution[0]} × {stats.resolution[1]}
              </span>

              <span className="text-zinc-400">Zoom:</span>
              <span className="text-right font-mono text-purple-300 font-medium">
                {formatZoom(params.zoom)}
              </span>

              <span className="text-zinc-400">Center Re:</span>
              <span className="text-right font-mono text-zinc-200">{formatCoordinate(params.centerX)}</span>

              <span className="text-zinc-400">Center Im:</span>
              <span className="text-right font-mono text-zinc-200">{formatCoordinate(params.centerY)}</span>
            </div>
          </div>
        )}

        {!showStats && (
          <button
            type="button"
            onClick={() => setShowStats(true)}
            className="px-2.5 py-1.5 rounded-lg bg-zinc-900/80 backdrop-blur-md border border-white/10 text-xs text-zinc-300 hover:text-white shadow-lg cursor-pointer transition-colors"
          >
            📊 Show Stats
          </button>
        )}
      </div>

      {/* Floating Canvas Quick Actions (Bottom Right) */}
      <div className="absolute bottom-6 right-6 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={zoomIn}
          title="Zoom In (+)"
          className="w-10 h-10 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-zinc-100 hover:bg-zinc-800/90 active:scale-95 shadow-xl flex items-center justify-center font-bold text-lg cursor-pointer transition-all"
        >
          +
        </button>
        <button
          type="button"
          onClick={zoomOut}
          title="Zoom Out (-)"
          className="w-10 h-10 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-zinc-100 hover:bg-zinc-800/90 active:scale-95 shadow-xl flex items-center justify-center font-bold text-lg cursor-pointer transition-all"
        >
          −
        </button>
        {onResetView && (
          <button
            type="button"
            onClick={onResetView}
            title="Reset View"
            className="px-3 h-10 rounded-xl bg-zinc-900/80 backdrop-blur-md border border-white/10 text-zinc-300 hover:text-white hover:bg-zinc-800/90 active:scale-95 shadow-xl flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-all"
          >
            <span>⟲</span> Reset
          </button>
        )}
      </div>

      {/* Subtle Coordinate Axis Crosshair in Center */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-15">
        <div className="w-6 h-px bg-white" />
        <div className="w-px h-6 bg-white absolute" />
      </div>

      {/* Deep-Zoom Precision Management & Worker Progress Banner */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto z-10">
        {params.renderMode === 'webgl' && params.zoom >= 1e5 && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 backdrop-blur-md border border-amber-500/40 text-[11px] text-amber-200 shadow-xl flex items-center gap-2.5">
            <span>⚠ Approaching 32-bit GPU float precision limit</span>
            <button
              type="button"
              onClick={() => onParamsChange({ renderMode: 'canvas2d' })}
              className="px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 font-semibold text-amber-100 cursor-pointer"
            >
              Switch to 64-bit CPU
            </button>
          </div>
        )}
        {params.zoom >= 1e13 && (
          <div className="px-3 py-1 rounded-lg bg-rose-950/90 border border-rose-500/40 text-[11px] text-rose-200 shadow-lg">
            ⚠ IEEE-754 64-bit double precision limit reached (~10¹³×)
          </div>
        )}
        {workerProgress !== null && (
          <div className="px-3 py-1 rounded-lg bg-zinc-900/90 border border-cyan-500/30 text-[11px] text-cyan-300 shadow-lg flex items-center gap-2">
            <span>Worker computing (64-bit): {workerProgress}%</span>
            <button
              type="button"
              onClick={() => {
                workerClientRef.current?.cancelAll();
                setWorkerProgress(null);
              }}
              className="text-rose-300 hover:text-rose-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Double-Click Point Inspection Card */}
      {inspectedPoint && (
        <div className="absolute top-4 left-4 p-3 rounded-xl bg-zinc-900/90 backdrop-blur-xl border border-cyan-500/30 shadow-2xl text-xs text-zinc-200 min-w-[230px] pointer-events-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5 mb-2">
            <span className="font-semibold text-cyan-300">Location Inspection</span>
            <button
              type="button"
              onClick={() => setInspectedPoint(null)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">z / c:</span>
              <span>
                {formatCoordinate(inspectedPoint.re)}{' '}
                {inspectedPoint.im >= 0 ? '+' : '−'}{' '}
                {formatCoordinate(Math.abs(inspectedPoint.im))}i
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Status:</span>
              <span className={inspectedPoint.inSet ? 'text-purple-300 font-semibold' : 'text-emerald-400'}>
                {inspectedPoint.inSet ? 'Interior (Bounded)' : 'Escaped'}
              </span>
            </div>
            {!inspectedPoint.inSet && (
              <div className="flex justify-between gap-3">
                <span className="text-zinc-400">Smooth Iter:</span>
                <span className="text-amber-300">{inspectedPoint.smoothIter.toFixed(3)}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onParamsChange({
                centerX: inspectedPoint.re,
                centerY: inspectedPoint.im,
                zoom: Math.min(1e12, params.zoom * 4),
              });
            }}
            className="mt-2.5 w-full py-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-200 font-semibold cursor-pointer"
          >
            Zoom 4× Here
          </button>
        </div>
      )}

      {/* Live Hover Coordinate Readout + Hint */}
      <div className="absolute bottom-4 left-4 pointer-events-none flex flex-col gap-1">
        {hoverCoord && (
          <div className="font-mono text-[11px] text-cyan-200 bg-zinc-950/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-cyan-500/25 shadow-lg">
            Cursor: {formatCoordinate(hoverCoord.re)} {hoverCoord.im >= 0 ? '+' : '−'}{' '}
            {formatCoordinate(Math.abs(hoverCoord.im))}i
          </div>
        )}
        <div className="hidden sm:block text-[11px] text-zinc-400 bg-zinc-950/60 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/5">
          Drag to Pan • Scroll to Zoom • Double-Click to Inspect
        </div>
      </div>
    </div>
  );
};
