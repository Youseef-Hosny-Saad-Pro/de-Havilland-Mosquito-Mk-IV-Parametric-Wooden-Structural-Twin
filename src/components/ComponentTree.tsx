import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  AircraftAssemblyData,
  CutawayState,
  StructuralComponentSpec,
} from '../types/aircraft';
import { resolveComponentVisual } from '../core/componentVisibility';

interface ComponentTreeProps {
  assembly: AircraftAssemblyData;
  selectedIds: string[];
  hiddenIds: Set<string>;
  isolatedIds: string[] | null;
  cutaway: CutawayState;
  onSelectComponent: (id: string, additive: boolean) => void;
  onToggleVisibility: (ids: string[], forceVisible?: boolean) => void;
  onIsolateSelection: () => void;
  onRestoreAssembly: () => void;
  onFocusComponent: (id: string) => void;
}

export const ComponentTree: React.FC<ComponentTreeProps> = ({
  assembly,
  selectedIds,
  hiddenIds,
  isolatedIds,
  cutaway,
  onSelectComponent,
  onToggleVisibility,
  onIsolateSelection,
  onRestoreAssembly,
  onFocusComponent,
}) => {
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const compMap = useMemo(() => {
    const map = new Map<string, StructuralComponentSpec>();
    for (const c of assembly.components) map.set(c.id, c);
    return map;
  }, [assembly]);

  const query = search.trim().toLowerCase();

  const toggleCollapse = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isCompVisible = (comp: StructuralComponentSpec) =>
    resolveComponentVisual(comp, cutaway, hiddenIds, isolatedIds).visible;

  const renderComponentRow = (comp: StructuralComponentSpec, indentLevel: number) => {
    if (
      query &&
      !comp.name.toLowerCase().includes(query) &&
      !comp.subCategory.toLowerCase().includes(query)
    ) {
      return null;
    }

    const isSelected = selectedIds.includes(comp.id);
    const vis = isCompVisible(comp);

    return (
      <div
        key={comp.id}
        className={`group flex items-center justify-between gap-1 py-1 pr-2 text-xs rounded transition-colors ${
          isSelected
            ? 'bg-amber-50 text-amber-950 font-medium border border-amber-300'
            : 'text-slate-700 hover:bg-slate-100 border border-transparent'
        }`}
        style={{ paddingLeft: `${indentLevel * 12 + 6}px` }}
      >
        <button
          type="button"
          onClick={(e) => onSelectComponent(comp.id, e.ctrlKey || e.metaKey || e.shiftKey)}
          onDoubleClick={() => onFocusComponent(comp.id)}
          className="flex-1 text-left truncate cursor-pointer py-0.5"
          title={`${comp.name} — ${comp.subCategory} (Double-click to focus)`}
        >
          <span className={vis ? '' : 'text-slate-400 line-through'}>{comp.name}</span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onFocusComponent(comp.id)}
            aria-label={`Focus camera on ${comp.name}`}
            title="Focus camera"
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            <Crosshair className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onToggleVisibility([comp.id])}
            aria-label={`${vis ? 'Hide' : 'Show'} ${comp.name}`}
            title={vis ? 'Hide component' : 'Show component'}
            className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            {vis ? <Eye className="w-3.5 h-3.5 text-slate-700" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside
      aria-label="Structural Component Explorer"
      className="w-64 shrink-0 bg-white border-r border-slate-300 flex flex-col h-full overflow-hidden"
    >
      <div className="p-3 border-b border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-900 tracking-tight">
            Structural Explorer
          </h2>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {assembly.components.length} parts
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ribs, spars, frames..."
            aria-label="Filter structural components"
            className="w-full h-8 pl-8 pr-2 text-xs bg-slate-50 border border-slate-300 rounded focus:outline-none focus:border-amber-600"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onIsolateSelection}
            disabled={selectedIds.length === 0}
            className="flex-1 h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-medium text-slate-700 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            Isolate Selected
          </button>
          <button
            type="button"
            onClick={onRestoreAssembly}
            className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Restore complete assembly visibility"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restore</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-1.5 py-1 text-[11px] font-semibold text-slate-500">
          Aircraft Assembly
        </div>

        {assembly.tree.map((group) => {
          const groupComps = group.childrenIds
            .map((id) => compMap.get(id))
            .filter((c): c is StructuralComponentSpec => Boolean(c));

          const visibleCount = groupComps.filter(isCompVisible).length;
          const allGroupVisible = visibleCount === groupComps.length;
          const isCollapsed = Boolean(collapsedGroups[group.id]) && !query;

          // Check if search matches anything in this group
          const hasMatch =
            !query ||
            group.label.toLowerCase().includes(query) ||
            groupComps.some(
              (c) =>
                c.name.toLowerCase().includes(query) ||
                c.subCategory.toLowerCase().includes(query)
            );
          if (!hasMatch) return null;

          return (
            <div key={group.id} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 px-1 py-1 rounded hover:bg-slate-100">
                <button
                  type="button"
                  onClick={() => toggleCollapse(group.id)}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-800 flex-1 text-left truncate cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span className="truncate">{group.label}</span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {visibleCount}/{groupComps.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleVisibility(group.childrenIds, !allGroupVisible)
                    }
                    aria-label={`${allGroupVisible ? 'Hide' : 'Show'} ${group.label}`}
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    {visibleCount > 0 ? (
                      <Eye className="w-3.5 h-3.5 text-slate-700" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="space-y-0.5">
                  {group.subGroups && group.subGroups.length > 0
                    ? group.subGroups.map((sg) => {
                        const sgComps = sg.childrenIds
                          .map((id) => compMap.get(id))
                          .filter((c): c is StructuralComponentSpec => Boolean(c));
                        const sgCollapsed = Boolean(collapsedGroups[sg.id]) && !query;
                        const sgAnyVisible = sgComps.some(isCompVisible);
                        const sgMatch =
                          !query ||
                          sg.label.toLowerCase().includes(query) ||
                          sgComps.some((c) => c.name.toLowerCase().includes(query));
                        if (!sgMatch) return null;

                        return (
                          <div key={sg.id} className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1 pl-4 pr-1 py-0.5 rounded hover:bg-slate-50">
                              <button
                                type="button"
                                onClick={() => toggleCollapse(sg.id)}
                                className="flex items-center gap-1 text-[11px] font-medium text-slate-600 flex-1 text-left truncate cursor-pointer"
                              >
                                {sgCollapsed ? (
                                  <ChevronRight className="w-3 h-3 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3 h-3 shrink-0" />
                                )}
                                <span className="truncate">{sg.label}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleVisibility(sg.childrenIds, !sgAnyVisible)
                                }
                                aria-label={`${sgAnyVisible ? 'Hide' : 'Show'} ${sg.label}`}
                                className="p-0.5 rounded hover:bg-slate-200 cursor-pointer"
                              >
                                {sgAnyVisible ? (
                                  <Eye className="w-3 h-3 text-slate-600" />
                                ) : (
                                  <EyeOff className="w-3 h-3 text-slate-400" />
                                )}
                              </button>
                            </div>
                            {!sgCollapsed &&
                              sgComps.map((c) => renderComponentRow(c, 2))}
                          </div>
                        );
                      })
                    : groupComps.map((c) => renderComponentRow(c, 1))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
