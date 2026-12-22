import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlayerDossierDrawer } from '@/app/components/PlayerDossierDrawer';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('PlayerDossierDrawer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/player-stats')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Nate King',
              yearsPlayed: 4,
              record: { wins: 141, losses: 107, totalGames: 248 },
              winPercentage: 56.9,
              lastGameDate: '2026-12-15T17:30:00.000Z',
              elo: 1674,
              isProvisional: false,
              careerGames: 248,
            },
          ],
        };
      }
      if (url.includes('/api/matches')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 101,
              date: '2026-12-15T17:30:00.000Z',
              teamOnePlayers: ['Nate King', 'Keith Schaefer'],
              teamTwoPlayers: ['Ben Tenzer', 'Mark Cathy'],
              teamOneGamesWon: 2,
              teamTwoGamesWon: 1,
            },
          ],
        };
      }
      return { ok: true, json: async () => [] };
    });
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('renders nothing when playerId is null', () => {
    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <PlayerDossierDrawer playerId={null} onClose={jest.fn()} onHighlightPlayer={jest.fn()} />
      </QueryClientProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('loads player stats, recent matches, and triggers chart highlight navigation', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onClose = jest.fn();
    const onHighlightPlayer = jest.fn();

    await act(async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <PlayerDossierDrawer playerId={1} onClose={onClose} onHighlightPlayer={onHighlightPlayer} />
        </QueryClientProvider>
      );
    });

    expect(await screen.findByText('Nate King')).toBeInTheDocument();
    expect(screen.getByText('1674')).toBeInTheDocument();
    expect(screen.getByText('56.9%')).toBeInTheDocument();
    expect(screen.getByText('141-107')).toBeInTheDocument();
    expect(screen.getByText(/Nate King & Keith Schaefer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Highlight on Dashboard Chart/i }));
    expect(onHighlightPlayer).toHaveBeenCalledWith(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/');
  });
});
