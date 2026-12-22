import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import SignupsPage from '@/app/signups/page';

jest.mock('@/app/components/ChatBot', () => ({
  ChatBot: () => null,
}));

describe('SignupsPage', () => {
  const alertMock = jest.fn();
  const confirmMock = jest.fn(() => true);

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    jest.useFakeTimers().setSystemTime(new Date('2026-01-11T18:30:00.000Z').getTime());
    window.alert = alertMock;
    window.confirm = confirmMock;
    global.alert = alertMock;
    global.confirm = confirmMock;
    global.fetch = jest.fn((url: RequestInfo, options?: RequestInit) => {
      const requestUrl = String(url);

      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Monday', 'Thursday'],
          }),
        } as Response);
      }

      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Alice' },
            { id: 2, name: 'Bob' },
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups' && (!options || !options.method)) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, player_id: 2, name: 'Bob', date: '2026-01-19', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' },
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 11, player_id: 1, name: 'Alice', week_start: '2026-01-18', created_at: '2026-01-10T00:00:00.000Z' },
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups' && options?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
        } as Response);
      }

      if (requestUrl === '/api/signups' && options?.method === 'DELETE') {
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
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it('loads the open signup state and submits a signup for the selected player', async () => {
    await act(async () => {
      render(<SignupsPage />);
    });

    // Use findByText to wait for the loading state to complete and the component to fully render
    expect(await screen.findByText('Weekly Signups')).toBeInTheDocument();
    expect(await screen.findByText('Monday, January 19th')).toBeInTheDocument();

    // Use waitFor for non-existence checks to ensure updates have settled
    await waitFor(() => {
      expect(screen.queryByText('Tuesday, January 20th')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Thursday, January 22nd')).toBeInTheDocument();
    expect(screen.getByTestId('upcoming-game-time-2026-01-19')).toHaveTextContent('6:30–8:00 AM');
    expect(screen.getByTestId('upcoming-game-time-2026-01-22')).toHaveTextContent('6:30–8:00 AM');

    // Verify select is loaded
    const combobox = await screen.findByRole('combobox');

    await act(async () => {
      fireEvent.change(combobox, { target: { value: '1' } });
    });

    // Find the signup button correctly after data is loaded
    const signUpButtons = await screen.findAllByText('Sign Up');
    await act(async () => {
      fireEvent.click(signUpButtons[0]);
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/signups',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('renders existing signup entries with remove controls', async () => {
    await act(async () => {
      render(<SignupsPage />);
    });

    // Wait for the specific element to appear to signify rendering is complete
    const removePlayerButtons = await screen.findAllByTitle('Remove player');
    expect(removePlayerButtons).toHaveLength(1);

    // Both court sheets render slot label '1.' and Bob has a remove button on his slot
    const firstSlotLabels = await screen.findAllByText('1.');
    expect(firstSlotLabels.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument();
  });

  it('renders unavailable players with remove controls', async () => {
    await act(async () => {
      render(<SignupsPage />);
    });

    // Using findByTitle waits for the fetch requests to resolve and state to update
    expect(await screen.findByTitle('Remove unavailable player')).toBeInTheDocument();
  });

  it('renders No Response section when all players responded', async () => {
    await act(async () => {
      render(<SignupsPage />);
    });

    // Alice is in unavailable (id: 1), Bob is in signups (id: 2) -> 0 no response
    expect(await screen.findByText('No Response (0)')).toBeInTheDocument();
    expect(screen.getByText('Everyone has responded!')).toBeInTheDocument();
  });

  it('renders players in No Response list when they have not responded', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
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
            { id: 1, name: 'Alice' },
            { id: 2, name: 'Bob' },
            { id: 3, name: 'Charlie' },
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, player_id: 1, name: 'Alice', date: '2026-01-19', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' },
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    const noResponseSection = (await screen.findByText('No Response (2)')).closest('div')!;
    expect(noResponseSection).toHaveTextContent('Bob');
    expect(noResponseSection).toHaveTextContent('Charlie');
  });

  it('excludes inactive players from the No Response section', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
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
            { id: 1, name: 'Alice', lastGameDate: '2026-01-05T00:00:00.000Z' }, // active
            { id: 2, name: 'Bob', lastGameDate: '2026-01-08T00:00:00.000Z' }, // active
            { id: 3, name: 'Inactive Dave', lastGameDate: '2025-01-01T00:00:00.000Z' }, // inactive (>6 mos)
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, player_id: 1, name: 'Alice', date: '2026-01-19', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' },
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    // Only Bob is active and hasn't responded; Inactive Dave is excluded
    const noResponseSection = (await screen.findByText('No Response (1)')).closest('div')!;
    expect(noResponseSection).toHaveTextContent('Bob');
    expect(noResponseSection).not.toHaveTextContent('Inactive Dave');
  });

  it('displays an error message in No Response section and banner when player loading fails', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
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
          ok: false,
          status: 500,
          json: async () => ({ error: 'Database error' }),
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
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findByText('Failed to load players. Please refresh the page to try again.')).toBeInTheDocument();
    const noResponseSection = (await screen.findByText('No Response (0)')).closest('div')!;
    expect(noResponseSection).toHaveTextContent('Failed to load players.');
    expect(noResponseSection).not.toHaveTextContent('Everyone has responded!');
  });

  it('exports signup details including Out and No Response to clipboard', async () => {
    const writeTextMock = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    const exportBtn = await screen.findByRole('button', { name: 'Export' });
    await act(async () => {
      fireEvent.click(exportBtn);
    });

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Week of January 19 // 6:30-8:00 am'));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Out: Alice'));
  });

  it('renders Wednesday game card under Current Week when signups exist outside availableDays', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Tuesday', 'Thursday'],
          }),
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Alice' },
            { id: 2, name: 'Bob' },
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, player_id: 1, name: 'Alice', date: '2026-01-13', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' }, // Tuesday
            { id: 2, player_id: 2, name: 'Bob', date: '2026-01-14', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' }, // Wednesday
            { id: 3, player_id: 1, name: 'Alice', date: '2026-01-15', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' }, // Thursday
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findByText('Current Week')).toBeInTheDocument();
    expect(screen.getByText('Tuesday, Jan 13th')).toBeInTheDocument();
    expect(screen.getByText('Wednesday, Jan 14th')).toBeInTheDocument();
    expect(screen.getByText('Thursday, Jan 15th')).toBeInTheDocument();
  });

  it('renders Wednesday game card under Current Week from match history fallback', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Tuesday', 'Thursday'],
          }),
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              name: 'Alice',
              matches: [{ date: '2026-01-14T10:00:00.000Z' }], // Wednesday match
            },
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
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findByText('Current Week')).toBeInTheDocument();
    const wednesdayCard = screen.getByText('Wednesday, Jan 14th').closest('div')!;
    expect(wednesdayCard).toBeInTheDocument();
    expect(wednesdayCard).toHaveTextContent('Alice');
  });

  it('auto removes player from unavailable category when they sign up for a game', async () => {
    let isAliceUnavailable = true;
    let aliceSignedUp = false;

    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo, options?: RequestInit) => {
      const requestUrl = String(url);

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
            { id: 1, name: 'Alice' },
            { id: 2, name: 'Bob' },
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups' && (!options || !options.method)) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            ...(aliceSignedUp
              ? [{ id: 99, player_id: 1, name: 'Alice', date: '2026-01-19', status: 'registered', created_at: '2026-01-11T18:30:00.000Z' }]
              : []),
          ],
        } as Response);
      }

      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => (isAliceUnavailable
            ? [{ id: 11, player_id: 1, name: 'Alice', week_start: '2026-01-18', created_at: '2026-01-10T00:00:00.000Z' }]
            : []),
        } as Response);
      }

      if (requestUrl === '/api/signups' && options?.method === 'POST') {
        // Backend auto-removes Alice from unavailable on game signup
        isAliceUnavailable = false;
        aliceSignedUp = true;
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
        } as Response);
      }

      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    // Alice is initially unavailable
    const unavailableHeading = await screen.findByText('Unavailable This Week (1)');
    expect(unavailableHeading).toBeInTheDocument();
    const unavailableSection = unavailableHeading.closest('div')!;
    expect(unavailableSection).toHaveTextContent('Alice');

    // Select Alice
    const combobox = await screen.findByRole('combobox');
    await act(async () => {
      fireEvent.change(combobox, { target: { value: '1' } });
    });

    // Since Alice is unavailable, button says "I'm Back In"
    expect(await screen.findByRole('button', { name: "I'm Back In" })).toBeInTheDocument();

    // Click "Sign Up"
    const signUpButton = await screen.findByRole('button', { name: 'Sign Up' });
    await act(async () => {
      fireEvent.click(signUpButton);
    });

    // Alice should now be removed from Unavailable This Week
    await waitFor(() => {
      expect(screen.getByText('Unavailable This Week (0)')).toBeInTheDocument();
      expect(screen.getByText('No one has marked themselves out yet.')).toBeInTheDocument();
    });

    // Button should revert to "Out This Week"
    expect(screen.getByRole('button', { name: 'Out This Week' })).toBeInTheDocument();
  });

  it('renders custom per-day game times on upcoming cards and Current Week cards', async () => {
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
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
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Alice' },
            { id: 2, name: 'Bob' },
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, player_id: 1, name: 'Alice', date: '2026-01-14', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' }, // Wednesday current week
            { id: 2, player_id: 2, name: 'Bob', date: '2026-01-19', status: 'registered', created_at: '2026-01-10T00:00:00.000Z' }, // Monday upcoming
          ],
        } as Response);
      }
      if (requestUrl === '/api/signups?unavailable=1') {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findByTestId('upcoming-game-time-2026-01-19')).toHaveTextContent('6:30–8:00 AM');
    expect(screen.getByTestId('upcoming-game-time-2026-01-22')).toHaveTextContent('7:00–8:30 AM');
    expect(screen.getByTestId('current-week-game-time-2026-01-14')).toHaveTextContent('12:00–1:30 PM');
  });

  it('exports per-day times when days differ and shared header time when days match a custom time', async () => {
    const writeTextMock = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    let useUniformCustomTime = false;
    (global.fetch as jest.Mock).mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/settings') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            signupOpenDayOfWeek: 0,
            signupOpenTime: '12:00',
            signupCloseDayOfWeek: 0,
            signupCloseTime: '16:00',
            availableDays: ['Monday', 'Thursday'],
            dayGameTimes: useUniformCustomTime
              ? {
                  Monday: { startTime: '07:00', endTime: '08:30' },
                  Thursday: { startTime: '07:00', endTime: '08:30' },
                }
              : {
                  Monday: { startTime: '06:30', endTime: '08:00' },
                  Thursday: { startTime: '07:00', endTime: '08:30' },
                },
          }),
        } as Response);
      }
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Alice' },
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
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    let unmount: () => void;
    await act(async () => {
      ({ unmount } = render(<SignupsPage />));
    });

    const exportBtn = await screen.findByRole('button', { name: 'Export' });
    await act(async () => {
      fireEvent.click(exportBtn);
    });

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Week of January 19\n\n'));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Monday (6:30-8:00 am) - OPEN'));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Thursday (7:00-8:30 am) - OPEN'));

    unmount!();
    writeTextMock.mockClear();
    useUniformCustomTime = true;

    await act(async () => {
      render(<SignupsPage />);
    });

    const uniformExportBtn = await screen.findByRole('button', { name: 'Export' });
    await act(async () => {
      fireEvent.click(uniformExportBtn);
    });

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Week of January 19 // 7:00-8:30 am'));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Monday - OPEN'));
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('Thursday - OPEN'));
  });

  it('renders 3v3 court sheet, persists selected player in localStorage, and offers 1-tap Leave Spot', async () => {
    window.localStorage.setItem('cfa_wallyball_player_id', '2');

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findAllByText('3v3 Court Sheet')).toHaveLength(2);
    expect(screen.getAllByText('Open Slot').length).toBeGreaterThanOrEqual(5);

    const combobox = await screen.findByRole('combobox');
    expect(combobox).toHaveValue('2');
    expect(screen.getByText('Remembered on this device')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();

    const leaveButton = await screen.findByRole('button', { name: 'Leave Spot' });
    await act(async () => {
      fireEvent.click(leaveButton);
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/signups',
        expect.objectContaining({
          method: 'DELETE',
          body: JSON.stringify({ id: 1 }),
        })
      );
    });
    expect(confirmMock).not.toHaveBeenCalled();

    // Changing selection updates localStorage
    await act(async () => {
      fireEvent.change(combobox, { target: { value: '1' } });
    });
    expect(window.localStorage.getItem('cfa_wallyball_player_id')).toBe('1');
  });

  it('opens a styled AlertDialog instead of window.confirm when removing another player or unavailable entry', async () => {
    await act(async () => {
      render(<SignupsPage />);
    });

    const removeBobButton = await screen.findByRole('button', { name: 'Remove Bob' });
    await act(async () => {
      fireEvent.click(removeBobButton);
    });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Remove Player Signup' })).toBeInTheDocument();

    const confirmRemoveBtn = screen.getByRole('button', { name: 'Remove' });
    await act(async () => {
      fireEvent.click(confirmRemoveBtn);
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/signups',
        expect.objectContaining({
          method: 'DELETE',
          body: JSON.stringify({ id: 1 }),
        })
      );
    });

    // Removing unavailable entry also uses AlertDialog
    const removeAliceBtn = await screen.findByRole('button', { name: 'Remove Alice from unavailable list' });
    await act(async () => {
      fireEvent.click(removeAliceBtn);
    });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Remove Unavailable Player' })).toBeInTheDocument();
  });

  it('renders matte charcoal digital flip-clock countdown when signups are closed', async () => {
    // Move clock past Sunday 4:00 PM EST (21:00 UTC) so signups are closed
    jest.setSystemTime(new Date('2026-01-12T15:00:00.000Z').getTime());

    await act(async () => {
      render(<SignupsPage />);
    });

    expect(await screen.findByText("Next Week's Signups Open In")).toBeInTheDocument();
    expect(screen.getByText('Days')).toBeInTheDocument();
    expect(screen.getByText('Hours')).toBeInTheDocument();
    expect(screen.getByText('Minutes')).toBeInTheDocument();
    expect(screen.getByText('Seconds')).toBeInTheDocument();
  });
});

