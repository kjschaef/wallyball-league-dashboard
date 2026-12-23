import { test, expect } from '@playwright/test';

test.describe('Dashboard Two-Column Split & Power Rankings', () => {
  test('renders Season Standings and League Power Rankings side-by-side on desktop', async ({ page }) => {
    // Set desktop viewport
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Verify main header
    await expect(page.getByRole('heading', { name: /League Dashboard/i })).toBeVisible({ timeout: 30000 });

    // Verify Left Column: Season Standings table
    await expect(page.getByText(/Season Standings/i)).toBeVisible();

    // Verify Right Column: League Power Rankings panel
    const powerRankingsPanel = page.getByText(/League Power Rankings/i);
    await expect(powerRankingsPanel).toBeVisible();
    await expect(page.getByText(/All-Time.*Power Rankings/i)).toBeVisible();

    // Verify Podium Medals exist
    await expect(page.getByText('#1', { exact: true })).toBeVisible();

    // Verify right column matches left column height on desktop
    const leftCol = page.locator('.lg\\:col-span-8');
    const rightCol = page.locator('.lg\\:col-span-4');
    const leftBox = await leftCol.boundingBox();
    const rightBox = await rightCol.boundingBox();
    expect(leftBox).not.toBeNull();
    expect(rightBox).not.toBeNull();
    if (leftBox && rightBox) {
      expect(Math.abs(leftBox.height - rightBox.height)).toBeLessThanOrEqual(5);
    }

    // Verify Chart metric toggle to Power Ranking
    const eloBtn = page.getByRole('button', { name: 'Power Ranking', exact: true });
    await expect(eloBtn).toBeVisible();
    await eloBtn.click();
    await expect(eloBtn).toHaveAttribute('aria-pressed', 'true');

    // Verify clicking a standings row highlights the chart and shows the Clear focus chip
    const firstPlayerRow = leftCol.locator('tbody tr').first();
    await firstPlayerRow.click();
    const clearFocusBtn = page.getByRole('button', { name: /Clear focus/i });
    await expect(clearFocusBtn).toBeVisible();
    await clearFocusBtn.click();
    await expect(clearFocusBtn).not.toBeVisible();
  });

  test('supports 1-tap switching between Season Race and Power Rankings on mobile', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /League Dashboard/i })).toBeVisible({ timeout: 30000 });

    // Verify mobile segmented tab switcher
    const seasonTab = page.getByRole('button', { name: /Season Race/i });
    const eloTab = page.getByRole('button', { name: /Power Rankings/i });

    await expect(seasonTab).toBeVisible();
    await expect(eloTab).toBeVisible();

    // Switch to Power Rankings tab
    await eloTab.click();
    await expect(page.getByText(/All-Time.*Power Rankings/i)).toBeVisible();

    // Switch back to Season Race tab
    await seasonTab.click();
    await expect(page.getByText(/Season Standings/i)).toBeVisible();

    // Verify Season selector and Power Ranking metric toggle share the same row on mobile
    const seasonSelect = page.locator('#season-select');
    const eloBtn = page.getByRole('button', { name: 'Power Ranking', exact: true });
    await expect(seasonSelect).toBeVisible();
    await expect(eloBtn).toBeVisible();

    const seasonBox = await seasonSelect.boundingBox();
    const eloBox = await eloBtn.boundingBox();
    expect(seasonBox).not.toBeNull();
    expect(eloBox).not.toBeNull();
    if (seasonBox && eloBox) {
      expect(Math.abs(seasonBox.y - eloBox.y)).toBeLessThanOrEqual(4);
      expect(seasonBox.x + seasonBox.width).toBeLessThanOrEqual(eloBox.x);
    }
  });

  test('opens the "How it works" Power Rankings explainer modal', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const howItWorksBtn = page.getByRole('button', { name: /how it works/i });
    await expect(howItWorksBtn).toBeVisible({ timeout: 30000 });
    await howItWorksBtn.click();

    const dialog = page.getByRole('dialog', { name: /How League Power Rankings Work/i });
    await expect(dialog.getByRole('heading', { name: /How League Power Rankings Work/i })).toBeVisible();
    await expect(dialog.getByText(/Scored Games vs\. Unscored Games/i)).toBeVisible();
    await expect(dialog.getByText(/Up to 2\.0x Multiplier/i)).toBeVisible();
    await expect(dialog.getByText(/50\+ games/i)).toBeVisible();
    await expect(dialog.getByText(/at least 1 game per month/i)).toBeVisible();

    const closeBtn = dialog.getByRole('button', { name: /got it, close/i });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();

    await expect(dialog).not.toBeVisible();
  });

  test('enforces 50-game and monthly standings qualification with Show All badges', async ({ page }) => {
    const mockedPlayers = [
      {
        id: 1,
        name: 'Qualified Ace',
        record: { wins: 35, losses: 15, totalGames: 50 },
        winPercentage: 70.0,
        elo: 1580,
        isProvisional: false,
        careerGames: 120,
        lastGameDate: '2026-12-20T12:00:00.000Z',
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
        name: 'Missed Nov Vet',
        record: { wins: 45, losses: 15, totalGames: 60 },
        winPercentage: 75.0,
        elo: 1620,
        isProvisional: false,
        careerGames: 180,
        lastGameDate: '2026-12-18T12:00:00.000Z',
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
        name: 'Rising Rookie',
        record: { wins: 20, losses: 15, totalGames: 35 },
        winPercentage: 57.1,
        elo: 1490,
        isProvisional: false,
        careerGames: 40,
        lastGameDate: '2026-12-19T12:00:00.000Z',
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

    await page.route('**/api/player-stats**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockedPlayers),
      });
    });

    await page.route('**/api/player-trends**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'Qualified Ace',
            dailyStats: { '2026-12-20': { winPercentage: 70, totalWins: 35, totalGames: 50, elo: 1580 } },
          },
          {
            id: 2,
            name: 'Missed Nov Vet',
            dailyStats: { '2026-12-18': { winPercentage: 75, totalWins: 45, totalGames: 60, elo: 1620 } },
          },
          {
            id: 3,
            name: 'Rising Rookie',
            dailyStats: { '2026-12-19': { winPercentage: 57.1, totalWins: 20, totalGames: 35, elo: 1490 } },
          },
        ]),
      });
    });

    await page.route('**/api/seasons', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 20264, name: '2026 Q4', start_date: '2026-10-01', end_date: '2026-12-31', is_active: true },
        ]),
      });
    });

    await page.route('**/api/players', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockedPlayers.map((p) => ({ id: p.id, name: p.name }))),
      });
    });

    await page.route('**/api/matches**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ summary: 'Mock summary' }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const standingsSection = page.locator('.lg\\:col-span-8');
    const standingsTable = standingsSection.getByRole('table');
    await expect(standingsSection.getByText(/Qualify: 50\+ games & 1\+ game\/month/i)).toBeVisible({ timeout: 30000 });
    await expect(standingsSection.getByText('1 Qualified')).toBeVisible();
    await expect(standingsTable.getByText('Qualified Ace')).toBeVisible();
    await expect(standingsTable.getByText('Missed Nov Vet')).not.toBeVisible();
    await expect(standingsTable.getByText('Rising Rookie')).not.toBeVisible();

    const showAllSwitch = page.getByRole('switch');
    await showAllSwitch.click();

    await expect(standingsSection.getByText('3 Active Players')).toBeVisible();
    await expect(standingsTable.getByTestId('qualification-badge-qualified')).toHaveText('Qualified');
    await expect(standingsTable.getByTestId('qualification-badge-months')).toHaveText('Missed Nov');
    await expect(standingsTable.getByTestId('qualification-badge-games')).toHaveText('35/50 G');

    await showAllSwitch.click();

    await expect(standingsSection.getByText('1 Qualified')).toBeVisible();
    await expect(standingsTable.getByText('Missed Nov Vet')).not.toBeVisible();
  });
});
