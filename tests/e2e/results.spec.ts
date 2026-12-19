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
});
