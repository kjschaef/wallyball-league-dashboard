import { test, expect } from '@playwright/test';

test('has title and basic dashboard elements', async ({ page }) => {
  await page.goto('/');

  await expect(page, 'Page should have Wallyball title').toHaveTitle(/Wallyball/i);

  const mainNav = page.getByRole('navigation', { name: 'Main Navigation' });
  await expect(mainNav).toBeVisible();
  await expect(mainNav.getByRole('link', { name: /CFA Wallyball/i })).toBeVisible();

  await expect(page.getByRole('heading', { name: /League Dashboard|Win Percentage/i })).toBeVisible({ timeout: 30000 });

  // Verify global navbar actions replaced the twin floating circles
  await expect(mainNav.getByRole('button', { name: /Log Match/i })).toBeVisible();
  await expect(mainNav.getByRole('button', { name: /Coach AI/i })).toBeVisible();
  await expect(mainNav.getByRole('button', { name: /League tools/i })).toBeVisible();
});
