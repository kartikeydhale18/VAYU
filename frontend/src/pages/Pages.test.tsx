import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { Login } from './Login';
import { Register } from './Register';
import { Chat } from './Chat';

describe('Auth & Chat Pages', () => {
  it('validates password mismatch and length on Register before calling API', async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <Register />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('family@example.com'), {
      target: { value: 'test@example.com' },
    });
    const pwInput = screen.getByPlaceholderText('Min 6 characters');
    const confirmInput = screen.getByPlaceholderText('••••••••');
    fireEvent.change(pwInput, { target: { value: 'abc123' } });
    fireEvent.change(confirmInput, { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Onboarding/i }));
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();

    fireEvent.change(pwInput, { target: { value: '123' } });
    fireEvent.change(confirmInput, { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Onboarding/i }));
    expect(await screen.findByText('Password must be at least 6 characters')).toBeInTheDocument();
  });

  it('renders Login form controls cleanly', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <Login />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByPlaceholderText('family@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('announces HTTP 429 rate limit in Chat live region', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 429 })
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <Chat />
        </QueryClientProvider>
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText(/Ask in English or Hinglish/i);
    fireEvent.change(input, { target: { value: 'Walk kab karu?' } });
    fireEvent.click(screen.getByRole('button', { name: /Send message/i }));

    const matches = await screen.findAllByText(/Rate limit reached \(15 messages\/min\)/i);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    fetchSpy.mockRestore();
  });

  it('prefills existing household and resolves new city coordinates on Onboarding', async () => {
    const { Onboarding } = await import('./Onboarding');
    const apiModule = await import('../services/api');
    const getSpy = vi.spyOn(apiModule.default, 'get').mockResolvedValue({
      data: {
        city: 'Mumbai',
        pin_code: '400001',
        latitude: 19.076,
        longitude: 72.8777,
        micro_env_tags: ['dense_residential'],
        floor_level: 'mid',
        has_exhaust: true,
        has_air_purifier: false,
        budget_tier: 'budget',
        family_members: [
          {
            label: 'Self',
            age_group: 'adult_18_59',
            sensitivities: [],
            primary_commute: 'petrol_2w',
            daily_distance_km: 12,
          },
        ],
      },
    });
    const postSpy = vi.spyOn(apiModule.default, 'post').mockResolvedValue({ data: {} });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <Onboarding />
        </QueryClientProvider>
      </MemoryRouter>
    );

    const cityInput = await screen.findByDisplayValue('Mumbai');
    fireEvent.change(cityInput, { target: { value: 'Delhi' } });
    expect(screen.getByDisplayValue('110001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next: Home Air Quality Baseline/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next: Family Vulnerabilities/i }));
    fireEvent.click(screen.getByRole('button', { name: /Complete Setup & Open Dashboard/i }));

    await vi.waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/household',
        expect.objectContaining({
          city: 'Delhi',
          pin_code: '110001',
          latitude: 28.6139,
          longitude: 77.209,
        })
      );
    });

    getSpy.mockRestore();
    postSpy.mockRestore();
  });

  it('preserves empty family_members and early city edits during slow household load', async () => {
    const { Onboarding } = await import('./Onboarding');
    const apiModule = await import('../services/api');

    let resolveGet: ((val: { data: Record<string, unknown> }) => void) | undefined;
    const getSpy = vi.spyOn(apiModule.default, 'get').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGet = resolve;
        })
    );
    const postSpy = vi.spyOn(apiModule.default, 'post').mockResolvedValue({ data: {} });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <Onboarding />
        </QueryClientProvider>
      </MemoryRouter>
    );

    // Edit city before GET /household resolves
    const cityInput = screen.getByDisplayValue('Pune');
    fireEvent.change(cityInput, { target: { value: 'Delhi' } });

    resolveGet?.({
      data: {
        city: 'Mumbai',
        pin_code: '400001',
        latitude: 19.076,
        longitude: 72.8777,
        micro_env_tags: ['main_road'],
        floor_level: 'high',
        has_exhaust: false,
        has_air_purifier: true,
        budget_tier: 'mid',
        family_members: [],
      },
    });

    await vi.waitFor(() => {
      expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('high');
    });
    expect(screen.getByDisplayValue('Delhi')).toBeInTheDocument();
    expect(screen.getByDisplayValue('110001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next: Home Air Quality Baseline/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next: Family Vulnerabilities/i }));
    expect(screen.getByText('Household Members (0)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Complete Setup & Open Dashboard/i }));
    await vi.waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/household',
        expect.objectContaining({
          city: 'Delhi',
          pin_code: '110001',
          family_members: [],
        })
      );
    });

    getSpy.mockRestore();
    postSpy.mockRestore();
  });

  it('aborts hanging geocoding lookup and falls back to existing coordinates', async () => {
    const { Onboarding } = await import('./Onboarding');
    const apiModule = await import('../services/api');
    const getSpy = vi.spyOn(apiModule.default, 'get').mockRejectedValue(new Error('Not found'));
    const postSpy = vi.spyOn(apiModule.default, 'post').mockResolvedValue({ data: {} });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <Onboarding />
        </QueryClientProvider>
      </MemoryRouter>
    );

    const cityInput = screen.getByDisplayValue('Pune');
    fireEvent.change(cityInput, { target: { value: 'UnknownTown' } });

    fireEvent.click(screen.getByRole('button', { name: /Next: Home Air Quality Baseline/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next: Family Vulnerabilities/i }));
    fireEvent.click(screen.getByRole('button', { name: /Complete Setup & Open Dashboard/i }));

    await vi.waitFor(
      () => {
        expect(postSpy).toHaveBeenCalledWith(
          '/household',
          expect.objectContaining({
            city: 'UnknownTown',
            latitude: 18.5204,
            longitude: 73.8567,
          })
        );
      },
      { timeout: 5000 }
    );

    fetchSpy.mockRestore();
    getSpy.mockRestore();
    postSpy.mockRestore();
  });
});
