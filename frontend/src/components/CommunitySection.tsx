import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Flame,
  CloudFog,
  HardHat,
  Car,
  Users,
  Leaf,
  IndianRupee,
  CheckSquare,
  Send,
  Clock,
  Lock,
} from 'lucide-react';
import api from '../services/api';

type HazardType = 'garbage_burning' | 'heavy_smog' | 'construction_dust' | 'traffic_choke';

interface CommunityReport {
  id: string;
  pin_code: string;
  hazard_type: HazardType;
  landmark_note?: string | null;
  created_at: string;
}

interface CommunityImpact {
  pin_code: string;
  co2_saved_kg: number;
  inr_saved: number;
  total_actions: number;
  active_reports_6h: number;
}

interface CommunitySectionProps {
  pinCode: string;
  city: string;
  isAuthenticated: boolean;
  onPromptAuth: (reason: string) => void;
}

const HAZARD_OPTIONS: { id: HazardType; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'garbage_burning', label: 'Garbage Burning', icon: Flame },
  { id: 'heavy_smog', label: 'Heavy Smog', icon: CloudFog },
  { id: 'construction_dust', label: 'Construction Dust', icon: HardHat },
  { id: 'traffic_choke', label: 'Traffic Choke', icon: Car },
];

export const CommunitySection: React.FC<CommunitySectionProps> = ({
  pinCode,
  city,
  isAuthenticated,
  onPromptAuth,
}) => {
  const queryClient = useQueryClient();
  const [selectedHazard, setSelectedHazard] = useState<HazardType>('heavy_smog');
  const [landmarkNote, setLandmarkNote] = useState('');
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const {
    data: impact,
    isLoading: impactLoading,
    isError: impactError,
  } = useQuery<CommunityImpact>({
    queryKey: ['community-impact', pinCode],
    refetchInterval: 60_000,
    queryFn: async () => {
      const res = await api.get(`/community/impact?pin_code=${pinCode}`);
      return res.data;
    },
  });

  const {
    data: reports = [],
    isLoading: reportsLoading,
    isError: reportsError,
  } = useQuery<CommunityReport[]>({
    queryKey: ['community-reports', pinCode],
    refetchInterval: 60_000,
    queryFn: async () => {
      const res = await api.get(`/community/reports?pin_code=${pinCode}`);
      return res.data;
    },
  });

  const activeReports = reports.filter(
    (r) => Date.now() - new Date(r.created_at).getTime() < 6 * 60 * 60 * 1000
  );

  const { data: spikeAlert } = useQuery<{
    spike_active: boolean;
    recent_spike_count_1h: number;
    message: string | null;
  }>({
    queryKey: ['community-alerts', pinCode],
    refetchInterval: 60_000,
    queryFn: async () => {
      const res = await api.get(`/community/alerts?pin_code=${pinCode}`);
      return res.data;
    },
  });

  const reportMutation = useMutation({
    mutationFn: async () => {
      const submittedNote = landmarkNote.trim();
      const submittedPin = pinCode;
      const res = await api.post('/community/reports', {
        hazard_type: selectedHazard,
        landmark_note: submittedNote || null,
        pin_code: submittedPin,
      });
      return { data: res.data, submittedNote, submittedPin };
    },
    onSuccess: ({ submittedNote, submittedPin }) => {
      setLandmarkNote((current) => (current.trim() === submittedNote ? '' : current));
      setSubmitMessage('Hazard report posted to your PIN code (visible for 6 hours).');
      queryClient.invalidateQueries({ queryKey: ['community-reports', submittedPin] });
      queryClient.invalidateQueries({ queryKey: ['community-impact', submittedPin] });
      queryClient.invalidateQueries({ queryKey: ['community-alerts', submittedPin] });
    },
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 400 || status === 404) {
        setSubmitMessage('Complete household onboarding before submitting a report.');
      } else {
        setSubmitMessage('Could not post hazard report right now. Your draft is preserved—please try again.');
      }
    },
  });

  const formatTimeAgo = (iso: string) => {
    const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
  };

  return (
    <div className="space-y-6">
      {spikeAlert?.spike_active && spikeAlert.message && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-300 text-red-900 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-200 text-xs sm:text-sm font-semibold flex items-center gap-2.5"
        >
          <Flame aria-hidden="true" className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{spikeAlert.message}</span>
        </div>
      )}
      {/* 7-Day Neighborhood Collective Impact */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-4 shadow-sm dark:shadow-none">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
            7-Day Collective Impact · {city} ({pinCode})
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2 mt-0.5">
            <Users className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            Neighborhood Impact &amp; 6-Hour Hazard Feed
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Leaf className="h-3.5 w-3.5 text-emerald-500" /> CO₂ Avoided
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
              {impactLoading || impactError || !impact ? '—' : `${impact.co2_saved_kg.toFixed(1)} kg`}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-teal-500" /> Collective Savings
            </div>
            <div className="text-2xl font-bold font-mono text-teal-600 dark:text-teal-300 mt-1">
              {impactLoading || impactError || !impact ? '—' : `₹${Math.round(impact.inr_saved)}`}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <CheckSquare className="h-3.5 w-3.5 text-slate-500" /> Clean Actions
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
              {impactLoading || impactError || !impact ? '—' : impact.total_actions}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08]">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-500" /> Active 6h Alerts
            </div>
            <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-300 mt-1">
              {impactLoading || impactError || !impact ? '—' : impact.active_reports_6h}
            </div>
          </div>
        </div>
        {impactError && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Neighborhood impact metrics are temporarily unavailable.
          </p>
        )}
      </section>

      {/* Quick Report + Live 6h Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Submit Hazard */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Report Local Hazard
            </h3>
            {!isAuthenticated && <Lock className="h-4 w-4 text-slate-400" />}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {HAZARD_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedHazard === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedHazard(opt.id)}
                  className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'bg-teal-50 border-teal-500 text-slate-950 dark:bg-teal-400/15 dark:border-teal-400 dark:text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-[#0B0D13] dark:border-white/10 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="landmark-note" className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Landmark Note (max 100 chars, no HTML)
            </label>
            <input
              id="landmark-note"
              type="text"
              maxLength={100}
              value={landmarkNote}
              onChange={(e) => setLandmarkNote(e.target.value)}
              placeholder="e.g. Leaf burning near Shivajinagar metro gate"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0B0D13] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          {submitMessage && (
            <p className="text-xs text-teal-700 dark:text-teal-300 font-medium">{submitMessage}</p>
          )}

          {isAuthenticated ? (
            <button
              type="button"
              disabled={reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-xs font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {reportMutation.isPending ? 'Posting...' : `Post Alert for PIN ${pinCode}`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onPromptAuth('Sign in to post hyper-local 6-hour hazard alerts for your PIN code.')
              }
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 dark:hover:bg-teal-300 text-xs font-semibold transition"
            >
              Sign in to Post Hazard Report
            </button>
          )}
        </section>

        {/* Right: 6-Hour Active Feed */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Live Reports · PIN {pinCode}
            </h3>
            <span className="text-[11px] font-mono text-slate-500">Auto-expires after 6h</span>
          </div>

          {reportsLoading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : reportsError ? (
            <div className="p-6 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/30 text-center text-xs text-amber-800 dark:text-amber-300">
              Unable to load live hazard reports for PIN {pinCode}. Please try again shortly.
            </div>
          ) : activeReports.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
              No active hazard reports in PIN {pinCode} over the last 6 hours.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {activeReports.map((r) => {
                const opt = HAZARD_OPTIONS.find((h) => h.id === r.hazard_type);
                const Icon = opt?.icon || CloudFog;
                return (
                  <li
                    key={r.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0D13] border border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <Icon className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {opt?.label || r.hazard_type}
                        </div>
                        {r.landmark_note && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {r.landmark_note}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {formatTimeAgo(r.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default CommunitySection;
