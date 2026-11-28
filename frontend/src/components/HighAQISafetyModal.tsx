import React, { useEffect, useRef } from 'react';
import { ShieldAlert, X, ShieldCheck, Wind } from 'lucide-react';

interface HighAQISafetyModalProps {
  isOpen: boolean;
  city: string;
  naqi: number;
  category: string;
  onClose: () => void;
}

const SAFETY_STEPS = [
  'Wear a fitted N95 / FFP2 mask whenever stepping outdoors (cuts inhaled PM2.5 by ~85%).',
  'Keep all exterior windows and balcony doors sealed; place a damp cloth/mat at door gaps.',
  'Cancel early-morning walks, jogging, and outdoor play for children, seniors, and asthma patients.',
  'Run HEPA purifiers on medium/high or wet-mop floors instead of dry sweeping; avoid agarbatti & mosquito coils.',
];

export const HighAQISafetyModal: React.FC<HighAQISafetyModalProps> = ({
  isOpen,
  city,
  naqi,
  category,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="high-aqi-safety-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={modalRef} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-red-500/60 bg-white dark:bg-[#12151E] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-red-600 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-red-600 dark:text-red-400">
                High-Pollution Health Advisory · NAQI {naqi} ({category})
              </span>
              <h2 id="high-aqi-safety-title" className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                Immediate Safety Measures for {city}
              </h2>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Dismiss safety measures"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="space-y-2.5">
          {SAFETY_STEPS.map((step, i) => (
            <li
              key={i}
              className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08] flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
            >
              <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>{step}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <Wind className="h-3.5 w-3.5 text-teal-500" /> Based on CPCB &amp; EPA smoke guidance
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-xs font-semibold transition"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

export default HighAQISafetyModal;
