import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import SignupsPage from '@/app/signups/page';
import { AdminProvider } from '@/app/components/AdminProvider';

jest.mock('@/app/components/ChatBot', () => ({
  ChatBot: () => null,
}));

describe('SignupsPage SMS Reminders control', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-01-11T18:30:00.000Z').getTime());
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it('renders Send SMS Reminders button with opted-in count and retries after admin login on 401', async () => {
    let reminderAttempts = 0;

    global.fetch = jest.fn((url: RequestInfo, options?: RequestInit) => {
      const requestUrl = String(url);

      if (requestUrl === '/api/auth/check') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ isAdmin: false }),
        } as Response);
      }

      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Monday'],
          }),
        } as Response);
      }

      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Alice', smsOptIn: true, isActive: true },
            { id: 2, name: 'Bob', smsOptIn: false, isActive: true },
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }

      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }

      if (requestUrl === '/api/notifications/reminders?manual=true' && options?.method === 'POST') {
        reminderAttempts += 1;
        if (reminderAttempts === 1) {
          return Promise.resolve({
            ok: false,
            status: 401,
            json: async () => ({ error: 'Unauthorized' }),
          } as Response);
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ status: 'success', sentCount: 1 }),
        } as Response);
      }

      if (requestUrl === '/api/auth' && options?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
        } as Response);
      }

      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    }) as jest.Mock;

    await act(async () => {
      render(
        <AdminProvider>
          <SignupsPage />
        </AdminProvider>
      );
    });

    const reminderBtn = await screen.findByRole('button', { name: /Send SMS Reminders \(1\)/i });
    expect(reminderBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(reminderBtn);
    });

    expect(await screen.findByText('Admin Authentication Required')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
      target: { value: 'admin123' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Sent SMS reminders to 1 player.');
    });
    expect(reminderAttempts).toBe(2);
  });
});
