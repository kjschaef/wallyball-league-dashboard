import { test, expect, type Page } from '@playwright/test';
import {
  normalizeWhiteboardMatches,
  type LogPayload,
} from '../../app/lib/whiteboard';
import {
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../fixtures/whiteboard/fixtures';

async function mockDashboardApis(page: Page, roster: string[]) {
  const players = roster.map((name, idx) => ({
    id: idx + 1,
    name,
    startYear: 2023,
    isActive: true,
    winPercentage: 50,
    elo: 1500,
    isProvisional: false,
    careerGames: 20,
    record: { wins: 10, losses: 10, totalGames: 20 },
    matches: [],
  }));

  await page.route(/\/api\//, async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/chatbot' && route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ready', playerCount: roster.length }),
      });
      return;
    }
    if (pathname === '/api/players' || pathname === '/api/player-stats') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(players),
      });
      return;
    }
    if (pathname === '/api/matches') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      return;
    }
    if (
      pathname === '/api/player-trends' ||
      pathname === '/api/team-performance' ||
      pathname === '/api/trends'
    ) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      return;
    }
    if (pathname === '/api/daily-summary') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ summary: null }),
      });
      return;
    }
    if (pathname === '/api/seasons' || pathname === '/api/seasons/current') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(pathname === '/api/seasons' ? [] : { id: 'lifetime', name: 'All Time' }),
      });
      return;
    }
    await route.fallback();
  });
}

