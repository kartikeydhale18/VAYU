import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroAQI } from './HeroAQI';
import { IAQRiskCard } from './IAQRiskCard';
import { RoutinesSection } from './RoutinesSection';
import { CommunitySection } from './CommunitySection';
import api from '../services/api';

const makeClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

describe('HeroAQI', () => {
  it('renders live NAQI, safest window, stale badge, and bar pinning', () => {
    const onSelectTab = vi.fn();
    render(
      <MemoryRouter>
        <HeroAQI
          city="Pune"
          pinCode="411001"
          naqi={68}
          category="Satisfactory"
          dominantPollutant="PM2.5"
          pm25={40}
          pm10={41}
          healthImpact="Minor breathing discomfort to sensitive people."
          hourlyForecast={[
            { time: '14:00', pm25: 22, pm10: 35, predicted_naqi: 45 },
            { time: '15:00', pm25: 24, pm10: 38, predicted_naqi: 48 },
          ]}
          isStale
          isAuthenticated={false}
          onSelectTab={onSelectTab}
          onPromptAuth={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getAllByText('68').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/STALE FALLBACK/i)).toBeInTheDocument();
    expect(screen.getByText(/Safest 2-hr window/i)).toBeInTheDocument();

    const bar = screen.getByRole('button', { name: /2:00 PM: 22 µg\/m³ PM2\.5/i });
    fireEvent.click(bar);
    expect(screen.getByText(/2:00 PM · 22 µg\/m³/i)).toBeInTheDocument();
  });
});

describe('IAQRiskCard', () => {
  it('prompts auth when unauthenticated and renders score when authenticated', async () => {
    const onPromptAuth = vi.fn();
    const { rerender } = render(
      <QueryClientProvider client={makeClient()}>
        <IAQRiskCard outdoorPm25={110} isAuthenticated={false} onPromptAuth={onPromptAuth} />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Sign in to Calculate/i }));
    expect(onPromptAuth).toHaveBeenCalledTimes(1);

    const spy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        iaq_risk_score: 42,
        risk_band: 'Moderate',
        purifier_ach: 5.0,
        top_hacks: [{ id: 'h1', title: 'Run kitchen exhaust', impact: '-20% PM2.5', category: 'kitchen' }],
      },
    });
    rerender(
      <QueryClientProvider client={makeClient()}>
        <IAQRiskCard outdoorPm25={110} isAuthenticated onPromptAuth={onPromptAuth} />
      </QueryClientProvider>
    );
    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('Run kitchen exhaust')).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('RoutinesSection', () => {
  it('prompts auth when signed out and shows action error on mutation failure', async () => {
    const onPromptAuth = vi.fn();
    const { rerender } = render(
      <QueryClientProvider client={makeClient()}>
        <RoutinesSection demoSmog={false} isAuthenticated={false} onPromptAuth={onPromptAuth} />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Sign in to Unlock Daily Routine/i }));
    expect(onPromptAuth).toHaveBeenCalledTimes(1);

    const getSpy = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/routines/today')) {
        return {
          data: {
            id: 'r1',
            date: '2026-11-29',
            safest_window: { start_time: '14:00', end_time: '16:00', label: '14:00 – 16:00', avg_pm25: 25 },
            tasks: [
              {
                task_id: 'morning_walk',
                time_slot: '06:30',
                task_title: 'Morning Walk',
                is_indoor: false,
                default_alternative: 'Indoor yoga',
                status: 'pending',
                is_smog_adapted: false,
                impact_factor: { co2_saved_kg: 0.2, inr_saved: 10 },
              },
            ],
          },
        };
      }
      return {
        data: { co2_saved_kg: 1.5, inr_saved: 70, cigarettes_avoided: 2.1, total_actions: 3 },
      };
    });
    const postSpy = vi.spyOn(api, 'post').mockRejectedValue(new Error('Network error'));

    rerender(
      <QueryClientProvider client={makeClient()}>
        <RoutinesSection demoSmog={false} isAuthenticated onPromptAuth={onPromptAuth} />
      </QueryClientProvider>
    );

    const doneBtn = await screen.findByRole('button', { name: /Mark Done/i });
    fireEvent.click(doneBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not update routine task/i);

    getSpy.mockRestore();
    postSpy.mockRestore();
  });
});

describe('CommunitySection', () => {
  it('separates query errors from empty hazard feed and renders active reports', async () => {
    const errSpy = vi.spyOn(api, 'get').mockRejectedValue(new Error('503'));
    const { rerender } = render(
      <QueryClientProvider client={makeClient()}>
        <CommunitySection pinCode="411001" city="Pune" isAuthenticated={false} onPromptAuth={vi.fn()} />
      </QueryClientProvider>
    );
    expect(await screen.findByText(/Unable to load live hazard reports for PIN 411001/i)).toBeInTheDocument();
    errSpy.mockRestore();

    const okSpy = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/community/impact')) {
        return {
          data: {
            pin_code: '411001',
            co2_saved_kg: 4.2,
            inr_saved: 140,
            total_actions: 6,
            active_reports_6h: 1,
          },
        };
      }
      return {
        data: [
          {
            id: 'rep-1',
            pin_code: '411001',
            hazard_type: 'garbage_burning',
            landmark_note: 'Near FC Road Gate',
            created_at: new Date().toISOString(),
          },
        ],
      };
    });

    rerender(
      <QueryClientProvider client={makeClient()}>
        <CommunitySection pinCode="411002" city="Pune" isAuthenticated={false} onPromptAuth={vi.fn()} />
      </QueryClientProvider>
    );
    expect(await screen.findByText('Near FC Road Gate')).toBeInTheDocument();
    okSpy.mockRestore();
  });
});
