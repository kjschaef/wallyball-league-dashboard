import { DELETE } from '@/app/api/signups/route';
import { addPlayerSignupForDate, removePlayerSignupForDate } from '@/app/lib/signups-db';

const mockSql = jest.fn();
const mockCookies = {
  get: jest.fn(),
};
const mockSendTwilioMessage = jest.fn();

const createMockSql = () =>
  jest.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

    if (query.includes('select signup_open_day_of_week')) {
      return mockSql('settings', values);
    }
    if (query.includes('select * from weekly_signups where id =')) {
      return mockSql('lookup-by-id', values);
    }
    if (query.includes('select id, status from weekly_signups where player_id =')) {
      return mockSql('lookup-by-player-date', values);
    }
    if (query.includes('delete from weekly_signups where id =')) {
      return mockSql('delete-signup', values);
    }
    if (query.includes("status = 'waitlisted'") && query.includes('limit 1')) {
      return mockSql('waitlisted', values);
    }
    if (query.includes("update weekly_signups") && query.includes("set status = 'registered'")) {
      return mockSql('promote-waitlisted', values);
    }
    if (query.includes('select id, name, phone_number, sms_opt_in from players')) {
      return mockSql('promoted-player', values);
    }
    if (query.includes('select id from weekly_signups where player_id =')) {
      return mockSql('existing-signup', values);
    }
    if (query.includes("select count(*) as total from weekly_signups where date")) {
      return mockSql('signup-count', values);
    }
    if (query.includes('insert into weekly_signups')) {
      return mockSql('insert-signup', values);
    }
    if (query.includes('delete from weekly_unavailable')) {
      return mockSql('delete-unavailable', values);
    }

    return mockSql('unknown', values);
  });

jest.mock('@neondatabase/serverless', () => ({
  neon: jest.fn(() => createMockSql()),
}));

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => mockCookies),
}));

jest.mock('@/app/lib/twilio', () => ({
  sendTwilioMessage: (...args: unknown[]) => mockSendTwilioMessage(...args),
}));

process.env.DATABASE_URL = 'mock-database-url';

