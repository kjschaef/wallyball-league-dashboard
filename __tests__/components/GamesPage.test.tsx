import React from 'react';
import { fireEvent, act, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import GamesPage from '@/app/games/page';
import { AdminProvider } from '@/app/components/AdminProvider';

jest.mock('@/app/components/ChatBot', () => ({
  ChatBot: () => null,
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

const sampleMatches = [
  {
    id: 12,
    date: '2026-03-26T12:00:00.000Z',
    teamOnePlayers: ['Alice', 'Bob'],
    teamTwoPlayers: ['Carol', 'Dave'],
    teamOneGamesWon: 2,
    teamTwoGamesWon: 1,
    gameScores: [
      { gameNumber: 1, teamOneScore: 11, teamTwoScore: 8 },
      { gameNumber: 2, teamOneScore: 9, teamTwoScore: 11 },
      { gameNumber: 3, teamOneScore: 11, teamTwoScore: 6 },
    ],
    eloDetails: {
      teamOnePreAvg: 1480,
      teamTwoPreAvg: 1550,
      teamOneDelta: 18,
      teamTwoDelta: -15,
      isUpset: true,
      expectedT1WinRate: 0.4,
      hasScoredGames: true,
      averageMarginMultiplier: 1.4,
    },
  },
  {
    id: 13,
    date: '2026-03-25T12:00:00.000Z',
    teamOnePlayers: ['Eve', 'Frank'],
    teamTwoPlayers: ['Carol', 'Dave'],
    teamOneGamesWon: 3,
    teamTwoGamesWon: 0,
    eloDetails: {
      teamOnePreAvg: 1560,
      teamTwoPreAvg: 1490,
      teamOneDelta: 9,
      teamTwoDelta: -9,
      isUpset: false,
      expectedT1WinRate: 0.6,
      hasScoredGames: false,
    },
  },
];

describe('GamesPage unified box scores & admin gating', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('hides delete button for guests and supports Upsets Only filter', async () => {
    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: false }) };
      }
      return { ok: true, json: async () => sampleMatches };
    });

    await act(async () => {
      render(
        <AdminProvider>
          <GamesPage />
        </AdminProvider>
      );
    });

    expect(await screen.findByText('Alice & Bob')).toBeInTheDocument();
    expect(screen.getByText('Eve & Frank')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete match' })).not.toBeInTheDocument();

    // Filter upsets only
    fireEvent.click(screen.getByRole('button', { name: 'Upsets Only' }));
    expect(screen.getByText('Alice & Bob')).toBeInTheDocument();
    expect(screen.queryByText('Eve & Frank')).not.toBeInTheDocument();
  });

  it('shows delete button for admins, confirms via AlertDialog, and retries after 401', async () => {
    let matches = [sampleMatches[0]];
    let deleteCallCount = 0;

    global.fetch = jest.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === '/api/auth/check') {
        return { ok: true, json: async () => ({ isAdmin: true }) };
      }
      if (options?.method === 'DELETE') {
        deleteCallCount++;
        if (deleteCallCount === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
        }
        matches = [];
        return { ok: true, json: async () => ({ message: 'Match deleted successfully' }) };
      }
      return { ok: true, json: async () => matches };
    });

    await act(async () => {
      render(
        <AdminProvider>
          <GamesPage />
        </AdminProvider>
      );
    });

    expect(await screen.findByText('Alice & Bob')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete match' }));

    // Styled AlertDialog confirmation
    expect(await screen.findByText(/Are you sure you want to delete this match\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Finish Admin Login')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Finish Admin Login'));

    await waitFor(() => {
      expect(screen.queryByText('Alice & Bob')).not.toBeInTheDocument();
    });
    expect(deleteCallCount).toBe(2);
  });
});
