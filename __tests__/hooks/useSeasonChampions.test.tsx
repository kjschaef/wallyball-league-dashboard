import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSeasonChampions } from '@/app/hooks/useSeasonChampions';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

describe('useSeasonChampions', () => {
  afterEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
  });

  it('enforces monthly qualification for completed 2026 Q4 while preserving 2026 Q3 and annual 2026 rules', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    jest.setSystemTime(new Date('2027-01-15T12:00:00.000Z').getTime());

    const seasons = [
      { id: 20264, name: '2026 Q4', is_active: false },
      { id: 20263, name: '2026 Q3', is_active: false },
      { id: 20260, name: '2026', is_active: false },
    ];

    global.fetch = jest.fn((url: RequestInfo) => {
      const target = String(url);
      if (target === '/api/seasons') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(seasons),
        } as Response);
      }
      if (target === '/api/player-stats?season=20264') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                name: 'Higher Win Missed Nov',
                record: { wins: 48, losses: 12, totalGames: 60, winPercentage: 80 },
                winPercentage: 80,
                qualification: {
                  isQualified: false,
                  meetsGamesRequirement: true,
                  meetsMonthlyRequirement: false,
                  monthlyRequirementApplies: true,
                  monthsPlayed: ['2026-10', '2026-12'],
                  requiredMonths: ['2026-10', '2026-11', '2026-12'],
                  missingMonths: ['2026-11'],
                  totalSeasonMonths: 3,
                },
              },
              {
                id: 2,
                name: 'Qualified Champ',
                record: { wins: 35, losses: 15, totalGames: 50, winPercentage: 70 },
                winPercentage: 70,
                qualification: {
                  isQualified: true,
                  meetsGamesRequirement: true,
                  meetsMonthlyRequirement: true,
                  monthlyRequirementApplies: true,
                  monthsPlayed: ['2026-10', '2026-11', '2026-12'],
                  requiredMonths: ['2026-10', '2026-11', '2026-12'],
                  missingMonths: [],
                  totalSeasonMonths: 3,
                },
              },
            ]),
        } as Response);
      }
      if (target === '/api/player-stats?season=20263') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 3,
                name: 'Historical Champ',
                record: { wins: 40, losses: 15, totalGames: 55, winPercentage: 72.7 },
                winPercentage: 72.7,
                qualification: {
                  isQualified: true,
                  meetsGamesRequirement: true,
                  meetsMonthlyRequirement: true,
                  monthlyRequirementApplies: false,
                  monthsPlayed: ['2026-07'],
                  requiredMonths: [],
                  missingMonths: [],
                  totalSeasonMonths: 3,
                },
              },
            ]),
        } as Response);
      }
      if (target === '/api/player-stats?season=20260') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 4,
                name: 'Annual Champ',
                record: { wins: 45, losses: 15, totalGames: 60, winPercentage: 75 },
                winPercentage: 75,
                qualification: {
                  isQualified: true,
                  meetsGamesRequirement: true,
                  meetsMonthlyRequirement: true,
                  monthlyRequirementApplies: false,
                  monthsPlayed: ['2026-07'],
                  requiredMonths: [],
                  missingMonths: [],
                  totalSeasonMonths: 12,
                },
              },
            ]),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404 } as Response);
    }) as jest.Mock;

    const { result } = renderHook(() => useSeasonChampions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const winners = result.current.data || [];
    expect(winners.find((w) => w.seasonId === 20264)?.player?.name).toBe('Qualified Champ');
    expect(winners.find((w) => w.seasonId === 20263)?.player?.name).toBe('Historical Champ');
    expect(winners.find((w) => w.seasonId === 20260)?.player?.name).toBe('Annual Champ');
  });
});
