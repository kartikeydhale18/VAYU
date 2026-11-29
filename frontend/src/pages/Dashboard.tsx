import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Navbar, { DashboardTab, CityOption } from '../components/Navbar';
import HeroAQI from '../components/HeroAQI';
import SevereSmogBanner from '../components/SevereSmogBanner';
import AQIComparisonGrid from '../components/AQIComparisonGrid';
import AwarenessSection from '../components/AwarenessSection';
import AuthPromptModal from '../components/AuthPromptModal';
import IAQRiskCard from '../components/IAQRiskCard';
import RoutinesSection from '../components/RoutinesSection';
import AlternativesBrowser from '../components/AlternativesBrowser';
import CommunitySection from '../components/CommunitySection';
import HighAQISafetyModal from '../components/HighAQISafetyModal';
import GRAPAlertCard from '../components/GRAPAlertCard';
import CheckMySkyCard from '../components/CheckMySkyCard';
import ExposureTrendCard from '../components/ExposureTrendCard';
import {
  Home,
  Sparkles,
  Wind,
  ArrowRight,
} from 'lucide-react';

const PUBLIC_CITIES: CityOption[] = [
  { name: 'Pune', pin: '411001', lat: 18.5204, lon: 73.8567 },
  { name: 'Delhi', pin: '110001', lat: 28.6139, lon: 77.209 },
  { name: 'Mumbai', pin: '400001', lat: 19.076, lon: 72.8777 },
  { name: 'Bengaluru', pin: '560001', lat: 12.9716, lon: 77.5946 },
];

