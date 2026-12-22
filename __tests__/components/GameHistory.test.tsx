import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { GameHistory, type MatchHistoryItem } from '@/app/components/GameHistory';

const sampleGames: MatchHistoryItem[] = [
  {
    id: 1,
    date: '2026-12-15T17:30:00.000Z',
    teamOnePlayers: ['Keith Schaefer', 'Seth Johnston'],
    teamTwoPlayers: ['Nate King', 'Mark Cathy'],
    teamOneGamesWon: 2,
    teamTwoGamesWon: 1,
    gameScores: [
      { gameNumber: 1, teamOneScore: 11, teamTwoScore: 9 },
      { gameNumber: 2, teamOneScore: 8, teamTwoScore: 11 },
      { gameNumber: 3, teamOneScore: 11, teamTwoScore: 6 },
    ],
    eloDetails: {
      teamOnePreAvg: 1554,
      teamTwoPreAvg: 1617,
      teamOneDelta: 19,
      teamTwoDelta: -14,
      isUpset: true,
      expectedT1WinRate: 0.41,
      hasScoredGames: true,
      averageMarginMultiplier: 1.44,
      teamOnePlayerDetails: [
        { id: 2, name: 'Keith Schaefer', preElo: 1599, kFactor: 20, delta: 16, careerGames: 312, isProvisional: false },
        { id: 5, name: 'Seth Johnston', preElo: 1490, kFactor: 36, delta: 22, careerGames: 68, isProvisional: false },
      ],
      teamTwoPlayerDetails: [
        { id: 1, name: 'Nate King', preElo: 1660, kFactor: 20, delta: -14, careerGames: 248, isProvisional: false },
        { id: 4, name: 'Mark Cathy', preElo: 1538, kFactor: 20, delta: -14, careerGames: 340, isProvisional: false },
      ],
    },
  },
];

describe('GameHistory Component', () => {
  it('renders Upset stamp, set scores, and progressively discloses Elo math', () => {
    render(<GameHistory games={sampleGames} />);

    expect(screen.getByText('Upset')).toBeInTheDocument();
    expect(screen.getByText('Keith Schaefer & Seth Johnston')).toBeInTheDocument();
    expect(screen.getByText('Nate King & Mark Cathy')).toBeInTheDocument();
    expect(screen.getByText('11-9, 8-11, 11-6')).toBeInTheDocument();

    // Expand match box score
    const toggleBtn = screen.getByRole('button', { name: /Keith Schaefer & Seth Johnston/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    // Individual games and deltas visible immediately; raw formula hidden behind toggle
    expect(screen.getByText('Game 1')).toBeInTheDocument();
    expect(screen.getByText('+22')).toBeInTheDocument();
    expect(screen.queryByText('Team 1 Formula')).not.toBeInTheDocument();

    // Open Elo math breakdown
    const mathToggle = screen.getByRole('button', { name: /View Elo math/i });
    fireEvent.click(mathToggle);
    expect(mathToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Team 1 Formula')).toBeInTheDocument();
    expect(screen.getByText('Team 2 Formula')).toBeInTheDocument();

    // Collapse Elo math
    fireEvent.click(screen.getByRole('button', { name: /Hide Elo math/i }));
    expect(screen.queryByText('Team 1 Formula')).not.toBeInTheDocument();
  });

  it('shows delete button only when showAdminActions and onDeleteMatch are supplied', () => {
    const onDelete = jest.fn();
    const { rerender } = render(<GameHistory games={sampleGames} showAdminActions={false} onDeleteMatch={onDelete} />);
    expect(screen.queryByRole('button', { name: 'Delete match' })).not.toBeInTheDocument();

    rerender(<GameHistory games={sampleGames} showAdminActions={true} onDeleteMatch={onDelete} />);
    const deleteBtn = screen.getByRole('button', { name: 'Delete match' });
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledWith(1);
  });
});
