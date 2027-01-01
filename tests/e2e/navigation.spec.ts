import { test, expect } from '@playwright/test';

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should navigate to all main pages on desktop', async ({ page }) => {
    const mainNav = page.getByRole('navigation', { name: 'Main Navigation' });
    await expect(mainNav).toBeVisible();

    await mainNav.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL(/.*\/$/);

    await mainNav.getByRole('link', { name: 'Matches' }).click();
    await expect(page).toHaveURL(/\/games/);

    await mainNav.getByRole('link', { name: 'Results' }).click();
    await expect(page).toHaveURL(/\/results/);

    await mainNav.getByRole('link', { name: 'Signups' }).click();
    await expect(page).toHaveURL(/\/signups/);
  });

  test('should support mobile tab bar navigation including Matches', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const mobileNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await expect(mobileNav).toBeVisible();

    await mobileNav.getByRole('link', { name: 'Matches' }).click();
    await expect(page).toHaveURL(/\/games/);

    await mobileNav.getByRole('link', { name: 'Results' }).click();
    await expect(page).toHaveURL(/\/results/);

    await mobileNav.getByRole('link', { name: 'Signups' }).click();
    await expect(page).toHaveURL(/\/signups/);

    await mobileNav.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL(/.*\/$/);
  });

  test('should automatically focus the password field when unlocking admin', async ({ page }) => {
    const mainNav = page.getByRole('navigation', { name: 'Main Navigation' });
    const adminLoginButton = mainNav.getByRole('button', { name: /Admin Login/i });
    const dialog = page.getByRole('dialog', { name: 'Admin Authentication Required' });
    const passwordInput = page.getByLabel('Admin Password');

    await adminLoginButton.click();
    await expect(dialog).toBeVisible();
    await expect(passwordInput).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await adminLoginButton.click();
    await expect(dialog).toBeVisible();
    await expect(passwordInput).toBeFocused();
  });
});
