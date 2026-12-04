import React from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type {
  GeometryValidationReport,
  ViewingMode,
} from '../types/aircraft';

interface StatusBarProps {
  aircraftName: string;
  totalComponents: number;
  visibleComponents: number;
  selectedNames: string[];
  viewingMode: ViewingMode;
  validationReport: GeometryValidationReport | null;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  aircraftName,
  totalComponents,
  visibleComponents,
  selectedNames,
  viewingMode,
  validationReport,
}) => {
  const modeLabel: Record<ViewingMode, string> = {
    complete: 'Cutaway Assembly',
    external: 'External Aircraft',
    skeleton: 'Wooden Internal Skeleton',
    group: 'Isolated Group',
    component: 'Isolated Component',
    exploded: 'Exploded Assembly',
  };

  return (
    <footer className="h-7 shrink-0 bg-white border-t border-slate-300 px-3 flex items-center justify-between gap-4 text-[11px] text-slate-600 overflow-hidden">
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-medium text-slate-800 truncate">{aircraftName}</span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <span className="tabular-nums whitespace-nowrap">
          Components: <strong className="font-medium text-slate-900">{visibleComponents}</strong> / {totalComponents} visible
        </span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <span className="truncate">
          Selected:{' '}
          <strong className="font-medium text-slate-900">
            {selectedNames.length === 0
              ? 'None'
              : selectedNames.length === 1
              ? selectedNames[0]
              : `${selectedNames.length} components`}
          </strong>
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="whitespace-nowrap">
          Mode: <strong className="font-medium text-slate-900">{modeLabel[viewingMode]}</strong>
        </span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          {!validationReport ? (
            <>
              <Info className="w-3.5 h-3.5 text-slate-400" />
              <span>Validation: Not Run</span>
            </>
          ) : validationReport.overallStatus === 'error' ? (
            <>
              <XCircle className="w-3.5 h-3.5 text-red-600" />
              <span className="text-red-700 font-medium">
                Geometry: {validationReport.errorCount} Errors
              </span>
            </>
          ) : validationReport.overallStatus === 'warning' ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-amber-800 font-medium">
                Geometry: {validationReport.passCount} Pass · {validationReport.warningCount} Warnings
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-emerald-800 font-medium">
                Geometry: {validationReport.passCount} Checks Passed
              </span>
            </>
          )}
        </span>
      </div>
    </footer>
  );
};
