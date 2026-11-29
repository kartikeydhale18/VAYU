import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

interface OnboardingStep2Props {
  hasExhaust: boolean;
  usesIncense: boolean;
  usesCoils: boolean;
  hasAirPurifier: boolean;
  budgetTier: string;
  onHasExhaustChange: (val: boolean) => void;
  onUsesIncenseChange: (val: boolean) => void;
  onUsesCoilsChange: (val: boolean) => void;
  onHasAirPurifierChange: (val: boolean) => void;
  onBudgetTierChange: (val: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export const OnboardingStep2: React.FC<OnboardingStep2Props> = ({
  hasExhaust,
  usesIncense,
  usesCoils,
  hasAirPurifier,
  budgetTier,
  onHasExhaustChange,
  onUsesIncenseChange,
  onUsesCoilsChange,
  onHasAirPurifierChange,
  onBudgetTierChange,
  onBack,
  onNext,
}) => (
  <div className="space-y-5">
    <div className="space-y-2.5">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        Kitchen &amp; Indoor Sources
      </label>
      {[
        { checked: hasExhaust, set: onHasExhaustChange, label: 'Has working kitchen exhaust fan or chimney' },
        { checked: usesIncense, set: onUsesIncenseChange, label: 'Daily Agarbatti / Dhoop burning indoors' },
        { checked: usesCoils, set: onUsesCoilsChange, label: 'Mosquito coils burned at night in bedrooms' },
      ].map((item, idx) => (
        <label
          key={idx}
          className="flex items-center gap-3 p-3.5 border border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-white/10 dark:bg-[#07080C] rounded-xl cursor-pointer dark:hover:border-white/25"
        >
          <input
            type="checkbox"
            checked={item.checked}
            onChange={(e) => item.set(e.target.checked)}
            className="h-4 w-4 accent-teal-600 dark:accent-teal-400 rounded"
          />
          <span className="text-sm text-slate-800 dark:text-slate-200">{item.label}</span>
        </label>
      ))}
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
          Air Purifier
        </label>
        <select
          value={hasAirPurifier ? 'yes' : 'no'}
          onChange={(e) => onHasAirPurifierChange(e.target.value === 'yes')}
          className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white"
        >
          <option value="no">No HEPA Purifier</option>
          <option value="yes">Have Air Purifier</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
          Budget Tier
        </label>
        <select
          value={budgetTier}
          onChange={(e) => onBudgetTierChange(e.target.value)}
          className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white"
        >
          <option value="free_diy">Free / Zero Cost DIY</option>
          <option value="budget">Budget Friendly (under ₹1,000)</option>
          <option value="mid">Mid Tier (₹1,000–₹5,000)</option>
          <option value="flexible">Flexible</option>
        </select>
      </div>
    </div>

    <div className="pt-2 flex gap-3">
      <button
        type="button"
        onClick={onBack}
        className="py-3 px-4 border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 rounded-xl font-semibold text-sm dark:hover:bg-white/[0.06] flex items-center gap-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>
      <button
        type="button"
        onClick={onNext}
        className="flex-1 py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2"
      >
        Next: Family Vulnerabilities
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  </div>
);
