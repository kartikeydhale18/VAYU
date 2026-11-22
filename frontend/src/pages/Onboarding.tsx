import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  MapPin,
  Home,
  Users,
  Flame,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle
} from 'lucide-react';

interface FamilyMemberForm {
  label: string;
  age_group: string;
  sensitivities: string[];
  primary_commute: string;
  daily_distance_km: number;
}

export const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Location & Micro-Environment
  const [city, setCity] = useState('Pune');
  const [pinCode, setPinCode] = useState('411001');
  const [latitude, setLatitude] = useState(18.5204);
  const [longitude, setLongitude] = useState(73.8567);
  const [microEnvTags, setMicroEnvTags] = useState<string[]>(['dense_residential']);
  const [floorLevel, setFloorLevel] = useState('mid');

  // Step 2: Indian Indoor Air Baseline
  const [cookingFuel, setCookingFuel] = useState('lpg');
  const [hasExhaust, setHasExhaust] = useState(true);
  const [hasAirPurifier, setHasAirPurifier] = useState(false);
  const [budgetTier, setBudgetTier] = useState('budget');
  const [tadkaFreq, setTadkaFreq] = useState('daily');
  const [usesIncense, setUsesIncense] = useState(false);
  const [usesCoils, setUsesCoils] = useState(false);

  // Step 3: Family Members
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberForm[]>([
    {
      label: 'Self',
      age_group: 'adult_18_59',
      sensitivities: [],
      primary_commute: 'petrol_2w',
      daily_distance_km: 12.0,
    },
  ]);

  const toggleTag = (tag: string) => {
    setMicroEnvTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addFamilyMember = () => {
    setFamilyMembers((prev) => [
      ...prev,
      {
        label: `Member ${prev.length + 1}`,
        age_group: 'adult_18_59',
        sensitivities: [],
        primary_commute: 'city_bus',
        daily_distance_km: 8.0,
      },
    ]);
  };

  const removeFamilyMember = (index: number) => {
    setFamilyMembers((prev) => prev.filter((_, i) => i !== index));
  };

  const updateMember = (index: number, field: keyof FamilyMemberForm, value: any) => {
    setFamilyMembers((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const toggleSensitivity = (index: number, sensitivity: string) => {
    setFamilyMembers((prev) => {
      const copy = [...prev];
      const current = copy[index].sensitivities;
      copy[index].sensitivities = current.includes(sensitivity)
        ? current.filter((s) => s !== sensitivity)
        : [...current, sensitivity];
      return copy;
    });
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');

    const payload = {
      city,
      pin_code: pinCode,
      latitude,
      longitude,
      micro_env_tags: microEnvTags,
      floor_level: floorLevel,
      cooking_fuel: cookingFuel,
      has_exhaust: hasExhaust,
      cooling_type: 'ceiling_fan',
      has_air_purifier: hasAirPurifier,
      purifier_cadr: hasAirPurifier ? 250.0 : 0.0,
      room_volume_m3: 45.0,
      budget_tier: budgetTier,
      family_members: familyMembers,
    };

    try {
      await api.post('/household', payload);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to save household profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        {/* Header & Step Indicator */}
        <div className="mb-6 text-center">
          <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider">
            90-Second Household Setup
          </span>
          <h1 className="mt-3 text-2xl font-black text-slate-900">
            {step === 1 && 'Where do you live?'}
            {step === 2 && 'Indian Indoor Pollution Baseline'}
            {step === 3 && 'Family Health & Commute Roster'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Step {step} of 3 — Tailors live CPCB warnings, routines, and IAQ hacks
          </p>

          {/* Progress bar */}
          <div className="mt-4 flex gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  s <= step ? 'bg-emerald-600' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm ring-1 ring-slate-200">
          {/* STEP 1: Location & Micro-Environment */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    PIN Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    className="mt-1 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Neighborhood Surroundings (Select all that apply)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'main_road', label: 'Near Main Road / Traffic' },
                    { id: 'construction_zone', label: 'Active Construction Nearby' },
                    { id: 'industrial_area', label: 'Industrial / Factory Zone' },
                    { id: 'green_belt', label: 'Green Belt / Parks Nearby' },
                    { id: 'dense_residential', label: 'Dense Residential' },
                  ].map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`p-3 rounded-xl text-xs font-medium border text-left transition ${
                        microEnvTags.includes(tag.id)
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Floor Level
                </label>
                <select
                  value={floorLevel}
                  onChange={(e) => setFloorLevel(e.target.value)}
                  className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                >
                  <option value="ground">Ground Floor (Higher dust & street PM)</option>
                  <option value="mid">Mid Floors (2nd to 5th floor)</option>
                  <option value="high">High Floor (6th floor or above)</option>
                </select>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full py-3.5 px-4 bg-emerald-600 text-white rounded-xl font-semibold text-sm hover:bg-emerald-700 flex items-center justify-center gap-2 transition"
                >
                  Next: Home Air Quality Baseline
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Indian Indoor Air Baseline */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Kitchen Exhaust & Tadka Habit
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={hasExhaust}
                      onChange={(e) => setHasExhaust(e.target.checked)}
                      className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                    />
                    <span className="text-sm text-slate-700">
                      Has working kitchen exhaust fan or chimney
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Daily Indian Smog Sources
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={usesIncense}
                      onChange={(e) => setUsesIncense(e.target.checked)}
                      className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                    />
                    <span className="text-sm text-slate-700">
                      Daily Agarbatti / Dhoop / Incense burning indoors
                    </span>
                  </label>
                  <label className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={usesCoils}
                      onChange={(e) => setUsesCoils(e.target.checked)}
                      className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                    />
                    <span className="text-sm text-slate-700">
                      Mosquito coils burned at night in bedrooms
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Air Purifier & Budget Tier
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={hasAirPurifier ? 'yes' : 'no'}
                    onChange={(e) => setHasAirPurifier(e.target.value === 'yes')}
                    className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-emerald-500 bg-white"
                  >
                    <option value="no">No HEPA Purifier</option>
                    <option value="yes">Have Air Purifier</option>
                  </select>

                  <select
                    value={budgetTier}
                    onChange={(e) => setBudgetTier(e.target.value)}
                    className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-emerald-500 bg-white"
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
                  onClick={() => setStep(1)}
                  className="py-3 px-4 border border-slate-200 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-50 flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 py-3 px-4 bg-emerald-600 text-white rounded-xl font-semibold text-sm hover:bg-emerald-700 flex items-center justify-center gap-2"
                >
                  Next: Family Vulnerabilities
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Family Health & Commute Roster */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Household Members ({familyMembers.length})
                </label>
                <button
                  type="button"
                  onClick={addFamilyMember}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Member
                </button>
              </div>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                {familyMembers.map((member, idx) => (
                  <div key={idx} className="p-4 border border-slate-200 rounded-2xl bg-slate-50/50 space-y-3">
                    <div className="flex justify-between items-center">
                      <input
                        type="text"
                        value={member.label}
                        onChange={(e) => updateMember(idx, 'label', e.target.value)}
                        placeholder="Label (e.g. Dad, Daughter)"
                        className="font-bold text-sm bg-transparent border-b border-slate-300 focus:border-emerald-600 focus:outline-none px-1 py-0.5"
                      />
                      {familyMembers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeFamilyMember(idx)}
                          className="text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500">Age Group:</span>
                        <select
                          value={member.age_group}
                          onChange={(e) => updateMember(idx, 'age_group', e.target.value)}
                          className="mt-1 block w-full p-2 border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="adult_18_59">Adult (18-59)</option>
                          <option value="child_6_17">Child (6-17)</option>
                          <option value="infant_0_5">Infant (0-5)</option>
                          <option value="senior_60_plus">Senior (60+)</option>
                        </select>
                      </div>

                      <div>
                        <span className="text-slate-500">Commute Mode:</span>
                        <select
                          value={member.primary_commute}
                          onChange={(e) => updateMember(idx, 'primary_commute', e.target.value)}
                          className="mt-1 block w-full p-2 border border-slate-200 rounded-lg bg-white"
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
                      <span className="text-xs text-slate-500 block mb-1.5">
                        Health Sensitivities (High Smog Priority):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'asthma', label: 'Asthma / Bronchitis' },
                          { id: 'allergic_rhinitis', label: 'Allergic Rhinitis / Dust Allergy' },
                          { id: 'copd_heart', label: 'Heart / BP / COPD' },
                          { id: 'pregnant', label: 'Pregnant' },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSensitivity(idx, s.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs transition ${
                              member.sensitivities.includes(s.id)
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 font-semibold'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
                  onClick={() => setStep(2)}
                  className="py-3 px-4 border border-slate-200 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-50 flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 py-3 px-4 bg-emerald-600 text-white rounded-xl font-semibold text-sm hover:bg-emerald-700 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {submitting ? 'Saving Profile...' : 'Complete Setup & Open Dashboard'}
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default Onboarding;
