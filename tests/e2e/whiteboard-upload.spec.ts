import { test, expect, type Page } from '@playwright/test';
import {
  normalizeWhiteboardMatches,
  type LogPayload,
} from '../../app/lib/whiteboard';
import {
  WHITEBOARD_FIXTURES,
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
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
      return;
    }
    if (
      pathname === '/api/player-trends' ||
      pathname === '/api/team-performance' ||
      pathname === '/api/trends'
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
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

test.describe('Whiteboard Upload E2E (real photos)', () => {
  test.beforeEach(async ({ page }) => {
    await mockDashboardApis(page, WHITEBOARD_ROSTER);
    await page.goto('/');
  });

  for (const fixture of WHITEBOARD_FIXTURES) {
    test(`uploads ${fixture.filename}, reviews matches, and confirms log payload`, async ({ page }) => {
      const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
      let uploadedMultipart: Buffer | null = null;
      let capturedLogPayload: LogPayload | null = null;

      await page.route('**/api/chatbot/whiteboard', async (route) => {
        uploadedMultipart = route.request().postDataBuffer();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            response: 'Here are the matches I read from the whiteboard. Please check them before I log anything:',
            type: 'whiteboard_results',
            timestamp: new Date().toISOString(),
            date: '2026-10-23',
            additionalData: {
              date: '2026-10-23',
              roster: WHITEBOARD_ROSTER,
              matches: normalized.matches,
            },
          }),
        });
      });

      await page.route('**/api/chatbot/whiteboard/log', async (route) => {
        capturedLogPayload = route.request().postDataJSON() as LogPayload;
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            logged: fixture.expectedLoggedMatches.map((m, idx) => ({
              id: 1000 + idx,
              teamOneGamesWon: m.teamOneGamesWon,
              teamTwoGamesWon: m.teamTwoGamesWon,
              gameCount: m.games.length,
            })),
            date: '2026-10-23',
          }),
        });
      });

      await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Coach AI/i }).click();
      await expect(page.getByRole('button', { name: /Log today's matches/i })).toBeVisible();

      await page.getByTestId('whiteboard-file-input').setInputFiles(fixture.filePath);

      await expect(page.locator('img[alt="Uploaded preview"]')).toBeVisible();
      await expect(page.getByText('Whiteboard matches — please check before logging')).toBeVisible();

      expect(uploadedMultipart).not.toBeNull();
      if (uploadedMultipart) {
        const buf = uploadedMultipart as Buffer;
        expect(buf.toString('latin1')).toContain('.jpg');
        expect(buf.indexOf(Buffer.from([0xff, 0xd8]))).toBeGreaterThanOrEqual(0);
      }

      for (const match of fixture.rawMatches) {
        await expect(page.getByRole('heading', { name: new RegExp(`^Match ${match.matchNumber}\\b`) })).toBeVisible();
      }
      if (fixture.expectedUnplayedCount > 0) {
        await expect(page.getByText(/\(Unplayed — skipped\)/i)).toBeVisible();
      }

      const expectedLabel = `Confirm & log ${fixture.expectedPlayedCount} matches for 2026-10-23`;
      await expect(page.getByRole('button', { name: expectedLabel })).toBeVisible();
      await page.getByRole('button', { name: expectedLabel }).click();

      await expect(
        page.getByText(`Logged ${fixture.expectedPlayedCount} matches for 2026-10-23.`)
      ).toBeVisible();

      expect(capturedLogPayload).not.toBeNull();
      expect((capturedLogPayload as unknown as LogPayload).matches).toEqual(
        fixture.expectedLoggedMatches.map((m) => ({
          teamOnePlayers: m.teamOnePlayers,
          teamTwoPlayers: m.teamTwoPlayers,
          games: m.games,
        }))
      );
    });
  }

  test('allows adding missing Austin, editing date, and logging IMG_4262.jpg with 7-0 skunk', async ({ page }) => {
    const fixture = getWhiteboardFixture('img-4262');
    const rosterWithoutAustin = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, rosterWithoutAustin);
    let capturedLogPayload: LogPayload | null = null;

    await mockDashboardApis(page, rosterWithoutAustin);
    await page.goto('/');

    await page.route('**/api/chatbot/whiteboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: 'Here are the matches I read from the whiteboard.',
          type: 'whiteboard_results',
          timestamp: new Date().toISOString(),
          date: '2026-10-23',
          additionalData: {
            date: '2026-10-23',
            roster: rosterWithoutAustin,
            matches: normalized.matches,
          },
        }),
      });
    });

    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      capturedLogPayload = route.request().postDataJSON() as LogPayload;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          logged: [{ id: 1 }, { id: 2 }, { id: 3 }],
          date: '2026-10-20',
        }),
      });
    });

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Coach AI/i }).click();
    await page.getByTestId('whiteboard-file-input').setInputFiles(fixture.filePath);

    await expect(
      page.getByRole('button', { name: /Nothing loggable yet — fix the flagged matches above/i })
    ).toBeDisabled();

    await page.getByRole('button', { name: /\+ Add "Austin" as new player/i }).first().click();
    await page.locator('#whiteboard-date').fill('2026-10-20');

    const confirmBtn = page.getByRole('button', { name: 'Confirm & log 3 matches for 2026-10-20' });
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();

    await expect(page.getByText('Logged 3 matches for 2026-10-20.')).toBeVisible();
    expect(capturedLogPayload).not.toBeNull();
    const payload = capturedLogPayload as unknown as LogPayload;
    expect(payload.date).toBe('2026-10-20');
    expect(payload.newPlayers).toEqual(['Austin']);
    expect(payload.matches[1].games).toContainEqual({ teamOneScore: 7, teamTwoScore: 0 });
  });

  test('allows fixing a misread 11-11 tie on IMG_4421.jpg before confirming', async ({ page }) => {
    const fixture = getWhiteboardFixture('img-4421');
    const rawWithTie = fixture.rawMatches.map((m, idx) =>
      idx === 1 ? { ...m, games: [{ teamOneScore: 11, teamTwoScore: 11 }, m.games[1]] } : m
    );
    const normalized = normalizeWhiteboardMatches(rawWithTie, WHITEBOARD_ROSTER);
    let capturedLogPayload: LogPayload | null = null;

    await page.route('**/api/chatbot/whiteboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: 'Here are the matches I read from the whiteboard.',
          type: 'whiteboard_results',
          timestamp: new Date().toISOString(),
          date: '2026-10-23',
          additionalData: {
            date: '2026-10-23',
            roster: WHITEBOARD_ROSTER,
            matches: normalized.matches,
          },
        }),
      });
    });

    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      capturedLogPayload = route.request().postDataJSON() as LogPayload;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          logged: [{ id: 1 }, { id: 2 }, { id: 3 }],
          date: '2026-10-23',
        }),
      });
    });

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Coach AI/i }).click();
    await page.getByTestId('whiteboard-file-input').setInputFiles(fixture.filePath);

    await expect(page.getByText(/Game 1: a game cannot end in a tie/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm & log 2 matches for 2026-10-23' })).toBeVisible();

    await page.getByLabel('Match 2 game 1 team 2 score').fill('9');
    await expect(page.getByText(/Game 1: a game cannot end in a tie/i)).not.toBeVisible();

    const confirmBtn = page.getByRole('button', { name: 'Confirm & log 3 matches for 2026-10-23' });
    await confirmBtn.click();

    await expect(page.getByText('Logged 3 matches for 2026-10-23.')).toBeVisible();
    expect(capturedLogPayload).not.toBeNull();
    expect((capturedLogPayload as unknown as LogPayload).matches[1].games[0]).toEqual({
      teamOneScore: 11,
      teamTwoScore: 9,
    });
  });

  test('defaults Log Match modal to Whiteboard Photo, logs IMG_3881.jpg, and shows global toast', async ({ page }) => {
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
    await expect(modal.locator('img[alt="Uploaded whiteboard preview"]')).toBeVisible();
    await expect(modal.getByText('Whiteboard matches — please check before logging')).toBeVisible();

    await modal.getByRole('button', { name: 'Confirm & log 3 matches for 2026-10-23' }).click();
    await expect(modal.getByText('Logged 3 matches for 2026-10-23.')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Logged 3 matches for 2026-10-23.');
    expect((capturedLogPayload as unknown as LogPayload).matches).toEqual(
      fixture.expectedLoggedMatches.map((m) => ({
        teamOnePlayers: m.teamOnePlayers,
        teamTwoPlayers: m.teamTwoPlayers,
        games: m.games,
      }))
    );
  });

  test('opens Whiteboard Photo tab from League tools Upload Whiteboard shortcut', async ({ page }) => {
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
    await expect(modal.getByText(/\(Unplayed — skipped\)/i)).toBeVisible();
    await modal.getByRole('button', { name: 'Confirm & log 2 matches for 2026-10-23' }).click();
    await expect(modal.getByText('Logged 2 matches for 2026-10-23.')).toBeVisible();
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
