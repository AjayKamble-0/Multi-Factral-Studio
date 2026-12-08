import React, { useState } from 'react';
import type { ParsedFormula } from '../../command/FormulaInterpreter';
import type { Dimension } from '../../engines/dimensions';
import type { FractalParams } from '../../engines/types';
import {
  VECTOR_COMPATIBLE_ALGORITHMS,
  exportConfigJSON,
  exportCurrentCanvasPNG,
  exportHighResPNG,
  exportVectorSVG,
} from '../../utils/exportUtils';
import {
  type SavedPreset,
  deleteSavedPreset,
  loadSavedPresets,
  renameSavedPreset,
  saveNewPreset,
} from '../../utils/presetStorage';
import { encodeConfigToShareUrl } from '../../utils/urlShare';

interface ExportShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  dimension: Dimension;
  algorithmId: string;
  params: FractalParams;
  activeFormula: ParsedFormula | null;
  onLoadPreset: (preset: SavedPreset) => void;
}

export const ExportShareModal: React.FC<ExportShareModalProps> = ({
  isOpen,
  onClose,
  dimension,
  algorithmId,
  params,
  activeFormula,
  onLoadPreset,
}) => {
  const [tab, setTab] = useState<'export' | 'presets' | 'share'>('export');
  const [hiResW, setHiResW] = useState(1920);
  const [hiResH, setHiResH] = useState(1080);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [presets, setPresets] = useState<SavedPreset[]>(() => loadSavedPresets());
  const [newPresetName, setNewPresetName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  if (!isOpen) return null;

  const isVectorCompatible = !activeFormula && VECTOR_COMPATIBLE_ALGORITHMS.has(algorithmId);
  const snapshot = {
    version: 1,
    dimension,
    algorithmId,
    params,
    customFormula: activeFormula?.normalized ?? null,
  };

  const shareResult = encodeConfigToShareUrl(snapshot);

  const handleSavePreset = () => {
    const updated = saveNewPreset(
      newPresetName || `${algorithmId} (${dimension.toUpperCase()})`,
      dimension,
      algorithmId,
      params,
      activeFormula?.normalized ?? null,
    );
    setPresets(updated);
    setNewPresetName('');
    setStatusMsg({ kind: 'ok', text: 'Preset saved to browser LocalStorage.' });
  };

  const handleCopyShareUrl = async () => {
    if (!shareResult.ok) {
      setStatusMsg({ kind: 'err', text: shareResult.error });
      return;
    }
    try {
      await navigator.clipboard.writeText(shareResult.url);
      setStatusMsg({ kind: 'ok', text: 'Share link copied to clipboard!' });
    } catch {
      setStatusMsg({ kind: 'err', text: 'Clipboard access blocked. Copy the URL manually below.' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-zinc-900 border border-white/15 shadow-2xl overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-zinc-950/60">
          <h2 className="text-sm font-bold tracking-tight text-white">
            Export, Saved Presets &amp; Sharing
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-zinc-950/30 text-xs font-semibold">
          {(['export', 'presets', 'share'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setStatusMsg(null);
              }}
              className={`py-2.5 capitalize cursor-pointer transition-colors ${
                tab === t
                  ? 'text-cyan-300 border-b-2 border-cyan-400 bg-cyan-500/10'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t === 'presets' ? `Presets (${presets.length})` : t === 'share' ? 'Share URL' : 'Export'}
            </button>
          ))}
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[70vh] overflow-y-auto text-xs">
          {statusMsg && (
            <div
              className={`px-3 py-2 rounded-lg border ${
                statusMsg.kind === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {tab === 'export' && (
            <div className="flex flex-col gap-4">
              {/* Quick PNG */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-950/50 border border-white/10">
                <div>
                  <div className="font-semibold text-zinc-100">Viewport PNG</div>
                  <div className="text-[11px] text-zinc-400">Instant snapshot of current canvas</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ok = exportCurrentCanvasPNG(`fractal-${algorithmId}.png`);
                    setStatusMsg(
                      ok
                        ? { kind: 'ok', text: 'PNG exported.' }
                        : { kind: 'err', text: 'No active canvas found to export.' },
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                >
                  Download PNG
                </button>
              </div>

              {/* High-Resolution PNG */}
              <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-zinc-950/50 border border-white/10">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-zinc-100">High-Resolution PNG</div>
                    <div className="text-[11px] text-zinc-400">
                      Configurable offscreen render dimensions
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {[
                      [1920, 1080, '1080p'],
                      [2560, 1440, '1440p'],
                      [3840, 2160, '4K'],
                    ].map(([w, h, lbl]) => (
                      <button
                        key={String(lbl)}
                        type="button"
                        onClick={() => {
                          setHiResW(Number(w));
                          setHiResH(Number(h));
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                          hiResW === w && hiResH === h
                            ? 'border-purple-500 bg-purple-500/20 text-purple-200'
                            : 'border-white/10 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    value={hiResW}
                    onChange={(e) => setHiResW(Math.max(320, Math.min(7680, Number(e.target.value))))}
                    className="w-24 px-2 py-1 rounded bg-zinc-900 border border-white/10 font-mono"
                  />
                  <span className="text-zinc-500">×</span>
                  <input
                    type="number"
                    min={240}
                    max={4320}
                    value={hiResH}
                    onChange={(e) => setHiResH(Math.max(240, Math.min(4320, Number(e.target.value))))}
                    className="w-24 px-2 py-1 rounded bg-zinc-900 border border-white/10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const ok = exportHighResPNG(
                        dimension,
                        algorithmId,
                        params,
                        hiResW,
                        hiResH,
                        activeFormula,
                        `fractal-${algorithmId}-${hiResW}x${hiResH}.png`,
                      );
                      setStatusMsg(
                        ok
                          ? { kind: 'ok', text: `Rendered and exported ${hiResW}×${hiResH} PNG.` }
                          : { kind: 'err', text: 'High-res PNG export failed.' },
                      );
                    }}
                    className="ml-auto px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer"
                  >
                    Render &amp; Export
                  </button>
                </div>
              </div>

              {/* Vector SVG */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-950/50 border border-white/10">
                <div className="pr-3">
                  <div className="font-semibold text-zinc-100">Vector SVG</div>
                  <div className="text-[11px] text-zinc-400">
                    {isVectorCompatible
                      ? 'True mathematical SVG paths/polygons available'
                      : 'Raster/ray-marched algorithm — SVG vector export not applicable'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isVectorCompatible}
                  onClick={() => {
                    const res = exportVectorSVG(algorithmId, `fractal-${algorithmId}.svg`);
                    setStatusMsg(
                      res.ok
                        ? { kind: 'ok', text: 'Vector SVG exported.' }
                        : { kind: 'err', text: res.error ?? 'SVG export unavailable.' },
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold shrink-0 cursor-pointer"
                >
                  Download SVG
                </button>
              </div>

              {/* JSON Config */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-950/50 border border-white/10">
                <div>
                  <div className="font-semibold text-zinc-100">Configuration JSON</div>
                  <div className="text-[11px] text-zinc-400">
                    Dimension, algorithm, parameters, palette &amp; viewport
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    exportConfigJSON(snapshot, `fractal-${algorithmId}-config.json`);
                    setStatusMsg({ kind: 'ok', text: 'JSON configuration exported.' });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-zinc-100 font-semibold cursor-pointer"
                >
                  Export JSON
                </button>
              </div>
            </div>
          )}

          {tab === 'presets' && (
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Name current configuration..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/15 text-zinc-100 placeholder-zinc-500"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                >
                  Save Preset
                </button>
              </div>

              {presets.length === 0 ? (
                <div className="py-6 text-center text-zinc-500">
                  No saved presets yet. Save your current view above!
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {presets.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-xl bg-zinc-950/60 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        {renamingId === p.id ? (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="flex-1 px-2 py-0.5 rounded bg-zinc-900 border border-cyan-500/40 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setPresets(renameSavedPreset(p.id, renameDraft));
                                setRenamingId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-cyan-600 text-white text-[10px] cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold text-zinc-100 truncate">{p.name}</div>
                            <div className="text-[10px] text-zinc-400 font-mono">
                              {p.dimension.toUpperCase()} • {p.algorithmId} • zoom {p.params.zoom.toFixed(1)}×
                            </div>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadPreset(p);
                            onClose();
                          }}
                          className="px-2 py-1 rounded bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 text-purple-200 cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameDraft(p.name);
                          }}
                          className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresets(deleteSavedPreset(p.id))}
                          className="px-2 py-1 rounded bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'share' && (
            <div className="flex flex-col gap-3">
              <p className="text-[11px] text-zinc-400">
                Shareable links encode your current dimension, algorithm, parameters, palette, and
                viewport directly in the URL (4 KB max payload).
              </p>
              {shareResult.ok ? (
                <>
                  <textarea
                    readOnly
                    rows={3}
                    value={shareResult.url}
                    className="w-full p-2.5 rounded-lg bg-zinc-950 border border-white/15 font-mono text-[11px] text-cyan-300 resize-none"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-zinc-500">
                      Payload size: {shareResult.length} / 4096 chars
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyShareUrl}
                      className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                    >
                      Copy Share Link
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-300">
                  {shareResult.error}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
