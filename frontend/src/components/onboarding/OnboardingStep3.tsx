import React from 'react';
import { ArrowLeft, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { FamilyMemberForm } from '../../data/indianCities';

interface OnboardingStep3Props {
  familyMembers: FamilyMemberForm[];
  submitting: boolean;
  onAddMember: () => void;
  onRemoveMember: (index: number) => void;
  onUpdateMember: <K extends keyof FamilyMemberForm>(
    index: number,
    field: K,
    value: FamilyMemberForm[K]
  ) => void;
  onToggleSensitivity: (index: number, sensitivity: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}

const SENSITIVITY_OPTIONS = [
  { id: 'asthma', label: 'Asthma / Bronchitis' },
  { id: 'allergic_rhinitis', label: 'Dust Allergy' },
  { id: 'copd_heart', label: 'Heart / BP / COPD' },
  { id: 'pregnant', label: 'Pregnant' },
];

export const OnboardingStep3: React.FC<OnboardingStep3Props> = ({
  familyMembers,
  submitting,
  onAddMember,
  onRemoveMember,
  onUpdateMember,
  onToggleSensitivity,
  onBack,
  onSubmit,
}) => (
  <div className="space-y-5">
    <div className="flex justify-between items-center">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        Household Members ({familyMembers.length})
      </label>
      <button
        type="button"
        onClick={onAddMember}
        className="text-xs font-bold text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 flex items-center gap-1"
      >
        <Plus className="h-3.5 w-3.5" /> Add Member
      </button>
    </div>

    <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
      {familyMembers.map((member, idx) => (
        <div
          key={idx}
          className="p-4 border border-slate-200 bg-slate-50 dark:border-white/10 rounded-xl dark:bg-[#07080C] space-y-3"
        >
          <div className="flex justify-between items-center">
            <input
              type="text"
              value={member.label}
              onChange={(e) => onUpdateMember(idx, 'label', e.target.value)}
              placeholder="Label (e.g. Dad, Daughter)"
              className="font-bold text-sm text-slate-950 dark:text-white bg-transparent border-b border-slate-300 dark:border-white/20 focus:border-teal-500 focus:outline-none px-1 py-0.5"
            />
            {familyMembers.length > 0 && (
              <button
                type="button"
                onClick={() => onRemoveMember(idx)}
                className="text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Age Group:</span>
              <select
                value={member.age_group}
                onChange={(e) => onUpdateMember(idx, 'age_group', e.target.value)}
                className="mt-1 block w-full p-2 border border-slate-300 bg-white text-slate-900 dark:border-white/15 rounded-lg dark:bg-[#12151E] dark:text-white"
              >
                <option value="adult_18_59">Adult (18-59)</option>
                <option value="child_6_17">Child (6-17)</option>
                <option value="infant_0_5">Infant (0-5)</option>
                <option value="senior_60_plus">Senior (60+)</option>
              </select>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">Commute Mode:</span>
              <select
                value={member.primary_commute}
                onChange={(e) => onUpdateMember(idx, 'primary_commute', e.target.value)}
                className="mt-1 block w-full p-2 border border-slate-300 bg-white text-slate-900 dark:border-white/15 rounded-lg dark:bg-[#12151E] dark:text-white"
              >
                <option value="petrol_2w">Petrol 2-Wheeler</option>
                <option value="city_bus">City Bus</option>
                <option value="metro_per_pkm">Metro / Local Train</option>
                <option value="cng_auto">Auto / Cab</option>
                <option value="petrol_car">Car (Single Occupant)</option>
                <option value="walk_bicycle">Walk / Bicycle</option>
              </select>
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
              Health Sensitivities:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SENSITIVITY_OPTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onToggleSensitivity(idx, s.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                    member.sensitivities.includes(s.id)
                      ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-400/20 dark:text-amber-200 dark:border-amber-400/50 font-semibold'
                      : 'bg-white border-slate-200 text-slate-600 dark:bg-[#12151E] dark:border-white/10 dark:text-slate-400 dark:hover:border-white/25'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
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
        onClick={onSubmit}
        disabled={submitting}
        className="flex-1 py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {submitting ? 'Saving Profile...' : 'Complete Setup & Open Dashboard'}
        <CheckCircle2 className="h-4 w-4" />
      </button>
    </div>
  </div>
);
