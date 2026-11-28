import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldAlert, CheckCircle, AlertTriangle, Clock, Wind, Wifi, WifiOff } from 'lucide-react';
import { DashboardTab } from './Navbar';
import { findSafestTwoHourWindow, formatTime12h, HourlyPoint } from '../utils/aqi';

interface HeroAQIProps {
  city: string;
  pinCode: string;
  naqi: number;
  category: string;
  dominantPollutant: string;
  pm25: number;
  pm10: number;
  healthImpact: string;
  hourlyForecast: HourlyPoint[];
  fromCache?: boolean;
  isStale?: boolean;
  isAuthenticated: boolean;
  onSelectTab: (tab: DashboardTab) => void;
  onPromptAuth: (reason: string) => void;
}

// AQI category color map — returns Tailwind class names (bg/text/border)
function getAQIScheme(naqi: number) {
  if (naqi <= 100) return { num: 'text-emerald-500 dark:text-emerald-400', glow: 'from-emerald-500/20 via-teal-400/10 to-transparent dark:from-emerald-500/30 dark:via-teal-500/10', badge: 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-300', Icon: CheckCircle };
  if (naqi <= 200) return { num: 'text-amber-500 dark:text-amber-400', glow: 'from-amber-500/20 via-yellow-400/10 to-transparent dark:from-amber-500/30 dark:via-yellow-500/10', badge: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-300', Icon: AlertTriangle };
  return { num: 'text-red-500 dark:text-red-400', glow: 'from-red-600/25 via-rose-500/10 to-transparent dark:from-red-600/35 dark:via-rose-900/15', badge: 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-300', Icon: ShieldAlert };
}

export const HeroAQI: React.FC<HeroAQIProps> = ({
  city,
  pinCode,
  naqi,
  category,
  dominantPollutant,
  pm25,
  pm10,
  healthImpact,
  hourlyForecast,
  fromCache,
  isStale,
  isAuthenticated,
  onSelectTab,
}) => {
  const scheme = useMemo(() => getAQIScheme(naqi), [naqi]);
  const StatusIcon = scheme.Icon;
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [pinnedTime, setPinnedTime] = useState<string | null>(null);

  const safestWindow = useMemo(
    () => findSafestTwoHourWindow(hourlyForecast),
    [hourlyForecast]
  );

  const chartPoints = useMemo(() => (hourlyForecast || []).slice(0, 24), [hourlyForecast]);
  const maxChartPm25 = Math.max(...chartPoints.map((p) => p.pm25), pm25, 50);
  const pinnedBarIdx = useMemo(() => {
    if (!pinnedTime) return null;
    const idx = chartPoints.findIndex((p) => p.time === pinnedTime);
    return idx >= 0 ? idx : null;
  }, [chartPoints, pinnedTime]);

  React.useEffect(() => {
    if (pinnedTime !== null && pinnedBarIdx === null) {
      setPinnedTime(null);
    }
  }, [pinnedTime, pinnedBarIdx]);

  const activeBarIdx = hoveredBarIdx ?? pinnedBarIdx;
  const activePoint = activeBarIdx !== null ? chartPoints[activeBarIdx] : null;

  const stats = [
    { value: String(naqi), unit: null, label: `CPCB NAQI`, accent: scheme.num },
    { value: String(Math.round(pm25)), unit: 'µg/m³', label: isStale ? 'Last known PM2.5' : 'Live PM2.5', accent: 'text-slate-900 dark:text-white' },
    { value: String(Math.round(pm10)), unit: 'µg/m³', label: isStale ? 'Last known PM10' : 'Live PM10', accent: 'text-slate-900 dark:text-white' },
    {
      value: safestWindow ? safestWindow.startTime : '—',
      unit: null,
      label: safestWindow ? 'Best window start' : 'Forecast unavailable',
      accent: 'text-teal-600 dark:text-teal-300',
    },
    { value: dominantPollutant, unit: null, label: 'Dominant pollutant', accent: 'text-slate-900 dark:text-white' },
  ];

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 shadow-sm dark:shadow-2xl transition-colors">
      {/* Ambient glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-32 right-0 h-[500px] w-[600px] rounded-full bg-gradient-to-br ${scheme.glow} blur-3xl opacity-70`}
      />
      {/* Grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(100,116,139,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(100,116,139,0.04)_1px,transparent_1px)] bg-[size:32px_32px] dark:bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)]"
      />

      <div className="relative z-10 p-6 sm:p-8 xl:p-12">
        {/* Status pill row */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-semibold uppercase tracking-wide ${scheme.badge}`}>
            <StatusIcon className="h-3 w-3" />
            CPCB {naqi} · {category}
          </span>
          {fromCache && !isStale && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-teal-200 dark:border-teal-400/30 bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[10px] font-mono">
              <Wifi className="h-2.5 w-2.5" /> CACHED
            </span>
          )}
          {isStale && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-mono">
              <WifiOff className="h-2.5 w-2.5" /> OFFLINE
            </span>
          )}
        </div>

        {/* Main grid: left content + right chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-start">

          {/* ── Left ──────────────────────────────────────────────── */}
          <div className="lg:col-span-7 space-y-6">
            {/* Large NAQI number */}
            <div className="flex items-end gap-4">
              <span className={`text-7xl sm:text-8xl xl:text-9xl font-black font-mono leading-none tracking-tighter ${scheme.num}`}>
                {naqi}
              </span>
              <div className="pb-2 space-y-0.5">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{category}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">PIN {pinCode}</div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl xl:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Navigate {city}'s air with{' '}
              <span className={scheme.num}>precision, not guesswork.</span>
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
              {healthImpact} {isStale ? 'Cached/fallback' : 'Live'} CPCB sub-indices from Open-Meteo atmospheric data
              for <span className="font-mono text-slate-800 dark:text-slate-200">{pinCode}</span>.
            </p>

            {/* CTA buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onSelectTab('health')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-900 dark:text-white text-xs font-medium transition-colors"
              >
                Body & Inversion Impact <ArrowRight className="h-3.5 w-3.5 text-teal-500" />
              </button>
              {!isAuthenticated ? (
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-white text-xs font-semibold hover:bg-teal-600 dark:hover:bg-teal-400 transition-colors"
                >
                  90-Sec Household Setup <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectTab('routines')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-white text-xs font-semibold hover:bg-teal-600 dark:hover:bg-teal-400 transition-colors"
                >
                  Open Daily Routine <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Terminal telemetry bar */}
            <div className="inline-flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-lg bg-slate-950 dark:bg-black/60 border border-slate-800 dark:border-white/[0.08] font-mono text-xs text-slate-300">
              <span className="text-teal-400">$</span>
              <span>vayu --pin {pinCode} --pm25 {Math.round(pm25)} --pm10 {Math.round(pm10)}</span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] ${
                  isStale
                    ? 'bg-amber-500/20 border-amber-500/30 text-amber-300'
                    : 'bg-teal-500/20 border-teal-500/30 text-teal-300'
                }`}
              >
                {isStale ? 'STALE' : 'LIVE'}
              </span>
            </div>
          </div>

          {/* ── Right: 24-hr chart ──────────────────────────────── */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-obsidian-800/60 p-5 space-y-4 shadow-sm dark:shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 dark:text-slate-500">
                    24-Hour PM2.5 Forecast
                  </span>
                  <h2 className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                    <Wind className="h-3.5 w-3.5 text-teal-500 dark:text-teal-400" />
                    Hourly Dispersion
                  </h2>
                </div>
                {activePoint ? (
                  <span className="px-2.5 py-1 rounded-md border border-teal-400/40 bg-teal-50 dark:bg-teal-500/15 text-teal-800 dark:text-teal-200 text-[11px] font-mono font-semibold">
                    {formatTime12h(activePoint.time)} · {Math.round(activePoint.pm25)} µg/m³
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded border border-teal-400/30 bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[10px] font-mono">
                    Hover/tap bar
                  </span>
                )}
              </div>

              {chartPoints.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-stretch gap-2">
                    {/* Y-axis: PM2.5 scale */}
                    <div className="flex flex-col justify-between items-end pr-1 text-[10px] font-mono text-slate-400 dark:text-slate-500 select-none shrink-0">
                      <span>{Math.round(maxChartPm25)}</span>
                      <span className="text-[9px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        PM2.5
                      </span>
                      <span>0</span>
                    </div>

                    {/* Bars */}
                    <div
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      className="flex-1 h-28 flex items-end gap-0.5 pt-1 border-l border-b border-slate-200 dark:border-white/10 pl-1.5 pb-1"
                    >
                      {chartPoints.map((pt, idx) => {
                        const heightPct = Math.max(10, Math.round((pt.pm25 / maxChartPm25) * 100));
                        const isSafeWindow =
                          safestWindow !== null &&
                          idx >= safestWindow.startIdx &&
                          idx <= safestWindow.endIdx;
                        const isSelected = activeBarIdx === idx;

                        let barColor = 'bg-slate-300 dark:bg-white/15';
                        if (isSafeWindow)       barColor = 'bg-teal-500 dark:bg-teal-400';
                        else if (pt.pm25 > 250) barColor = 'bg-red-500/80 dark:bg-red-400/70';
                        else if (pt.pm25 > 120) barColor = 'bg-orange-500/70 dark:bg-orange-400/60';
                        else if (pt.pm25 > 60)  barColor = 'bg-amber-500/70 dark:bg-amber-400/60';

                        return (
                          <button
                            key={idx}
                            type="button"
                            onMouseEnter={() => setHoveredBarIdx(idx)}
                            onFocus={() => setHoveredBarIdx(idx)}
                            onBlur={() => setHoveredBarIdx(null)}
                            onClick={() => setPinnedTime((prev) => (prev === pt.time ? null : pt.time))}
                            aria-label={`${formatTime12h(pt.time)}: ${Math.round(pt.pm25)} µg/m³ PM2.5`}
                            className="flex-1 flex flex-col items-center justify-end h-full focus:outline-none group"
                          >
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full rounded-t-sm transition-all ${barColor} ${
                                isSelected ? 'ring-2 ring-slate-900 dark:ring-white brightness-110' : 'group-hover:brightness-110'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* X-axis: Time ticks */}
                  <div className="pl-9 flex items-center justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500">
                    <span>{formatTime12h(chartPoints[0].time)}</span>
                    {chartPoints[Math.floor(chartPoints.length / 2)] && (
                      <span>{formatTime12h(chartPoints[Math.floor(chartPoints.length / 2)].time)}</span>
                    )}
                    <span>{formatTime12h(chartPoints[chartPoints.length - 1].time)}</span>
                  </div>
                  <div className="pl-9 text-center text-[9px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Time (Local)
                  </div>
                </div>
              ) : (
                <div className="h-28 flex items-center justify-center text-xs text-slate-400 dark:text-slate-600 font-mono">
                  Forecast unavailable offline
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/[0.07] text-xs">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="h-3 w-3 text-teal-500" />
                  {safestWindow ? `Safest ${safestWindow.durationHours}-hr window` : 'Safest window'}
                </span>
                <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                  {safestWindow ? safestWindow.label : 'Unavailable'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Bottom stats strip ─────────────────────────────────────── */}
        <div className="mt-10 pt-8 border-t border-slate-200 dark:border-white/[0.07] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
          {stats.map((s) => (
            <div key={s.label}>
              <div className={`text-xl sm:text-2xl font-bold font-mono ${s.accent} flex items-baseline gap-1`}>
                {s.value}
                {s.unit && <span className="text-sm font-normal text-slate-400 dark:text-slate-500">{s.unit}</span>}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-500 mt-1 leading-tight">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HeroAQI;
