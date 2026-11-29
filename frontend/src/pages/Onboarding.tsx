import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';

interface FamilyMemberForm {
  label: string;
  age_group: string;
  sensitivities: string[];
  primary_commute: string;
  daily_distance_km: number;
}

const INDIAN_CITY_COORDS: Record<string, { lat: number; lon: number; pin: string }> = {
  pune: { lat: 18.5204, lon: 73.8567, pin: '411001' },
  delhi: { lat: 28.6139, lon: 77.209, pin: '110001' },
  'new delhi': { lat: 28.6139, lon: 77.209, pin: '110001' },
  mumbai: { lat: 19.076, lon: 72.8777, pin: '400001' },
  bengaluru: { lat: 12.9716, lon: 77.5946, pin: '560001' },
  bangalore: { lat: 12.9716, lon: 77.5946, pin: '560001' },
  chennai: { lat: 13.0827, lon: 80.2707, pin: '600001' },
  hyderabad: { lat: 17.385, lon: 78.4867, pin: '500001' },
  kolkata: { lat: 22.5726, lon: 88.3639, pin: '700001' },
  ahmedabad: { lat: 23.0225, lon: 72.5714, pin: '380001' },
  jaipur: { lat: 26.9124, lon: 75.7873, pin: '302001' },
  lucknow: { lat: 26.8467, lon: 80.9462, pin: '226001' },
};

