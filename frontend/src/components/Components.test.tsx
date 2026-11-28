import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AQIBadge } from './AQIBadge';
import { SevereSmogBanner } from './SevereSmogBanner';
import { AQIComparisonGrid } from './AQIComparisonGrid';
import { HighAQISafetyModal } from './HighAQISafetyModal';
import { AuthPromptModal } from './AuthPromptModal';
import { AlternativesBrowser } from './AlternativesBrowser';
import { Navbar } from './Navbar';
import { ThemeProvider } from '../context/ThemeContext';
import api from '../services/api';

describe('Core UI & Accessibility Components', () => {
  it('renders AQIBadge with NAQI and category', () => {
    render(<AQIBadge naqi={435} category="Severe" dominantPollutant="PM2.5" />);
    expect(screen.getByText('435')).toBeInTheDocument();
    expect(screen.getByText('Severe')).toBeInTheDocument();
  });

  it('renders SevereSmogBanner with demo indicator when active', () => {
    render(<SevereSmogBanner isDemo />);
    expect(screen.getByText(/Severe Smog Emergency Active/i)).toBeInTheDocument();
    expect(screen.getByText(/Demo Mode/i)).toBeInTheDocument();
  });

  it('renders AQIComparisonGrid with conditional safe-window ventilation guidance', () => {
    render(<AQIComparisonGrid />);
    expect(
      screen.getByText(/Ventilates only during a safe clean-air window; keeps windows sealed in severe smog/i)
    ).toBeInTheDocument();
  });

  it('supports Escape close and dialog ARIA in HighAQISafetyModal', () => {
    const onClose = vi.fn();
    render(
      <HighAQISafetyModal isOpen city="Delhi" naqi={435} category="Severe" onClose={onClose} />
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Immediate Safety Measures for Delhi/i)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders AuthPromptModal with reason and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <AuthPromptModal isOpen reason="Sign in to track daily routines." onClose={onClose} />
      </MemoryRouter>
    );
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Sign in to track daily routines.')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('exposes aria-pressed state on AlternativesBrowser budget filter buttons', async () => {
    const spy = vi.spyOn(api, 'get').mockResolvedValue({
      data: [
        {
          id: 'mask-1',
          name: '3M 9504IN N95',
          category: 'masks',
          budget_tier: 'budget',
          cost_inr_min: 70,
          cost_inr_max: 120,
          impact_summary: 'Blocks 95% PM2.5',
          caveat: 'Replace when straps loosen',
        },
      ],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AlternativesBrowser />
      </QueryClientProvider>
    );

    const allBtn = await screen.findByRole('button', { name: 'All Budgets' });
    const budgetBtn = screen.getByRole('button', { name: /Budget \(₹0–₹3k\)/i });
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(budgetBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(budgetBtn);
    expect(budgetBtn).toHaveAttribute('aria-pressed', 'true');
    expect(allBtn).toHaveAttribute('aria-pressed', 'false');
    spy.mockRestore();
  });

  it('exposes role=tablist and aria-selected on Navbar tabs', () => {
    const onChangeTab = vi.fn();
    render(
      <MemoryRouter>
        <ThemeProvider>
          <Navbar
            displayCity="Pune"
            displayPin="411001"
            cities={[{ name: 'Pune', pin: '411001', lat: 18.52, lon: 73.86 }]}
            selectedCity={{ name: 'Pune', pin: '411001', lat: 18.52, lon: 73.86 }}
            onSelectCity={vi.fn()}
            demoSmog={false}
            onToggleDemoSmog={vi.fn()}
            activeTab="health"
            onChangeTab={onChangeTab}
            isAuthenticated={false}
            onLogout={vi.fn()}
          />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('tablist', { name: /Dashboard sections/i })).toBeInTheDocument();
    const healthTab = screen.getByRole('tab', { name: /Body & Inversion/i });
    const overviewTab = screen.getByRole('tab', { name: /Overview/i });
    expect(healthTab).toHaveAttribute('aria-selected', 'true');
    expect(healthTab).toHaveAttribute('aria-controls', 'tabpanel-health');
    expect(overviewTab).toHaveAttribute('aria-selected', 'false');
    fireEvent.keyDown(healthTab, { key: 'ArrowRight' });
    expect(onChangeTab).toHaveBeenCalledWith('routines');
    fireEvent.click(overviewTab);
    expect(onChangeTab).toHaveBeenCalledWith('overview');
  });
});