describe('Waitlist promotion SMS alerts & shared signup helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-01-11T18:30:00.000Z').getTime());
    mockCookies.get.mockReturnValue(undefined);
    mockSendTwilioMessage.mockResolvedValue(true);
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([
          {
            signup_open_day_of_week: 0,
            signup_open_time: '12:00',
            signup_close_day_of_week: 0,
            signup_close_time: '16:00',
            available_days: '["Monday","Tuesday","Thursday"]',
          },
        ]);
      }
      return Promise.resolve([]);
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('sends an SMS alert when a waitlisted opted-in player is promoted via web DELETE', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([
          {
            signup_open_day_of_week: 0,
            signup_open_time: '12:00',
            signup_close_day_of_week: 0,
            signup_close_time: '16:00',
            available_days: '["Monday","Tuesday","Thursday"]',
          },
        ]);
      }
      if (queryType === 'lookup-by-id') {
        return Promise.resolve([{ id: 5, player_id: 1, date: '2026-01-19', status: 'registered' }]);
      }
      if (queryType === 'waitlisted') {
        return Promise.resolve([{ id: 9, player_id: 42 }]);
      }
      if (queryType === 'promoted-player') {
        return Promise.resolve([
          { id: 42, name: 'Maya', phone_number: '+15551234567', sms_opt_in: true },
        ]);
      }
      return Promise.resolve([]);
    });

    const response = await DELETE({
      json: async () => ({ id: 5 }),
    } as Request);

    expect(response.status).toBe(200);
    expect(mockSql).toHaveBeenCalledWith('promote-waitlisted', [9]);
    expect(mockSendTwilioMessage).toHaveBeenCalledTimes(1);
    expect(mockSendTwilioMessage).toHaveBeenCalledWith(
      '+15551234567',
      expect.stringContaining('Maya')
    );
    expect(mockSendTwilioMessage.mock.calls[0][1]).toContain('REGISTERED');
    expect(mockSendTwilioMessage.mock.calls[0][1]).toContain('Mon, Jan 19');
    expect(mockSendTwilioMessage.mock.calls[0][1]).toContain('DROP Mon');
  });

  it('does not send an SMS alert if promoted player is not opted in', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([
          {
            signup_open_day_of_week: 0,
            signup_open_time: '12:00',
            signup_close_day_of_week: 0,
            signup_close_time: '16:00',
            available_days: '["Monday","Tuesday","Thursday"]',
          },
        ]);
      }
      if (queryType === 'lookup-by-id') {
        return Promise.resolve([{ id: 5, player_id: 1, date: '2026-01-19', status: 'registered' }]);
      }
      if (queryType === 'waitlisted') {
        return Promise.resolve([{ id: 9, player_id: 42 }]);
      }
      if (queryType === 'promoted-player') {
        return Promise.resolve([
          { id: 42, name: 'Maya', phone_number: '+15551234567', sms_opt_in: false },
        ]);
      }
      return Promise.resolve([]);
    });

    const response = await DELETE({
      json: async () => ({ id: 5 }),
    } as Request);

    expect(response.status).toBe(200);
    expect(mockSql).toHaveBeenCalledWith('promote-waitlisted', [9]);
    expect(mockSendTwilioMessage).not.toHaveBeenCalled();
  });

  it('keeps DELETE succeeding even if sending the promotion SMS throws', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockSendTwilioMessage.mockRejectedValueOnce(new Error('Twilio down'));

    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([
          {
            signup_open_day_of_week: 0,
            signup_open_time: '12:00',
            signup_close_day_of_week: 0,
            signup_close_time: '16:00',
            available_days: '["Monday","Tuesday","Thursday"]',
          },
        ]);
      }
      if (queryType === 'lookup-by-id') {
        return Promise.resolve([{ id: 5, player_id: 1, date: '2026-01-19', status: 'registered' }]);
      }
      if (queryType === 'waitlisted') {
        return Promise.resolve([{ id: 9, player_id: 42 }]);
      }
      if (queryType === 'promoted-player') {
        return Promise.resolve([
          { id: 42, name: 'Maya', phone_number: '+15551234567', sms_opt_in: true },
        ]);
      }
      return Promise.resolve([]);
    });

    const response = await DELETE({
      json: async () => ({ id: 5 }),
    } as Request);

    expect(response.status).toBe(200);
    warnSpy.mockRestore();
  });

  it('adds signups via addPlayerSignupForDate and clears weekly_unavailable', async () => {
    const sql = createMockSql();
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'lookup-by-player-date') return Promise.resolve([]);
      if (queryType === 'signup-count') return Promise.resolve([{ total: '6' }]);
      if (queryType === 'insert-signup') {
        return Promise.resolve([{ id: 77, player_id: 3, date: '2026-01-19', status: 'waitlisted' }]);
      }
      return Promise.resolve([]);
    });

    const added = await addPlayerSignupForDate(sql, 3, '2026-01-19', '2026-01-18');
    expect(added).toEqual({ id: 77, player_id: 3, date: '2026-01-19', status: 'waitlisted' });
    expect(mockSql).toHaveBeenCalledWith('delete-unavailable', [3, '2026-01-18']);
  });

  it('removes signups via removePlayerSignupForDate and notifies promoted player', async () => {
    const sql = createMockSql();
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'lookup-by-player-date') {
        return Promise.resolve([{ id: 77, status: 'registered' }]);
      }
      if (queryType === 'waitlisted') {
        return Promise.resolve([{ id: 88, player_id: 5 }]);
      }
      if (queryType === 'promoted-player') {
        return Promise.resolve([
          { id: 5, name: 'Sam', phone_number: '+15559990000', sms_opt_in: true },
        ]);
      }
      return Promise.resolve([]);
    });

    const removed = await removePlayerSignupForDate(sql, 3, '2026-01-19');
    expect(removed?.removed).toBe(true);
    expect(removed?.promoted?.playerId).toBe(5);
    expect(mockSendTwilioMessage).toHaveBeenCalledWith('+15559990000', expect.stringContaining('Sam'));
  });
});
