import { test, expect } from '@playwright/test';

test.describe('Results Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to results
    await page.goto('/results');
  });

  test('should render the Results & Standings page with statistics', async ({ page }) => {
    // Expect header
    await expect(page.getByRole('heading', { name: 'Results & Standings' })).toBeVisible();

    // Check for Lifetime Games card
    await expect(page.getByText('Lifetime Games')).toBeVisible();

    // The statistics values should exist (Total Matches, Total Games, Total Days Played)
    await expect(page.getByText('Total Matches')).toBeVisible();
    await expect(page.getByText('Total Games')).toBeVisible();
    await expect(page.getByText('Total Days Played')).toBeVisible();

    // Navigate to games list via 'View all games' and ensure it works
    const viewAllGames = page.getByRole('link', { name: 'View all games' });
    await expect(viewAllGames).toBeVisible();

    await viewAllGames.click();
    await expect(page).toHaveURL(/\/games/);
    
    // There should be a heading 'Match History' on the games page
    await expect(page.getByRole('heading', { name: 'Match History' })).toBeVisible();
  });

  test('should render player career cards and collapsible inactive players subsection', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Lifetime Player Statistics' })).toBeVisible();

    const dossierBtn = page.getByRole('button', { name: /Dossier/i }).first();
    if (await dossierBtn.isVisible()) {
      await expect(dossierBtn).toBeVisible();
    }

    // Guests should not see destructive/admin controls
    await expect(page.getByRole('button', { name: /mark player inactive/i })).toHaveCount(0);

    const inactiveToggle = page.getByRole('button', { name: /Inactive Players/i });
    if (await inactiveToggle.isVisible()) {
      await expect(inactiveToggle).toHaveAttribute('aria-expanded', 'false');
      await inactiveToggle.click();
      await expect(inactiveToggle).toHaveAttribute('aria-expanded', 'true');
      await inactiveToggle.click();
      await expect(inactiveToggle).toHaveAttribute('aria-expanded', 'false');
    }
  });

  test('should hide champion photo edit controls from guests and allow admin to upload 2026 picture', async ({ page }) => {
    // Guests must not see edit/add photo controls
    await expect(page.getByRole('button', { name: /champion picture/i })).toHaveCount(0);

    // 1x1 valid PNG bytes
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const pngBuffer = Buffer.from(pngBase64, 'base64');

    let uploadedImages: Record<string, { url: string; updatedAt: string }> = {};

    await page.route('**/api/auth/check', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ isAdmin: true }),
      });
    });

    await page.route('**/api/seasons', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 20260, name: '2026', start_date: '2026-01-01', end_date: '2026-12-31', is_active: false },
          { id: 20250, name: '2025', start_date: '2025-01-01', end_date: '2025-12-31', is_active: false },
        ]),
      });
    });

    await page.route('**/api/player-stats?season=*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'Alice Ace',
            winPercentage: 75,
            record: { wins: 30, losses: 10, totalGames: 40, winPercentage: 75 },
          },
        ]),
      });
    });

    await page.route('**/api/champion-images', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ images: uploadedImages }),
      });
    });

    await page.route('**/api/champion-images/2026*', async (route) => {
      if (route.request().method() === 'PUT') {
        uploadedImages = {
          '2026': {
            url: '/api/champion-images/2026?v=1700000000000',
            updatedAt: '2027-01-01T00:00:00.000Z',
          },
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            year: '2026',
            url: '/api/champion-images/2026?v=1700000000000',
            updatedAt: '2027-01-01T00:00:00.000Z',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: pngBuffer,
      });
    });

    await page.goto('/results');

    const edit2026Btn = page.getByRole('button', { name: 'Edit 2026 champion picture' });
    await expect(edit2026Btn).toBeVisible();
    await expect(edit2026Btn).toContainText('Add Photo');

    await edit2026Btn.click();
    await expect(page.getByRole('heading', { name: '2026 Annual Champion Picture' })).toBeVisible();

    await page.getByLabel('Choose 2026 champion picture').setInputFiles({
      name: '2026-champ.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });

    await page.getByRole('button', { name: 'Save Picture' }).click();
    await expect(page.getByRole('heading', { name: '2026 Annual Champion Picture' })).toHaveCount(0);

    const updatedImg = page.getByAltText('2026 Champion: Alice Ace');
    await expect(updatedImg).toBeVisible();
    await expect(updatedImg).toHaveAttribute(
      'src',
      /\/api\/champion-images\/2026\?v=1700000000000$/,
    );
  });
});

