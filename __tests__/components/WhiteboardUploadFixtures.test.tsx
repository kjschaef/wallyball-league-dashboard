import fs from 'fs';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ChatBot } from '@/app/components/ChatBot';
import { WhiteboardResultsCard } from '@/app/components/WhiteboardResultsCard';
import { normalizeWhiteboardMatches, type LogPayload } from '@/app/lib/whiteboard';
import {
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../tests/fixtures/whiteboard/fixtures';

jest.mock('react-markdown', () => {
  return function MockReactMarkdown({ children }: { children: React.ReactNode }) {
    return <div data-testid="markdown">{children}</div>;
  };
});

jest.mock('@/app/components/AdminProvider', () => ({
  useAdmin: () => ({
    isAdmin: false,
    login: jest.fn(),
    requireAdmin: jest.fn(),
  }),
}));

describe('Whiteboard upload component integration (real photo fixtures)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('uploads real IMG_3881.jpg via ChatBot, displays fuzzy notes and 3 matches, and logs resolved Hodnett', async () => {
    const fixture = getWhiteboardFixture('img-3881');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
    const jpegBytes = fs.readFileSync(fixture.filePath);
    const photoFile = new File([Uint8Array.from(jpegBytes)], fixture.filename, {
      type: 'image/jpeg',
    });

    let capturedFormData: FormData | null = null;
    let capturedLogBody: LogPayload | null = null;

    global.fetch = jest.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (u === '/api/chatbot') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'ready', playerCount: WHITEBOARD_ROSTER.length }),
        } as Response);
      }
      if (u === '/api/player-stats' || u === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => WHITEBOARD_ROSTER.map((name, i) => ({ id: i + 1, name })),
        } as Response);
      }
      if (u === '/api/chatbot/whiteboard') {
        capturedFormData = init?.body as FormData;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            response: 'Here are the matches I read from the whiteboard.',
            type: 'whiteboard_results',
            timestamp: new Date().toISOString(),
            date: '2026-10-23',
            additionalData: {
              matches: normalized.matches,
              roster: WHITEBOARD_ROSTER,
              date: '2026-10-23',
            },
          }),
        } as Response);
      }
      if (u === '/api/chatbot/whiteboard/log') {
        capturedLogBody = JSON.parse(String(init?.body)) as LogPayload;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            logged: fixture.expectedLoggedMatches.map((_, idx) => ({ id: idx + 1 })),
          }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    render(<ChatBot isOpen={true} />);

    const fileInput = screen.getByTestId('whiteboard-file-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [photoFile] } });

    await waitFor(() => {
      expect(
        screen.getByText(/Whiteboard matches — please check before logging/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByAltText('Uploaded preview')).toBeInTheDocument();
    expect(capturedFormData).not.toBeNull();
    const formData = capturedFormData as unknown as FormData;
    expect(formData.get('image')).toBeTruthy();
    expect(formData.get('playerNames')).toBe(JSON.stringify(WHITEBOARD_ROSTER));

    expect(screen.getByText('2 - 1')).toBeInTheDocument();
    expect(screen.getByText('0 - 2')).toBeInTheDocument();
    expect(screen.getByText('0 - 1')).toBeInTheDocument();
    expect(screen.getAllByText(/"Hod" read as "Chris Hodnett"/i)).toHaveLength(3);

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & log 3 matches for 2026-10-23/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Logged 3 matches for 2026-10-23/i)).toBeInTheDocument();
    });

    expect(capturedLogBody).not.toBeNull();
    expect(capturedLogBody?.matches).toHaveLength(3);
    expect(capturedLogBody?.matches.flatMap((m) => m.games)).toHaveLength(6);
    expect(capturedLogBody?.matches[0].teamTwoPlayers).toContain('Chris Hodnett');
  });

  it('skips unplayed Match 3 from IMG_3921-2.jpg and submits only the 2 scored matches', async () => {
    const fixture = getWhiteboardFixture('img-3921-2');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
    let capturedLogBody: LogPayload | null = null;

    global.fetch = jest.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedLogBody = JSON.parse(String(init?.body)) as LogPayload;
      return Promise.resolve({
        ok: true,
        json: async () => ({ logged: [{ id: 1 }, { id: 2 }] }),
      } as Response);
    });

    render(
      <WhiteboardResultsCard
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
      />
    );

    expect(screen.getAllByText('1 - 2')).toHaveLength(2);
    expect(screen.getByText(/\(Unplayed — skipped\)/i)).toBeInTheDocument();

    const playedCheckboxes = screen.getAllByRole('checkbox', { name: /Played \(has scores\)/i });
    expect(playedCheckboxes).toHaveLength(3);
    expect(playedCheckboxes[0]).toBeChecked();
    expect(playedCheckboxes[1]).toBeChecked();
    expect(playedCheckboxes[2]).not.toBeChecked();

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & log 2 matches for 2026-10-23/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Logged 2 matches for 2026-10-23/i)).toBeInTheDocument();
    });

    expect(capturedLogBody?.matches).toHaveLength(2);
    expect(capturedLogBody?.matches.flatMap((m) => m.games)).toHaveLength(6);
    expect(capturedLogBody?.matches[0].games).toContainEqual({
      teamOneScore: 10,
      teamTwoScore: 12,
    });
  });

  it('handles IMG_4262.jpg with 4-game match, 7-0 skunk, fuzzy Raily->Reily, and missing Austin', async () => {
    const fixture = getWhiteboardFixture('img-4262');
    const rosterWithoutAustin = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, rosterWithoutAustin);
    let capturedLogBody: LogPayload | null = null;

    global.fetch = jest.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedLogBody = JSON.parse(String(init?.body)) as LogPayload;
      return Promise.resolve({
        ok: true,
        json: async () => ({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
      } as Response);
    });

    render(
      <WhiteboardResultsCard
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={rosterWithoutAustin}
      />
    );

    const disabledBtn = screen.getByRole('button', {
      name: /Nothing loggable yet — fix the flagged matches above/i,
    });
    expect(disabledBtn).toBeDisabled();
    expect(screen.getByText(/"Raily" read as "Reily"/i)).toBeInTheDocument();
    expect(screen.getByText('1 - 3')).toBeInTheDocument();
    expect(screen.getByText('2 - 0')).toBeInTheDocument();
    expect(screen.getByText('0 - 1')).toBeInTheDocument();

    expect(screen.getByLabelText('Match 2 game 1 team 1 score')).toHaveValue(7);
    expect(screen.getByLabelText('Match 2 game 1 team 2 score')).toHaveValue(0);

    const addAustinButtons = screen.getAllByRole('button', {
      name: /\+ Add "Austin" as new player/i,
    });
    expect(addAustinButtons).toHaveLength(3);
    fireEvent.click(addAustinButtons[0]);

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & log 3 matches for 2026-10-23/i,
    });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Logged 3 matches for 2026-10-23/i)).toBeInTheDocument();
    });

    expect(capturedLogBody?.newPlayers).toEqual(['Austin']);
    expect(capturedLogBody?.matches[1].games).toContainEqual({
      teamOneScore: 7,
      teamTwoScore: 0,
    });
  });

  it('batch-adds both missing players (Ambree and Austin) on IMG_4262.jpg', async () => {
    const fixture = getWhiteboardFixture('img-4262');
    const partialRoster = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin' && n !== 'Ambree');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, partialRoster);
    let capturedLogBody: LogPayload | null = null;

    global.fetch = jest.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedLogBody = JSON.parse(String(init?.body)) as LogPayload;
      return Promise.resolve({
        ok: true,
        json: async () => ({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
      } as Response);
    });

    render(
      <WhiteboardResultsCard
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={partialRoster}
      />
    );

    const addAllBtn = screen.getByRole('button', { name: /\+ Add all 2 to roster/i });
    fireEvent.click(addAllBtn);

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & log 3 matches for 2026-10-23/i,
    });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Logged 3 matches for 2026-10-23/i)).toBeInTheDocument();
    });

    expect(capturedLogBody?.newPlayers).toEqual(['Ambree', 'Austin']);
  });

  it('lets the user fix a misread 11-11 tie on IMG_4421.jpg before logging all 3 matches', async () => {
    const fixture = getWhiteboardFixture('img-4421');
    const rawWithTie = fixture.rawMatches.map((m, idx) =>
      idx === 1
        ? {
            ...m,
            games: [{ teamOneScore: 11, teamTwoScore: 11 }, m.games[1]],
          }
        : m
    );
    const normalized = normalizeWhiteboardMatches(rawWithTie, WHITEBOARD_ROSTER);
    let capturedLogBody: LogPayload | null = null;

    global.fetch = jest.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedLogBody = JSON.parse(String(init?.body)) as LogPayload;
      return Promise.resolve({
        ok: true,
        json: async () => ({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
      } as Response);
    });

    render(
      <WhiteboardResultsCard
        matches={normalized.matches}
        initialDate="2026-10-23"
        roster={WHITEBOARD_ROSTER}
      />
    );

    expect(screen.getByText(/Game 1: a game cannot end in a tie/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Confirm & log 2 matches for 2026-10-23/i })
    ).toBeInTheDocument();

    const teamTwoInput = screen.getByLabelText('Match 2 game 1 team 2 score');
    fireEvent.change(teamTwoInput, { target: { value: '9' } });

    expect(screen.queryByText(/Game 1: a game cannot end in a tie/i)).not.toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', {
      name: /Confirm & log 3 matches for 2026-10-23/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Logged 3 matches for 2026-10-23/i)).toBeInTheDocument();
    });

    expect(capturedLogBody?.matches[1].games[0]).toEqual({
      teamOneScore: 11,
      teamTwoScore: 9,
    });
  });
});
