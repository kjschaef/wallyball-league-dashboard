import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlayerCards } from '@/app/components/PlayerCards';
import { AdminProvider } from '@/app/components/AdminProvider';

jest.mock('@/app/components/ChatBot', () => ({
  ChatBot: () => null,
}));

describe('PlayerCards', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Active Alice',
              yearsPlayed: 2,
              record: { wins: 10, losses: 5, totalGames: 15 },
              winPercentage: 66.7,
              totalPlayingTime: 20,
              lastGameDate: new Date().toISOString(),
            },
            {
              id: 2,
              name: 'Inactive Bob',
              yearsPlayed: 3,
              record: { wins: 5, losses: 5, totalGames: 10 },
              winPercentage: 50.0,
              totalPlayingTime: 10,
              lastGameDate: '2024-01-01T00:00:00.000Z',
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: false }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });
  });

  it('hides edit, mark inactive, and delete controls when not admin', async () => {
    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Active Alice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit player/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark player inactive/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete player/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dossier/i })).toBeInTheDocument();
  });

  it('renders active players and keeps inactive players collapsed by default', async () => {
    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Active Alice')).toBeInTheDocument();
    expect(screen.queryByText('Inactive Bob')).not.toBeInTheDocument();

    const inactiveToggle = screen.getByRole('button', { name: /Inactive Players/i });
    expect(inactiveToggle).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      fireEvent.click(inactiveToggle);
    });

    expect(inactiveToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Inactive Bob')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(inactiveToggle);
    });

    expect(inactiveToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Inactive Bob')).not.toBeInTheDocument();
  });

  it('renders experience level badge for players', async () => {
    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Provisional')).toBeInTheDocument();
  });

  it('renders mark inactive button on active players with match history when admin', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Active Alice',
              yearsPlayed: 2,
              record: { wins: 10, losses: 5, totalGames: 15 },
              winPercentage: 66.7,
              totalPlayingTime: 20,
              lastGameDate: new Date().toISOString(),
              isActive: true,
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 1, isActive: false }),
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: true }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Active Alice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete player/i })).not.toBeInTheDocument();

    const markInactiveBtn = screen.getByRole('button', { name: /mark player inactive/i });
    expect(markInactiveBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(markInactiveBtn);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/players',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ id: 1, isActive: false }),
      })
    );
  });

  it('displays delete button and confirmation dialog only for players with 0 games when admin', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 99,
              name: 'Zero Game Zack',
              yearsPlayed: 1,
              record: { wins: 0, losses: 0, totalGames: 0 },
              winPercentage: 0,
              totalPlayingTime: 0,
              lastGameDate: null,
              isActive: true,
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: true }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Zero Game Zack')).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: /delete player/i });
    await act(async () => {
      fireEvent.click(deleteBtn);
    });

    expect(
      screen.getByText(/This player has no match history and will be permanently removed/i)
    ).toBeInTheDocument();
  });

  it('renders manually inactive players with badge and allows marking them active when admin', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Active Alice',
              yearsPlayed: 2,
              record: { wins: 10, losses: 5, totalGames: 15 },
              winPercentage: 66.7,
              totalPlayingTime: 20,
              lastGameDate: new Date().toISOString(),
              isActive: true,
            },
            {
              id: 3,
              name: 'Manual Inactive Charlie',
              yearsPlayed: 1,
              record: { wins: 3, losses: 3, totalGames: 6 },
              winPercentage: 50.0,
              totalPlayingTime: 6,
              lastGameDate: new Date().toISOString(),
              isActive: false,
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 3, isActive: true }),
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: true }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    const inactiveToggle = await screen.findByRole('button', { name: /Inactive Players/i });
    await act(async () => {
      fireEvent.click(inactiveToggle);
    });

    expect(screen.getByText('Manual Inactive Charlie')).toBeInTheDocument();
    expect(screen.getByText('Manually Inactive')).toBeInTheDocument();

    const markActiveBtn = screen.getByRole('button', { name: /mark player active/i });
    await act(async () => {
      fireEvent.click(markActiveBtn);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/players',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ id: 3, isActive: true }),
      })
    );
  });

  it('renders SMS opt-in indicator and submits phoneNumber and smsOptIn from Edit Player dialog', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Active Alice',
              yearsPlayed: 2,
              record: { wins: 10, losses: 5, totalGames: 15 },
              winPercentage: 66.7,
              totalPlayingTime: 20,
              lastGameDate: new Date().toISOString(),
              isActive: true,
              phoneNumber: '+15551234567',
              smsOptIn: true,
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 1, name: 'Active Alice' }),
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: true }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByLabelText('SMS Reminders Opted-In')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit player/i }));

    const phoneInput = await screen.findByLabelText('Phone Number');
    const optInCheckbox = screen.getByLabelText('Opt in to weekly SMS RSVP reminders');
    expect(phoneInput).toHaveValue('+15551234567');
    expect(optInCheckbox).toBeChecked();

    fireEvent.change(phoneInput, { target: { value: '5559876543' } });
    fireEvent.click(optInCheckbox);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    });

    const putCall = (global.fetch as jest.Mock).mock.calls.find(
      ([url, opts]) => url === '/api/players' && opts?.method === 'PUT'
    );
    expect(putCall).toBeDefined();
    expect(JSON.parse(putCall[1].body as string)).toEqual({
      id: 1,
      name: 'Active Alice',
      startYear: new Date().getFullYear() - 2,
      phoneNumber: '5559876543',
      smsOptIn: false,
      isActive: true,
    });
  });

  it('hides Edit controls when unauthenticated while showing the SMS badge without leaking phone numbers', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/player-stats') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Active Alice',
              yearsPlayed: 2,
              record: { wins: 10, losses: 5, totalGames: 15 },
              winPercentage: 66.7,
              totalPlayingTime: 20,
              lastGameDate: new Date().toISOString(),
              isActive: true,
              phoneNumber: null,
              smsOptIn: true,
            },
          ],
        } as Response);
      }
      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: false }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AdminProvider>
            <PlayerCards />
          </AdminProvider>
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Active Alice')).toBeInTheDocument();
    expect(screen.getByLabelText('SMS Reminders Opted-In')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit player/i })).not.toBeInTheDocument();
  });
});
