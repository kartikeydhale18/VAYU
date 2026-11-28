import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck, Wind, Sparkles, Lock } from 'lucide-react';
import api from '../services/api';

interface HackItem {
  id: string;
  title: string;
  impact: string;
  category: string;
}

interface IAQEstimate {
  iaq_risk_score: number;
  risk_band: string;
  purifier_ach: number;
  top_hacks: HackItem[];
}

interface IAQRiskCardProps {
  outdoorPm25: number | null;
  aqiLoading?: boolean;
  isAuthenticated: boolean;
  onPromptAuth: (reason: string) => void;
}

function getRiskStyle(score: number) {
  if (score <= 25) {
    return {
      text: 'text-emerald-600 dark:text-emerald-400',
      badge: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-300',
      bar: 'bg-emerald-500',
      Icon: ShieldCheck,
    };
  }
  if (score <= 50) {
    return {
      text: 'text-amber-600 dark:text-amber-400',
      badge: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-300',
      bar: 'bg-amber-500',
      Icon: Wind,
    };
  }
  return {
    text: 'text-red-600 dark:text-red-400',
    badge: 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-300',
    bar: 'bg-red-500',
    Icon: ShieldAlert,
  };
}

export const IAQRiskCard: React.FC<IAQRiskCardProps> = ({
  outdoorPm25,
  aqiLoading = false,
  isAuthenticated,
  onPromptAuth,
}) => {
  const { data, isLoading, isError } = useQuery<IAQEstimate>({
    queryKey: ['iaq-estimate', outdoorPm25 !== null ? Math.round(outdoorPm25) : null],
    enabled: isAuthenticated && outdoorPm25 !== null,
    queryFn: async () => {
      const res = await api.get(`/iaq/estimate?outdoor_pm25=${outdoorPm25}`);
      return res.data;
    },
    staleTime: 1000 * 60 * 5,
  });

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
        <div className="space-y-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" /> Estimated Indoor Risk (0–100)
          </span>
          <h3 className="text-base font-bold text-slate-950 dark:text-white">
            Unlock your home&apos;s indoor PM2.5 risk score
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">
            Calibrated to your cooking fuel, kitchen exhaust, floor level, and purifier ACH.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onPromptAuth('Sign in to calculate your household Indoor Air Risk (0–100) and top zero-cost hacks.')
          }
          className="px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-xs font-semibold shrink-0 transition"
        >
          Sign in to Calculate
        </button>
      </section>
    );
  }

  if (aqiLoading || isLoading) {
    return <div className="h-44 rounded-2xl bg-slate-200 dark:bg-[#12151E] animate-pulse border border-slate-200 dark:border-white/10" />;
  }

  if (outdoorPm25 === null) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 p-5 text-xs text-amber-800 dark:text-amber-300">
        Outdoor PM2.5 data is unavailable, so Indoor Air Risk cannot be calibrated yet.
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 p-5 text-xs text-amber-800 dark:text-amber-300">
        Unable to compute Indoor Air Risk right now. Check backend connectivity.
      </div>
    );
  }

  const style = getRiskStyle(data.iaq_risk_score);
  const Icon = style.Icon;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-5 shadow-sm dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Estimated Indoor Air Risk
          </span>
          <div className="flex items-baseline gap-3">
            <span className={`text-4xl font-black font-mono ${style.text}`}>
              {data.iaq_risk_score}
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">/ 100</span>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${style.badge}`}>
              <Icon className="h-3 w-3" /> {data.risk_band} Risk
            </span>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Purifier Clean Air</span>
          <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
            {data.purifier_ach > 0 ? `${data.purifier_ach} ACH` : 'No HEPA (DIY Hacks)'}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
        <div
          style={{ width: `${Math.min(100, Math.max(4, data.iaq_risk_score))}%` }}
          className={`h-full rounded-full transition-all ${style.bar}`}
        />
      </div>

      {/* Top 2 Indian home hacks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.top_hacks.slice(0, 2).map((hack) => (
          <div
            key={hack.id}
            className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] dark:border-white/[0.08] space-y-1"
          >
            <div className="text-xs font-bold text-slate-900 dark:text-white">{hack.title}</div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{hack.impact}</div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default IAQRiskCard;
