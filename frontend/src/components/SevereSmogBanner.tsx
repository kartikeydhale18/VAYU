import React from 'react';
import { AlertOctagon, ShieldCheck, Flame, BellRing } from 'lucide-react';

interface SevereSmogBannerProps {
  isDemo?: boolean;
}

export const SevereSmogBanner: React.FC<SevereSmogBannerProps> = ({ isDemo = false }) => {
  return (
    <div className="mb-6 p-4 rounded-2xl bg-purple-950 border-2 border-purple-800 text-white shadow-xl animate-smog">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-red-600 rounded-xl text-white shrink-0 mt-0.5">
          <AlertOctagon className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black tracking-wide uppercase text-red-300 flex items-center gap-2">
              🚨 Severe Smog Emergency Mode Active
            </h3>
            {isDemo && (
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-400 text-black rounded-full uppercase tracking-wider">
                Demo Smog Active
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-purple-100 leading-relaxed">
            CPCB NAQI is in the <strong>Severe (&gt;400)</strong> hazard zone. Vulnerable family members
            (asthmatics, seniors, infants) must remain indoors.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-medium text-purple-200">
            <div className="flex items-center gap-1.5 bg-purple-900/80 p-2 rounded-xl">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Mandatory fitted N95 outdoors</span>
            </div>
            <div className="flex items-center gap-1.5 bg-purple-900/80 p-2 rounded-xl">
              <Flame className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Zero agarbatti/coils indoors</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default SevereSmogBanner;