async function resolveCityCoordinates(
  cityName: string,
  fallbackLat: number,
  fallbackLon: number
): Promise<{ lat: number; lon: number }> {
  const key = cityName.trim().toLowerCase();
  if (INDIAN_CITY_COORDS[key]) {
    return { lat: INDIAN_CITY_COORDS[key].lat, lon: INDIAN_CITY_COORDS[key].lon };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName.trim())}&count=1&countryCode=IN`,
      { signal: controller.signal }
    );
    if (res.ok) {
      const data = (await res.json()) as { results?: Array<{ latitude: number; longitude: number }> };
      const first = data.results?.[0];
      if (first && Number.isFinite(first.latitude) && Number.isFinite(first.longitude)) {
        return { lat: first.latitude, lon: first.longitude };
      }
    }
  } catch {
    // Fall back to existing coordinates if geocoding lookup fails or times out
  } finally {
    clearTimeout(timeoutId);
  }
  return { lat: fallbackLat, lon: fallbackLon };
}

export const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [prefilled, setPrefilled] = useState(false);
  const dirtyFieldsRef = useRef<Set<string>>(new Set());

  const [city, setCity] = useState('Pune');
  const [pinCode, setPinCode] = useState('411001');
  const [latitude, setLatitude] = useState(18.5204);
  const [longitude, setLongitude] = useState(73.8567);
  const [microEnvTags, setMicroEnvTags] = useState<string[]>(['dense_residential']);
  const [floorLevel, setFloorLevel] = useState('mid');

  const [hasExhaust, setHasExhaust] = useState(true);
  const [hasAirPurifier, setHasAirPurifier] = useState(false);
  const [budgetTier, setBudgetTier] = useState('budget');
  const [usesIncense, setUsesIncense] = useState(false);
  const [usesCoils, setUsesCoils] = useState(false);

  const [familyMembers, setFamilyMembers] = useState<FamilyMemberForm[]>([
    {
      label: 'Self',
      age_group: 'adult_18_59',
      sensitivities: [],
      primary_commute: 'petrol_2w',
      daily_distance_km: 12.0,
    },
  ]);

  const { data: existingHousehold } = useQuery({
    queryKey: ['household-profile'],
    queryFn: async () => {
      try {
        const res = await api.get('/household');
        return res.data;
      } catch {
        return null;
      }
    },
  });

  useEffect(() => {
    if (!existingHousehold || prefilled) return;
    const dirty = dirtyFieldsRef.current;
    if (!dirty.has('city')) setCity(existingHousehold.city || 'Pune');
    if (!dirty.has('pin_code')) setPinCode(existingHousehold.pin_code || '411001');
    if (!dirty.has('coords')) {
      if (typeof existingHousehold.latitude === 'number') setLatitude(existingHousehold.latitude);
      if (typeof existingHousehold.longitude === 'number') setLongitude(existingHousehold.longitude);
    }
    if (!dirty.has('micro_env_tags') && Array.isArray(existingHousehold.micro_env_tags)) {
      setMicroEnvTags(existingHousehold.micro_env_tags);
    }
    if (!dirty.has('floor_level') && existingHousehold.floor_level) {
      setFloorLevel(existingHousehold.floor_level);
    }
    if (!dirty.has('has_exhaust') && typeof existingHousehold.has_exhaust === 'boolean') {
      setHasExhaust(existingHousehold.has_exhaust);
    }
    if (!dirty.has('has_air_purifier') && typeof existingHousehold.has_air_purifier === 'boolean') {
      setHasAirPurifier(existingHousehold.has_air_purifier);
    }
    if (!dirty.has('budget_tier') && existingHousehold.budget_tier) {
      setBudgetTier(existingHousehold.budget_tier);
    }
    if (!dirty.has('family_members') && Array.isArray(existingHousehold.family_members)) {
      setFamilyMembers(
        existingHousehold.family_members.map((m: FamilyMemberForm) => ({
          label: m.label,
          age_group: m.age_group,
          sensitivities: m.sensitivities || [],
          primary_commute: m.primary_commute,
          daily_distance_km: m.daily_distance_km,
        }))
      );
    }
    setPrefilled(true);
  }, [existingHousehold, prefilled]);

  const toggleTag = (tag: string) => {
    dirtyFieldsRef.current.add('micro_env_tags');
    setMicroEnvTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addFamilyMember = () => {
    dirtyFieldsRef.current.add('family_members');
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
    dirtyFieldsRef.current.add('family_members');
    setFamilyMembers((prev) => prev.filter((_, i) => i !== index));
  };

  const updateMember = <K extends keyof FamilyMemberForm>(
    index: number,
    field: K,
    value: FamilyMemberForm[K]
  ) => {
    dirtyFieldsRef.current.add('family_members');
    setFamilyMembers((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const toggleSensitivity = (index: number, sensitivity: string) => {
    dirtyFieldsRef.current.add('family_members');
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

    const resolvedCoords = await resolveCityCoordinates(city, latitude, longitude);

    const payload = {
      city: city.trim() || 'Pune',
      pin_code: pinCode.trim() || '411001',
      latitude: resolvedCoords.lat,
      longitude: resolvedCoords.lon,
      micro_env_tags: microEnvTags,
      floor_level: floorLevel,
      cooking_fuel: 'lpg',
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
      await queryClient.invalidateQueries({ queryKey: ['household-profile'] });
      await queryClient.invalidateQueries({ queryKey: ['live-aqi'] });
      await queryClient.invalidateQueries({ queryKey: ['iaq-estimate'] });
      await queryClient.invalidateQueries({ queryKey: ['daily-routine'] });
      await queryClient.invalidateQueries({ queryKey: ['community-reports'] });
      await queryClient.invalidateQueries({ queryKey: ['community-impact'] });
      navigate('/dashboard');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === 'string' && detail.trim() ? detail : 'Failed to save household profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#07080C] bg-grid-subtle py-10 px-4 sm:px-6 text-slate-900 dark:text-slate-100 transition-colors">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6 text-center">
          <span className="text-[11px] font-mono font-bold text-teal-700 bg-teal-50 border border-teal-200 dark:text-teal-300 dark:bg-teal-400/15 dark:border-teal-400/30 px-3 py-1 rounded-full uppercase tracking-wider">
            90-Second Household Setup
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
            {step === 1 && 'Where do you live?'}
            {step === 2 && 'Indian Indoor Pollution Baseline'}
            {step === 3 && 'Family Health & Commute Roster'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Step {step} of 3 — Tailors live CPCB warnings, routines, and IAQ hacks
          </p>

          <div className="mt-5 flex gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  s <= step ? 'bg-teal-600 dark:bg-teal-400' : 'bg-slate-200 dark:bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/60 dark:border-red-500/40 dark:text-red-200 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white dark:bg-[#12151E] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 shadow-lg dark:shadow-2xl">
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => {
                      const nextCity = e.target.value;
                      dirtyFieldsRef.current.add('city');
                      setCity(nextCity);
                      const preset = INDIAN_CITY_COORDS[nextCity.trim().toLowerCase()];
                      if (preset) {
                        dirtyFieldsRef.current.add('coords');
                        dirtyFieldsRef.current.add('pin_code');
                        setLatitude(preset.lat);
                        setLongitude(preset.lon);
                        setPinCode(preset.pin);
                      }
                    }}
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
                    onChange={(e) => {
                      dirtyFieldsRef.current.add('pin_code');
                      setPinCode(e.target.value);
                    }}
                    className="mt-1.5 block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Neighborhood Surroundings
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('floor_level');
                    setFloorLevel(e.target.value);
                  }}
                  className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-slate-900 dark:bg-[#07080C] dark:border-white/15 rounded-xl text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                >
                  <option value="ground">Ground Floor (Higher dust &amp; street PM)</option>
                  <option value="mid">Mid Floors (2nd to 5th floor)</option>
                  <option value="high">High Floor (6th floor or above)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2 transition"
              >
                Next: Home Air Quality Baseline
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Kitchen &amp; Indoor Sources
                </label>
                {[
                  {
                    checked: hasExhaust,
                    set: (v: boolean) => {
                      dirtyFieldsRef.current.add('has_exhaust');
                      setHasExhaust(v);
                    },
                    label: 'Has working kitchen exhaust fan or chimney',
                  },
                  { checked: usesIncense, set: setUsesIncense, label: 'Daily Agarbatti / Dhoop burning indoors' },
                  { checked: usesCoils, set: setUsesCoils, label: 'Mosquito coils burned at night in bedrooms' },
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
                    onChange={(e) => {
                      dirtyFieldsRef.current.add('has_air_purifier');
                      setHasAirPurifier(e.target.value === 'yes');
                    }}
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
                    onChange={(e) => {
                      dirtyFieldsRef.current.add('budget_tier');
                      setBudgetTier(e.target.value);
                    }}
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
                  onClick={() => setStep(1)}
                  className="py-3 px-4 border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 rounded-xl font-semibold text-sm dark:hover:bg-white/[0.06] flex items-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2"
                >
                  Next: Family Vulnerabilities
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Household Members ({familyMembers.length})
                </label>
                <button
                  type="button"
                  onClick={addFamilyMember}
                  className="text-xs font-bold text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Member
                </button>
              </div>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                {familyMembers.map((member, idx) => (
                  <div key={idx} className="p-4 border border-slate-200 bg-slate-50 dark:border-white/10 rounded-xl dark:bg-[#07080C] space-y-3">
                    <div className="flex justify-between items-center">
                      <input
                        type="text"
                        value={member.label}
                        onChange={(e) => updateMember(idx, 'label', e.target.value)}
                        placeholder="Label (e.g. Dad, Daughter)"
                        className="font-bold text-sm text-slate-950 dark:text-white bg-transparent border-b border-slate-300 dark:border-white/20 focus:border-teal-500 focus:outline-none px-1 py-0.5"
                      />
                      {familyMembers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => removeFamilyMember(idx)}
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
                          onChange={(e) => updateMember(idx, 'age_group', e.target.value)}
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
                          onChange={(e) => updateMember(idx, 'primary_commute', e.target.value)}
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
                        {[
                          { id: 'asthma', label: 'Asthma / Bronchitis' },
                          { id: 'allergic_rhinitis', label: 'Dust Allergy' },
                          { id: 'copd_heart', label: 'Heart / BP / COPD' },
                          { id: 'pregnant', label: 'Pregnant' },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSensitivity(idx, s.id)}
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
                  onClick={() => setStep(2)}
                  className="py-3 px-4 border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 rounded-xl font-semibold text-sm dark:hover:bg-white/[0.06] flex items-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 py-3 px-4 bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 rounded-xl font-semibold text-sm dark:hover:bg-teal-300 flex items-center justify-center gap-2 disabled:opacity-50"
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
