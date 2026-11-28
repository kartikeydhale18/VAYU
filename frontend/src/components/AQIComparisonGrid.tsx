import React from 'react';
import { Check, Minus, Sparkles } from 'lucide-react';

const withVayu = [
  'Ventilates only during a safe clean-air window; keeps windows sealed in severe smog',
  'Fitted N95 mask cuts inhaled PM2.5 dose by ~85%',
  'Wet-mopping instead of dry sweeping prevents dust resuspension',
  'Exhaust fan on during Indian tadka & zero indoor coils',
  'Targeted alerts for asthma, seniors & children',
  'Deterministic CPCB NAQI + WRI India CO₂ math',
];

const withoutVayu = [
  '6–7 AM morning walk during peak winter temperature inversion',
  'Unmasked or cloth mask (~0–30% PM2.5 filtration)',
  'Dry broom sweeping stirs settled particulate matter',
  'Unvented cooking + evening agarbatti / mosquito coils',
  'Generic city-wide alerts ignoring household vulnerability',
  'Guessing air quality without CPCB breakpoints',
];

export const AQIComparisonGrid: React.FC = () => (
  <section className="space-y-6">
    <div>
      <div className="flex items-center gap-2 mb-1">
        <Sparkles className="h-4 w-4 text-teal-500 dark:text-teal-400" />
        <span className="text-[11px] font-mono uppercase tracking-widest text-teal-600 dark:text-teal-400">
          VAYU Protocol vs. Unprotected Habits
        </span>
      </div>
      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        Smog-adapted defense vs. everyday habits
      </h2>
      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
        Small timing and indoor shifts cut daily PM2.5 exposure without expensive hardware.
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
      {/* VAYU Protocol card */}
      <div className="relative rounded-xl border-2 border-slate-900 dark:border-teal-400/50 bg-white dark:bg-obsidian-800 p-5 sm:p-6 space-y-1 shadow-sm dark:shadow-xl overflow-hidden">
        {/* Subtle teal ambient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-teal-500/10 dark:bg-teal-400/10 blur-3xl"
        />
        <div className="relative flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-slate-900 dark:text-white">VAYU Protocol</span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-white dark:bg-teal-400 dark:text-slate-900 uppercase tracking-wide">
            Recommended
          </span>
        </div>
        <ul className="relative divide-y divide-slate-100 dark:divide-white/[0.05]">
          {withVayu.map((item, idx) => (
            <li key={idx} className="py-2.5 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <Check className="h-4 w-4 text-teal-500 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Typical habit card */}
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-obsidian-900 p-5 sm:p-6 space-y-1">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Typical Winter Habit</span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium border border-slate-300 dark:border-white/10 text-slate-500 dark:text-slate-500 uppercase tracking-wide">
            High Exposure
          </span>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
          {withoutVayu.map((item, idx) => (
            <li key={idx} className="py-2.5 flex items-start gap-3 text-xs sm:text-sm text-slate-400 dark:text-slate-500">
              <Minus className="h-4 w-4 text-slate-300 dark:text-slate-700 shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  </section>
);

export default AQIComparisonGrid;
