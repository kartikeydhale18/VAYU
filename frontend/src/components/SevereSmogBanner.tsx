import React from 'react';
import { AlertOctagon, ShieldCheck, Flame } from 'lucide-react';

interface SevereSmogBannerProps {
  isDemo?: boolean;
}

export const SevereSmogBanner: React.FC<SevereSmogBannerProps> = ({ isDemo = false }) => {
  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-red-50 border border-red-300 text-red-950 dark:bg-red-950/50 dark:border-red-500/40 dark:text-red-50 shadow-lg animate-smog">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-red-100 border border-red-300 text-red-700 dark:bg-red-500/20 dark:border-red-500/40 dark:text-red-400 rounded-xl shrink-0">
            <AlertOctagon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-wide uppercase text-red-800 dark:text-red-300">
                Severe Smog Emergency Active
              </h3>
              {isDemo && (
                <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-400 text-slate-950 rounded-md uppercase tracking-wider">
                  Demo Mode
                </span>
              )}
            </div>
            <p className="mt-1 text-xs sm:text-sm text-red-900/85 dark:text-red-100/85 leading-relaxed">
              CPCB NAQI has crossed <strong>400 (Severe)</strong>. Children, seniors, and asthma
              patients should remain indoors with sealed windows.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-medium shrink-0">
          <div className="flex items-center gap-1.5 bg-white/90 border border-red-200 text-teal-800 dark:bg-black/30 dark:border-white/10 dark:text-teal-300 px-3 py-2 rounded-xl">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Fitted N95 outdoors</span>
          </div>
          <div className="flex items-center gap-1.5 bg-white/90 border border-red-200 text-amber-800 dark:bg-black/30 dark:border-white/10 dark:text-amber-300 px-3 py-2 rounded-xl">
            <Flame className="h-4 w-4 shrink-0" />
            <span>Zero incense / coils</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SevereSmogBanner;
