import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../services/api';

interface GrapResponse {
  stage: number;
  stage_roman: string;
  title: string;
  severity: 'normal' | 'moderate' | 'elevated' | 'high' | 'critical';
  summary: string;
  actions: string[];
}

interface GRAPAlertCardProps {
  naqi: number;
  vulnerabilities: string[];
}

export const GRAPAlertCard: React.FC<GRAPAlertCardProps> = ({ naqi, vulnerabilities }) => {
  const vulnKey = [...vulnerabilities].sort().join(',');
  const { data } = useQuery<GrapResponse>({
    queryKey: ['grap-status', naqi, vulnKey],
    queryFn: async () => {
      const params = new URLSearchParams({ naqi: String(naqi) });
      vulnerabilities.forEach((v) => params.append('vulnerabilities', v));
      const res = await api.get(`/env/grap?${params.toString()}`);
      return res.data;
    },
    staleTime: 1000 * 60 * 10,
  });

  if (!data) return null;

  const badgeStyle =
    data.stage >= 3
      ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-300'
      : data.stage >= 1
      ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/40 dark:text-amber-300'
      : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-400/30 dark:text-emerald-300';

  const Icon = data.stage >= 3 ? ShieldAlert : data.stage >= 1 ? AlertTriangle : CheckCircle2;

  return (
    <section
      aria-label="CPCB GRAP Stage Advisory"
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-5 sm:p-6 space-y-3 shadow-sm dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon aria-hidden="true" className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
            {data.title}
          </h3>
        </div>
        <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold ${badgeStyle}`}>
          NAQI {naqi}
        </span>
      </div>

      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{data.summary}</p>

      <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {data.actions.map((action, idx) => (
          <li
            key={idx}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-700 dark:text-slate-300"
          >
            {action}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default GRAPAlertCard;
