import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuarterlyStandingsTable } from '@/app/components/QuarterlyStandingsTable';

describe('QuarterlyStandingsTable Component', () => {
  const mockStandings = [
    { id: 1, name: 'Alice', record: { wins: 14, losses: 4, totalGames: 18 }, winPercentage: 77.8 },
    { id: 2, name: 'Bob', record: { wins: 10, losses: 8, totalGames: 18 }, winPercentage: 55.6 },
    { id: 3, name: 'Charlie', record: { wins: 6, losses: 12, totalGames: 18 }, winPercentage: 33.3 },
  ];

  beforeEach(() => {
    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockStandings),
      })
    );
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('renders Season Standings table with ranks, records, and win rates', async () => {
    await act(async () => {
      render(<QuarterlyStandingsTable season="current" />);
    });

    expect(screen.getByText(/Season Standings/i)).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('77.8%')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('55.6%')).toBeInTheDocument();
    expect(screen.getByText('Charlie')).toBeInTheDocument();
    expect(screen.getByText('33.3%')).toBeInTheDocument();
    expect(screen.getByText('3 Active Players')).toBeInTheDocument();
  });

  it('supports row click cross-filtering and dossier Bio button', async () => {
    const onSelectPlayer = jest.fn();
    const onOpenDossier = jest.fn();

    await act(async () => {
      render(
        <QuarterlyStandingsTable
          season="current"
          onSelectPlayer={onSelectPlayer}
          onOpenDossier={onOpenDossier}
        />
      );
    });

    fireEvent.click(screen.getByText('Alice'));
    expect(onSelectPlayer).toHaveBeenCalledWith(1);

    const bioButtons = screen.getAllByRole('button', { name: 'Bio' });
    fireEvent.click(bioButtons[1]);
    expect(onOpenDossier).toHaveBeenCalledWith(2);
    expect(onSelectPlayer).toHaveBeenCalledTimes(1);
  });

  it('respects 50-game minimum when at least one player has 50+ games and showAllPlayers is false', async () => {
    const mixedStandings = [
      { id: 1, name: 'Qualified Player', record: { wins: 35, losses: 15, totalGames: 50 }, winPercentage: 70.0 },
      { id: 2, name: 'Under Minimum Player', record: { wins: 10, losses: 5, totalGames: 15 }, winPercentage: 66.7 },
    ];

    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mixedStandings),
      })
    );

    await act(async () => {
      render(<QuarterlyStandingsTable season="current" showAllPlayers={false} />);
    });

    expect(screen.getByText('Qualified Player')).toBeInTheDocument();
    expect(screen.queryByText('Under Minimum Player')).not.toBeInTheDocument();
    expect(screen.getByText('1 Qualified')).toBeInTheDocument();
    expect(screen.getByText(/Qualify: 50\+ games/i)).toBeInTheDocument();
  });

  it('shows all players who played when showAllPlayers is true even if 50-game threshold is met by others', async () => {
    const mixedStandings = [
      { id: 1, name: 'Qualified Player', record: { wins: 35, losses: 15, totalGames: 50 }, winPercentage: 70.0 },
      { id: 2, name: 'Under Minimum Player', record: { wins: 10, losses: 5, totalGames: 15 }, winPercentage: 66.7 },
    ];

    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mixedStandings),
      })
    );

    await act(async () => {
      render(<QuarterlyStandingsTable season="current" showAllPlayers={true} />);
    });

    expect(screen.getByText('Qualified Player')).toBeInTheDocument();
    expect(screen.getByText('Under Minimum Player')).toBeInTheDocument();
    expect(screen.getByText('2 Active Players')).toBeInTheDocument();
  });

  it('filters out 60-game players missing a required month when showAllPlayers is false', async () => {
    const monthlyStandings = [
      {
        id: 1,
        name: 'Steady Player',
        record: { wins: 35, losses: 15, totalGames: 50 },
        winPercentage: 70.0,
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
      {
        id: 2,
        name: 'Skipped Nov Player',
        record: { wins: 45, losses: 15, totalGames: 60 },
        winPercentage: 75.0,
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
        id: 3,
        name: 'Newcomer Player',
        record: { wins: 20, losses: 15, totalGames: 35 },
        winPercentage: 57.1,
        qualification: {
          isQualified: false,
          meetsGamesRequirement: false,
          meetsMonthlyRequirement: true,
          monthlyRequirementApplies: true,
          monthsPlayed: ['2026-10', '2026-11', '2026-12'],
          requiredMonths: ['2026-10', '2026-11', '2026-12'],
          missingMonths: [],
          totalSeasonMonths: 3,
        },
      },
    ];

    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(monthlyStandings),
      })
    );

    await act(async () => {
      render(<QuarterlyStandingsTable season="current" showAllPlayers={false} />);
    });

    expect(screen.getByText(/Qualify: 50\+ games & 1\+ game\/month/i)).toBeInTheDocument();
    expect(screen.getByText('1 Qualified')).toBeInTheDocument();
    expect(screen.getByText('Steady Player')).toBeInTheDocument();
    expect(screen.queryByText('Skipped Nov Player')).not.toBeInTheDocument();
    expect(screen.queryByText('Newcomer Player')).not.toBeInTheDocument();
    expect(screen.queryByTestId('qualification-badge-qualified')).not.toBeInTheDocument();
  });

  it('renders per-player qualification badges and titles when showAllPlayers is true', async () => {
    const monthlyStandings = [
      {
        id: 1,
        name: 'Steady Player',
        record: { wins: 35, losses: 15, totalGames: 50 },
        winPercentage: 70.0,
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
      {
        id: 2,
        name: 'Skipped Nov Player',
        record: { wins: 45, losses: 15, totalGames: 60 },
        winPercentage: 75.0,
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
        id: 3,
        name: 'Newcomer Player',
        record: { wins: 20, losses: 15, totalGames: 35 },
        winPercentage: 57.1,
        qualification: {
          isQualified: false,
          meetsGamesRequirement: false,
          meetsMonthlyRequirement: true,
          monthlyRequirementApplies: true,
          monthsPlayed: ['2026-10', '2026-11', '2026-12'],
          requiredMonths: ['2026-10', '2026-11', '2026-12'],
          missingMonths: [],
          totalSeasonMonths: 3,
        },
      },
    ];

    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(monthlyStandings),
      })
    );

    await act(async () => {
      render(<QuarterlyStandingsTable season="current" showAllPlayers={true} />);
    });

    expect(screen.getByText('3 Active Players')).toBeInTheDocument();
    expect(screen.getByTestId('qualification-badge-qualified')).toHaveTextContent('Qualified');
    expect(screen.getByTestId('qualification-badge-qualified')).toHaveAttribute(
      'title',
      expect.stringContaining('3/3 required months')
    );
    expect(screen.getByTestId('qualification-badge-months')).toHaveTextContent('Missed Nov');
    expect(screen.getByTestId('qualification-badge-months')).toHaveAttribute(
      'title',
      expect.stringContaining('Nov')
    );
    expect(screen.getByTestId('qualification-badge-games')).toHaveTextContent('35/50 G');
    expect(screen.getByTestId('qualification-badge-games')).toHaveAttribute(
      'title',
      expect.stringContaining('15 more games')
    );
  });

  it('shows fallback notice and progress badges when no player qualifies yet', async () => {
    const earlyStandings = [
      {
        id: 1,
        name: 'Early Leader',
        record: { wins: 12, losses: 8, totalGames: 20 },
        winPercentage: 60.0,
        qualification: {
          isQualified: false,
          meetsGamesRequirement: false,
          meetsMonthlyRequirement: true,
          monthlyRequirementApplies: true,
          monthsPlayed: ['2026-10'],
          requiredMonths: ['2026-10'],
          missingMonths: [],
          totalSeasonMonths: 3,
        },
      },
    ];

    global.fetch = jest.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(earlyStandings),
      })
    );

    await act(async () => {
      render(<QuarterlyStandingsTable season="current" showAllPlayers={false} />);
    });

    expect(screen.getByTestId('standings-fallback-notice')).toHaveTextContent(
      /No players have qualified yet \(50\+ games & 1\+ game per month\)\. Showing all active players\./i
    );
    expect(screen.getByText('1 Active Players')).toBeInTheDocument();
    expect(screen.getByTestId('qualification-badge-games')).toHaveTextContent('20/50 G');
  });
});
