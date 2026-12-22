import React from 'react';
import { fireEvent, act, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import DashboardPage from '@/app/page';
import { Navbar } from '@/app/components/Navbar';
import { AdminProvider } from '@/app/components/AdminProvider';
import { AppActionsProvider } from '@/app/components/AppActionsProvider';

const sampleMatch = {
  teamOnePlayers: [1, 2],
  teamTwoPlayers: [3, 4],
  teamOneGamesWon: 3,
  teamTwoGamesWon: 1,
  date: '2026-03-26',
};

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/app/components/PerformanceTrend', () => ({
  PerformanceTrend: ({ focusedPlayerId }: { focusedPlayerId?: number | null }) => (
    <div data-testid="trend-focused">{focusedPlayerId ?? 'none'}</div>
  ),
}));

jest.mock('@/app/components/QuarterlyStandingsTable', () => ({
  QuarterlyStandingsTable: ({ onSelectPlayer }: { onSelectPlayer?: (id: number) => void }) => (
    <div>
      Quarterly Standings Table
      <button type="button" onClick={() => onSelectPlayer?.(42)}>
        Focus Player 42
      </button>
    </div>
  ),
}));

jest.mock('@/app/components/PowerRankings', () => ({
  PowerRankings: () => <div>Power Rankings</div>,
}));

jest.mock('@/app/components/RecentMatches', () => ({
  RecentMatches: () => <div>Recent Matches</div>,
}));

jest.mock('@/app/components/AISummaryPanel', () => ({
  AISummaryPanel: () => <div>Gym Notes Panel</div>,
}));

jest.mock('@/app/components/PlayerSelectorDialog', () => ({
  PlayerSelectorDialog: () => null,
}));

jest.mock('@/app/components/ChatBot', () => ({
  ChatBot: () => null,
}));

jest.mock('@/app/components/PlayerDossierDrawer', () => ({
  PlayerDossierDrawer: () => null,
}));

jest.mock('@/app/components/RecordMatchModal', () => ({
  RecordMatchModal: ({
    isOpen,
    onSubmit,
    onClose,
  }: {
    isOpen: boolean;
    onSubmit: (match: typeof sampleMatch) => Promise<boolean>;
    onClose: () => void;
  }) =>
    isOpen ? (
      <div>
        <button type="button" onClick={() => void onSubmit(sampleMatch)}>
          Submit Match
        </button>
        <button type="button" onClick={onClose}>
          Close Match Modal
        </button>
      </div>
    ) : null,
}));

jest.mock('@/app/components/AdminLoginModal', () => ({
  AdminLoginModal: ({
    isOpen,
    onSuccess,
    onClose,
  }: {
    isOpen: boolean;
    onSuccess: () => Promise<boolean>;
    onClose: () => void;
  }) =>
    isOpen ? (
      <div>
        <button type="button" onClick={() => void onSuccess()}>
          Finish Admin Login
        </button>
        <button type="button" onClick={onClose}>
          Close Admin Login
        </button>
      </div>
    ) : null,
}));

function renderApp() {
  return render(
    <AdminProvider>
      <AppActionsProvider>
        <Navbar />
        <DashboardPage />
      </AppActionsProvider>
    </AdminProvider>
  );
}

describe('DashboardPage & global AppActionsProvider flows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('cross-filters chart focus when selecting a player in standings', async () => {
    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: false }) };
      }
      return { ok: true, json: async () => [] };
    });

    await act(async () => {
      renderApp();
    });

    expect(screen.getByTestId('trend-focused')).toHaveTextContent('none');
    fireEvent.click(screen.getByText('Focus Player 42'));
    expect(screen.getByTestId('trend-focused')).toHaveTextContent('42');
  });

  it('shows admin login when match recording returns 401 and retries after authentication', async () => {
    let postCallCount = 0;
    global.fetch = jest.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: false }) };
      }
      if (url === '/api/matches' && options?.method === 'POST') {
        postCallCount++;
        if (postCallCount === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
        }
        return { ok: true, json: async () => ({ id: 99 }) };
      }
      return { ok: true, json: async () => [] };
    });

    await act(async () => {
      renderApp();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log Match/i }));
    fireEvent.click(screen.getByText('Submit Match'));

    expect(await screen.findByText('Admin authentication required to record this match.')).toBeInTheDocument();
    expect(screen.getByText('Finish Admin Login')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Finish Admin Login'));

    const matches = await screen.findAllByText('Match recorded successfully.');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(postCallCount).toBe(2);
  });

  it('closes the admin modal and shows an error when retrying the match fails', async () => {
    let postCallCount = 0;
    global.fetch = jest.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: false }) };
      }
      if (url === '/api/matches' && options?.method === 'POST') {
        postCallCount++;
        if (postCallCount === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
        }
        return { ok: false, status: 500, json: async () => ({ error: 'Database offline' }) };
      }
      return { ok: true, json: async () => [] };
    });

    await act(async () => {
      renderApp();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log Match/i }));
    fireEvent.click(screen.getByText('Submit Match'));
    fireEvent.click(await screen.findByText('Finish Admin Login'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to record match: Database offline');
    await waitFor(() => {
      expect(screen.queryByText('Finish Admin Login')).not.toBeInTheDocument();
    });
  });

  it('shows admin login when adding a player returns 401 and retries with toast feedback', async () => {
    let postCallCount = 0;
    global.fetch = jest.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: false }) };
      }
      if (url === '/api/players' && options?.method === 'POST') {
        postCallCount++;
        if (postCallCount === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
        }
        return { ok: true, json: async () => ({ id: 101, name: 'Taylor' }) };
      }
      return { ok: true, json: async () => [] };
    });

    await act(async () => {
      renderApp();
    });

    fireEvent.click(screen.getByRole('button', { name: /League tools/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Add Player/i }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Taylor' } });
    fireEvent.change(screen.getByLabelText('Start Year (Optional)'), { target: { value: '2024' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Player' }));

    expect(await screen.findByText('Finish Admin Login')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Finish Admin Login'));

    expect(await screen.findByText('Player "Taylor" has been added successfully!')).toBeInTheDocument();
    expect(postCallCount).toBe(2);
  });
});
