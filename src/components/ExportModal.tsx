import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  buildOBJMTLZipBlob,
  buildVTMZipBlob,
  type ExportFormat,
  type ExportScope,
  filterComponentsForScope,
  serializeBinarySTL,
  serializeComponentToVTP,
  triggerDownloadBlob,
} from '../core/exportManager';
import type { AircraftAssemblyData, CutawayState } from '../types/aircraft';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  assembly: AircraftAssemblyData;
  cutaway: CutawayState;
  selectedIds: string[];
  exportGLB: (componentIds?: string[]) => Promise<Blob>;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  assembly,
  cutaway,
  selectedIds,
  exportGLB,
}) => {
  const [scope, setScope] = useState<ExportScope>('skeleton');
  const [format, setFormat] = useState<ExportFormat>('stl');
  const [applyExploded, setApplyExploded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const targetComps = filterComponentsForScope(assembly, scope, selectedIds);

  const handleExport = async () => {
    if (targetComps.length === 0) {
      setStatusMsg('No components match the selected export scope.');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    const activeCutaway = applyExploded
      ? { ...cutaway, viewMode: 'exploded' as const, explodeIntensity: Math.max(0.55, cutaway.explodeIntensity) }
      : { ...cutaway, viewMode: 'complete' as const, explodeIntensity: 0 };

    try {
      const prefix = `mosquito_${scope}`;
      if (format === 'stl') {
        const buf = serializeBinarySTL(targetComps, activeCutaway);
        triggerDownloadBlob(new Blob([buf], { type: 'model/stl' }), `${prefix}.stl`);
      } else if (format === 'obj') {
        const zipBlob = await buildOBJMTLZipBlob(targetComps, activeCutaway);
        triggerDownloadBlob(zipBlob, `${prefix}_obj_mtl.zip`);
      } else if (format === 'vtp') {
        const vtpXml = serializeComponentToVTP(targetComps[0], activeCutaway);
        triggerDownloadBlob(
          new Blob([vtpXml], { type: 'application/xml' }),
          `${targetComps[0].id}.vtp`
        );
      } else if (format === 'vtm') {
        const zipBlob = await buildVTMZipBlob(targetComps, activeCutaway);
        triggerDownloadBlob(zipBlob, `${prefix}_vtk_multiblock.zip`);
      } else if (format === 'glb') {
        const glbBlob = await exportGLB(targetComps.map((c) => c.id));
        triggerDownloadBlob(glbBlob, `${prefix}.glb`);
      } else if (format === 'json') {
        const payload = JSON.stringify(
          {
            config: assembly.config,
            cutaway,
            exportedAt: new Date().toISOString(),
            componentCount: targetComps.length,
          },
          null,
          2
        );
        triggerDownloadBlob(
          new Blob([payload], { type: 'application/json' }),
          `${prefix}_project.json`
        );
      }
      setStatusMsg(`Exported ${targetComps.length} structural components (${format.toUpperCase()}).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white border border-slate-300 rounded-lg shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 id="export-modal-title" className="text-sm font-semibold text-slate-900">
            Export 3D Structural Assembly
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export Dialog"
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="export-scope" className="font-semibold text-slate-800 block">
              Assembly Scope
            </label>
            <select
              id="export-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as ExportScope)}
              className="w-full h-8 px-2 border border-slate-300 rounded bg-white text-slate-800"
            >
              <option value="skeleton">Wooden Internal Skeleton Only</option>
              <option value="complete">Complete Aircraft Assembly</option>
              <option value="wing">Wing Structural Assembly Only</option>
              <option value="fuselage">Fuselage & Sandwich Laminate Only</option>
              <option value="tail">Horizontal & Vertical Tail Assembly</option>
              <option value="selected" disabled={selectedIds.length === 0}>
                Selected Components ({selectedIds.length})
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-800">3D File Format</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'stl', label: 'STL (Binary)' },
                  { id: 'obj', label: 'OBJ + MTL' },
                  { id: 'glb', label: 'GLB (glTF)' },
                  { id: 'vtm', label: 'VTM MultiBlock' },
                  { id: 'vtp', label: 'VTP PolyData' },
                  { id: 'json', label: 'Project JSON' },
                ] as { id: ExportFormat; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormat(f.id)}
                  className={`h-8 px-2 rounded border font-medium cursor-pointer ${
                    format === f.id
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={applyExploded}
              onChange={(e) => setApplyExploded(e.target.checked)}
              className="accent-amber-700"
            />
            <span>Apply Exploded Assembly Offsets to Exported Geometry</span>
          </label>

          <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-600 tabular-nums">
            Ready to export <strong>{targetComps.length}</strong> structural components.
          </div>

          {statusMsg && (
            <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={busy || targetComps.length === 0}
            onClick={handleExport}
            className="h-8 px-3.5 rounded bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{busy ? 'Exporting...' : 'Download Export'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
