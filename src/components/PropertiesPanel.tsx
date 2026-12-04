import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Layers,
  RefreshCw,
  Ruler,
  Scissors,
  Sliders,
  XCircle,
} from 'lucide-react';
import { measureComponent } from '../core/measurementEngine';
import { MATERIAL_CATALOG } from '../materials/woodMaterials';
import type {
  AircraftAssemblyData,
  CutawayState,
  ExplodeAxis,
  GeometryValidationReport,
  MaterialId,
  MaterialOverride,
  ParametricAircraftConfig,
  RenderSettings,
  StructuralComponentSpec,
} from '../types/aircraft';
import { DEFAULT_AIRCRAFT_CONFIG } from '../types/aircraft';

export type InspectorTab = 'inspect' | 'cutaway' | 'parametric' | 'validate';

interface PropertiesPanelProps {
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  assembly: AircraftAssemblyData;
  selectedComponents: StructuralComponentSpec[];
  cutaway: CutawayState;
  onUpdateCutaway: (patch: Partial<CutawayState>) => void;
  renderSettings: RenderSettings;
  onUpdateRenderSettings: (patch: Partial<RenderSettings>) => void;
  materialOverrides: Partial<Record<MaterialId, MaterialOverride>>;
  onUpdateMaterialOverride: (id: MaterialId, patch: MaterialOverride | null) => void;
  onRebuildParametric: (nextConfig: ParametricAircraftConfig) => void;
  validationReport: GeometryValidationReport | null;
  onRunValidation: () => void;
  onSelectAndFocus: (componentId: string) => void;
  onFocusSandwichPreset: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  activeTab,
  onChangeTab,
  assembly,
  selectedComponents,
  cutaway,
  onUpdateCutaway,
  renderSettings,
  onUpdateRenderSettings,
  materialOverrides,
  onUpdateMaterialOverride,
  onRebuildParametric,
  validationReport,
  onRunValidation,
  onSelectAndFocus,
  onFocusSandwichPreset,
}) => {
  const primary = selectedComponents[0] ?? null;

  const measurement = useMemo(() => {
    if (!primary) return null;
    return measureComponent(primary, assembly.config);
  }, [primary, assembly.config]);

  const [draftConfig, setDraftConfig] = useState<ParametricAircraftConfig>(assembly.config);

  useEffect(() => {
    setDraftConfig(assembly.config);
  }, [assembly.config]);

  const compNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of assembly.components) m.set(c.id, c.name);
    return m;
  }, [assembly]);

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'inspect', label: 'Inspect', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'cutaway', label: 'Cutaway', icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'parametric', label: 'Params', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'validate', label: 'Validate', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  ];

  const activeMatMeta = primary ? MATERIAL_CATALOG[primary.materialId] : null;
  const activeMatOverride = primary ? materialOverrides[primary.materialId] : undefined;

  return (
    <aside
      aria-label="Component Properties and Structural Tools"
      className="w-[300px] shrink-0 bg-white border-l border-slate-300 flex flex-col h-full overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`h-10 px-1 flex items-center justify-center gap-1 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'border-amber-700 text-amber-900 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* ================= INSPECT TAB ================= */}
        {activeTab === 'inspect' && (
          <>
            {!primary || !measurement ? (
              <div className="p-4 rounded border border-slate-200 bg-slate-50 text-xs text-slate-600 space-y-2">
                <div className="font-semibold text-slate-800">
                  No Structural Member Selected
                </div>
                <p className="leading-relaxed">
                  Click any wooden spar, rib, stringer, fuselage frame, or sandwich laminate layer in the 3D viewport or Structural Explorer to inspect its geometry, dimensions, and material.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1 pb-3 border-b border-slate-200">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                      {primary.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onSelectAndFocus(primary.id)}
                      title="Focus camera on selected component"
                      aria-label="Focus camera on selected component"
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-50 text-slate-600 shrink-0 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>{primary.subCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-800 font-medium">
                      {primary.provenance === 'parametric_reconstructed'
                        ? 'Inferred Parametric Model'
                        : 'Original Reference Geometry'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {primary.description}
                  </p>
                  <div className="text-[11px] font-mono text-slate-600 pt-0.5">
                    {primary.stationInfo}
                  </div>
                </div>

                {/* Geometric Measurements */}
                <div className="space-y-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Geometric Measurements
                    </h4>
                    <span className="text-[10px] text-slate-500">Mesh Derived</span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    <div className="text-slate-500">Major Length</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.length.toFixed(3)} m
                    </div>

                    <div className="text-slate-500">Width</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.width.toFixed(3)} m
                    </div>

                    <div className="text-slate-500">Thickness / Depth</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.thickness.toFixed(3)} m
                    </div>

                    <div className="text-slate-500">Surface Area</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.surfaceArea.toFixed(3)} m²
                    </div>

                    <div className="text-slate-500">Volume</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.volume.toFixed(4)} m³
                    </div>

                    <div className="text-slate-500">Vertices / Tris</div>
                    <div className="font-mono tabular-nums text-right text-slate-900">
                      {measurement.vertexCount.toLocaleString()} /{' '}
                      {measurement.triangleCount.toLocaleString()}
                    </div>

                    <div className="text-slate-500">Center (X,Y,Z)</div>
                    <div className="font-mono tabular-nums text-right text-slate-900 text-[11px]">
                      {measurement.position.map((v) => v.toFixed(2)).join(', ')}
                    </div>

                    <div className="text-slate-500">Orientation</div>
                    <div className="text-right text-slate-800 text-[11px]">
                      {measurement.orientationDesc}
                    </div>
                  </div>

                  <div className="pt-1">
                    <div className="text-[11px] text-slate-500 mb-1">
                      Bounding Box (Min → Max m)
                    </div>
                    <div className="font-mono text-[10px] bg-slate-50 border border-slate-200 rounded p-1.5 text-slate-700 tabular-nums">
                      [{measurement.boundingBox.min.map((v) => v.toFixed(2)).join(', ')}] → [
                      {measurement.boundingBox.max.map((v) => v.toFixed(2)).join(', ')}]
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={renderSettings.showBoundingBox}
                        onChange={(e) =>
                          onUpdateRenderSettings({ showBoundingBox: e.target.checked })
                        }
                        className="accent-amber-700"
                      />
                      <span>Show Selection Bounding Box</span>
                    </label>
                  </div>
                </div>

                {/* Wing or Fuselage Specific Engineering Metrics */}
                {measurement.wingMetrics && (
                  <div className="space-y-1.5 pb-3 border-b border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Wing Structural Metrics
                    </h4>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <div className="text-slate-500">Wingspan</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.wingMetrics.wingSpan.toFixed(2)} m
                      </div>
                      <div className="text-slate-500">Mean Rib Spacing</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.wingMetrics.ribSpacing.toFixed(3)} m
                      </div>
                      <div className="text-slate-500">Main / Aft Spar</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.wingMetrics.mainSparPercent}% /{' '}
                        {measurement.wingMetrics.aftSparPercent}% c
                      </div>
                      <div className="text-slate-500">Root / Tip Chord</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.wingMetrics.rootChord.toFixed(2)} /{' '}
                        {measurement.wingMetrics.tipChord.toFixed(2)} m
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Airfoil: {measurement.wingMetrics.airfoilCode}
                    </div>
                  </div>
                )}

                {measurement.fuselageMetrics && (
                  <div className="space-y-1.5 pb-3 border-b border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Fuselage Station Metrics
                    </h4>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <div className="text-slate-500">Length</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.fuselageMetrics.fuselageLength.toFixed(2)} m
                      </div>
                      <div className="text-slate-500">Frame Spacing</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.fuselageMetrics.frameSpacing.toFixed(3)} m
                      </div>
                      <div className="text-slate-500">Frames / Bulkheads</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.fuselageMetrics.frameCount} /{' '}
                        {measurement.fuselageMetrics.bulkheadCount}
                      </div>
                      <div className="text-slate-500">Max Cross Section</div>
                      <div className="font-mono tabular-nums text-right">
                        {measurement.fuselageMetrics.maxCrossSection}
                      </div>
                    </div>
                  </div>
                )}

                {/* Connected Structural Elements */}
                {primary.connectedIds.length > 0 && (
                  <div className="space-y-1.5 pb-3 border-b border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Connected Members ({primary.connectedIds.length})
                    </h4>
                    <div className="flex flex-wrap gap-1">
                      {primary.connectedIds.map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => onSelectAndFocus(cid)}
                          className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] text-slate-700 cursor-pointer"
                        >
                          {compNameMap.get(cid) ?? cid}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Wooden Material Editor */}
                {activeMatMeta && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-800">
                        Wooden Material Appearance
                      </h4>
                      {activeMatOverride && (
                        <button
                          type="button"
                          onClick={() => onUpdateMaterialOverride(primary.materialId, null)}
                          className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="text-xs font-medium text-slate-700">
                      {activeMatMeta.label}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {activeMatMeta.specDescription}
                    </div>

                    <div className="grid grid-cols-2 gap-2 items-center pt-1">
                      <label htmlFor="mat-color-input" className="text-xs text-slate-600">
                        Tint Color
                      </label>
                      <div className="flex items-center justify-end gap-2">
                        <input
                          id="mat-color-input"
                          type="color"
                          value={activeMatOverride?.color ?? activeMatMeta.defaultColor}
                          onChange={(e) =>
                            onUpdateMaterialOverride(primary.materialId, {
                              ...activeMatOverride,
                              color: e.target.value,
                            })
                          }
                          className="w-8 h-6 border border-slate-300 rounded cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Surface Roughness</span>
                        <span className="font-mono tabular-nums">
                          {(activeMatOverride?.roughness ?? activeMatMeta.defaultRoughness).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.01}
                        aria-label="Material Surface Roughness"
                        value={activeMatOverride?.roughness ?? activeMatMeta.defaultRoughness}
                        onChange={(e) =>
                          onUpdateMaterialOverride(primary.materialId, {
                            ...activeMatOverride,
                            roughness: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-amber-700 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Component Opacity</span>
                        <span className="font-mono tabular-nums">
                          {Math.round((activeMatOverride?.opacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        aria-label="Component Opacity"
                        value={activeMatOverride?.opacity ?? 1}
                        onChange={(e) =>
                          onUpdateMaterialOverride(primary.materialId, {
                            ...activeMatOverride,
                            opacity: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-amber-700 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">Wood Grain Scale</span>
                        <span className="font-mono tabular-nums">
                          {renderSettings.textureScale.toFixed(1)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={4}
                        step={0.25}
                        aria-label="Wood Grain Texture Scale"
                        value={renderSettings.textureScale}
                        onChange={(e) =>
                          onUpdateRenderSettings({ textureScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-amber-700 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ================= CUTAWAY & EXPLODE TAB ================= */}
        {activeTab === 'cutaway' && (
          <div className="space-y-4">
            {/* External Skin Controls */}
            <div className="space-y-2.5 pb-3 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  External Skin & Cutaway
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCutaway({
                        viewMode: 'complete',
                        wingPortUpperSkin: false,
                        wingPortLowerSkin: false,
                        wingStbdUpperSkin: true,
                        wingStbdLowerSkin: true,
                        fuselagePortSkin: false,
                        fuselageTopSkin: false,
                        fuselageStbdSkin: true,
                        tailSkin: false,
                        skinGlobalOpacity: 0.92,
                      })
                    }
                    className="px-1.5 py-0.5 text-[11px] rounded border border-slate-300 hover:bg-slate-50 cursor-pointer"
                  >
                    Cutaway
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCutaway({
                        viewMode: 'skeleton',
                      })
                    }
                    className="px-1.5 py-0.5 text-[11px] rounded border border-slate-300 hover:bg-slate-50 cursor-pointer"
                  >
                    Hide All
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">External Skin Opacity</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(cutaway.skinGlobalOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  aria-label="External Skin Opacity"
                  value={cutaway.skinGlobalOpacity}
                  onChange={(e) =>
                    onUpdateCutaway({
                      viewMode: 'complete',
                      skinGlobalOpacity: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1 text-xs">
                {(
                  [
                    ['wingPortUpperSkin', 'Port Wing Upper'],
                    ['wingPortLowerSkin', 'Port Wing Lower'],
                    ['wingStbdUpperSkin', 'Stbd Wing Upper'],
                    ['wingStbdLowerSkin', 'Stbd Wing Lower'],
                    ['fuselagePortSkin', 'Fuselage Port Side'],
                    ['fuselageTopSkin', 'Fuselage Top Crown'],
                    ['fuselageStbdSkin', 'Fuselage Stbd Side'],
                    ['tailSkin', 'Empennage Skin'],
                  ] as [keyof CutawayState, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 bg-slate-50/70 hover:bg-slate-100 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(cutaway[key])}
                      onChange={(e) =>
                        onUpdateCutaway({
                          viewMode: 'complete',
                          [key]: e.target.checked,
                        })
                      }
                      className="accent-amber-700"
                    />
                    <span className="truncate text-[11px]">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Exploded Assembly Controls */}
            <div className="space-y-2.5 pb-3 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Exploded Structural View
                </h3>
                {cutaway.explodeIntensity > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCutaway({ viewMode: 'complete', explodeIntensity: 0 })
                    }
                    className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                  >
                    Collapse
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">Explode Separation</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(cutaway.explodeIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  aria-label="Exploded View Intensity"
                  value={cutaway.explodeIntensity}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateCutaway({
                      explodeIntensity: val,
                      viewMode: val > 0.01 ? 'exploded' : 'complete',
                    });
                  }}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-4 gap-1">
                {(['radial', 'vertical', 'spanwise', 'longitudinal'] as ExplodeAxis[]).map(
                  (ax) => (
                    <button
                      key={ax}
                      type="button"
                      onClick={() => onUpdateCutaway({ explodeAxis: ax })}
                      className={`h-7 rounded border text-[11px] capitalize cursor-pointer ${
                        cutaway.explodeAxis === ax
                          ? 'bg-amber-50 border-amber-400 text-amber-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {ax === 'longitudinal' ? 'Long.' : ax}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Dedicated Wooden Sandwich Skin Inspector (Ply-Balsa-Plywood Laminate) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-700" />
                  <h3 className="text-xs font-semibold text-slate-900">
                    Wooden Sandwich Skin
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onFocusSandwichPreset}
                  className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-[11px] font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Close-Up 07
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Aft monocoque Ply–Balsa–Plywood laminate construction. Toggle, separate, or adjust transparency of all three layers independently.
              </p>

              <div className="space-y-1.5 text-xs">
                <label className="flex items-center justify-between px-2 py-1.5 rounded border border-slate-200 bg-slate-50 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cutaway.sandwichOuterVisible}
                      onChange={(e) =>
                        onUpdateCutaway({ sandwichOuterVisible: e.target.checked })
                      }
                      className="accent-amber-700"
                    />
                    <span>1. Outer Plywood Layer</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {assembly.config.sandwichOuterPlyMm.toFixed(1)} mm
                  </span>
                </label>

                <label className="flex items-center justify-between px-2 py-1.5 rounded border border-slate-200 bg-slate-50 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cutaway.sandwichCoreVisible}
                      onChange={(e) =>
                        onUpdateCutaway({ sandwichCoreVisible: e.target.checked })
                      }
                      className="accent-amber-700"
                    />
                    <span>2. Balsa Wood Core</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {assembly.config.sandwichBalsaCoreMm.toFixed(1)} mm
                  </span>
                </label>

                <label className="flex items-center justify-between px-2 py-1.5 rounded border border-slate-200 bg-slate-50 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cutaway.sandwichInnerVisible}
                      onChange={(e) =>
                        onUpdateCutaway({ sandwichInnerVisible: e.target.checked })
                      }
                      className="accent-amber-700"
                    />
                    <span>3. Inner Plywood Layer</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {assembly.config.sandwichInnerPlyMm.toFixed(1)} mm
                  </span>
                </label>
              </div>

              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">Layer Separation</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(cutaway.sandwichExplode * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  aria-label="Sandwich Layer Explode"
                  value={cutaway.sandwichExplode}
                  onChange={(e) =>
                    onUpdateCutaway({ sandwichExplode: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">Laminate Transparency</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(cutaway.sandwichOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  aria-label="Sandwich Laminate Opacity"
                  value={cutaway.sandwichOpacity}
                  onChange={(e) =>
                    onUpdateCutaway({ sandwichOpacity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= PARAMETRIC TAB ================= */}
        {activeTab === 'parametric' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded border border-amber-200 bg-amber-50/70 text-[11px] text-amber-950 leading-relaxed">
              <strong>Parametric Structural Reconstruction:</strong> Values below generate an approximate internal wooden skeleton from the Mosquito external planform. Not verified engineering design specs.
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-slate-800 pt-1">Wing Geometry</div>
              <ParamNumberRow
                label="Wingspan (m)"
                value={draftConfig.wingSpan}
                min={10}
                max={22}
                step={0.25}
                onChange={(v) => setDraftConfig({ ...draftConfig, wingSpan: v })}
              />
              <ParamNumberRow
                label="Root Chord (m)"
                value={draftConfig.wingRootChord}
                min={1.8}
                max={4.5}
                step={0.05}
                onChange={(v) => setDraftConfig({ ...draftConfig, wingRootChord: v })}
              />
              <ParamNumberRow
                label="Tip Chord (m)"
                value={draftConfig.wingTipChord}
                min={0.6}
                max={2.2}
                step={0.05}
                onChange={(v) => setDraftConfig({ ...draftConfig, wingTipChord: v })}
              />
              <ParamNumberRow
                label="Main Spar (% chord)"
                value={Math.round(draftConfig.mainSparChordRatio * 100)}
                min={20}
                max={42}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, mainSparChordRatio: v / 100 })
                }
              />
              <ParamNumberRow
                label="Aft Spar (% chord)"
                value={Math.round(draftConfig.aftSparChordRatio * 100)}
                min={54}
                max={78}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, aftSparChordRatio: v / 100 })
                }
              />
              <ParamNumberRow
                label="Main Ribs (per wing)"
                value={draftConfig.wingMainRibCount}
                min={6}
                max={26}
                step={1}
                onChange={(v) =>
                  setDraftConfig({
                    ...draftConfig,
                    wingMainRibCount: Math.round(v),
                    wingLeRibCount: Math.round(v),
                  })
                }
              />
              <ParamNumberRow
                label="Stub Ribs (per wing)"
                value={draftConfig.wingStubRibCount}
                min={3}
                max={14}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, wingStubRibCount: Math.round(v) })
                }
              />
              <ParamNumberRow
                label="Wing Stringers / Surf"
                value={draftConfig.wingStringerCount}
                min={2}
                max={10}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, wingStringerCount: Math.round(v) })
                }
              />
              <ParamNumberRow
                label="Rib Thickness (mm)"
                value={Math.round(draftConfig.ribThickness * 1000)}
                min={12}
                max={55}
                step={2}
                onChange={(v) => setDraftConfig({ ...draftConfig, ribThickness: v / 1000 })}
              />

              <div className="font-semibold text-slate-800 pt-2 border-t border-slate-200">
                Fuselage & Empennage
              </div>
              <ParamNumberRow
                label="Fuselage Length (m)"
                value={draftConfig.fuselageLength}
                min={8}
                max={16}
                step={0.1}
                onChange={(v) => setDraftConfig({ ...draftConfig, fuselageLength: v })}
              />
              <ParamNumberRow
                label="Fuselage Frames"
                value={draftConfig.fuselageFrameCount}
                min={6}
                max={24}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, fuselageFrameCount: Math.round(v) })
                }
              />
              <ParamNumberRow
                label="Fuselage Stringers"
                value={draftConfig.fuselageStringerCount}
                min={8}
                max={24}
                step={2}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, fuselageStringerCount: Math.round(v) })
                }
              />
              <ParamNumberRow
                label="H-Stab Ribs (per side)"
                value={draftConfig.hStabRibCount}
                min={4}
                max={14}
                step={1}
                onChange={(v) =>
                  setDraftConfig({ ...draftConfig, hStabRibCount: Math.round(v) })
                }
              />
              <ParamNumberRow
                label="V-Stab / Rudder Ribs"
                value={draftConfig.vStabRibCount}
                min={3}
                max={12}
                step={1}
                onChange={(v) =>
                  setDraftConfig({
                    ...draftConfig,
                    vStabRibCount: Math.round(v),
                    rudderRibCount: Math.round(v),
                  })
                }
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => onRebuildParametric(draftConfig)}
                className="flex-1 h-8 px-3 rounded bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Rebuild Structure</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftConfig(DEFAULT_AIRCRAFT_CONFIG);
                  onRebuildParametric(DEFAULT_AIRCRAFT_CONFIG);
                }}
                className="h-8 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* ================= VALIDATE TAB ================= */}
        {activeTab === 'validate' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Geometry Validation Report
              </h3>
              <button
                type="button"
                onClick={onRunValidation}
                className="h-7 px-2.5 rounded bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium cursor-pointer"
              >
                Run Checks
              </button>
            </div>

            {!validationReport ? (
              <div className="p-3 rounded border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Click <strong>Run Checks</strong> to inspect mesh integrity, manifold edges, spar-rib connectivity, and airfoil envelope constraints.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="p-2 rounded border border-emerald-200 bg-emerald-50">
                    <div className="text-sm font-semibold text-emerald-800 tabular-nums">
                      {validationReport.passCount}
                    </div>
                    <div className="text-[10px] text-emerald-700">Passed</div>
                  </div>
                  <div className="p-2 rounded border border-amber-200 bg-amber-50">
                    <div className="text-sm font-semibold text-amber-800 tabular-nums">
                      {validationReport.warningCount}
                    </div>
                    <div className="text-[10px] text-amber-700">Warnings</div>
                  </div>
                  <div className="p-2 rounded border border-red-200 bg-red-50">
                    <div className="text-sm font-semibold text-red-800 tabular-nums">
                      {validationReport.errorCount}
                    </div>
                    <div className="text-[10px] text-red-700">Errors</div>
                  </div>
                </div>

                <div className="p-2 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-600 leading-relaxed">
                  {validationReport.disclaimer}
                </div>

                <div className="space-y-1.5">
                  {validationReport.issues.map((issue) => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() =>
                        issue.componentId && onSelectAndFocus(issue.componentId)
                      }
                      className="w-full text-left p-2 rounded border border-slate-200 hover:border-amber-400 bg-white space-y-0.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                          {issue.severity === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : issue.severity === 'warning' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          )}
                          <span className="truncate">{issue.checkName}</span>
                        </span>
                      </div>
                      {issue.componentName && (
                        <div className="text-[11px] font-medium text-slate-600 pl-5">
                          {issue.componentName}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500 pl-5">
                        {issue.message}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

interface ParamNumberRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

const ParamNumberRow: React.FC<ParamNumberRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-2">
    <label className="text-slate-600 truncate">{label}</label>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) {
          onChange(Math.max(min, Math.min(max, parsed)));
        }
      }}
      className="w-20 h-7 px-2 text-right font-mono tabular-nums text-xs border border-slate-300 rounded bg-white focus:outline-none focus:border-amber-600"
    />
  </div>
);
