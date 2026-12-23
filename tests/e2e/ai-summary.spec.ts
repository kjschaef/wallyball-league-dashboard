import { test, expect } from '@playwright/test';

test.describe('Gym Notes Daily Summary Panel', () => {
  test('starts off collapsed and can be expanded to view full summary', async ({ page }) => {
    await page.route('/api/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          summary: 'Detailed summary highlighting top player stats and recent match streaks.',
        }),
      });
    });

    await page.goto('/');

    const toggleButton = page.getByRole('button', { name: /Gym Notes/i });
    await expect(toggleButton).toBeVisible({ timeout: 30000 });

    await expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Expand summary')).toBeVisible();
    await expect(page.getByText('Detailed summary highlighting top player stats and recent match streaks.')).not.toBeVisible();

    await toggleButton.click();

    await expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Collapse')).toBeVisible();
    await expect(page.getByText('Detailed summary highlighting top player stats and recent match streaks.')).toBeVisible();

    await toggleButton.click();
    await expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Detailed summary highlighting top player stats and recent match streaks.')).not.toBeVisible();
  });
});
