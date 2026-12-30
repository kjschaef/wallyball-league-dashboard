import { test, expect } from '@playwright/test';

test.describe('Signups Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to signups
    await page.goto('/signups');
  });

  test('should render the Signups page and primary interactive elements', async ({ page }) => {
    // Expect header
    await expect(page.getByRole('heading', { name: 'Weekly Signups' })).toBeVisible();

    // The Export button should be visible
    // The Export button should be visible
    await expect(page.getByRole('button', { name: 'Export' }).first()).toBeVisible();

    // As testing exact logic of signups requires mocking dates and the server state,
    // we'll check if either the closed state or the open state renders appropriately.
    // If it's closed, there's a text "Signups are currently closed."
    // If it's open, there's a select element with "-- Who are you? --"

    const isClosedTextVisible = await page.getByText('Signups are currently closed.').isVisible();

    if (isClosedTextVisible) {
      // Expect closed state countdown or closed message
      await expect(page.getByText('Signups are currently closed.')).toBeVisible();
    } else {
      // Expect open state tools
      const playerSelect = page.getByRole('combobox');
      await expect(playerSelect).toBeVisible();
      
      const outButton = page.getByRole('button', { name: 'Out This Week' });
      await expect(outButton).toBeVisible();

      const noResponseHeading = page.getByRole('heading', { name: /No Response/i });
      await expect(noResponseHeading).toBeVisible();
      const sendSmsButton = page.getByRole('button', { name: /Send SMS Reminders/i });
      if ((await noResponseHeading.textContent())?.includes('(0)') === false) {
        await expect(sendSmsButton).toBeVisible();
      }
      
      // If there are upcoming dates available, verify 'Sign Up' or 'Join Waitlist' button exists
      // as there may be multiple cards we use .first()
      const signUpButton = page.getByRole('button', { name: 'Sign Up' }).first();
      const waitlistButton = page.getByRole('button', { name: 'Join Waitlist' }).first();
      const hasCards = await page.getByText('3v3 Court Sheet').count() > 0;
      if (hasCards) {
        const isSignUpVisible = await signUpButton.isVisible();
        const isWaitlistVisible = await waitlistButton.isVisible();
        expect(isSignUpVisible || isWaitlistVisible).toBe(true);
        await expect(page.locator('[data-testid^="upcoming-game-time-"]').first()).toContainText(/\d{1,2}:\d{2}/);
      }
    }
  });

  test('Export button should update to Copied state temporarily', async ({ page, context }) => {
    // Grant clipboard permissions to avoid failures in some browsers
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    
    
    const exportButton = page.getByRole('button', { name: 'Export' }).first();
    await expect(exportButton).toBeVisible();

    await exportButton.click();
    await expect(page.getByText('Copied!')).toBeVisible();
  });
});

test.describe('Signups Game Times', () => {
  test('displays configured per-day game times on upcoming and current week cards', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-11T18:30:00.000Z') });

    await page.route('**/api/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          signupOpenDayOfWeek: 0,
          signupOpenTime: '12:00',
          signupCloseDayOfWeek: 0,
          signupCloseTime: '16:00',
          availableDays: ['Monday', 'Thursday'],
          dayGameTimes: {
            Monday: { startTime: '06:30', endTime: '08:00' },
            Wednesday: { startTime: '12:00', endTime: '13:30' },
            Thursday: { startTime: '07:00', endTime: '08:30' },
          },
        }),
      });
    });

    await page.route('**/api/players', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
        ]),
      });
    });

    await page.route('**/api/signups?unavailable=1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/signups', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, player_id: 1, name: 'Alice', date: '2026-01-14', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' },
          { id: 2, player_id: 2, name: 'Bob', date: '2026-01-19', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' },
        ]),
      });
    });

    await page.goto('/signups');

    await expect(page.getByRole('heading', { name: 'Monday, January 19th' })).toBeVisible();
    await expect(page.getByTestId('upcoming-game-time-2026-01-19')).toHaveText('6:30–8:00 AM');
    await expect(page.getByTestId('upcoming-game-time-2026-01-22')).toHaveText('7:00–8:30 AM');

    await expect(page.getByRole('heading', { name: 'Current Week' })).toBeVisible();
    await expect(page.getByTestId('current-week-game-time-2026-01-14')).toHaveText('12:00–1:30 PM');
  });
});
