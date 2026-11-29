import React, { useCallback, useState } from 'react';
import { Canvas1D, type Fractal1DMode } from './components/Canvas/Canvas1D';
import { Canvas2DGeometric, type Geometric2DMode } from './components/Canvas/Canvas2DGeometric';
import { Canvas3D } from './components/Canvas/Canvas3D';
import { Canvas3DAttractor } from './components/Canvas/Canvas3DAttractor';
import { Canvas4D } from './components/Canvas/Canvas4D';
import { CanvasND } from './components/Canvas/CanvasND';
import { FractalCanvas } from './components/Canvas/FractalCanvas';
import { ParameterPanel } from './components/Controls/ParameterPanel';
import { AppShell } from './components/Layout/AppShell';
import { getEngine } from './engines/EngineRegistry';
import type { Dimension } from './engines/dimensions';
import { getAlgorithm, getDefaultAlgorithm } from './engines/dimensions';
import type { FractalParams, FractalType, RenderStats } from './engines/types';
import type { Fractal3DType } from './engines/3d/types3d';

const ALGO_TO_1D_MODE: Record<string, Fractal1DMode> = {
  cantor_set: 'cantor',
  logistic_map: 'bifurcation_logistic',
  tent_map: 'bifurcation_tent',
};

const MODE_1D_TO_ALGO: Record<Fractal1DMode, string> = {
  cantor: 'cantor_set',
  bifurcation_logistic: 'logistic_map',
  bifurcation_tent: 'tent_map',
};

export const App: React.FC = () => {
  const [dimension, setDimension] = useState<Dimension>('2d');
  const [algorithmId, setAlgorithmId] = useState<string>('mandelbrot');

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

  const applyEscapeTimeDefaults = useCallback((type: FractalType) => {
    const engine = getEngine(type);
    const defaultCenter = engine.getDefaultCenter();
    const defaultZoom = engine.getDefaultZoom();
    setParams((prev) => ({
      ...prev,
      type,
      centerX: defaultCenter.x,
      centerY: defaultCenter.y,
      zoom: defaultZoom,
    }));
  }, []);

  const handleAlgorithmChange = useCallback(
    (newAlgorithmId: string) => {
      setAlgorithmId(newAlgorithmId);
      const algo = getAlgorithm(dimension, newAlgorithmId);
      if (algo?.canvasType === 'fractal2d') {
        applyEscapeTimeDefaults(newAlgorithmId as FractalType);
      }
    },
    [dimension, applyEscapeTimeDefaults],
  );

  const handleDimensionChange = useCallback(
    (newDimension: Dimension) => {
      setDimension(newDimension);
      const defaultAlgo = getDefaultAlgorithm(newDimension);
      setAlgorithmId(defaultAlgo.id);
      if (defaultAlgo.canvasType === 'fractal2d') {
        applyEscapeTimeDefaults(defaultAlgo.id as FractalType);
      }
    },
    [applyEscapeTimeDefaults],
  );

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

  const activeAlgo = getAlgorithm(dimension, algorithmId) ?? getDefaultAlgorithm(dimension);

  const renderViewport = () => {
    switch (activeAlgo.canvasType) {
      case 'canvas1d':
        return (
          <Canvas1D
            mode={ALGO_TO_1D_MODE[activeAlgo.id] ?? 'cantor'}
            onModeChange={(m) => setAlgorithmId(MODE_1D_TO_ALGO[m])}
          />
        );
      case 'geometric2d':
        return (
          <Canvas2DGeometric
            mode={activeAlgo.id as Geometric2DMode}
            onModeChange={(m) => setAlgorithmId(m)}
          />
        );
      case 'canvas3d':
        return (
          <Canvas3D
            key={activeAlgo.id}
            initialFractalType={activeAlgo.id as Exclude<Fractal3DType, 'strange_attractor'>}
            initialColorScheme={params.colorScheme}
          />
        );
      case 'canvas3d_attractor':
        return <Canvas3DAttractor initialColorScheme={params.colorScheme} />;
      case 'canvas4d':
        return <Canvas4D />;
      case 'canvasnd':
        return <CanvasND initialColorScheme={params.colorScheme} />;
      case 'fractal2d':
      default:
        return (
          <FractalCanvas
            params={params}
            onParamsChange={handleParamsChange}
            onStatsUpdate={handleStatsUpdate}
            onResetView={handleResetView}
          />
        );
    }
  };

  return (
    <AppShell
      dimension={dimension}
      algorithmId={activeAlgo.id}
      params={params}
      renderStats={renderStats}
      onResetView={activeAlgo.canvasType === 'fractal2d' ? handleResetView : undefined}
      sidebarContent={
        <ParameterPanel
          dimension={dimension}
          algorithmId={activeAlgo.id}
          onDimensionChange={handleDimensionChange}
          onAlgorithmChange={handleAlgorithmChange}
          params={params}
          onParamsChange={handleParamsChange}
          onResetView={handleResetView}
        />
      }
    >
      {renderViewport()}
    </AppShell>
  );
};

export default App;
