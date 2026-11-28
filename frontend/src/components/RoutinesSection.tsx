import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Repeat,
  Leaf,
  IndianRupee,
  CigaretteOff,
  Flame,
  Clock,
  CheckSquare,
  Lock,
} from 'lucide-react';
import api from '../services/api';

interface RoutineTask {
  task_id: string;
  time_slot: string;
  task_title: string;
  is_indoor: boolean;
  default_alternative?: string | null;
  chosen_alternative?: string | null;
  status: 'pending' | 'done' | 'swapped';
  is_smog_adapted: boolean;
  impact_factor?: {
    co2_saved_kg?: number;
    inr_saved?: number;
    cigarettes_avoided?: number;
  };
}

interface DailyRoutineData {
  id: string;
  household_id: string;
  date: string;
  tasks: RoutineTask[];
  safest_window?: {
    label: string;
    avg_pm25: number;
  } | null;
}

interface WeeklyImpact {
  co2_saved_kg: number;
  inr_saved: number;
  cigarettes_avoided: number;
  total_actions: number;
}

interface RoutinesSectionProps {
  demoSmog: boolean;
  isAuthenticated: boolean;
  onPromptAuth: (reason: string) => void;
}

export const RoutinesSection: React.FC<RoutinesSectionProps> = ({
  demoSmog,
  isAuthenticated,
  onPromptAuth,
}) => {
  const queryClient = useQueryClient();

  const { data: routine, isLoading: routineLoading, isError: routineError } = useQuery<DailyRoutineData>({
    queryKey: ['daily-routine', demoSmog],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await api.get(`/routines/today?demo_smog=${demoSmog}`);
      return res.data;
    },
  });

  const {
    data: weeklyImpact,
    isLoading: weeklyLoading,
    isError: weeklyError,
  } = useQuery<WeeklyImpact>({
    queryKey: ['weekly-impact'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await api.get('/routines/weekly-impact');
      return res.data;
    },
  });

  const actionMutation = useMutation({
    mutationFn: async (vars: { task_id: string; action: 'done' | 'swap'; chosen_alternative?: string }) => {
      const res = await api.post('/routines/today/action', vars);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['daily-routine'] });
      queryClient.invalidateQueries({ queryKey: ['weekly-impact'] });
    },
  });

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#12151E] p-6 sm:p-8 space-y-5 shadow-sm dark:shadow-none">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Phase 2 • Deterministic Routine Engine
            </span>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Daily Low-Emission Routine Checklist
            </h2>
          </div>
          <Lock className="h-5 w-5 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          Automatically adapts your family&apos;s morning walk, commute, cooking exhaust, and
          cross-ventilation schedule to today&apos;s lowest-PM2.5 window—tracking live ₹ savings,
          CO₂ avoided, and cigarette equivalents.
        </p>

        <button
          type="button"
          onClick={() =>
            onPromptAuth('Sign in to unlock your personalized Daily Routine checklist and 7-day impact tracker.')
          }
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-xs font-semibold transition"
        >
          Sign in to Unlock Daily Routine
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* 7-Day Weekly Impact Summary Strip */}
      <div className="space-y-2">
        {weeklyError && (
          <div className="text-xs text-amber-700 dark:text-amber-300">
            Weekly impact totals unavailable right now.
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-4 space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Leaf className="h-3.5 w-3.5 text-emerald-500" /> 7-Day CO₂ Saved
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {weeklyLoading || weeklyError || !weeklyImpact ? '—' : weeklyImpact.co2_saved_kg.toFixed(2)}{' '}
              {!weeklyLoading && !weeklyError && weeklyImpact && (
                <span className="text-xs font-normal text-slate-400">kg</span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-4 space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-teal-500" /> 7-Day Money Saved
            </div>
            <div className="text-2xl font-bold font-mono text-teal-600 dark:text-teal-300">
              {weeklyLoading || weeklyError || !weeklyImpact ? '—' : `₹${Math.round(weeklyImpact.inr_saved)}`}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-4 space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <CigaretteOff className="h-3.5 w-3.5 text-amber-500" /> Cigarettes Avoided
            </div>
            <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-300">
              {weeklyLoading || weeklyError || !weeklyImpact ? '—' : weeklyImpact.cigarettes_avoided.toFixed(1)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-4 space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <CheckSquare className="h-3.5 w-3.5 text-slate-500" /> Actions Logged
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {weeklyLoading || weeklyError || !weeklyImpact ? '—' : weeklyImpact.total_actions}
            </div>
          </div>
        </div>
      </div>

      {/* Today's Routine Checklist */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-5 shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Today&apos;s Adapted Schedule
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
              Daily Routine Checklist
            </h2>
          </div>
          {routine?.safest_window && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 dark:bg-teal-500/10 dark:border-teal-400/30 dark:text-teal-300 text-xs font-mono">
              <Clock className="h-3.5 w-3.5" />
              Ventilate: {routine.safest_window.label}
            </span>
          )}
        </div>

        {actionMutation.isError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-300 text-xs"
          >
            Could not update routine task. Please check your connection and try again.
          </div>
        )}

        {routineLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 rounded-xl bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : routineError ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-300 text-xs">
            Complete household onboarding or ensure backend + Postgres are running to load today&apos;s routine.
          </div>
        ) : (
          <ul className="space-y-3">
            {(routine?.tasks || []).map((task) => {
              const isDone = task.status === 'done' || task.status === 'swapped';
              const co2 = task.impact_factor?.co2_saved_kg ?? 0;
              const inr = task.impact_factor?.inr_saved ?? 0;
              const cig = task.impact_factor?.cigarettes_avoided ?? 0;

              return (
                <li
                  key={task.task_id}
                  className={`p-4 rounded-xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isDone
                      ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-500/[0.06] dark:border-emerald-500/30'
                      : 'bg-slate-50 border-slate-200/80 dark:bg-[#0B0D13] dark:border-white/[0.08]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300">
                        {task.time_slot}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {task.task_title}
                      </span>
                      {task.is_smog_adapted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-300 text-[10px] font-semibold">
                          <Flame className="h-2.5 w-2.5" /> Smog Adapted
                        </span>
                      )}
                    </div>

                    {task.default_alternative && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Swap tip: <span className="text-slate-800 dark:text-slate-200">{task.chosen_alternative || task.default_alternative}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-teal-700 dark:text-teal-300">
                      {co2 > 0 && <span>-{co2} kg CO₂</span>}
                      {inr > 0 && <span>Save ₹{Math.round(inr)}</span>}
                      {cig > 0 && <span>-{cig} cigs eq.</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isDone ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 text-xs font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {task.status === 'swapped' ? 'Swapped' : 'Done'}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({ task_id: task.task_id, action: 'done' })
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          Mark Done
                        </button>
                        {task.default_alternative && (
                          <button
                            type="button"
                            disabled={actionMutation.isPending}
                            onClick={() =>
                              actionMutation.mutate({
                                task_id: task.task_id,
                                action: 'swap',
                                chosen_alternative: task.default_alternative || undefined,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                          >
                            <Repeat className="h-3.5 w-3.5" />
                            Swap
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

export default RoutinesSection;
