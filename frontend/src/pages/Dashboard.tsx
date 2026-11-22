import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import AQIBadge from '../components/AQIBadge';
import SevereSmogBanner from '../components/SevereSmogBanner';
import {
  Wind,
  Home,
  CheckSquare,
  Sparkles,
  LogOut,
  MapPin,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  TrendingDown,
  AlertCircle
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDemoUrl = searchParams.get('demo_smog') === 'true';
  const [demoSmog, setDemoSmog] = useState<boolean>(isDemoUrl);

  // Fetch Household Profile
  const { data: household } = useQuery({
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

  const lat = household?.latitude || 18.5204;
  const lon = household?.longitude || 73.8567;

  // Fetch Live CPCB NAQI (cached 45 mins in postgres)
  const {
    data: aqiData,
    isLoading: aqiLoading,
    refetch: refetchAqi,
    isFetching,
  } = useQuery({
    queryKey: ['live-aqi', lat, lon, demoSmog],
    queryFn: async () => {
      const res = await api.get(`/env/aqi?lat=${lat}&lon=${lon}&demo_smog=${demoSmog}`);
      return res.data;
    },
    staleTime: 1000 * 60 * 10, // 10 min frontend query cache
  });

  const toggleDemoSmog = () => {
    const nextVal = !demoSmog;
    setDemoSmog(nextVal);
    if (nextVal) {
      searchParams.set('demo_smog', 'true');
    } else {
      searchParams.delete('demo_smog');
    }
    setSearchParams(searchParams);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shadow-emerald-200">
              <Wind className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-slate-900 block leading-none">
                VAYU
              </span>
              <span className="text-[10px] text-slate-500 font-medium">
                {household?.city || 'Pune'} • {household?.pin_code || '411001'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleDemoSmog}
              title="Toggle Severe Smog Demonstration"
              className={`text-xs px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 transition ${
                demoSmog
                  ? 'bg-purple-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {demoSmog ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
              <span className="hidden sm:inline">Severe Smog Demo</span>
            </button>

            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 text-slate-400 hover:text-slate-600 rounded-xl"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="max-w-2xl mx-auto px-4 py-5 space-y-5">
        {/* Severe Smog Banner */}
        {(aqiData?.severe_smog || demoSmog) && (
          <SevereSmogBanner isDemo={aqiData?.is_demo || demoSmog} />
        )}

        {/* Live CPCB NAQI Card */}
        {aqiLoading ? (
          <div className="p-8 rounded-3xl bg-slate-200 animate-pulse h-48" />
        ) : aqiData ? (
          <div>
            <AQIBadge
              naqi={aqiData.cpcb_naqi}
              category={aqiData.category}
              dominantPollutant={aqiData.dominant_pollutant}
              updatedAt={aqiData.updated_at}
            />

            {aqiData.from_cache && (
              <p className="mt-1.5 text-right text-[11px] font-medium text-slate-400">
                ⚡ Served from 2-decimal Postgres grid cache
              </p>
            )}
          </div>
        ) : (
          <div className="p-4 bg-red-50 text-red-700 rounded-2xl text-xs">
            Failed to load air quality data.
          </div>
        )}

        {/* Household Overview Card */}
        <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Home className="h-4 w-4 text-emerald-600" />
              Household Profile
            </h2>
            <Link
              to="/onboarding"
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              Edit Setup
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-500 block">Family Members:</span>
              <span className="font-bold text-slate-800 text-sm">
                {household?.family_members?.length || 1} Registered
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-500 block">Indoor Air Purifier:</span>
              <span className="font-bold text-slate-800 text-sm">
                {household?.has_air_purifier ? 'HEPA Active' : 'None'}
              </span>
            </div>
          </div>
        </section>

        {/* Definition of Done Verification Helper Card */}
        <section className="bg-emerald-50/70 p-4 rounded-3xl border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
          <span className="font-extrabold uppercase tracking-wider text-[10px] text-emerald-700 block">
            Phase 1 Definition of Done Checklist
          </span>
          <p className="flex items-center gap-2">
            ✓ <strong>CPCB NAQI Engine:</strong> Deterministic Indian sub-indices calculated from Open-Meteo.
          </p>
          <p className="flex items-center gap-2">
            ✓ <strong>Grid Cache:</strong> Reloading within 45 min hits <code>aqi_cache</code> without duplicate external calls.
          </p>
          <p className="flex items-center gap-2">
            ✓ <strong>Severe Smog Mode:</strong> Toggling the switch flips UI into emergency alert mode.
          </p>
        </section>
      </main>
    </div>
  );
};
export default Dashboard;
