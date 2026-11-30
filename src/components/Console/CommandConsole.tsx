import React, { useMemo, useRef, useState } from 'react';
import { getAutocompleteSuggestions } from '../../command/CommandParser';

export interface ConsoleLogEntry {
  id: number;
  kind: 'command' | 'success' | 'error' | 'info';
  text: string;
  timestamp: string;
}

export interface SimulationStatus {
  formula: string;
  transformation: string;
  currentStep: number;
  totalSteps: number;
  intermediateText: string;
  isRunning: boolean;
  isPaused: boolean;
  mode: 'animated' | 'instant';
  speed: number;
}

interface CommandConsoleProps {
  logs: ConsoleLogEntry[];
  simulation: SimulationStatus;
  onExecuteCommand: (raw: string) => void;
  onStopSimulation: () => void;
  onPauseResume: () => void;
  onRestartSimulation: () => void;
  onSpeedChange: (speed: number) => void;
  onModeChange: (mode: 'animated' | 'instant') => void;
  onClearLogs: () => void;
  onResetAll: () => void;
}

const QUICK_EXAMPLES = [
  'generate mandelbrot',
  'generate julia',
  'generate barnsley_fern',
  'generate mandelbulb',
  'generate quaternion_julia',
  'z = sin(z) + c',
  'z = z^3 + c',
  'set iterations 500',
];

export const CommandConsole: React.FC<CommandConsoleProps> = ({
  logs,
  simulation,
  onExecuteCommand,
  onStopSimulation,
  onPauseResume,
  onRestartSimulation,
  onSpeedChange,
  onModeChange,
  onClearLogs,
  onResetAll,
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const suggestions = useMemo(() => getAutocompleteSuggestions(input, 6), [input]);

  const submitCommand = (rawText?: string) => {
    const cmd = (rawText ?? input).trim();
    if (!cmd) return;
    setHistory((prev) => [cmd, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setShowSuggestions(false);
    if (!rawText) setInput('');
    onExecuteCommand(cmd);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'Tab') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setInput(suggestions[0]);
        setShowSuggestions(false);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const progressPct =
    simulation.totalSteps > 0
      ? Math.min(100, Math.round((simulation.currentStep / simulation.totalSteps) * 100))
      : 100;

  return (
    <section className="border-t border-white/10 bg-zinc-950/95 backdrop-blur-xl flex flex-col shrink-0 z-20">
      {/* Simulation Progress & Controls Strip (Always visible) */}
      <div className="px-4 py-2 border-b border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <span className="text-cyan-400 font-mono">&gt;_</span>
            <span>Console</span>
            <span className="text-[10px] text-zinc-400">{isOpen ? '▼' : '▲'}</span>
          </button>

          <div className="hidden md:flex items-center gap-2 text-[11px] truncate">
            <span className="text-zinc-500">Formula:</span>
            <span className="font-mono text-cyan-300 font-medium truncate max-w-[220px]">
              {simulation.formula}
            </span>
            <span className="text-zinc-600">•</span>
            <span className="text-zinc-400 truncate max-w-[220px]">{simulation.transformation}</span>
          </div>
        </div>

        {/* Simulation Playback Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Progress indicator */}
          <div className="flex items-center gap-2">
            <div className="w-24 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-zinc-300 w-16 text-right">
              {simulation.currentStep}/{simulation.totalSteps}
            </span>
          </div>

          {simulation.intermediateText && (
            <span className="hidden xl:inline-block font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-white/5 text-amber-300">
              {simulation.intermediateText}
            </span>
          )}

          {/* Animated vs Instant Toggle */}
          <button
            type="button"
            onClick={() => onModeChange(simulation.mode === 'animated' ? 'instant' : 'animated')}
            className={`px-2 py-1 rounded text-[10px] font-semibold border cursor-pointer transition-all ${
              simulation.mode === 'animated'
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Toggle between animated progressive simulation and instant rendering"
          >
            {simulation.mode === 'animated' ? '▶ Animated' : '⚡ Instant'}
          </button>

          {/* Pause / Resume */}
          <button
            type="button"
            onClick={onPauseResume}
            disabled={!simulation.isRunning && !simulation.isPaused}
            className="px-2 py-1 rounded text-[10px] font-semibold bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-white/10 text-zinc-200 cursor-pointer"
          >
            {simulation.isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>

          {/* Restart */}
          <button
            type="button"
            onClick={onRestartSimulation}
            className="px-2 py-1 rounded text-[10px] font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 cursor-pointer"
          >
            ↻ Restart
          </button>

          {/* Speed selector */}
          <select
            value={simulation.speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="px-1.5 py-1 rounded bg-zinc-900 border border-white/10 text-[10px] font-mono text-zinc-200 cursor-pointer"
            title="Simulation speed"
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </div>
      </div>

      {/* Expanded Console Drawer */}
      {isOpen && (
        <div className="flex flex-col gap-2 px-4 py-2.5 max-h-52">
          {/* Quick Example Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
            <span className="text-[10px] text-zinc-500 uppercase tracking-wider shrink-0">Try:</span>
            {QUICK_EXAMPLES.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => submitCommand(cmd)}
                className="px-2 py-0.5 rounded-md bg-zinc-900/90 hover:bg-purple-950/50 border border-white/10 hover:border-purple-500/40 font-mono text-[10px] text-zinc-300 hover:text-white shrink-0 cursor-pointer transition-colors"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Output Log */}
          <div className="flex-1 min-h-[56px] max-h-24 overflow-y-auto rounded-lg bg-zinc-900/60 border border-white/5 px-3 py-1.5 font-mono text-[11px] flex flex-col gap-0.5">
            {logs.length === 0 ? (
              <div className="text-zinc-500">
                Type a command (e.g. <span className="text-cyan-400">generate mandelbrot</span>,{' '}
                <span className="text-cyan-400">set dimension 3</span>, or{' '}
                <span className="text-cyan-400">z = sin(z) + c</span>) and press Enter.
              </div>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex items-start gap-2 ${
                    entry.kind === 'error'
                      ? 'text-rose-400'
                      : entry.kind === 'success'
                        ? 'text-emerald-400'
                        : entry.kind === 'command'
                          ? 'text-cyan-300'
                          : 'text-zinc-400'
                  }`}
                >
                  <span className="text-zinc-600 shrink-0">[{entry.timestamp}]</span>
                  <span className="break-all">{entry.text}</span>
                </div>
              ))
            )}
          </div>

          {/* Command Input Row + Autocomplete */}
          <div className="relative flex items-center gap-2">
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute bottom-full left-0 mb-1 w-full max-w-md rounded-lg bg-zinc-900 border border-white/15 shadow-2xl overflow-hidden z-30">
                {suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setInput(sug);
                      setShowSuggestions(false);
                      inputRef.current?.focus();
                    }}
                    className="w-full text-left px-3 py-1.5 font-mono text-xs text-zinc-200 hover:bg-purple-600/30 border-b border-white/5 last:border-b-0 cursor-pointer"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 focus-within:border-cyan-500/60">
              <span className="font-mono text-xs text-cyan-400 font-bold">&gt;</span>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 120)}
                onKeyDown={handleKeyDown}
                placeholder='Enter command or formula (e.g. "generate julia", "z = sin(z) + c", "set zoom 2.5")...'
                className="flex-1 bg-transparent text-xs font-mono text-zinc-100 placeholder-zinc-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => submitCommand()}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-xs font-semibold text-white cursor-pointer shadow-md"
            >
              Run
            </button>
            <button
              type="button"
              onClick={onStopSimulation}
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={onResetAll}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-zinc-300 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
