import React, { useCallback, useEffect, useRef, useState } from 'react';
import { parseCommand } from './command/CommandParser';
import { parseFormula, type ParsedFormula } from './command/FormulaInterpreter';
import { Canvas1D, type Fractal1DMode } from './components/Canvas/Canvas1D';
import { Canvas2DGeometric, type Geometric2DMode } from './components/Canvas/Canvas2DGeometric';
import { Canvas3D } from './components/Canvas/Canvas3D';
import { Canvas3DAttractor } from './components/Canvas/Canvas3DAttractor';
import { Canvas4D } from './components/Canvas/Canvas4D';
import { CanvasND } from './components/Canvas/CanvasND';
import {
  CustomFormulaCanvas,
  type SimulationProgressInfo,
} from './components/Canvas/CustomFormulaCanvas';
import { FractalCanvas } from './components/Canvas/FractalCanvas';
import {
  CommandConsole,
  type ConsoleLogEntry,
  type SimulationStatus,
} from './components/Console/CommandConsole';
import { CategorySidebar } from './components/Controls/CategorySidebar';
import { ParameterPanel } from './components/Controls/ParameterPanel';
import { ExportShareModal } from './components/Export/ExportShareModal';
import { AppShell } from './components/Layout/AppShell';
import type { Fractal3DType } from './engines/3d/types3d';
import type { Dimension } from './engines/dimensions';
import { getAlgorithm, getDefaultAlgorithm } from './engines/dimensions';
import { getEngine } from './engines/EngineRegistry';
import type { FractalParams, FractalType, RenderStats } from './engines/types';
import type { SavedPreset } from './utils/presetStorage';
import { decodeConfigFromUrl } from './utils/urlShare';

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

function nowStamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export const App: React.FC = () => {
  const [dimension, setDimension] = useState<Dimension>('2d');
  const [algorithmId, setAlgorithmId] = useState<string>('mandelbrot');
  const [activeFormula, setActiveFormula] = useState<ParsedFormula | null>(null);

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
    phaseShift: 0.0,
    smoothColoring: true,
    brightness: 0.0,
    contrast: 1.0,
    backgroundColor: '#030408',
    customGradient: null,
  });
  const [colorCycling, setColorCycling] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);

  // Restore configuration from shared URL (?s=...) if present
  useEffect(() => {
    const restored = decodeConfigFromUrl();
    if (!restored) return;
    setDimension(restored.dimension);
    setAlgorithmId(restored.algorithmId);
    setParams((prev) => ({ ...prev, ...restored.params }));
    if (restored.customFormula) {
      const parsed = parseFormula(restored.customFormula);
      if (parsed.ok) {
        setActiveFormula(parsed.formula);
      }
    }
  }, []);

  const [renderStats, setRenderStats] = useState<RenderStats>({
    renderTimeMs: 0,
    fps: 60,
    resolution: [800, 600],
    renderMode: 'webgl',
  });

  // Simulation playback state (Phase 3)
  const [simMode, setSimMode] = useState<'animated' | 'instant'>('animated');
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [simPaused, setSimPaused] = useState<boolean>(false);
  const [simRunning, setSimRunning] = useState<boolean>(false);
  const [simStep, setSimStep] = useState<number>(200);
  const [simTotal, setSimTotal] = useState<number>(200);
  const [simIntermediate, setSimIntermediate] = useState<string>('');
  const [simFormulaLabel, setSimFormulaLabel] = useState<string>('z = z^2 + c');
  const [simTransformLabel, setSimTransformLabel] = useState<string>('Escape-time complex iteration');
  const [runToken, setRunToken] = useState<number>(0);

  const [logs, setLogs] = useState<ConsoleLogEntry[]>([]);
  const logIdRef = useRef(1);

  const appendLog = useCallback((kind: ConsoleLogEntry['kind'], text: string) => {
    const id = logIdRef.current++;
    setLogs((prev) => [...prev.slice(-60), { id, kind, text, timestamp: nowStamp() }]);
  }, []);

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

  const startSimulationSequence = useCallback(
    (formulaLabel: string, transformLabel: string, total: number) => {
      setSimFormulaLabel(formulaLabel);
      setSimTransformLabel(transformLabel);
      setSimTotal(total);
      setSimPaused(false);
      setRunToken((t) => t + 1);
      if (simMode === 'instant') {
        setSimStep(total);
        setSimRunning(false);
      } else {
        setSimStep(1);
        setSimRunning(true);
      }
    },
    [simMode],
  );

  const handleAlgorithmChange = useCallback(
    (newAlgorithmId: string) => {
      setActiveFormula(null);
      setAlgorithmId(newAlgorithmId);
      const algo = getAlgorithm(dimension, newAlgorithmId);
      if (algo?.canvasType === 'fractal2d') {
        applyEscapeTimeDefaults(newAlgorithmId as FractalType);
        startSimulationSequence(
          algo.description,
          `${algo.name} • Escape-time pass`,
          params.maxIterations,
        );
      } else if (algo) {
        setSimFormulaLabel(algo.description);
        setSimTransformLabel(`${algo.name} (${dimension.toUpperCase()})`);
        setSimTotal(100);
        setSimStep(100);
        setSimRunning(false);
        setSimIntermediate('');
      }
    },
    [dimension, applyEscapeTimeDefaults, startSimulationSequence, params.maxIterations],
  );

  const handleDimensionChange = useCallback(
    (newDimension: Dimension) => {
      setActiveFormula(null);
      setDimension(newDimension);
      const defaultAlgo = getDefaultAlgorithm(newDimension);
      setAlgorithmId(defaultAlgo.id);
      if (defaultAlgo.canvasType === 'fractal2d') {
        applyEscapeTimeDefaults(defaultAlgo.id as FractalType);
      }
      setSimFormulaLabel(defaultAlgo.description);
      setSimTransformLabel(`${defaultAlgo.name} (${newDimension.toUpperCase()})`);
      setSimTotal(100);
      setSimStep(100);
      setSimRunning(false);
      setSimIntermediate('');
    },
    [applyEscapeTimeDefaults],
  );

  const handleResetView = useCallback(() => {
    const engine = getEngine(params.type);
    const defaultCenter = engine.getDefaultCenter();
    const defaultZoom = engine.getDefaultZoom();

    setParams((prev: FractalParams) => ({
      ...prev,
      centerX: activeFormula ? 0.0 : defaultCenter.x,
      centerY: activeFormula ? 0.0 : defaultCenter.y,
      zoom: activeFormula ? 1.0 : defaultZoom,
    }));
  }, [params.type, activeFormula]);

  const handleStatsUpdate = useCallback((stats: RenderStats) => {
    setRenderStats(stats);
  }, []);

  const activeAlgo = getAlgorithm(dimension, algorithmId) ?? getDefaultAlgorithm(dimension);

  // Smooth Color Cycling animation loop (updates phaseShift without recalculating math in WebGL)
  useEffect(() => {
    if (!colorCycling) return;
    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      setParams((prev) => ({
        ...prev,
        phaseShift: ((prev.phaseShift ?? 0) + dt * 0.18) % 1.0,
      }));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [colorCycling]);

  const handleApplyPreset = useCallback(
    (dim: Dimension, algoId: string, patch: Partial<FractalParams>) => {
      setActiveFormula(null);
      setDimension(dim);
      setAlgorithmId(algoId);
      setParams((prev) => ({ ...prev, ...patch }));
      appendLog('success', `Loaded preset: ${algoId} (${dim.toUpperCase()})`);
    },
    [appendLog],
  );

  // Progressive animation driver for standard escape-time fractals (when not using CustomFormulaCanvas)
  useEffect(() => {
    if (
      activeFormula !== null ||
      activeAlgo.canvasType !== 'fractal2d' ||
      !simRunning ||
      simPaused ||
      simMode === 'instant'
    ) {
      return;
    }

    if (simStep >= params.maxIterations) {
      setSimRunning(false);
      setSimIntermediate(`Converged at ${params.maxIterations} iterations`);
      return;
    }

    const stepInc = Math.max(2, Math.round((params.maxIterations / 32) * simSpeed));
    const timer = window.setTimeout(() => {
      setSimStep((prev) => {
        const next = Math.min(params.maxIterations, prev + stepInc);
        setSimIntermediate(`Escape-time pass ${next}/${params.maxIterations} (R=${params.escapeRadius ?? 4})`);
        return next;
      });
    }, Math.max(20, Math.round(50 / simSpeed)));

    return () => window.clearTimeout(timer);
  }, [
    activeFormula,
    activeAlgo.canvasType,
    simRunning,
    simPaused,
    simMode,
    simStep,
    params.maxIterations,
    params.escapeRadius,
    simSpeed,
  ]);

  const handleFormulaProgress = useCallback((info: SimulationProgressInfo) => {
    setSimStep(info.currentStep);
    setSimTotal(info.totalSteps);
    setSimIntermediate(info.intermediateText);
    setSimRunning(!info.finished);
  }, []);

  const handleExecuteCommand = useCallback(
    (raw: string) => {
      appendLog('command', raw);
      const parsed = parseCommand(raw);
      if (!parsed.ok) {
        appendLog('error', parsed.error);
        return;
      }

      const cmd = parsed.command;
      switch (cmd.type) {
        case 'generate': {
          setActiveFormula(null);
          setDimension(cmd.dimension);
          setAlgorithmId(cmd.algorithmId);
          const algo = getAlgorithm(cmd.dimension, cmd.algorithmId);
          if (algo?.canvasType === 'fractal2d') {
            applyEscapeTimeDefaults(cmd.algorithmId as FractalType);
            startSimulationSequence(
              cmd.formulaText,
              `Generating ${algo.name}`,
              params.maxIterations,
            );
          } else {
            setSimFormulaLabel(cmd.formulaText);
            setSimTransformLabel(`Generating ${algo?.name ?? cmd.algorithmId}`);
            setSimTotal(100);
            setSimStep(100);
            setSimRunning(false);
            setSimIntermediate('');
          }
          appendLog('success', `Generated ${algo?.name ?? cmd.algorithmId} (${cmd.dimension.toUpperCase()})`);
          break;
        }

        case 'formula': {
          setDimension('2d');
          setActiveFormula(cmd.formula);
          setParams((prev) => ({
            ...prev,
            centerX: 0.0,
            centerY: 0.0,
            zoom: 1.0,
          }));
          startSimulationSequence(
            cmd.formula.normalized,
            'Restricted Complex AST Evaluator',
            params.maxIterations,
          );
          appendLog('success', `Executing custom formula: ${cmd.formula.normalized}`);
          break;
        }

        case 'set_dimension':
          handleDimensionChange(cmd.dimension);
          appendLog('success', `Switched dimension to ${cmd.dimension.toUpperCase()}`);
          break;

        case 'set_iterations':
          handleParamsChange({ maxIterations: cmd.value });
          setSimTotal(cmd.value);
          setSimStep(cmd.value);
          appendLog('success', `Max iterations set to ${cmd.value}`);
          break;

        case 'set_zoom':
          handleParamsChange({ zoom: cmd.value });
          appendLog('success', `Zoom set to ${cmd.value}×`);
          break;

        case 'set_escape_radius':
          handleParamsChange({ escapeRadius: cmd.value });
          appendLog('success', `Escape radius set to ${cmd.value}`);
          break;

        case 'set_power':
          handleParamsChange({ power: cmd.value });
          appendLog('success', `Exponent power set to ${cmd.value}`);
          break;

        case 'set_color_palette':
          handleParamsChange({ colorScheme: cmd.palette });
          appendLog('success', `Color palette set to ${cmd.palette}`);
          break;

        case 'set_julia_c':
          handleParamsChange({ juliaConstant: { re: cmd.re, im: cmd.im } });
          appendLog(
            'success',
            `Julia constant set to ${cmd.re} ${cmd.im >= 0 ? '+' : '-'} ${Math.abs(cmd.im)}i`,
          );
          break;

        case 'set_center':
          handleParamsChange({ centerX: cmd.x, centerY: cmd.y });
          appendLog('success', `Viewport center set to (${cmd.x}, ${cmd.y})`);
          break;

        case 'set_rendering':
          handleParamsChange({ renderMode: cmd.mode });
          appendLog('success', `Renderer switched to ${cmd.mode.toUpperCase()}`);
          break;

        case 'set_simulation_speed':
          setSimSpeed(cmd.speed);
          appendLog('success', `Simulation speed set to ${cmd.speed}×`);
          break;

        case 'set_simulation_mode':
          setSimMode(cmd.mode);
          appendLog('success', `Simulation mode set to ${cmd.mode}`);
          break;

        case 'set_branching_angle':
          appendLog('info', `Branching angle ${cmd.angle}° noted (adjust in Fractal Tree viewport controls).`);
          break;

        case 'set_recursion_depth':
          appendLog('info', `Recursion depth ${cmd.depth} noted (adjust in geometric viewport controls).`);
          break;

        case 'reset_view':
          handleResetView();
          appendLog('success', 'Viewport reset to default center and zoom.');
          break;

        case 'clear':
          setLogs([]);
          break;

        case 'help':
          appendLog(
            'info',
            'Commands: generate <fractal> | z = <expr> | set dimension <1-4|nd> | set iterations <n> | set zoom <n> | set color_palette <name> | set julia_c <re+imi> | set rendering <gpu|cpu> | reset_view',
          );
          break;
      }
    },
    [
      appendLog,
      applyEscapeTimeDefaults,
      handleDimensionChange,
      handleParamsChange,
      handleResetView,
      params.maxIterations,
      startSimulationSequence,
    ],
  );

  const handleStopSimulation = useCallback(() => {
    setSimRunning(false);
    setSimPaused(false);
    appendLog('info', 'Simulation stopped.');
  }, [appendLog]);

  const handlePauseResume = useCallback(() => {
    setSimPaused((p) => !p);
  }, []);

  const handleRestartSimulation = useCallback(() => {
    if (activeFormula) {
      startSimulationSequence(
        activeFormula.normalized,
        'Restricted Complex AST Evaluator',
        params.maxIterations,
      );
    } else if (activeAlgo.canvasType === 'fractal2d') {
      startSimulationSequence(
        activeAlgo.description,
        `${activeAlgo.name} • Escape-time pass`,
        params.maxIterations,
      );
    } else {
      setRunToken((t) => t + 1);
    }
  }, [activeFormula, activeAlgo, params.maxIterations, startSimulationSequence]);

  const handleResetAll = useCallback(() => {
    setActiveFormula(null);
    setDimension('2d');
    setAlgorithmId('mandelbrot');
    setParams({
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
    setSimRunning(false);
    setSimPaused(false);
    setSimStep(200);
    setSimTotal(200);
    setSimFormulaLabel('z = z^2 + c');
    setSimTransformLabel('Mandelbrot Set (2D)');
    setSimIntermediate('');
    appendLog('info', 'Studio reset to defaults.');
  }, [appendLog]);

  const effectiveFractalParams: FractalParams =
    simRunning && simMode === 'animated' && activeAlgo.canvasType === 'fractal2d'
      ? { ...params, maxIterations: Math.max(1, simStep) }
      : params;

  const renderViewport = () => {
    if (activeFormula) {
      return (
        <CustomFormulaCanvas
          formula={activeFormula}
          maxIterations={params.maxIterations}
          escapeRadius={params.escapeRadius ?? 4.0}
          colorScheme={params.colorScheme}
          centerX={params.centerX}
          centerY={params.centerY}
          zoom={params.zoom}
          simulationMode={simMode}
          simulationSpeed={simSpeed}
          isPaused={simPaused}
          runToken={runToken}
          onViewportChange={handleParamsChange}
          onSimulationProgress={handleFormulaProgress}
        />
      );
    }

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
            params={effectiveFractalParams}
            onParamsChange={handleParamsChange}
            onStatsUpdate={handleStatsUpdate}
            onResetView={handleResetView}
          />
        );
    }
  };

  const simulationStatus: SimulationStatus = {
    formula: simFormulaLabel,
    transformation: simTransformLabel,
    currentStep: simStep,
    totalSteps: simTotal,
    intermediateText: simIntermediate,
    isRunning: simRunning,
    isPaused: simPaused,
    mode: simMode,
    speed: simSpeed,
  };

  const handleLoadSavedPreset = useCallback(
    (preset: SavedPreset) => {
      setDimension(preset.dimension);
      setAlgorithmId(preset.algorithmId);
      setParams((prev) => ({ ...prev, ...preset.params }));
      if (preset.customFormula) {
        const parsed = parseFormula(preset.customFormula);
        setActiveFormula(parsed.ok ? parsed.formula : null);
      } else {
        setActiveFormula(null);
      }
      appendLog('success', `Loaded saved preset "${preset.name}"`);
    },
    [appendLog],
  );

  return (
    <>
      <AppShell
        dimension={dimension}
        algorithmId={activeAlgo.id}
        params={params}
        renderStats={renderStats}
        onResetView={activeAlgo.canvasType === 'fractal2d' || activeFormula ? handleResetView : undefined}
        onOpenExportModal={() => setExportModalOpen(true)}
        leftSidebarContent={
          <CategorySidebar
            dimension={dimension}
            algorithmId={activeAlgo.id}
            onDimensionChange={handleDimensionChange}
            onAlgorithmChange={handleAlgorithmChange}
            onApplyPreset={handleApplyPreset}
          />
        }
        rightSidebarContent={
          <ParameterPanel
            dimension={dimension}
            algorithmId={activeAlgo.id}
            params={params}
            colorCycling={colorCycling}
            onColorCyclingChange={setColorCycling}
            onParamsChange={handleParamsChange}
            onResetView={handleResetView}
          />
        }
        bottomPanel={
          <CommandConsole
            logs={logs}
            simulation={simulationStatus}
            onExecuteCommand={handleExecuteCommand}
            onStopSimulation={handleStopSimulation}
            onPauseResume={handlePauseResume}
            onRestartSimulation={handleRestartSimulation}
            onSpeedChange={setSimSpeed}
            onModeChange={setSimMode}
            onClearLogs={() => setLogs([])}
            onResetAll={handleResetAll}
          />
        }
      >
        {renderViewport()}
      </AppShell>

      <ExportShareModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        dimension={dimension}
        algorithmId={activeAlgo.id}
        params={params}
        activeFormula={activeFormula}
        onLoadPreset={handleLoadSavedPreset}
      />
    </>
  );
};

export default App;
