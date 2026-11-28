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
});
