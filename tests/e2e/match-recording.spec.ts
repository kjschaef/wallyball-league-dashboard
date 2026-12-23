import { test, expect } from '@playwright/test';

test.describe('Match Recording Flow', () => {
  test.beforeEach(async ({ page }) => {
    // We assume the DB is seeded with Alice, Bob, Charlie, David
    await page.goto('/');
  });

  test('should record a match with admin authentication', async ({ page }) => {
    // 1. Open Record Match from the global navbar
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();

    // 2. Wait for the Record Match modal to appear and players to load
    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('heading', { name: 'Record Match' })).toBeVisible();
    await modal.getByRole('tab', { name: /Manual Entry/i }).click();

    // Locate team sections by their heading text
    const teamOneSection = modal.locator('div.space-y-3').filter({ hasText: 'Team One' });
    const teamTwoSection = modal.locator('div.space-y-3').filter({ hasText: 'Team Two' });

    // Wait for players to load in modal (either active buttons or inactive toggle)
    await expect(
      teamOneSection.locator('.grid.grid-cols-3 button, button:has-text("Inactive Players")').first()
    ).toBeVisible({ timeout: 15000 });

    // Expand inactive players if no active players
    const inactiveToggle = teamOneSection.getByRole('button', { name: /Inactive Players/i });
    if (await inactiveToggle.isVisible()) {
      const activeCount = await teamOneSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await inactiveToggle.click();
      }
    }
    const teamTwoInactiveToggle = teamTwoSection.getByRole('button', { name: /Inactive Players/i });
    if (await teamTwoInactiveToggle.isVisible()) {
      const activeCount = await teamTwoSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await teamTwoInactiveToggle.click();
      }
    }

    // Wait for player buttons to render in Team One
    const teamOneButtons = teamOneSection.locator('.grid.grid-cols-3 button');
    await expect(teamOneButtons.first()).toBeVisible({ timeout: 10000 });

    // 3. Select players for Team One (first two available)
    await teamOneButtons.nth(0).click();
    await teamOneButtons.nth(1).click();

    // 4. Select players for Team Two (next available players)
    const teamTwoButtons = teamTwoSection.locator('.grid.grid-cols-3 button');
    await teamTwoButtons.nth(2).click();
    await teamTwoButtons.nth(3).click();

    // 5. Toggle switch off to test simplified score counters (Team One wins 3-1)
    await modal.getByRole('switch').click();

    const teamOneIncrease = modal.getByLabel('Increase team one games won').filter({ visible: true });
    const teamTwoIncrease = modal.getByLabel('Increase team two games won').filter({ visible: true });

    await teamOneIncrease.click();
    await teamOneIncrease.click();
    await teamOneIncrease.click();

    await teamTwoIncrease.click();

    // 6. Submit the match
    await modal.getByRole('button', { name: 'Record Match' }).click();

    // 7. Admin authentication modal should appear (use heading to avoid strict mode)
    const authHeading = page.getByRole('heading', { name: 'Admin Authentication Required' });
    await expect(authHeading).toBeVisible();

    // 8. Enter password (admin123 from seed)
    await page.getByPlaceholder('Enter admin password').fill('admin123');
    await page.getByRole('button', { name: 'Submit' }).click();

    // 9. Success: auth modal should close
    await expect(authHeading).not.toBeVisible({ timeout: 10000 });
  });

  test('should record a match with detailed individual game scores', async ({ page }) => {
    // 1. Open Record Match from the global navbar
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();

    // 2. Wait for the Record Match modal to appear and players to load
    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('heading', { name: 'Record Match' })).toBeVisible();
    await modal.getByRole('tab', { name: /Manual Entry/i }).click();

    const teamOneSection = modal.locator('div.space-y-3').filter({ hasText: 'Team One' });
    const teamTwoSection = modal.locator('div.space-y-3').filter({ hasText: 'Team Two' });

    // Wait for players to load in modal (either active buttons or inactive toggle)
    await expect(
      teamOneSection.locator('.grid.grid-cols-3 button, button:has-text("Inactive Players")').first()
    ).toBeVisible({ timeout: 15000 });

    // Expand inactive players if no active players
    const inactiveToggle = teamOneSection.getByRole('button', { name: /Inactive Players/i });
    if (await inactiveToggle.isVisible()) {
      const activeCount = await teamOneSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await inactiveToggle.click();
      }
    }
    const teamTwoInactiveToggle = teamTwoSection.getByRole('button', { name: /Inactive Players/i });
    if (await teamTwoInactiveToggle.isVisible()) {
      const activeCount = await teamTwoSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await teamTwoInactiveToggle.click();
      }
    }

    const teamOneButtons = teamOneSection.locator('.grid.grid-cols-3 button');
    await expect(teamOneButtons.first()).toBeVisible({ timeout: 10000 });

    // 3. Select players for Team One and Team Two
    await teamOneButtons.nth(0).click();
    await teamOneButtons.nth(1).click();

    const teamTwoButtons = teamTwoSection.locator('.grid.grid-cols-3 button');
    await teamTwoButtons.nth(2).click();
    await teamTwoButtons.nth(3).click();

    // 4. Verify "Log Individual Game Scores" switch is ON by default
    const switchToggle = modal.getByRole('switch');
    await expect(switchToggle).toBeVisible();
    await expect(switchToggle).toHaveAttribute('aria-checked', 'true');

    // 5. Verify game scores inputs appear
    await expect(modal.getByRole('heading', { name: 'Game Scores' })).toBeVisible();

    // Fill scores for 3 games (Game 1: 11-7, Game 2: 9-11, Game 3: 11-6)
    const t1Game1 = modal.getByRole('spinbutton', { name: 'Team 1 score for Game 1' });
    const t2Game1 = modal.getByRole('spinbutton', { name: 'Team 2 score for Game 1' });
    await t1Game1.fill('11');
    await t2Game1.fill('7');

    const t1Game2 = modal.getByRole('spinbutton', { name: 'Team 1 score for Game 2' });
    const t2Game2 = modal.getByRole('spinbutton', { name: 'Team 2 score for Game 2' });
    await t1Game2.fill('9');
    await t2Game2.fill('11');

    const t1Game3 = modal.getByRole('spinbutton', { name: 'Team 1 score for Game 3' });
    const t2Game3 = modal.getByRole('spinbutton', { name: 'Team 2 score for Game 3' });
    await t1Game3.fill('11');
    await t2Game3.fill('6');

    // 6. Verify calculated result text (2 - 1)
    await expect(modal.getByText('Calculated Match Result:')).toBeVisible();
    await expect(modal.getByText('2 - 1')).toBeVisible();

    // 7. Submit the match
    await modal.getByRole('button', { name: 'Record Match' }).click();

    // 8. Admin authentication modal should appear
    const authHeading = page.getByRole('heading', { name: 'Admin Authentication Required' });
    await expect(authHeading).toBeVisible();

    // 9. Enter password and submit
    await page.getByPlaceholder('Enter admin password').fill('admin123');
    await page.getByRole('button', { name: 'Submit' }).click();

    // 10. Success: auth modal should close
    await expect(authHeading).not.toBeVisible({ timeout: 10000 });
  });

  test('should show error for invalid password', async ({ page }) => {
    // 1. Open Record Match from the global navbar
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();

    // 2. Wait for modal
    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('heading', { name: 'Record Match' })).toBeVisible();
    await modal.getByRole('tab', { name: /Manual Entry/i }).click();

    const teamOneSection = modal.locator('div.space-y-3').filter({ hasText: 'Team One' });
    const teamTwoSection = modal.locator('div.space-y-3').filter({ hasText: 'Team Two' });

    // Wait for players to load in modal (either active buttons or inactive toggle)
    await expect(
      teamOneSection.locator('.grid.grid-cols-3 button, button:has-text("Inactive Players")').first()
    ).toBeVisible({ timeout: 15000 });

    // Expand inactive players if no active players
    const inactiveToggle = teamOneSection.getByRole('button', { name: /Inactive Players/i });
    if (await inactiveToggle.isVisible()) {
      const activeCount = await teamOneSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await inactiveToggle.click();
      }
    }
    const teamTwoInactiveToggle = teamTwoSection.getByRole('button', { name: /Inactive Players/i });
    if (await teamTwoInactiveToggle.isVisible()) {
      const activeCount = await teamTwoSection.locator('.grid.grid-cols-3 button').count();
      if (activeCount === 0) {
        await teamTwoInactiveToggle.click();
      }
    }

    const teamOneButtons = teamOneSection.locator('.grid.grid-cols-3 button');
    await expect(teamOneButtons.first()).toBeVisible({ timeout: 10000 });

    // 3. Select one player per team (minimum required)
    await teamOneButtons.first().click();

    const teamTwoButtons = teamTwoSection.locator('.grid.grid-cols-3 button');
    await teamTwoButtons.nth(1).click();

    // 4. Toggle switch off and set score (Team One wins 1-0)
    await modal.getByRole('switch').click();
    const teamOneIncrease = modal.getByLabel('Increase team one games won').filter({ visible: true });
    await teamOneIncrease.click();

    // 5. Submit
    await modal.getByRole('button', { name: 'Record Match' }).click();

    // 6. Enter an invalid password
    await page.getByPlaceholder('Enter admin password').fill('wrongpassword');
    await page.getByRole('button', { name: 'Submit' }).click();

    // 7. Error message should be visible
    await expect(page.getByText('Invalid password')).toBeVisible({ timeout: 10000 });
  });

  test('should open ChatBot and upload a whiteboard photo to review and confirm matches', async ({ page }) => {
    await page.route('**/api/chatbot/whiteboard', async (route) => {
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
            roster: ['Alice', 'Bob', 'Charlie', 'David'],
            matches: [
              {
                matchNumber: 1,
                teamOne: {
                  players: [
                    { raw: 'Alice', matched: 'Alice', confidence: 'exact', candidates: [] },
                    { raw: 'Bob', matched: 'Bob', confidence: 'exact', candidates: [] },
                  ],
                },
                teamTwo: {
                  players: [
                    { raw: 'Charlie', matched: 'Charlie', confidence: 'exact', candidates: [] },
                    { raw: 'David', matched: 'David', confidence: 'exact', candidates: [] },
                  ],
                },
                games: [
                  { teamOneScore: 11, teamTwoScore: 7 },
                  { teamOneScore: 11, teamTwoScore: 9 },
                ],
                played: true,
                needsReview: false,
                reviewReasons: [],
              },
            ],
          },
        }),
      });
    });

    await page.route('**/api/chatbot/whiteboard/log', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          logged: [{ id: 999, teamOneGamesWon: 2, teamTwoGamesWon: 0, gameCount: 2 }],
          date: '2026-10-23',
        }),
      });
    });

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Coach AI/i }).click();
    await expect(page.getByRole('button', { name: /Log today's matches/i })).toBeVisible();

    const fileInput = page.getByTestId('whiteboard-file-input');
    await fileInput.setInputFiles({
      name: 'whiteboard.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    });

    await expect(page.getByText('Whiteboard matches — please check before logging')).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirm & log 1 match for 2026-10-23/i })).toBeVisible();

    await page.getByRole('button', { name: /Confirm & log 1 match for 2026-10-23/i }).click();
    await expect(page.getByText(/Logged 1 match for 2026-10-23/i)).toBeVisible();
  });

  test('keeps the date picker within the Record Match modal bounds on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: /Log Match/i }).click();

    const modal = page.locator('.fixed.inset-0 > .bg-white');
    await expect(modal.getByRole('heading', { name: 'Record Match' })).toBeVisible();
    await modal.getByRole('tab', { name: /Manual Entry/i }).click();

    const dateInput = modal.locator('#match-date');
    await expect(dateInput).toBeVisible();

    const modalBox = await modal.boundingBox();
    const dateBox = await dateInput.boundingBox();
    expect(modalBox).not.toBeNull();
    expect(dateBox).not.toBeNull();
    if (modalBox && dateBox) {
      expect(dateBox.x).toBeGreaterThanOrEqual(modalBox.x);
      expect(dateBox.x + dateBox.width).toBeLessThanOrEqual(modalBox.x + modalBox.width);
    }
  });
});
