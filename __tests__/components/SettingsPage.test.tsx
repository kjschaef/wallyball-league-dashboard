import React from 'react';
import { render, act, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SettingsPage from '@/app/settings/page';

describe('SettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn((url: RequestInfo, options?: RequestInit) => {
      const requestUrl = String(url);

      if (requestUrl === '/api/settings' && (!options || !options.method)) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00:59',
            availableDays: ['Monday', 'Tuesday', 'Thursday'],
            smsRemindersEnabled: false,
            smsRemindersDayOfWeek: 3,
            smsRemindersTime: '12:00:00',
          }),
        } as Response);
      }

      if (requestUrl === '/api/settings' && options?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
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
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('loads settings and saves changes successfully', async () => {
    // Wrap render in act to ensure async state updates on mount settle before assertions
    await act(async () => { render(<SettingsPage />); });

    expect(await screen.findByText('Site Settings')).toBeInTheDocument();
    expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('0');
    expect((screen.getAllByDisplayValue('12:00')[0] as HTMLInputElement).value).toBe('12:00');
    expect((screen.getAllByDisplayValue('16:00')[0] as HTMLInputElement).value).toBe('16:00');
    expect((screen.getByLabelText('Monday Start Time') as HTMLInputElement).value).toBe('06:30');
    expect((screen.getByLabelText('Monday End Time') as HTMLInputElement).value).toBe('08:00');
    expect((screen.getByLabelText('Tuesday Start Time') as HTMLInputElement).value).toBe('06:30');
    expect((screen.getByLabelText('Thursday End Time') as HTMLInputElement).value).toBe('08:00');

    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Monday Start Time'), { target: { value: '07:00' } });
    fireEvent.change(screen.getByLabelText('Monday End Time'), { target: { value: '08:30' } });
    fireEvent.change(screen.getByPlaceholderText('Leave blank to keep current password'), { target: { value: 'new-secret' } });
    fireEvent.click(screen.getByText('Save All Settings'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/settings',
        expect.objectContaining({ method: 'PUT' })
      );
    });
    const putCall = (global.fetch as jest.Mock).mock.calls.find(
      ([url, opts]) => url === '/api/settings' && opts?.method === 'PUT'
    );
    expect(JSON.parse(putCall[1].body).dayGameTimes.Monday).toEqual({
      startTime: '07:00',
      endTime: '08:30',
    });
    expect(await screen.findByText('Settings saved successfully!')).toBeInTheDocument();
  });

  it('toggles SMS Reminders Configuration and saves schedule fields', async () => {
    await act(async () => { render(<SettingsPage />); });

    expect(await screen.findByText('SMS Reminders Configuration')).toBeInTheDocument();
    const toggle = screen.getByLabelText('Enable Automatic Weekly SMS Reminders');
    expect(toggle).not.toBeChecked();
    expect(screen.queryByLabelText('Send Reminders On')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toBeChecked();

    const daySelect = screen.getByLabelText('Send Reminders On');
    const timeInput = screen.getByLabelText('Send Reminders Time (EST)');
    fireEvent.change(daySelect, { target: { value: '4' } });
    fireEvent.change(timeInput, { target: { value: '14:30' } });

    fireEvent.click(screen.getByText('Save All Settings'));

    await waitFor(() => {
      const putCall = (global.fetch as jest.Mock).mock.calls.find(
        ([url, opts]) => url === '/api/settings' && opts?.method === 'PUT'
      );
      expect(putCall).toBeDefined();
      const body = JSON.parse(putCall[1].body as string);
      expect(body.smsRemindersEnabled).toBe(true);
      expect(body.smsRemindersDayOfWeek).toBe(4);
      expect(body.smsRemindersTime).toBe('14:30');
    });
  });

  it('displays custom game times from GET /api/settings and toggles inputs with available days', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo, options?: RequestInit) => {
      if (String(url) === '/api/settings' && (!options || !options.method)) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Monday', 'Thursday'],
            dayGameTimes: {
              Monday: { startTime: '07:00', endTime: '08:30' },
              Thursday: { startTime: '18:00', endTime: '19:30' },
            },
          }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => { render(<SettingsPage />); });

    expect(await screen.findByText('Game Times (EST)')).toBeInTheDocument();
    expect((screen.getByLabelText('Monday Start Time') as HTMLInputElement).value).toBe('07:00');
    expect((screen.getByLabelText('Monday End Time') as HTMLInputElement).value).toBe('08:30');
    expect((screen.getByLabelText('Thursday Start Time') as HTMLInputElement).value).toBe('18:00');
    expect((screen.getByLabelText('Thursday End Time') as HTMLInputElement).value).toBe('19:30');
    expect(screen.queryByLabelText('Wednesday Start Time')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Wednesday' }));
    expect((screen.getByLabelText('Wednesday Start Time') as HTMLInputElement).value).toBe('06:30');
    expect((screen.getByLabelText('Wednesday End Time') as HTMLInputElement).value).toBe('08:00');

    fireEvent.click(screen.getByRole('button', { name: 'Wednesday' }));
    expect(screen.queryByLabelText('Wednesday Start Time')).not.toBeInTheDocument();
  });

  it('blocks saving when a selected day has end time before or equal to start time', async () => {
    await act(async () => { render(<SettingsPage />); });

    expect(await screen.findByText('Game Times (EST)')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Monday Start Time'), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText('Monday End Time'), { target: { value: '08:00' } });

    expect(await screen.findByText('End time must be after start time.')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Save All Settings'));

    expect(await screen.findByText('End time must be after start time for Monday.')).toBeInTheDocument();
    const putCalls = (global.fetch as jest.Mock).mock.calls.filter(
      ([url, opts]) => url === '/api/settings' && opts?.method === 'PUT'
    );
    expect(putCalls).toHaveLength(0);
  });
});
