import { GET, POST } from '@/app/api/notifications/reminders/route';

const mockSql = jest.fn();
const mockCookies = {
  get: jest.fn(),
};
const mockSendTwilioMessage = jest.fn();

const createMockSql = () =>
  jest.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

    if (query.includes('from site_settings')) {
      return mockSql('settings', values);
    }
    if (query.includes('from weekly_signups')) {
      return mockSql('week-signups', values);
    }
    if (query.includes('from weekly_unavailable')) {
      return mockSql('week-unavailable', values);
    }
    if (query.includes('from players')) {
      return mockSql('players', values);
    }
    if (query.includes('from matches')) {
      return mockSql('matches', values);
    }
    if (query.includes('update site_settings') && query.includes('sms_last_reminder_week')) {
      return mockSql('update-last-reminder-week', values);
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

describe('POST /api/notifications/reminders', () => {
  const originalEnv = process.env;

  const baseSettings = {
    signup_open_day_of_week: 0,
    signup_open_time: '12:00',
    signup_close_day_of_week: 5,
    signup_close_time: '18:00',
    available_days: '["Monday","Tuesday","Thursday"]',
    sms_reminders_enabled: true,
    sms_reminders_day_of_week: 3, // Wednesday
    sms_reminders_time: '12:00',
    sms_last_reminder_week: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, DATABASE_URL: 'mock-db-url', CRON_SECRET: 'cron-secret-123' };
    // Wednesday Jan 14, 2026 at 12:30 PM EST (17:30 UTC)
    jest.useFakeTimers().setSystemTime(new Date('2026-01-14T17:30:00.000Z').getTime());
    mockCookies.get.mockReturnValue(undefined);
    mockSendTwilioMessage.mockResolvedValue(true);
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') return Promise.resolve([baseSettings]);
      return Promise.resolve([]);
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.useRealTimers();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await POST({
      url: 'http://localhost/api/notifications/reminders',
      headers: new Headers(),
    } as Request);

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: 'Unauthorized' });
    expect(mockSendTwilioMessage).not.toHaveBeenCalled();
  });

  it('allows admin manual trigger even when scheduled reminders are disabled', async () => {
    mockCookies.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([{ ...baseSettings, sms_reminders_enabled: false }]);
      }
      if (queryType === 'players') {
        return Promise.resolve([
          { id: 1, name: 'Alice', phone_number: '+15551112222', sms_opt_in: true, is_active: true, deleted_at: null },
        ]);
      }
      return Promise.resolve([]);
    });

    const res = await POST({
      url: 'http://localhost/api/notifications/reminders?manual=true',
      headers: new Headers(),
    } as Request);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(
      expect.objectContaining({ status: 'success', sentCount: 1 })
    );
    expect(mockSendTwilioMessage).toHaveBeenCalledTimes(1);
    expect(mockSendTwilioMessage).toHaveBeenCalledWith(
      '+15551112222',
      expect.stringContaining('Hey Alice!')
    );
    expect(mockSql).not.toHaveBeenCalledWith('update-last-reminder-week', expect.anything());
  });

  it('allows cron bearer trigger and filters out inactive, opted-out, and responded players', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') return Promise.resolve([baseSettings]);
      if (queryType === 'week-signups') {
        return Promise.resolve([{ player_id: 2, date: '2026-01-19' }]);
      }
      if (queryType === 'week-unavailable') {
        return Promise.resolve([{ player_id: 3, week_start: '2026-01-18' }]);
      }
      if (queryType === 'players') {
        return Promise.resolve([
          { id: 1, name: 'Target Active', phone_number: '+15551111111', sms_opt_in: true, is_active: true, deleted_at: null },
          { id: 2, name: 'Signed Up Bob', phone_number: '+15552222222', sms_opt_in: true, is_active: true, deleted_at: null },
          { id: 3, name: 'Out Carol', phone_number: '+15553333333', sms_opt_in: true, is_active: true, deleted_at: null },
          { id: 4, name: 'No OptIn Dan', phone_number: '+15554444444', sms_opt_in: false, is_active: true, deleted_at: null },
          { id: 5, name: 'Manual Inactive Eve', phone_number: '+15555555555', sms_opt_in: true, is_active: false, deleted_at: null },
          { id: 6, name: 'Old Auto Inactive Frank', phone_number: '+15556666666', sms_opt_in: true, is_active: null, deleted_at: null },
        ]);
      }
      if (queryType === 'matches') {
        return Promise.resolve([
          {
            date: '2024-01-01T00:00:00.000Z',
            team_one_player_one_id: 6,
          },
        ]);
      }
      return Promise.resolve([]);
    });

    const res = await POST({
      url: 'http://localhost/api/notifications/reminders',
      headers: new Headers({ authorization: 'Bearer cron-secret-123' }),
    } as Request);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(
      expect.objectContaining({ status: 'success', sentCount: 1 })
    );
    expect(mockSendTwilioMessage).toHaveBeenCalledTimes(1);
    expect(mockSendTwilioMessage).toHaveBeenCalledWith(
      '+15551111111',
      expect.stringContaining("'+2'/'-1'")
    );
    expect(mockSql).toHaveBeenCalledWith('update-last-reminder-week', ['2026-01-18']);
  });

  it('skips scheduled cron trigger before scheduled time or if already sent this week', async () => {
    // Before Wednesday 12:00 PM EST -> Tuesday Jan 13 at 12:00 PM EST (17:00 UTC)
    jest.useFakeTimers().setSystemTime(new Date('2026-01-13T17:00:00.000Z').getTime());

    const earlyRes = await POST({
      url: 'http://localhost/api/notifications/reminders',
      headers: new Headers({ authorization: 'Bearer cron-secret-123' }),
    } as Request);
    expect(earlyRes.status).toBe(200);
    await expect(earlyRes.json()).resolves.toEqual(
      expect.objectContaining({ status: 'skipped' })
    );
    expect(mockSendTwilioMessage).not.toHaveBeenCalled();

    // At scheduled time, but sms_last_reminder_week already matches '2026-01-18'
    jest.useFakeTimers().setSystemTime(new Date('2026-01-14T17:30:00.000Z').getTime());
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([{ ...baseSettings, sms_last_reminder_week: '2026-01-18' }]);
      }
      return Promise.resolve([]);
    });

    const dupRes = await POST({
      url: 'http://localhost/api/notifications/reminders',
      headers: new Headers({ authorization: 'Bearer cron-secret-123' }),
    } as Request);
    expect(dupRes.status).toBe(200);
    await expect(dupRes.json()).resolves.toEqual({
      status: 'skipped',
      reason: 'Reminders already sent for this signup week',
    });
    expect(mockSendTwilioMessage).not.toHaveBeenCalled();
  });

  it('supports GET handler for Vercel Cron with Bearer CRON_SECRET', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') return Promise.resolve([baseSettings]);
      if (queryType === 'players') {
        return Promise.resolve([
          { id: 1, name: 'Alice', phone_number: '+15551112222', sms_opt_in: true, is_active: true, deleted_at: null },
        ]);
      }
      return Promise.resolve([]);
    });

    const res = await GET({
      url: 'http://localhost/api/notifications/reminders',
      headers: new Headers({ authorization: 'Bearer cron-secret-123' }),
    } as Request);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(
      expect.objectContaining({ status: 'success', sentCount: 1 })
    );
    expect(mockSendTwilioMessage).toHaveBeenCalledTimes(1);
  });
});
