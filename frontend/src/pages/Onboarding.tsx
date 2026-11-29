import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import api from '../services/api';
import {
  FamilyMemberForm,
  INDIAN_CITY_COORDS,
  resolveCityCoordinates,
} from '../data/indianCities';
import { OnboardingStep1 } from '../components/onboarding/OnboardingStep1';
import { OnboardingStep2 } from '../components/onboarding/OnboardingStep2';
import { OnboardingStep3 } from '../components/onboarding/OnboardingStep3';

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

  const handleCityChange = (nextCity: string) => {
    const prevNormalized = city.trim().toLowerCase();
    const nextNormalized = nextCity.trim().toLowerCase();
    dirtyFieldsRef.current.add('city');
    dirtyFieldsRef.current.add('coords');
    dirtyFieldsRef.current.add('pin_code');
    setCity(nextCity);
    const preset = INDIAN_CITY_COORDS[nextNormalized];
    if (preset && nextNormalized !== prevNormalized) {
      setLatitude(preset.lat);
      setLongitude(preset.lon);
      setPinCode(preset.pin);
    }
  };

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
            <OnboardingStep1
              city={city}
              pinCode={pinCode}
              microEnvTags={microEnvTags}
              floorLevel={floorLevel}
              onCityChange={handleCityChange}
              onPinCodeChange={(val) => {
                dirtyFieldsRef.current.add('pin_code');
                setPinCode(val);
              }}
              onToggleTag={toggleTag}
              onFloorLevelChange={(val) => {
                dirtyFieldsRef.current.add('floor_level');
                setFloorLevel(val);
              }}
              onNext={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <OnboardingStep2
              hasExhaust={hasExhaust}
              usesIncense={usesIncense}
              usesCoils={usesCoils}
              hasAirPurifier={hasAirPurifier}
              budgetTier={budgetTier}
              onHasExhaustChange={(val) => {
                dirtyFieldsRef.current.add('has_exhaust');
                setHasExhaust(val);
              }}
              onUsesIncenseChange={setUsesIncense}
              onUsesCoilsChange={setUsesCoils}
              onHasAirPurifierChange={(val) => {
                dirtyFieldsRef.current.add('has_air_purifier');
                setHasAirPurifier(val);
              }}
              onBudgetTierChange={(val) => {
                dirtyFieldsRef.current.add('budget_tier');
                setBudgetTier(val);
              }}
              onBack={() => setStep(1)}
              onNext={() => setStep(3)}
            />
          )}

          {step === 3 && (
            <OnboardingStep3
              familyMembers={familyMembers}
              submitting={submitting}
              onAddMember={addFamilyMember}
              onRemoveMember={removeFamilyMember}
              onUpdateMember={updateMember}
              onToggleSensitivity={toggleSensitivity}
              onBack={() => setStep(2)}
              onSubmit={handleSubmit}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
