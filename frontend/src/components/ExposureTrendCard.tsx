import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import api from '../services/api';

interface TrendDay {
  date: string;
  co2_saved_kg: number;
  inr_saved: number;
  cigarettes_avoided: number;
  actions: number;
}

interface TrendResponse {
  days: TrendDay[];
  total_co2_saved_kg: number;
  total_inr_saved: number;
  total_cigarettes_avoided: number;
  total_actions: number;
}

interface ExposureTrendCardProps {
  isAuthenticated: boolean;
}

export const ExposureTrendCard: React.FC<ExposureTrendCardProps> = ({ isAuthenticated }) => {
  const { data, isLoading, isError } = useQuery<TrendResponse>({
    queryKey: ['routine-trend-30d'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await api.get('/routines/trend');
      return res.data;
    },
    staleTime: 1000 * 60 * 5,
  });

  if (!isAuthenticated) return null;

  const days = data?.days ?? [];
  const maxCigs = Math.max(...days.map((d) => d.cigarettes_avoided), 1);

  return (
    <section
      aria-label="30-Day Exposure and Savings Trend"
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-4 shadow-sm dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
            30-Day Cumulative Impact
          </span>
          <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2 mt-0.5">
            <TrendingUp aria-hidden="true" className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            Exposure &amp; Savings Trend
          </h3>
        </div>
        {data && !isError && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {data.total_actions} actions · {data.total_cigarettes_avoided.toFixed(1)} cig eq. avoided
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="h-24 rounded-xl bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
      ) : isError ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          30-day trend data is temporarily unavailable.
        </p>
      ) : days.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Complete or swap daily routine actions to build your 30-day exposure reduction chart.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="h-24 flex items-end gap-1 pt-2 border-b border-slate-200 dark:border-white/10 pb-1">
            {days.map((d) => {
              const pct = Math.max(12, Math.round((d.cigarettes_avoided / maxCigs) * 100));
              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.cigarettes_avoided.toFixed(1)} cig eq., ₹${Math.round(d.inr_saved)}`}
                  style={{ height: `${pct}%` }}
                  className="flex-1 min-w-[6px] max-w-[24px] rounded-t bg-teal-500 dark:bg-teal-400"
                />
              );
            })}
          </div>
          <div className="flex justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>{days[0].date}</span>
            <span>₹{Math.round(data?.total_inr_saved ?? 0)} · {(data?.total_co2_saved_kg ?? 0).toFixed(1)} kg CO₂</span>
            <span>{days[days.length - 1].date}</span>
          </div>
        </div>
      )}
    </section>
  );
};

export default ExposureTrendCard;
