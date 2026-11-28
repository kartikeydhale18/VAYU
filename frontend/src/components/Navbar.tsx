import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import {
  Wind,
  MapPin,
  LogIn,
  LogOut,
  Flame,
  LayoutDashboard,
  HeartPulse,
  CheckSquare,
  Users,
  Sun,
  Moon,
  Menu,
  X,
} from 'lucide-react';

export type DashboardTab = 'overview' | 'health' | 'routines' | 'community';

export interface CityOption {
  name: string;
  pin: string;
  lat: number;
  lon: number;
}

interface NavbarProps {
  displayCity: string;
  displayPin: string;
  cities: CityOption[];
  selectedCity: CityOption;
  onSelectCity: (city: CityOption) => void;
  demoSmog: boolean;
  onToggleDemoSmog: () => void;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  isAuthenticated: boolean;
  onLogout: () => void;
}

const TABS: { id: DashboardTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview',  label: 'Overview',        icon: LayoutDashboard },
  { id: 'health',    label: 'Body & Inversion', icon: HeartPulse },
  { id: 'routines',  label: 'Routines & IAQ',   icon: CheckSquare },
  { id: 'community', label: 'Community',        icon: Users },
];

export const Navbar: React.FC<NavbarProps> = ({
  displayCity,
  displayPin,
  cities,
  selectedCity,
  onSelectCity,
  demoSmog,
  onToggleDemoSmog,
  activeTab,
  onChangeTab,
  isAuthenticated,
  onLogout,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    prefix: 'tab' | 'mobile-tab'
  ) => {
    const isVertical = prefix === 'mobile-tab';
    let nextIdx: number | null = null;
    if ((!isVertical && e.key === 'ArrowRight') || (isVertical && e.key === 'ArrowDown')) {
      nextIdx = (idx + 1) % TABS.length;
    } else if ((!isVertical && e.key === 'ArrowLeft') || (isVertical && e.key === 'ArrowUp')) {
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = TABS.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = TABS[nextIdx];
    onChangeTab(nextTab.id);
    requestAnimationFrame(() => {
      document.getElementById(`${prefix}-${nextTab.id}`)?.focus();
    });
  };

  return (
    <header className="sticky top-0 z-40 transition-colors">
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div className="bg-white/90 dark:bg-obsidian-950/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center gap-3">

          {/* Brand */}
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0 mr-auto sm:mr-0">
            <div className="h-7 w-7 rounded-lg bg-teal-500/10 dark:bg-teal-400/10 border border-teal-500/30 dark:border-teal-400/30 flex items-center justify-center">
              <Wind className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            </div>
            <span className="text-sm font-bold tracking-widest text-slate-900 dark:text-white uppercase">
              VAYU
            </span>
          </Link>

          {/* Center: City selector — desktop only */}
          <div className="hidden sm:flex items-center gap-1.5 mx-auto">
            <MapPin className="h-3.5 w-3.5 text-teal-500 dark:text-teal-400 shrink-0" />
            {!isAuthenticated ? (
              <select
                aria-label="Select city"
                value={selectedCity.name}
                onChange={(e) => {
                  const found = cities.find((c) => c.name === e.target.value);
                  if (found) onSelectCity(found);
                }}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white focus:outline-none cursor-pointer"
              >
                {cities.map((c) => (
                  <option key={c.name} value={c.name} className="bg-white dark:bg-obsidian-800 text-slate-900 dark:text-slate-100">
                    {c.name} ({c.pin})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {displayCity} · {displayPin}
              </span>
            )}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition-colors"
            >
              {theme === 'dark'
                ? <Sun className="h-3.5 w-3.5 text-amber-400" />
                : <Moon className="h-3.5 w-3.5" />}
            </button>

            {/* Sim Smog toggle */}
            <button
              type="button"
              onClick={onToggleDemoSmog}
              title="Toggle Severe Smog Demo (NAQI 435)"
              className={`hidden sm:flex px-2.5 py-1.5 rounded-md text-[11px] font-semibold border items-center gap-1.5 transition-colors ${
                demoSmog
                  ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/10 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Flame className={`h-3 w-3 ${demoSmog ? 'text-red-500 dark:text-red-400' : ''}`} />
              {demoSmog ? 'Smog: ON' : 'Sim Smog'}
            </button>

            {/* Auth */}
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onLogout}
                className="hidden sm:flex px-3 py-1.5 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white items-center gap-1.5 transition-colors"
              >
                <LogOut className="h-3 w-3" />
                Sign Out
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <LogIn className="h-3 w-3" />
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="px-3 py-1.5 rounded-md text-[11px] font-semibold bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-white dark:hover:bg-teal-400 transition-colors"
                >
                  Get Started
                </Link>
              </div>
            )}

            {/* Mobile hamburger */}
            <button
              type="button"
              className="sm:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-400"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* ── Tab bar (Desktop & Tablet; mobile tabs live inside the sidebar drawer) ── */}
      <nav
        aria-label="Dashboard sections"
        className="hidden sm:block bg-white/90 dark:bg-obsidian-950/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/[0.07]"
      >
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex overflow-x-auto no-scrollbar"
        >
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`tabpanel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onChangeTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx, 'tab')}
                className={`relative flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 shrink-0 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                    : 'border-transparent text-slate-500 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <Icon aria-hidden="true" className={`h-3.5 w-3.5 ${isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-600'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* ── Mobile slide-down sidebar menu ──────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="sm:hidden bg-white dark:bg-obsidian-900 border-b border-slate-200 dark:border-white/10 px-4 py-4 space-y-3">
          {/* 4 Navigation Sections inside Mobile Sidebar */}
          <div role="tablist" aria-orientation="vertical" aria-label="Mobile dashboard sections" className="space-y-1 pb-3 border-b border-slate-200 dark:border-white/10">
            {TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`mobile-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`tabpanel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => {
                    onChangeTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  onKeyDown={(e) => handleTabKeyDown(e, idx, 'mobile-tab')}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* City selector */}
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
            <MapPin className="h-3.5 w-3.5 text-teal-500 shrink-0" />
            {!isAuthenticated ? (
              <select
                aria-label="Select city"
                value={selectedCity.name}
                onChange={(e) => {
                  const found = cities.find((c) => c.name === e.target.value);
                  if (found) { onSelectCity(found); setMobileMenuOpen(false); }
                }}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none w-full"
              >
                {cities.map((c) => (
                  <option key={c.name} value={c.name} className="bg-white dark:bg-obsidian-800">
                    {c.name} ({c.pin})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-slate-600 dark:text-slate-300">{displayCity} · {displayPin}</span>
            )}
          </div>

          {/* Sim Smog */}
          <button
            type="button"
            onClick={() => { onToggleDemoSmog(); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
              demoSmog
                ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/15 dark:border-red-500/40 dark:text-red-300'
                : 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/10 dark:text-slate-300'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {demoSmog ? 'Smog Demo: ON — tap to disable' : 'Enable Sim Smog (NAQI 435)'}
          </button>

          {/* Auth */}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => { onLogout(); setMobileMenuOpen(false); }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-white/[0.04]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          ) : (
            <div className="flex gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 text-center px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 text-center px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-teal-500 text-white"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export default Navbar;
