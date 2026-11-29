import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GRAPAlertCard } from './GRAPAlertCard';
import { CheckMySkyCard } from './CheckMySkyCard';
import { ExposureTrendCard } from './ExposureTrendCard';
import api from '../services/api';

const makeClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

describe('New Phase Features (GRAP, CheckMySky, 30-Day Trend)', () => {
  it('renders GRAPAlertCard with stage advisory from backend', async () => {
    const spy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        stage: 3,
        stage_roman: 'III',
        title: 'GRAP Stage III · Severe',
        severity: 'high',
        summary: 'Severe winter smog (401–450 NAQI).',
        actions: ['Shift morning walks indoors.', 'Keep windows sealed.'],
      },
    });
    render(
      <QueryClientProvider client={makeClient()}>
        <GRAPAlertCard naqi={425} vulnerabilities={['asthma']} />
      </QueryClientProvider>
    );
    expect(await screen.findByText('GRAP Stage III · Severe')).toBeInTheDocument();
    expect(screen.getByText('Shift morning walks indoors.')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('renders CheckMySkyCard upload trigger cleanly', () => {
    render(<CheckMySkyCard lat={18.52} lon={73.85} city="Pune" />);
    expect(screen.getByRole('button', { name: /Check My Sky/i })).toBeInTheDocument();
  });

  it('renders ExposureTrendCard 30-day totals when authenticated', async () => {
    const spy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        days: [
          {
            date: '2026-11-28',
            co2_saved_kg: 1.5,
            inr_saved: 70,
            cigarettes_avoided: 2.0,
            actions: 2,
          },
        ],
        total_co2_saved_kg: 1.5,
        total_inr_saved: 70,
        total_cigarettes_avoided: 2.0,
        total_actions: 2,
      },
    });
    render(
      <QueryClientProvider client={makeClient()}>
        <ExposureTrendCard isAuthenticated />
      </QueryClientProvider>
    );
    expect(await screen.findByText(/2 actions · 2.0 cig eq\. avoided/i)).toBeInTheDocument();
    spy.mockRestore();
  });
});
