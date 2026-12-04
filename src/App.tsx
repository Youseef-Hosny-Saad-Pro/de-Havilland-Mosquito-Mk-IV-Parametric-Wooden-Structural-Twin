import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ComponentTree } from './components/ComponentTree';
import { ExportModal } from './components/ExportModal';
import { type InspectorTab, PropertiesPanel } from './components/PropertiesPanel';
import { ReferenceModal } from './components/ReferenceModal';
import { ScreenshotModal } from './components/ScreenshotModal';
import { StatusBar } from './components/StatusBar';
import { TopToolbar } from './components/TopToolbar';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { buildCameraPresets } from './core/cameraPresets';
import { resolveComponentVisual } from './core/componentVisibility';
import { triggerDownloadBlob } from './core/exportManager';
import { loadExternalModelFile } from './core/externalModelLoader';
import { validateAircraftGeometry } from './core/geometryValidator';
import { buildAircraftAssembly } from './core/structuralReconstructor';
import {
  type AircraftAssemblyData,
  type CameraPresetId,
  type CutawayState,
  DEFAULT_AIRCRAFT_CONFIG,
  DEFAULT_CUTAWAY_STATE,
  DEFAULT_RENDER_SETTINGS,
  type GeometryValidationReport,
  type MaterialId,
  type MaterialOverride,
  type ParametricAircraftConfig,
  type RenderSettings,
  type ViewingMode,
} from './types/aircraft';

