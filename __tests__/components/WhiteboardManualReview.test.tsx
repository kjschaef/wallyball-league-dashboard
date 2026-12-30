import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WhiteboardManualReview } from '@/app/components/record-match/WhiteboardManualReview';
import { WhiteboardPhotoLightbox } from '@/app/components/record-match/WhiteboardPhotoLightbox';
import type { Player } from '@/app/components/record-match/PlayerGrid';
import { normalizeWhiteboardMatches, type LogPayload } from '@/app/lib/whiteboard';
import {
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../tests/fixtures/whiteboard/fixtures';

const KNOWN_PLAYERS: Player[] = WHITEBOARD_ROSTER.map((name, idx) => ({
  id: idx + 1,
  name,
  isActive: true,
  lastGameDate: new Date().toISOString(),
}));

describe('WhiteboardManualReview and WhiteboardPhotoLightbox', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('pre-fills PlayerGrid and GameScoresEditor from IMG_3881.jpg, edits score, and logs payload', async () => {
    const fixture = getWhiteboardFixture('img-3881');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
    let capturedBody: LogPayload | null = null;
    const onLogged = jest.fn();

    global.fetch = jest.fn().mockImplementation(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body)) as LogPayload;
      return {
        ok: true,
        json: async () => ({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }], date: '2026-10-23' }),
      } as Response;
    });

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={KNOWN_PLAYERS}
        previewUrl="data:image/jpeg;base64,fake"
        onEnlargePhoto={jest.fn()}
        onLogged={onLogged}
      />
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('match-warning-box')).toHaveTextContent('"Hod" was read as "Chris Hodnett"');
    expect(screen.getByLabelText('Team 1 score for Game 1')).toHaveValue(5);
    expect(screen.getByLabelText('Team 2 score for Game 1')).toHaveValue(11);

    // Pre-selected player buttons
    expect(screen.getAllByRole('button', { name: 'Nate King' })[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { name: 'Chris Hodnett' })[1]).toHaveAttribute('aria-pressed', 'true');

    // Edit Match 1 Game 1 score
    fireEvent.change(screen.getByLabelText('Team 1 score for Game 1'), { target: { value: '6' } });
    expect(screen.getByLabelText('Team 1 score for Game 1')).toHaveValue(6);

    // Switch to Match 2
    fireEvent.click(screen.getByRole('tab', { name: /Match 2/i }));
    expect(screen.getByLabelText('Team 1 score for Game 1')).toHaveValue(7);

    // Confirm and submit
    fireEvent.click(screen.getByRole('button', { name: /Confirm & log 3 matches for 2026-10-23/i }));

    await waitFor(() => {
      expect(onLogged).toHaveBeenCalledWith(3, '2026-10-23');
    });
    expect(capturedBody!.matches[0].games[0]).toEqual({ teamOneScore: 6, teamTwoScore: 11 });
  });

  it('adds missing unknown player across all matches on IMG_4262.jpg and supports dismiss', () => {
    const fixture = getWhiteboardFixture('img-4262');
    const rosterWithoutAustin = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin');
    const playersWithoutAustin = KNOWN_PLAYERS.filter((p) => p.name !== 'Austin');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, rosterWithoutAustin);

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={rosterWithoutAustin}
        knownPlayers={playersWithoutAustin}
      />
    );

    expect(screen.getByTestId('match-error-box')).toHaveTextContent('"Austin" could not be matched');
    expect(screen.getByRole('button', { name: /Fix flagged issues before logging/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /\+ Add "Austin" as new player/i }));

    expect(screen.queryByTestId('match-error-box')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Austin' }).some((btn) => btn.getAttribute('aria-pressed') === 'true')).toBe(true);
    expect(screen.getByRole('button', { name: /Confirm & log 3 matches for 2026-10-23/i })).toBeEnabled();

    // Test Dismiss flow separately on a single unknown name
    const singleUnknown = normalizeWhiteboardMatches(
      [
        {
          matchNumber: 1,
          teamOne: { players: ['Nate', 'GhostPlayer'] },
          teamTwo: { players: ['Mark', 'Vamsi'] },
          games: [{ teamOneScore: 11, teamTwoScore: 5 }],
          played: true,
        },
      ],
      WHITEBOARD_ROSTER
    );
    const { unmount } = render(
      <WhiteboardManualReview
        matches={singleUnknown.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={KNOWN_PLAYERS}
      />
    );
    expect(screen.getAllByTestId('match-error-box').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.getAllByRole('button', { name: /Confirm & log/i }).length).toBeGreaterThanOrEqual(1);
    unmount();
  });

  it('auto-resolves ambiguous player via quick-pick or clicking PlayerGrid directly', () => {
    const rosterWithPars = ['Paul', 'Parker', 'Nate King', 'Mark Cathy'];
    const playersWithPars: Player[] = rosterWithPars.map((name, i) => ({
      id: i + 1,
      name,
      isActive: true,
      lastGameDate: new Date().toISOString(),
    }));
    const normalized = normalizeWhiteboardMatches(
      [
        {
          matchNumber: 1,
          teamOne: { players: ['Par', 'Nate'] },
          teamTwo: { players: ['Mark'] },
          games: [{ teamOneScore: 11, teamTwoScore: 7 }],
          played: true,
        },
      ],
      rosterWithPars
    );

    const { rerender } = render(
      <WhiteboardManualReview
        key="quick-pick"
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={rosterWithPars}
        knownPlayers={playersWithPars}
      />
    );

    expect(screen.getByTestId('match-error-box')).toHaveTextContent('"Par" could be Paul or Parker');
    fireEvent.click(screen.getByRole('button', { name: 'Use "Parker"' }));
    expect(screen.queryByTestId('match-error-box')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Parker' })[0]).toHaveAttribute('aria-pressed', 'true');

    rerender(
      <WhiteboardManualReview
        key="grid-click"
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={rosterWithPars}
        knownPlayers={playersWithPars}
      />
    );
    expect(screen.getByTestId('match-error-box')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Paul' })[0]);
    expect(screen.queryByTestId('match-error-box')).not.toBeInTheDocument();
  });

  it('auto-selects Match 2 on IMG_4421.jpg with tied 11-11 game and clears error once fixed', () => {
    const fixture = getWhiteboardFixture('img-4421');
    const rawWithTie = fixture.rawMatches.map((m) =>
      m.matchNumber === 2
        ? { ...m, games: [{ teamOneScore: 11, teamTwoScore: 11 }, ...m.games.slice(1)] }
        : m
    );
    const normalized = normalizeWhiteboardMatches(rawWithTie, WHITEBOARD_ROSTER);

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={KNOWN_PLAYERS}
      />
    );

    expect(screen.getByRole('tab', { name: /Match 2/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('match-error-box')).toHaveTextContent('Game 1 is tied (11-11)');
    expect(screen.getByTestId('game-issue-1')).toHaveTextContent('Game 1 is tied (11-11)');
    expect(screen.getByRole('button', { name: /Fix flagged issues before logging/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Team 2 score for Game 1'), { target: { value: '9' } });

    expect(screen.queryByTestId('match-error-box')).not.toBeInTheDocument();
    expect(screen.queryByTestId('game-issue-1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm & log 3 matches for 2026-10-23/i })).toBeEnabled();
  });

  it('shows non-blocking amber warning for unusually low score and visionNotes', () => {
    const normalized = normalizeWhiteboardMatches(
      [
        {
          matchNumber: 1,
          teamOne: { players: ['Nate King'] },
          teamTwo: { players: ['Mark Cathy'] },
          games: [{ teamOneScore: 5, teamTwoScore: 2 }],
          played: true,
          uncertainties: ['Right edge of Game 1 was smudged'],
        },
      ],
      WHITEBOARD_ROSTER
    );

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={KNOWN_PLAYERS}
        previewUrl="data:image/jpeg;base64,fake"
        onEnlargePhoto={jest.fn()}
      />
    );

    const warningBox = screen.getByTestId('match-warning-box');
    expect(warningBox).toHaveTextContent('unusually low score (5-2)');
    expect(warningBox).toHaveTextContent('Right edge of Game 1 was smudged');
    expect(screen.getByTestId('game-issue-1')).toHaveTextContent('unusually low score (5-2)');
    expect(screen.getByRole('button', { name: /Confirm & log 1 match for 2026-10-23/i })).toBeEnabled();
  });

  it('handles unplayed match on IMG_3921-2.jpg and reveals GameScoresEditor when checked', () => {
    const fixture = getWhiteboardFixture('img-3921-2');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={KNOWN_PLAYERS}
      />
    );

    const match3Tab = screen.getByRole('tab', { name: /Match 3/i });
    expect(within(match3Tab).getByText('Unplayed')).toBeInTheDocument();

    fireEvent.click(match3Tab);
    expect(screen.queryByText('Game Scores')).not.toBeInTheDocument();
    expect(screen.getByText(/will be skipped/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Played (has scores)'));
    expect(screen.getByText('Game Scores')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm & log 3 matches for 2026-10-23/i })).toBeEnabled();
  });

  it('auto-expands Inactive Players when a pre-filled whiteboard player is inactive', () => {
    const playersWithInactive: Player[] = KNOWN_PLAYERS.map((p) =>
      p.name === 'Nate King' ? { ...p, isActive: false } : p
    );
    const normalized = normalizeWhiteboardMatches(
      [
        {
          matchNumber: 1,
          teamOne: { players: ['Nate King'] },
          teamTwo: { players: ['Mark Cathy'] },
          games: [{ teamOneScore: 11, teamTwoScore: 8 }],
          played: true,
        },
      ],
      WHITEBOARD_ROSTER
    );

    render(
      <WhiteboardManualReview
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
        knownPlayers={playersWithInactive}
      />
    );

    expect(screen.getAllByRole('button', { name: 'Nate King' })[0]).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('opens WhiteboardPhotoLightbox, toggles zoom, and closes on Escape or close button', () => {
    const onClose = jest.fn();
    render(
      <WhiteboardPhotoLightbox
        isOpen={true}
        src="data:image/jpeg;base64,fake"
        onClose={onClose}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Enlarged whiteboard preview' })).toBeInTheDocument();
    expect(screen.getByAltText('Enlarged uploaded whiteboard')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Zoom In/i }));
    expect(screen.getByRole('button', { name: /Fit to Screen/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close enlarged preview' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
