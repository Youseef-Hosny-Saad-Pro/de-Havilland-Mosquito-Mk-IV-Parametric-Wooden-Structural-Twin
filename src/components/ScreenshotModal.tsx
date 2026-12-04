import JSZip from 'jszip';
import React, { useState } from 'react';
import { Camera, Images, X } from 'lucide-react';
import { triggerDownloadBlob } from '../core/exportManager';
import type { CameraPreset } from '../types/aircraft';

interface ScreenshotModalProps {
  open: boolean;
  onClose: () => void;
  presets: CameraPreset[];
  captureSingle: (w: number, h: number) => Promise<Blob>;
  captureBatch: (
    presets: CameraPreset[],
    w: number,
    h: number,
    onProgress?: (idx: number, total: number, title: string) => void
  ) => Promise<{ name: string; blob: Blob }[]>;
}

const RESOLUTIONS = [
  { id: '1080p', label: '1920 × 1080 (Full HD)', w: 1920, h: 1080 },
  { id: '1440p', label: '2560 × 1440 (QHD)', w: 2560, h: 1440 },
  { id: '4k', label: '3840 × 2160 (4K UHD)', w: 3840, h: 2160 },
  { id: 'custom', label: 'Custom Resolution', w: 1600, h: 1000 },
];

export const ScreenshotModal: React.FC<ScreenshotModalProps> = ({
  open,
  onClose,
  presets,
  captureSingle,
  captureBatch,
}) => {
  const [resId, setResId] = useState('1080p');
  const [customW, setCustomW] = useState(1600);
  const [customH, setCustomH] = useState(1000);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  if (!open) return null;

  const selected = RESOLUTIONS.find((r) => r.id === resId) ?? RESOLUTIONS[0];
  const width = resId === 'custom' ? Math.max(320, Math.min(4096, customW)) : selected.w;
  const height = resId === 'custom' ? Math.max(240, Math.min(4096, customH)) : selected.h;

  const handleSingle = async () => {
    setBusy(true);
    setProgress(`Rendering ${width} × ${height} image...`);
    try {
      const blob = await captureSingle(width, height);
      triggerDownloadBlob(blob, `Aircraft_Wooden_Structure_${width}x${height}.png`);
      setProgress(`Saved ${width} × ${height} technical render.`);
    } catch (err) {
      setProgress(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBatch = async () => {
    setBusy(true);
    setProgress('Starting batch render of all 8 camera presets...');
    try {
      const files = await captureBatch(presets, width, height, (idx, total, title) => {
        setProgress(`Rendering preset ${idx}/${total}: ${title}`);
      });
      const zip = new JSZip();
      const folder = zip.folder('Aircraft_Wooden_Structure/Screenshots');
      for (const f of files) {
        folder?.file(f.name, f.blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerDownloadBlob(zipBlob, `Aircraft_Wooden_Structure_8_Presets_${width}x${height}.zip`);
      setProgress('Downloaded all 8 structural preset renders in ZIP archive.');
    } catch (err) {
      setProgress(err instanceof Error ? err.message : 'Batch capture failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-modal-title"
    >
      <div className="bg-white border border-slate-300 rounded-lg shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 id="capture-modal-title" className="text-sm font-semibold text-slate-900">
            Technical Screenshot & Batch Renderer
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Capture Dialog"
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="res-preset-select" className="font-semibold text-slate-800 block">
              Output Resolution
            </label>
            <select
              id="res-preset-select"
              value={resId}
              onChange={(e) => setResId(e.target.value)}
              className="w-full h-8 px-2 border border-slate-300 rounded bg-white text-slate-800"
            >
              {RESOLUTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {resId === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 block mb-1">Width (px)</label>
                <input
                  type="number"
                  value={customW}
                  min={320}
                  max={4096}
                  onChange={(e) => setCustomW(Number(e.target.value) || 1600)}
                  className="w-full h-8 px-2 border border-slate-300 rounded font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Height (px)</label>
                <input
                  type="number"
                  value={customH}
                  min={240}
                  max={4096}
                  onChange={(e) => setCustomH(Number(e.target.value) || 1000)}
                  className="w-full h-8 px-2 border border-slate-300 rounded font-mono tabular-nums"
                />
              </div>
            </div>
          )}

          <p className="text-slate-600 leading-relaxed">
            Batch rendering automatically captures all 8 structural camera presets (including Wing Cross-Section, Wooden Sandwich Laminate, and Exploded Assembly) with descriptive filenames.
          </p>

          {progress && (
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-700">
              {progress}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSingle}
            className="h-8 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Capture Current View</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBatch}
            className="h-8 px-3.5 rounded bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Images className="w-3.5 h-3.5" />
            <span>Batch Render All 8</span>
          </button>
        </div>
      </div>
    </div>
  );
};
