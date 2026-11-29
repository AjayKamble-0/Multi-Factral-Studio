import React, { useCallback, useState } from 'react';
import { FractalCanvas } from './components/Canvas/FractalCanvas';
import { ParameterPanel } from './components/Controls/ParameterPanel';
import { AppShell } from './components/Layout/AppShell';
import { getEngine } from './engines/EngineRegistry';
import type { FractalParams, RenderStats } from './engines/types';

export const App: React.FC = () => {
  const [params, setParams] = useState<FractalParams>({
    type: 'mandelbrot',
    maxIterations: 200,
    zoom: 1.0,
    centerX: -0.5,
    centerY: 0.0,
    juliaConstant: { re: -0.7, im: 0.27015 },
    power: 2,
    escapeRadius: 4.0,
    colorScheme: 'electric_blue',
    renderMode: 'webgl',
  });

  const [renderStats, setRenderStats] = useState<RenderStats>({
    renderTimeMs: 0,
    fps: 60,
    resolution: [800, 600],
    renderMode: 'webgl',
  });

  const handleParamsChange = useCallback((newParams: Partial<FractalParams>) => {
    setParams((prev: FractalParams) => ({ ...prev, ...newParams }));
  }, []);

  const handleResetView = useCallback(() => {
    const engine = getEngine(params.type);
    const defaultCenter = engine.getDefaultCenter();
    const defaultZoom = engine.getDefaultZoom();

    setParams((prev: FractalParams) => ({
      ...prev,
      centerX: defaultCenter.x,
      centerY: defaultCenter.y,
      zoom: defaultZoom,
    }));
  }, [params.type]);

  const handleStatsUpdate = useCallback((stats: RenderStats) => {
    setRenderStats(stats);
  }, []);

  return (
    <AppShell
      params={params}
      renderStats={renderStats}
      onResetView={handleResetView}
      sidebarContent={
        <ParameterPanel
          params={params}
          onParamsChange={handleParamsChange}
          onResetView={handleResetView}
        />
      }
    >
      <FractalCanvas
        params={params}
        onParamsChange={handleParamsChange}
        onStatsUpdate={handleStatsUpdate}
        onResetView={handleResetView}
      />
    </AppShell>
  );
};

export default App;