export const Dashboard: React.FC = () => {
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDemoUrl = searchParams.get('demo_smog') === 'true';
  const rawTab = searchParams.get('tab') as DashboardTab | null;
  const activeTab: DashboardTab =
    rawTab && ['overview', 'health', 'routines', 'community'].includes(rawTab)
      ? rawTab
      : 'overview';
  const [demoSmog, setDemoSmog] = useState<boolean>(isDemoUrl);
  const [selectedCity, setSelectedCity] = useState<CityOption>(PUBLIC_CITIES[0]);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [dismissedSafetyKey, setDismissedSafetyKey] = useState<string | null>(null);

  const handleChangeTab = (tab: DashboardTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next);
  };

  const { data: household } = useQuery({
    queryKey: ['household-profile'],
    enabled: isAuthenticated,
    queryFn: async () => {
      try {
        const res = await api.get('/household');
        return res.data;
      } catch {
        return null;
      }
    },
  });

  const lat = isAuthenticated && household?.latitude ? household.latitude : selectedCity.lat;
  const lon = isAuthenticated && household?.longitude ? household.longitude : selectedCity.lon;
  const displayCity = isAuthenticated && household?.city ? household.city : selectedCity.name;
  const displayPin = isAuthenticated && household?.pin_code ? household.pin_code : selectedCity.pin;
  const householdVulns: string[] = Array.isArray(household?.family_members)
    ? household.family_members.flatMap((m: { sensitivities?: string[] }) => m.sensitivities ?? [])
    : [];

  const { data: aqiData, isLoading: aqiLoading } = useQuery({
    queryKey: ['live-aqi', lat, lon, demoSmog],
    queryFn: async () => {
      const res = await api.get(`/env/aqi?lat=${lat}&lon=${lon}&demo_smog=${demoSmog}`);
      return res.data;
    },
    staleTime: 1000 * 60 * 10,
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
    <div className="min-h-screen bg-white text-slate-900 dark:bg-obsidian-950 dark:text-slate-100 flex flex-col transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-600 focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Navbar
        displayCity={displayCity}
        displayPin={displayPin}
        cities={PUBLIC_CITIES}
        selectedCity={selectedCity}
        onSelectCity={setSelectedCity}
        demoSmog={demoSmog}
        onToggleDemoSmog={toggleDemoSmog}
        activeTab={activeTab}
        onChangeTab={handleChangeTab}
        isAuthenticated={isAuthenticated}
        onLogout={logout}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 pb-24 focus:outline-none">
        {(aqiData?.severe_smog || demoSmog) && (
          <SevereSmogBanner isDemo={aqiData?.is_demo || demoSmog} />
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div id="tabpanel-overview" role="tabpanel" aria-labelledby="tab-overview" tabIndex={0} className="space-y-8 focus:outline-none">
            {aqiLoading ? (
              <div className="h-96 rounded-3xl bg-slate-200 dark:bg-[#12151E] border border-slate-200 dark:border-white/10 animate-pulse" />
            ) : aqiData ? (
              <HeroAQI
                city={displayCity}
                pinCode={displayPin}
                naqi={aqiData.cpcb_naqi}
                category={aqiData.category}
                dominantPollutant={aqiData.dominant_pollutant}
                pm25={Number(aqiData.raw_pollutants?.pm2_5 ?? 45)}
                pm10={Number(aqiData.raw_pollutants?.pm10 ?? 80)}
                healthImpact={aqiData.health_impact}
                hourlyForecast={aqiData.hourly_forecast || []}
                isStale={aqiData.is_stale}
                isAuthenticated={isAuthenticated}
                onSelectTab={handleChangeTab}
                onPromptAuth={(reason) => setAuthModalReason(reason)}
              />
            ) : (
              // Service unreachable — show skeleton hero with friendly status indicator
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-obsidian-900 shadow-sm p-6 sm:p-8 xl:p-12 space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                    Live AQI Temporarily Unavailable
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Retrying connection to VAYU air-quality service…
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="h-20 w-48 rounded-lg bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
                  <div className="h-6 w-80 rounded-lg bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
                  <div className="h-4 w-64 rounded-lg bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live air-quality telemetry is temporarily unavailable. Check your connection or try again shortly.
                </p>
              </div>
            )}

            {aqiData && (
              <GRAPAlertCard naqi={aqiData.cpcb_naqi} vulnerabilities={householdVulns} />
            )}

            <CheckMySkyCard lat={lat} lon={lon} city={displayCity} />

            <AQIComparisonGrid />

            <IAQRiskCard
              outdoorPm25={aqiData?.raw_pollutants?.pm2_5 != null ? Number(aqiData.raw_pollutants.pm2_5) : null}
              aqiLoading={aqiLoading}
              isAuthenticated={isAuthenticated}
              onPromptAuth={(reason) => setAuthModalReason(reason)}
            />

            {isAuthenticated ? (
              <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#12151E] p-6 shadow-sm dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                    <Home className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    Your Household Baseline
                  </h2>
                  <Link
                    to="/onboarding"
                    className="text-xs font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 flex items-center gap-1"
                  >
                    Edit Setup <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] p-4 rounded-xl dark:border-white/[0.08]">
                    <span className="text-slate-500 dark:text-slate-400 block">Location</span>
                    <span className="font-bold text-slate-950 dark:text-white text-sm mt-1 block">
                      {household?.city || displayCity} ({household?.pin_code || displayPin})
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] p-4 rounded-xl dark:border-white/[0.08]">
                    <span className="text-slate-500 dark:text-slate-400 block">Family Roster</span>
                    <span className="font-bold text-slate-950 dark:text-white text-sm mt-1 block">
                      {household?.family_members?.length || 0} Members Registered
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] p-4 rounded-xl dark:border-white/[0.08]">
                    <span className="text-slate-500 dark:text-slate-400 block">Indoor Purifier</span>
                    <span className="font-bold text-slate-950 dark:text-white text-sm mt-1 block">
                      {household?.has_air_purifier ? 'HEPA Active' : 'None (DIY Hacks Ready)'}
                    </span>
                  </div>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/15 dark:bg-[#12151E] p-8 sm:p-10 text-center space-y-4 shadow-sm dark:shadow-none">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Protect your family before the next smog spike.
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                  Complete a 90-second household profile to unlock your Indoor Air Risk score,
                  asthma/senior priority alerts, and daily low-emission routine swaps.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 text-xs sm:text-sm font-semibold dark:hover:bg-teal-300 transition"
                  >
                    Create Free Account
                  </Link>
                  <Link
                    to="/login"
                    className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 text-xs sm:text-sm font-medium dark:hover:bg-white/[0.06] transition"
                  >
                    Sign In
                  </Link>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: BODY & INVERSION AWARENESS */}
        {activeTab === 'health' && (
          <div id="tabpanel-health" role="tabpanel" aria-labelledby="tab-health" tabIndex={0} className="space-y-6 focus:outline-none">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
                Body Impact &amp; Winter Inversion
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                {aqiData
                  ? `Physiological effects of ${Math.round(aqiData.raw_pollutants?.pm2_5 ?? 45)} µg/m³ PM2.5 and today's safest outdoor dispersion window.`
                  : 'Physiological effects of PM2.5 exposure and daily outdoor dispersion guidance.'}
              </p>
            </div>

            {aqiLoading ? (
              <div className="h-72 rounded-2xl bg-slate-200 dark:bg-[#12151E] border border-slate-200 dark:border-white/10 animate-pulse" />
            ) : aqiData ? (
              <AwarenessSection
                naqi={aqiData.cpcb_naqi}
                category={aqiData.category}
                pm25={Number(aqiData.raw_pollutants?.pm2_5 ?? 45)}
                hourlyForecast={aqiData.hourly_forecast || []}
                familyMembers={household?.family_members || []}
                isAuthenticated={isAuthenticated}
                onPromptAuth={(reason) => setAuthModalReason(reason)}
              />
            ) : (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 p-6 space-y-2">
                <div className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                  Live AQI data unavailable
                </div>
                <p className="text-xs text-amber-700 dark:text-amber-200/80 leading-relaxed">
                  Unable to load live PM2.5 or hourly forecast data. Start the backend server and refresh to view physiological impact cards.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ROUTINES & IAQ */}
        {activeTab === 'routines' && (
          <div id="tabpanel-routines" role="tabpanel" aria-labelledby="tab-routines" tabIndex={0} className="space-y-8 focus:outline-none">
            <IAQRiskCard
              outdoorPm25={aqiData?.raw_pollutants?.pm2_5 != null ? Number(aqiData.raw_pollutants.pm2_5) : null}
              aqiLoading={aqiLoading}
              isAuthenticated={isAuthenticated}
              onPromptAuth={(reason) => setAuthModalReason(reason)}
            />

            <RoutinesSection
              demoSmog={demoSmog}
              isAuthenticated={isAuthenticated}
              onPromptAuth={(reason) => setAuthModalReason(reason)}
            />

            <ExposureTrendCard isAuthenticated={isAuthenticated} />

            <AlternativesBrowser />
          </div>
        )}

        {/* TAB 4: COMMUNITY */}
        {activeTab === 'community' && (
          <div id="tabpanel-community" role="tabpanel" aria-labelledby="tab-community" tabIndex={0} className="focus:outline-none">
            <CommunitySection
              pinCode={displayPin}
              city={displayCity}
              isAuthenticated={isAuthenticated}
              onPromptAuth={(reason) => setAuthModalReason(reason)}
            />
          </div>
        )}
      </main>

      {/* Multi-Column Footer */}
      <footer className="border-t border-slate-200 dark:border-white/[0.07] bg-white dark:bg-obsidian-950 py-10 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-slate-950 dark:text-white font-bold text-sm">
              <Wind className="h-4 w-4 text-teal-600 dark:text-teal-400" /> VAYU
            </div>
            <p className="text-slate-500 leading-relaxed">
              CPCB-aligned atmospheric intelligence &amp; low-emission routines for Indian families.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-800 dark:text-slate-300">Modules</div>
            <ul className="space-y-1.5 text-slate-500">
              <li><button onClick={() => handleChangeTab('overview')} className="hover:text-slate-900 dark:hover:text-slate-200">Live CPCB NAQI</button></li>
              <li><button onClick={() => handleChangeTab('health')} className="hover:text-slate-900 dark:hover:text-slate-200">Body &amp; Inversion</button></li>
              <li><button onClick={() => handleChangeTab('routines')} className="hover:text-slate-900 dark:hover:text-slate-200">Routines &amp; IAQ</button></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-800 dark:text-slate-300">Standards</div>
            <ul className="space-y-1.5 text-slate-500">
              <li>CPCB India NAQI</li>
              <li>WRI India Emissions</li>
              <li>Open-Meteo Forecasts</li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-800 dark:text-slate-300">Account</div>
            <ul className="space-y-1.5 text-slate-500">
              <li><Link to="/login" className="hover:text-slate-900 dark:hover:text-slate-200">Sign In</Link></li>
              <li><Link to="/register" className="hover:text-slate-900 dark:hover:text-slate-200">90-Sec Setup</Link></li>
            </ul>
          </div>
        </div>
      </footer>

      {/* Bottom-Right AI FAB */}
      <button
        type="button"
        onClick={() => {
          if (isAuthenticated) {
            navigate(`/chat?from=${activeTab}${demoSmog ? '&demo_smog=true' : ''}`);
          } else {
            setAuthModalReason(
              'Sign in to chat with VAYU AI in English or Hinglish and update your daily routine.'
            );
          }
        }}
        aria-label="Open VAYU AI Assistant"
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-slate-900 hover:bg-teal-600 text-white dark:bg-teal-400 dark:hover:bg-teal-300 dark:text-slate-950 shadow-xl flex items-center justify-center transition"
      >
        <Sparkles className="h-6 w-6" />
      </button>

      <AuthPromptModal
        isOpen={!!authModalReason}
        reason={authModalReason || ''}
        onClose={() => setAuthModalReason(null)}
      />

      <HighAQISafetyModal
        isOpen={
          !!aqiData &&
          aqiData.cpcb_naqi > 200 &&
          dismissedSafetyKey !== `${displayPin}-${demoSmog}`
        }
        city={displayCity}
        naqi={aqiData?.cpcb_naqi ?? 0}
        category={aqiData?.category ?? 'Poor'}
        onClose={() => setDismissedSafetyKey(`${displayPin}-${demoSmog}`)}
      />
    </div>
  );
};

export default Dashboard;
