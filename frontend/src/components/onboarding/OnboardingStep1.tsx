import React from 'react';
import { ArrowRight } from 'lucide-react';

interface OnboardingStep1Props {
  city: string;
  pinCode: string;
  microEnvTags: string[];
  floorLevel: string;
  onCityChange: (city: string) => void;
  onPinCodeChange: (pin: string) => void;
  onToggleTag: (tag: string) => void;
  onFloorLevelChange: (floor: string) => void;
  onNext: () => void;
}

const MICRO_ENV_OPTIONS = [
  { id: 'main_road', label: 'Near Main Road / Traffic' },
  { id: 'construction_zone', label: 'Active Construction Nearby' },
  { id: 'industrial_area', label: 'Industrial / Factory Zone' },
  { id: 'green_belt', label: 'Green Belt / Parks Nearby' },
  { id: 'dense_residential', label: 'Dense Residential' },
];

export const OnboardingStep1: React.FC<OnboardingStep1Props> = ({
  city,
  pinCode,
  microEnvTags,
  floorLevel,
  onCityChange,
  onPinCodeChange,
  onToggleTag,
  onFloorLevelChange,
  onNext,
}) => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          City
        </label>
        <input
          type="text"
          value={city}
          onChange={(e) => onCityChange(e.target.value)}
          className="mt-1.5 block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          PIN Code
        </label>
        <input
          type="text"
          maxLength={6}
          value={pinCode}
          onChange={(e) => onPinCodeChange(e.target.value)}
          className="mt-1.5 block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/50"
        />
      </div>
    </div>

    <div>
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
        Neighborhood Surroundings
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {MICRO_ENV_OPTIONS.map((tag) => (
          <button
            key={tag.id}
            type="button"
            onClick={() => onToggleTag(tag.id)}
            className={`p-3 rounded-xl text-xs font-medium border text-left transition ${
              microEnvTags.includes(tag.id)
                ? 'border-teal-500 bg-teal-50 text-slate-950 dark:border-teal-400/60 dark:bg-teal-400/15 dark:text-white font-semibold'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-[#07080C] dark:text-slate-400 dark:hover:border-white/25'
            }`}
          >
            {tag.label}
          </button>
        ))}
      </div>
    </div>

    <div>
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
        Floor Level
      </label>
      <select
        value={floorLevel}
        onChange={(e) => onFloorLevelChange(e.target.value)}
        className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
      >
        <option value="ground">Ground Floor (Higher dust &amp; street PM)</option>
        <option value="mid">Mid Floors (2nd to 5th floor)</option>
        <option value="high">High Floor (6th floor or above)</option>
      </select>
    </div>

    <button
      type="button"
      onClick={onNext}
      className="w-full py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2 transition"
    >
      Next: Home Air Quality Baseline
      <ArrowRight className="h-4 w-4" />
    </button>
  </div>
);
