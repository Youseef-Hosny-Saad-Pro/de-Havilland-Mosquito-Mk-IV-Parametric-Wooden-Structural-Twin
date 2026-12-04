import React from 'react';
import { X } from 'lucide-react';

interface ReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

export const ReferenceModal: React.FC<ReferenceModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reference-modal-title"
    >
      <div className="bg-white border border-slate-300 rounded-lg shadow-xl w-full max-w-4xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="reference-modal-title" className="text-sm font-semibold text-slate-900">
              Structural Reference Diagram — Traditional Wooden Aircraft Construction
            </h2>
            <p className="text-[11px] text-slate-500">
              Terminology & structural layout basis for the 3D parametric reconstruction
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reference Diagram"
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-slate-50 flex justify-center">
          <img
            src="/assets/aistudio/Wood_mosqitues_92b0eaf2.png"
            alt="Wooden Mosquito aircraft internal structural cutaway reference diagram"
            className="max-h-[72vh] w-auto object-contain rounded border border-slate-200 bg-white"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    </div>
  );
};