export default function App() {
  const viewportRef = useRef<Viewport3DHandle | null>(null);

  const [assembly, setAssembly] = useState<AircraftAssemblyData>(() =>
    buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG)
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(['wing_port_main_spar']);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [isolatedIds, setIsolatedIds] = useState<string[] | null>(null);
  const [cutaway, setCutaway] = useState<CutawayState>(DEFAULT_CUTAWAY_STATE);
  const [renderSettings, setRenderSettings] = useState<RenderSettings>(DEFAULT_RENDER_SETTINGS);
  const [materialOverrides, setMaterialOverrides] = useState<
    Partial<Record<MaterialId, MaterialOverride>>
  >({});

  const presets = useMemo(() => buildCameraPresets(assembly.config), [assembly.config]);
  const [activePresetId, setActivePresetId] = useState<CameraPresetId>('01');
  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? presets[0],
    [presets, activePresetId]
  );

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspect');
  const [validationReport, setValidationReport] = useState<GeometryValidationReport | null>(() =>
    validateAircraftGeometry(buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG))
  );

  const [exportOpen, setExportOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const selectedComponents = useMemo(
    () => assembly.components.filter((c) => selectedIds.includes(c.id)),
    [assembly.components, selectedIds]
  );

  const visibleComponentCount = useMemo(() => {
    let count = 0;
    for (const c of assembly.components) {
      const ov = materialOverrides[c.materialId];
      if (resolveComponentVisual(c, cutaway, hiddenIds, isolatedIds, ov?.opacity).visible) {
        count++;
      }
    }
    return count;
  }, [assembly.components, cutaway, hiddenIds, isolatedIds, materialOverrides]);

  const handleSelectComponent = useCallback((id: string | null, additive: boolean) => {
    if (!id) {
      if (!additive) setSelectedIds([]);
      return;
    }
    setSelectedIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleSelectAndFocus = useCallback((id: string) => {
    setSelectedIds([id]);
    setInspectorTab('inspect');
    // Ensure component is visible if hidden
    setHiddenIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    viewportRef.current?.focusComponent(id);
  }, []);

  const handleToggleVisibility = useCallback((ids: string[], forceVisible?: boolean) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      const shouldShow =
        forceVisible !== undefined ? forceVisible : ids.some((id) => next.has(id));
      for (const id of ids) {
        if (shouldShow) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }, []);

  const handleIsolateSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    setIsolatedIds(selectedIds);
    setCutaway((prev) => ({
      ...prev,
      viewMode: selectedIds.length === 1 ? 'component' : 'group',
    }));
  }, [selectedIds]);

  const handleRestoreAssembly = useCallback(() => {
    setHiddenIds(new Set());
    setIsolatedIds(null);
    setCutaway(DEFAULT_CUTAWAY_STATE);
  }, []);

  const handleChangeViewingMode = useCallback(
    (mode: ViewingMode) => {
      setIsolatedIds(null);
      setCutaway((prev) => {
        if (mode === 'exploded') {
          return {
            ...prev,
            viewMode: 'exploded',
            explodeIntensity: Math.max(0.6, prev.explodeIntensity),
          };
        }
        if (mode === 'complete') {
          return {
            ...prev,
            viewMode: 'complete',
            explodeIntensity: 0,
          };
        }
        return {
          ...prev,
          viewMode: mode,
          explodeIntensity: 0,
        };
      });
      if (mode === 'exploded') {
        const p8 = presets.find((p) => p.id === '08');
        if (p8) {
          setActivePresetId('08');
          viewportRef.current?.flyToPreset(p8);
        }
      }
    },
    [presets]
  );

  const handleSelectPreset = useCallback(
    (id: CameraPresetId) => {
      setActivePresetId(id);
      const p = presets.find((item) => item.id === id);
      if (!p) return;

      if (id === '08') {
        setCutaway((prev) => ({
          ...prev,
          viewMode: 'exploded',
          explodeIntensity: Math.max(0.65, prev.explodeIntensity),
        }));
      } else if (id === '07') {
        setCutaway((prev) => ({
          ...prev,
          viewMode: 'complete',
          explodeIntensity: 0,
          fuselagePortSkin: false,
          sandwichOuterVisible: true,
          sandwichCoreVisible: true,
          sandwichInnerVisible: true,
          sandwichExplode: Math.max(0.28, prev.sandwichExplode),
        }));
        setSelectedIds(['sandwich_balsa_core']);
        setInspectorTab('cutaway');
      } else if (cutaway.viewMode === 'exploded') {
        setCutaway((prev) => ({
          ...prev,
          viewMode: 'complete',
          explodeIntensity: 0,
        }));
      }

      viewportRef.current?.flyToPreset(p);
    },
    [presets, cutaway.viewMode]
  );

  const handleRebuildParametric = useCallback(
    (nextConfig: ParametricAircraftConfig) => {
      const nextAssembly = buildAircraftAssembly(nextConfig);
      setAssembly(nextAssembly);
      setValidationReport(validateAircraftGeometry(nextAssembly));
      showToast(`Rebuilt ${nextAssembly.components.length} structural components.`);
    },
    [showToast]
  );

  const handleRunValidation = useCallback(() => {
    const report = validateAircraftGeometry(assembly);
    setValidationReport(report);
    setInspectorTab('validate');
  }, [assembly]);

  const handleUpdateMaterialOverride = useCallback(
    (id: MaterialId, patch: MaterialOverride | null) => {
      setMaterialOverrides((prev) => {
        const next = { ...prev };
        if (patch === null) delete next[id];
        else next[id] = patch;
        return next;
      });
    },
    []
  );

  const handleSaveProject = useCallback(() => {
    const project = {
      version: 1,
      savedAt: new Date().toISOString(),
      config: assembly.config,
      cutaway,
      renderSettings,
      activePresetId,
    };
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    triggerDownloadBlob(blob, 'AeroTimber_Mosquito_Project.json');
    showToast('Saved project configuration JSON.');
  }, [assembly.config, cutaway, renderSettings, activePresetId, showToast]);

  const handleLoadProjectFile = useCallback(
    async (file: File) => {
      try {
        const res = await loadExternalModelFile(file);
        if (res.assembly) {
          setAssembly(res.assembly);
          setSelectedIds([res.assembly.components[0]?.id].filter(Boolean));
          setHiddenIds(new Set());
          setIsolatedIds(null);
          setValidationReport(validateAircraftGeometry(res.assembly));
          showToast(`Loaded external geometry: ${file.name}`);
        } else if (res.config) {
          const nextAsm = buildAircraftAssembly(res.config);
          setAssembly(nextAsm);
          setValidationReport(validateAircraftGeometry(nextAsm));
          showToast(`Loaded project parameters from ${file.name}`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load file.');
      }
    },
    [showToast]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#EDF0F4] text-slate-900 overflow-hidden">
      <TopToolbar
        viewingMode={cutaway.viewMode}
        onChangeViewingMode={handleChangeViewingMode}
        presets={presets}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onResetCamera={() => viewportRef.current?.resetCamera()}
        renderSettings={renderSettings}
        onUpdateRenderSettings={(patch) =>
          setRenderSettings((prev) => ({ ...prev, ...patch }))
        }
        onOpenCutawayTab={() => setInspectorTab('cutaway')}
        onRunValidation={handleRunValidation}
        validationReport={validationReport}
        onOpenScreenshot={() => setCaptureOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onSaveProject={handleSaveProject}
        onLoadProjectFile={handleLoadProjectFile}
        onOpenReference={() => setReferenceOpen(true)}
      />

      <main className="flex-1 flex min-h-0 overflow-hidden relative">
        <ComponentTree
          assembly={assembly}
          selectedIds={selectedIds}
          hiddenIds={hiddenIds}
          isolatedIds={isolatedIds}
          cutaway={cutaway}
          onSelectComponent={(id, add) => handleSelectComponent(id, add)}
          onToggleVisibility={handleToggleVisibility}
          onIsolateSelection={handleIsolateSelection}
          onRestoreAssembly={handleRestoreAssembly}
          onFocusComponent={handleSelectAndFocus}
        />

        <section
          aria-label="3D Structural Viewport"
          className="flex-1 min-w-0 h-full relative"
        >
          <Viewport3D
            ref={viewportRef}
            assembly={assembly}
            selectedIds={selectedIds}
            hiddenIds={hiddenIds}
            isolatedIds={isolatedIds}
            cutaway={cutaway}
            renderSettings={renderSettings}
            materialOverrides={materialOverrides}
            activePreset={activePreset}
            onSelectComponent={handleSelectComponent}
          />

          {toastMsg && (
            <div className="pointer-events-none absolute top-3 right-3 px-3 py-1.5 rounded border border-slate-300 bg-white/95 text-xs font-medium text-slate-800 shadow-sm z-30">
              {toastMsg}
            </div>
          )}
        </section>

        <PropertiesPanel
          activeTab={inspectorTab}
          onChangeTab={setInspectorTab}
          assembly={assembly}
          selectedComponents={selectedComponents}
          cutaway={cutaway}
          onUpdateCutaway={(patch) => setCutaway((prev) => ({ ...prev, ...patch }))}
          renderSettings={renderSettings}
          onUpdateRenderSettings={(patch) =>
            setRenderSettings((prev) => ({ ...prev, ...patch }))
          }
          materialOverrides={materialOverrides}
          onUpdateMaterialOverride={handleUpdateMaterialOverride}
          onRebuildParametric={handleRebuildParametric}
          validationReport={validationReport}
          onRunValidation={handleRunValidation}
          onSelectAndFocus={handleSelectAndFocus}
          onFocusSandwichPreset={() => handleSelectPreset('07')}
        />
      </main>

      <StatusBar
        aircraftName={assembly.config.aircraftName}
        totalComponents={assembly.components.length}
        visibleComponents={visibleComponentCount}
        selectedNames={selectedComponents.map((c) => c.name)}
        viewingMode={cutaway.viewMode}
        validationReport={validationReport}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        assembly={assembly}
        cutaway={cutaway}
        selectedIds={selectedIds}
        exportGLB={(ids) => {
          if (!viewportRef.current) throw new Error('Viewport unavailable');
          return viewportRef.current.exportGLBBlob(ids);
        }}
      />

      <ScreenshotModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        presets={presets}
        captureSingle={(w, h) => {
          if (!viewportRef.current) throw new Error('Viewport unavailable');
          return viewportRef.current.captureScreenshotBlob(w, h);
        }}
        captureBatch={(p, w, h, onProg) => {
          if (!viewportRef.current) throw new Error('Viewport unavailable');
          return viewportRef.current.captureBatchPresetsZip(p, w, h, onProg);
        }}
      />

      <ReferenceModal
        open={referenceOpen}
        onClose={() => setReferenceOpen(false)}
      />
    </div>
  );
}
