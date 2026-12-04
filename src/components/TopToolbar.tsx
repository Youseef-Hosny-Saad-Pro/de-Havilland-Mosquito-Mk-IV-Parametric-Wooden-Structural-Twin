import React, { useRef } from 'react';
import {
  Box,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Tag,
} from 'lucide-react';
import type {
  BackgroundTheme,
  CameraPreset,
  CameraPresetId,
  GeometryValidationReport,
  ProjectionMode,
  RenderMode,
  RenderSettings,
  ViewingMode,
} from '../types/aircraft';

interface TopToolbarProps {
  viewingMode: ViewingMode;
  onChangeViewingMode: (mode: ViewingMode) => void;
  presets: CameraPreset[];
  activePresetId: CameraPresetId;
  onSelectPreset: (id: CameraPresetId) => void;
  onResetCamera: () => void;
  renderSettings: RenderSettings;
  onUpdateRenderSettings: (patch: Partial<RenderSettings>) => void;
  onOpenCutawayTab: () => void;
  onRunValidation: () => void;
  validationReport: GeometryValidationReport | null;
  onOpenScreenshot: () => void;
  onOpenExport: () => void;
  onSaveProject: () => void;
  onLoadProjectFile: (file: File) => void;
  onOpenReference: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  viewingMode,
  onChangeViewingMode,
  presets,
  activePresetId,
  onSelectPreset,
  onResetCamera,
  renderSettings,
  onUpdateRenderSettings,
  onOpenCutawayTab,
  onRunValidation,
  validationReport,
  onOpenScreenshot,
  onOpenExport,
  onSaveProject,
  onLoadProjectFile,
  onOpenReference,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="h-11 shrink-0 bg-white border-b border-slate-300 px-2 flex items-center justify-between gap-1 overflow-x-auto">
      {/* Left: Brand & Project Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="flex items-center gap-1.5 pr-1.5 border-r border-slate-200">
          <div className="w-6 h-6 rounded bg-amber-700 text-white flex items-center justify-center text-[11px] font-bold">
            AT
          </div>
          <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
            AeroTimber
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.stl,.obj"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadProjectFile(f);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Load saved project JSON or custom STL/OBJ mesh"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-600" />
          <span>Load</span>
        </button>

        <button
          type="button"
          onClick={onSaveProject}
          className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Save current project configuration"
        >
          <Save className="w-3.5 h-3.5 text-slate-600" />
          <span>Save</span>
        </button>

        <button
          type="button"
          onClick={onOpenReference}
          className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="View attached Mosquito wooden construction reference diagram"
        >
          <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
          <span>Ref</span>
        </button>
      </div>

      {/* Center: Viewing Mode, Cutaway, Camera Presets & Render Options */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Viewing Mode Segmented Control */}
        <div
          className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200 shrink-0"
          role="group"
          aria-label="Structural Viewing Mode"
        >
          {(
            [
              { id: 'complete', label: 'Cutaway' },
              { id: 'skeleton', label: 'Skeleton' },
              { id: 'external', label: 'External' },
              { id: 'exploded', label: 'Exploded' },
            ] as { id: ViewingMode; label: string }[]
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeViewingMode(m.id)}
              className={`h-6 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewingMode === m.id
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCutawayTab}
          className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Skin Removal, Cutaway & Sandwich Laminate controls"
        >
          <Scissors className="w-3.5 h-3.5 text-amber-700" />
          <span>Skin</span>
        </button>

        {/* Camera Presets 01-08 */}
        <div className="flex items-center gap-1 shrink-0">
          <label htmlFor="camera-preset-select" className="sr-only">
            Structural Camera Preset
          </label>
          <select
            id="camera-preset-select"
            value={activePresetId}
            onChange={(e) => onSelectPreset(e.target.value as CameraPresetId)}
            className="h-7 w-[148px] px-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-800 cursor-pointer"
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} – {p.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onResetCamera}
            aria-label="Reset Camera View"
            title="Reset camera to active preset"
            className="h-7 w-7 rounded border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Rendering Controls */}
        <div className="flex items-center gap-1 border-l border-slate-200 pl-1 shrink-0">
          <label htmlFor="render-mode-select" className="sr-only">
            Rendering Mode
          </label>
          <select
            id="render-mode-select"
            value={renderSettings.renderMode}
            onChange={(e) =>
              onUpdateRenderSettings({ renderMode: e.target.value as RenderMode })
            }
            className="h-7 w-[96px] px-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-800 cursor-pointer"
            title="3D Surface / Edge Rendering Mode"
          >
            <option value="surface_edges">Surface + Edges</option>
            <option value="surface">Shaded Surface</option>
            <option value="wireframe">Wireframe</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                projection:
                  renderSettings.projection === 'perspective'
                    ? 'orthographic'
                    : 'perspective',
              } as { projection: ProjectionMode })
            }
            className={`h-7 px-1.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              renderSettings.projection === 'orthographic'
                ? 'bg-amber-50 border-amber-400 text-amber-900'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Perspective / Orthographic Projection"
          >
            <Box className="w-3 h-3" />
            <span>{renderSettings.projection === 'orthographic' ? 'Ortho' : 'Persp'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({ showAnnotations: !renderSettings.showAnnotations })
            }
            className={`h-7 px-1.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              renderSettings.showAnnotations
                ? 'bg-amber-50 border-amber-400 text-amber-900'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle structural callout annotations"
          >
            <Tag className="w-3 h-3" />
            <span>Labels</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({ showAxes: !renderSettings.showAxes })
            }
            className={`h-7 px-1.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              renderSettings.showAxes
                ? 'bg-slate-100 border-slate-400 text-slate-900'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle 3D coordinate axes"
          >
            <Sliders className="w-3 h-3" />
            <span>Axes</span>
          </button>

          <label htmlFor="bg-theme-select" className="sr-only">
            Viewport Theme
          </label>
          <select
            id="bg-theme-select"
            value={renderSettings.bgTheme}
            onChange={(e) =>
              onUpdateRenderSettings({ bgTheme: e.target.value as BackgroundTheme })
            }
            className="h-7 w-[88px] px-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-800 cursor-pointer"
            title="Viewport Background Theme"
          >
            <option value="studio_light">Studio Light</option>
            <option value="blueprint_slate">Blueprint Slate</option>
            <option value="hangar_warm">Timber Hangar</option>
            <option value="dark_cad">Dark CAD</option>
          </select>
        </div>
      </div>

      {/* Right: Validate, Screenshot & Export */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onRunValidation}
          className={`h-7 px-1.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
            validationReport?.overallStatus === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
          }`}
          title="Run geometry & structural topology validation"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
          <span>Validate</span>
        </button>

        <button
          type="button"
          onClick={onOpenScreenshot}
          className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Capture high-res technical screenshots & batch 8 presets"
        >
          <Camera className="w-3.5 h-3.5 text-slate-600" />
          <span>Capture</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="h-7 px-2 rounded bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Export STL, VTP, VTM, OBJ/MTL, or GLB 3D assembly"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
void Eye;
void Layers;
