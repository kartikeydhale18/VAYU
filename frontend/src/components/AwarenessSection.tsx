import React, { useState, useMemo } from 'react';
import {
  Activity,
  HeartPulse,
  Brain,
  ShieldCheck,
  Sun,
  Clock,
  AlertTriangle,
  Info,
} from 'lucide-react';

interface HourlyPoint {
  time: string;
  pm25: number;
  pm10: number;
  predicted_naqi: number;
}

interface FamilyMember {
  label: string;
  age_group: string;
  sensitivities: string[];
}

interface AwarenessSectionProps {
  naqi: number;
  category: string;
  pm25: number;
  hourlyForecast: HourlyPoint[];
  familyMembers?: FamilyMember[];
  isAuthenticated: boolean;
  onPromptAuth: (reason: string) => void;
}

type OrganKey = 'lungs' | 'heart' | 'brain';

export const AwarenessSection: React.FC<AwarenessSectionProps> = ({
  naqi,
  category,
  pm25,
  hourlyForecast,
  familyMembers = [],
  isAuthenticated,
  onPromptAuth,
}) => {
  const [activeOrgan, setActiveOrgan] = useState<OrganKey>('lungs');

  const safestWindow = useMemo(() => {
    if (!hourlyForecast || hourlyForecast.length < 2) {
      return { label: '14:00 – 16:00', avgPm25: Math.round(pm25 * 0.75) };
    }
    let bestIdx = 0;
    let bestAvg = Infinity;
    for (let i = 0; i < Math.min(hourlyForecast.length - 1, 23); i++) {
      const avg = (hourlyForecast[i].pm25 + hourlyForecast[i + 1].pm25) / 2;
      if (avg < bestAvg) {
        bestAvg = avg;
        bestIdx = i;
      }
    }
    return {
      label: `${hourlyForecast[bestIdx]?.time || '14:00'} – ${hourlyForecast[bestIdx + 1]?.time || '16:00'}`,
      avgPm25: Math.round(bestAvg),
    };
  }, [hourlyForecast, pm25]);

  const vulnerabilityNote = useMemo(() => {
    if (!isAuthenticated || familyMembers.length === 0) return null;
    const hasInfantOrChild = familyMembers.some(
      (m) => m.age_group === 'infant_0_5' || m.age_group === 'child_6_17'
    );
    const hasAsthma = familyMembers.some((m) => m.sensitivities?.includes('asthma'));
    const hasSenior = familyMembers.some((m) => m.age_group === 'senior_60_plus');

    if (hasAsthma) {
      return `Asthma Alert: Keep rescue inhalers accessible and restrict outdoor time strictly to ${safestWindow.label}.`;
    }
    if (hasInfantOrChild) {
      return `Children breathe 2x faster than adults per kg of body weight — keep outdoor play inside ${safestWindow.label}.`;
    }
    if (hasSenior) {
      return `Senior Priority: Avoid early morning walks; shift light outdoor movement to ${safestWindow.label}.`;
    }
    return null;
  }, [isAuthenticated, familyMembers, safestWindow.label]);

  const isElevated = naqi > 100;
  const isHighOrSevere = naqi > 200;

  const organContent: Record<
    OrganKey,
    { label: string; icon: React.FC<{ className?: string }>; effect: string; defense: string }
  > = {
    lungs: {
      label: 'Lungs',
      icon: Activity,
      effect: isHighOrSevere
        ? `At ${Math.round(pm25)} µg/m³, PM2.5 particles (30x thinner than a hair) bypass nasal filters and inflame deep alveoli.`
        : isElevated
        ? `Moderate-to-elevated PM2.5 (${Math.round(pm25)} µg/m³) irritates airways during brisk outdoor exercise or traffic commutes.`
        : `Low particulate load (${Math.round(pm25)} µg/m³) allows normal lung clearance and comfortable breathing.`,
      defense: isElevated
        ? 'Direct Defense: Wearing a fitted N95 cuts inhaled PM2.5 dose by ~85%.'
        : 'Direct Defense: Great time for cross-ventilation and outdoor activity.',
    },
    heart: {
      label: 'Bloodstream & Heart',
      icon: HeartPulse,
      effect: isHighOrSevere
        ? 'Ultrafine particles cross lung walls into the bloodstream, triggering vascular inflammation and spiking blood pressure.'
        : isElevated
        ? 'Sustained traffic exposure raises cardiovascular strain, especially for seniors and hypertensive adults.'
        : 'Minimal cardiovascular particulate stress at current levels.',
      defense: isElevated
        ? 'Direct Defense: Avoid main-road walks during peak rush hours (8–10 AM, 6–9 PM).'
        : 'Direct Defense: Maintain regular hydration and active movement.',
    },
    brain: {
      label: 'Brain & Fatigue',
      icon: Brain,
      effect: isHighOrSevere
        ? 'High PM2.5 + NO₂ exposure reduces oxygen delivery, causing afternoon headaches, brain fog, and fragmented sleep.'
        : isElevated
        ? 'Elevated indoor/outdoor smog can trigger mild eye irritation, sluggishness, and poor focus.'
        : 'Clear air supports steady energy levels and restorative sleep.',
      defense: isElevated
        ? 'Direct Defense: Wet-mop floors instead of dry sweeping and stop indoor incense/coils.'
        : 'Direct Defense: Keep indoor air circulating during afternoon hours.',
    },
  };

  const currentOrgan = organContent[activeOrgan];

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Dynamic "What Today's Air Does to Your Body" Card */}
      <div className="lg:col-span-7 bg-white dark:bg-[#12151E] p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4 shadow-sm dark:shadow-none">
        {vulnerabilityNote && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200 text-xs flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">{vulnerabilityNote}</span>
          </div>
        )}

        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Live Health Impact • {category}
          </span>
          <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white mt-0.5">
            What today&apos;s air ({Math.round(pm25)} µg/m³ PM2.5) does to your body
          </h2>
        </div>

        {/* Tappable Organ Chips */}
        <div className="grid grid-cols-3 gap-2.5">
          {(Object.keys(organContent) as OrganKey[]).map((key) => {
            const item = organContent[key];
            const Icon = item.icon;
            const active = activeOrgan === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveOrgan(key)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                  active
                    ? 'bg-teal-50 text-slate-950 border-teal-500 dark:bg-teal-400/15 dark:text-white dark:border-teal-400/60'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-[#0B0D13] dark:text-slate-400 dark:border-white/10 dark:hover:border-white/25 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-teal-600 dark:text-teal-300' : 'text-slate-400 dark:text-slate-500'}`} />
                <span className="text-xs font-semibold leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Organ Details + Direct Defense */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] dark:border-white/[0.08] space-y-3">
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {currentOrgan.effect}
          </p>
          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-start gap-2 text-xs sm:text-sm font-medium text-teal-800 dark:text-teal-300">
            <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <span>{currentOrgan.defense}</span>
          </div>
        </div>

        {!isAuthenticated && (
          <button
            type="button"
            onClick={() =>
              onPromptAuth('Sign in to get personalized alerts for kids, seniors, or asthma in your family.')
            }
            className="text-left text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 flex items-center gap-1.5 pt-1"
          >
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>Personalize warnings for asthma, children &amp; seniors → Sign in</span>
          </button>
        )}
      </div>

      {/* Right: Winter Inversion Myth-Buster + Safest Window */}
      <div className="lg:col-span-5 bg-white dark:bg-[#12151E] p-6 rounded-2xl border border-slate-200 dark:border-white/10 flex flex-col justify-between space-y-4 shadow-sm dark:shadow-none">
        <div className="space-y-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5" /> Winter Inversion Myth-Buster
          </span>
          <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
            Why 7 AM air is often worse than 2 PM air
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            During cool nights and early mornings, cold dense air traps vehicle exhaust and smoke
            near ground level (<strong className="text-slate-900 dark:text-slate-200">temperature inversion</strong>).
            Afternoon sunlight warms the surface, lifting and dispersing trapped smog.
          </p>
        </div>

        <div className="space-y-3">
          <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 dark:bg-teal-500/10 dark:border-teal-400/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div className="text-xs">
                <span className="block font-bold text-slate-900 dark:text-white">
                  Safest Outdoor Window
                </span>
                <span className="text-[11px] text-teal-700 dark:text-teal-300">
                  Lowest forecast PM2.5 (~{safestWindow.avgPm25} µg/m³)
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-teal-200 text-teal-800 dark:bg-[#07080C] dark:border-teal-400/30 text-xs font-mono font-bold dark:text-teal-300 shrink-0">
              {safestWindow.label}
            </span>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed pt-2 border-t border-slate-200 dark:border-white/[0.06]">
            Informational guidance based on CPCB/WHO air quality standards; not a substitute for
            medical advice.
          </p>
        </div>
      </div>
    </section>
  );
};

export default AwarenessSection;