test.describe('Whiteboard Modal Manual Review E2E', () => {
  test.beforeEach(async ({ page }) => {
    await mockDashboardApis(page, WHITEBOARD_ROSTER);
    await page.goto('/');
  });

  test('defaults Log Match modal to Whiteboard Photo, pre-fills manual UI, opens lightbox, and logs IMG_3881.jpg', async ({ page }) => {
    const fixture = getWhiteboardFixture('img-3881');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
    let capturedLogPayload: LogPayload | null = null;

    await page.route('**/api/chatbot/whiteboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: 'Parsed matches',
          type: 'whiteboard_results',
          date: '2026-10-23',
          additionalData: { date: '2026-10-23', roster: WHITEBOARD_ROSTER, matches: normalized.matches },
        }),
      });
    });
    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      capturedLogPayload = route.request().postDataJSON() as LogPayload;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }], date: '2026-10-23' }),
      });
    });

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();
    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('tab', { name: /Whiteboard Photo/i })).toHaveAttribute('aria-selected', 'true');

    await modal.getByTestId('modal-whiteboard-file-input').setInputFiles(fixture.filePath);
    await expect(modal.getByRole('tablist', { name: 'Whiteboard matches' })).toBeVisible();
    await expect(modal.getByRole('tab', { name: /Match 1/i })).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('match-warning-box')).toContainText('"Hod" was read as "Chris Hodnett"');
    await expect(modal.getByRole('spinbutton', { name: 'Team 1 score for Game 1', exact: true })).toHaveValue('5');
    await expect(modal.getByRole('heading', { name: 'Team One' })).toBeVisible();

    // Tap uploaded preview to open enlarged lightbox and zoom
    await modal.getByRole('button', { name: 'Enlarge uploaded whiteboard' }).click();
    const lightbox = page.getByRole('dialog', { name: 'Enlarged whiteboard preview' });
    await expect(lightbox).toBeVisible();
    await lightbox.getByRole('button', { name: /Zoom In/i }).click();
    await expect(lightbox.getByRole('button', { name: /Fit to Screen/i })).toBeVisible();
    await lightbox.getByRole('button', { name: 'Close enlarged preview' }).click();
    await expect(lightbox).toBeHidden();

    await modal.getByRole('button', { name: 'Confirm & log 3 matches for 2026-10-23' }).click();
    await expect(modal.getByText('Logged 3 matches for 2026-10-23.')).toBeVisible();
    await expect(page.getByText('Logged 3 matches for 2026-10-23.').last()).toBeVisible();
    expect((capturedLogPayload as unknown as LogPayload).matches).toEqual(
      fixture.expectedLoggedMatches.map((m) => ({
        teamOnePlayers: m.teamOnePlayers,
        teamTwoPlayers: m.teamTwoPlayers,
        games: m.games,
      }))
    );
  });

  test('opens Whiteboard Photo tab from League tools shortcut and skips Unplayed Match 3', async ({ page }) => {
    const fixture = getWhiteboardFixture('img-3921-2');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);

    await page.route('**/api/chatbot/whiteboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: 'Parsed matches',
          type: 'whiteboard_results',
          date: '2026-10-23',
          additionalData: { date: '2026-10-23', roster: WHITEBOARD_ROSTER, matches: normalized.matches },
        }),
      });
    });
    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ logged: [{ id: 1 }, { id: 2 }], date: '2026-10-23' }),
      });
    });

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /League tools/i }).click();
    await page.getByRole('menuitem', { name: /Upload Whiteboard/i }).click();

    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('tab', { name: /Whiteboard Photo/i })).toHaveAttribute('aria-selected', 'true');
    await modal.getByTestId('modal-whiteboard-file-input').setInputFiles(fixture.filePath);
    await expect(modal.getByRole('tab', { name: /Match 3/i })).toContainText('Unplayed');
    await modal.getByRole('button', { name: 'Confirm & log 2 matches for 2026-10-23' }).click();
    await expect(modal.getByText('Logged 2 matches for 2026-10-23.')).toBeVisible();
  });

  test('auto-focuses flagged match with tied 11-11 game and unknown player Austin, then clears errors and logs', async ({ page }) => {
    const fixture = getWhiteboardFixture('img-4421');
    const rosterWithoutAustin = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin');
    await mockDashboardApis(page, rosterWithoutAustin);

    const rawWithTieAndAustin = fixture.rawMatches.map((m) =>
      m.matchNumber === 2
        ? {
            ...m,
            teamOne: { players: ['Austin', m.teamOne.players[1], m.teamOne.players[2]] },
            games: [{ teamOneScore: 11, teamTwoScore: 11 }, ...m.games.slice(1)],
          }
        : m
    );
    const normalized = normalizeWhiteboardMatches(rawWithTieAndAustin, rosterWithoutAustin);
    let capturedLogPayload: LogPayload | null = null;

    await page.route('**/api/chatbot/whiteboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: 'Parsed matches',
          type: 'whiteboard_results',
          date: '2026-10-23',
          additionalData: { date: '2026-10-23', roster: rosterWithoutAustin, matches: normalized.matches },
        }),
      });
    });
    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      capturedLogPayload = route.request().postDataJSON() as LogPayload;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }], date: '2026-10-23' }),
      });
    });

    await page.reload();
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();
    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await modal.getByTestId('modal-whiteboard-file-input').setInputFiles(fixture.filePath);

    await expect(modal.getByRole('tab', { name: /Match 1/i })).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('match-error-box')).toContainText('"Austin" could not be matched');
    await expect(modal.getByRole('button', { name: 'Fix flagged issues before logging' })).toBeDisabled();

    await modal.getByRole('button', { name: '+ Add "Austin" as new player' }).click();
    await expect(modal.getByTestId('match-error-box')).toBeHidden();

    // Jump to Match 2 via the flagged-matches banner to fix the 11-11 tie
    await modal.getByRole('button', { name: 'Jump to Match 2' }).click();
    await expect(modal.getByRole('tab', { name: /Match 2/i })).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('game-issue-1')).toContainText('Game 1 is tied (11-11)');

    await modal.getByRole('spinbutton', { name: 'Team 2 score for Game 1', exact: true }).fill('9');
    await expect(modal.getByTestId('match-error-box')).toBeHidden();
    await expect(modal.getByTestId('game-issue-1')).toBeHidden();

    await modal.getByRole('button', { name: 'Confirm & log 3 matches for 2026-10-23' }).click();
    await expect(modal.getByText('Logged 3 matches for 2026-10-23.')).toBeVisible();
    expect((capturedLogPayload as unknown as LogPayload).newPlayers).toContain('Austin');
    expect((capturedLogPayload as unknown as LogPayload).matches[1].games[0]).toEqual({
      teamOneScore: 11,
      teamTwoScore: 9,
    });
  });

  test('switches cleanly between Whiteboard Photo and Manual Entry tabs', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();
    const modal = page.locator('.fixed.inset-0 > .bg-white');

    await modal.getByRole('tab', { name: /Manual Entry/i }).click();
    await expect(modal.locator('#match-date')).toBeVisible();
    await expect(modal.getByRole('heading', { name: 'Team One' })).toBeVisible();

    await modal.getByRole('tab', { name: /Whiteboard Photo/i }).click();
    await expect(modal.getByRole('heading', { name: 'Upload a whiteboard photo' })).toBeVisible();
  });
});
