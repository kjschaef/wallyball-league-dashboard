import { DEFAULT_DAY_GAME_TIMES } from '@/app/lib/signups';

const mockSql = jest.fn();
const mockCookieStore = {
  get: jest.fn(),
};
let recordedQueries: Array<{ type: string; query: string; values: unknown[] }> = [];

const createMockSql = () =>
  Object.assign(
    jest.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

      if (query.includes('select * from site_settings limit 1')) {
        recordedQueries.push({ type: 'settings', query, values });
        return mockSql('settings');
      }

      if (query.includes('select id from site_settings limit 1')) {
        recordedQueries.push({ type: 'existing', query, values });
        return mockSql('existing');
      }

      if (query.includes('update site_settings')) {
        recordedQueries.push({ type: 'update', query, values });
        return mockSql('update');
      }

      if (query.includes('insert into site_settings')) {
        recordedQueries.push({ type: 'insert', query, values });
        return mockSql('insert');
      }

      recordedQueries.push({ type: 'unknown', query, values });
      return mockSql('unknown');
    }),
    {
      transaction: jest.fn(),
    }
  );

jest.mock('@neondatabase/serverless', () => ({
  neon: jest.fn(() => createMockSql()),
}));

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => mockCookieStore),
}));

import { GET, PUT } from '@/app/api/settings/route';

let consoleSpy: jest.SpyInstance;

describe('/api/settings', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    recordedQueries = [];
    // Suppress expected console.error logs to clean up test output
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    process.env.DATABASE_URL = 'mock-database-url';
    mockCookieStore.get.mockReturnValue(undefined);
    mockSql.mockImplementation(() => Promise.resolve([]));
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  afterAll(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it('returns stored settings when present', async () => {
    const storedDayGameTimes = {
      ...DEFAULT_DAY_GAME_TIMES,
      Tuesday: { startTime: '07:00', endTime: '08:30' },
      Thursday: { startTime: '18:00', endTime: '19:30' },
    };
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([{
          signup_open_day_of_week: 2,
          signup_open_time: '10:00:00',
          signup_close_day_of_week: 3,
          signup_close_time: '14:00:59',
          available_days: '["Tuesday","Thursday"]',
          day_game_times: JSON.stringify({
            Tuesday: { startTime: '07:00', endTime: '08:30' },
            Thursday: { startTime: '18:00', endTime: '19:30' },
          }),
        }]);
      }

      return Promise.resolve([]);
    });

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      signupOpenDayOfWeek: 2,
      signupOpenTime: '10:00',
      signupCloseDayOfWeek: 3,
      signupCloseTime: '14:00',
      availableDays: ['Tuesday', 'Thursday'],
      dayGameTimes: storedDayGameTimes,
      smsRemindersEnabled: false,
      smsRemindersDayOfWeek: 3,
      smsRemindersTime: '12:00',
    });
  });

  it('returns default settings when none are stored', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      signupOpenDayOfWeek: 0,
      signupOpenTime: '12:00',
      signupCloseDayOfWeek: 0,
      signupCloseTime: '16:00',
      availableDays: ['Monday', 'Tuesday', 'Thursday'],
      dayGameTimes: DEFAULT_DAY_GAME_TIMES,
      smsRemindersEnabled: false,
      smsRemindersDayOfWeek: 3,
      smsRemindersTime: '12:00',
    });
  });

  it('rejects unauthenticated updates', async () => {
    const response = await PUT({
      json: async () => ({ signupOpenDayOfWeek: 1 }),
    } as Request);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('updates an existing settings row for admins', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([{ id: 1 }]);
      }

      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        signupOpenDayOfWeek: 1,
        signupOpenTime: '09:00',
        signupCloseDayOfWeek: 2,
        signupCloseTime: '15:00',
        availableDays: ['Monday'],
        dayGameTimes: {
          Monday: { startTime: '07:00', endTime: '08:30' },
        },
        adminPassword: 'secret',
      }),
    } as Request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(mockSql).toHaveBeenCalledWith('update');
    const updateCall = recordedQueries.find((q) => q.type === 'update');
    expect(updateCall?.query).toContain('day_game_times');
    expect(JSON.parse(String(updateCall?.values[5]))).toEqual({
      ...DEFAULT_DAY_GAME_TIMES,
      Monday: { startTime: '07:00', endTime: '08:30' },
    });
  });

  it('inserts a settings row when one does not exist', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([]);
      }

      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        signupOpenDayOfWeek: 4,
        signupOpenTime: '11:00',
        availableDays: ['Thursday'],
        dayGameTimes: {
          Thursday: { startTime: '17:30', endTime: '19:00' },
        },
      }),
    } as Request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(mockSql).toHaveBeenCalledWith('insert');
    const insertCall = recordedQueries.find((q) => q.type === 'insert');
    expect(insertCall?.query).toContain('day_game_times');
    expect(JSON.parse(String(insertCall?.values[5]))).toEqual({
      ...DEFAULT_DAY_GAME_TIMES,
      Thursday: { startTime: '17:30', endTime: '19:00' },
    });
  });


  it('handles GET error when DATABASE_URL is missing', async () => {
    const orig = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const response = await GET();
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: 'Failed to fetch settings' });
    } finally {
      process.env.DATABASE_URL = orig;
    }
  });

  it('handles PUT error when DATABASE_URL is missing', async () => {
    const orig = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const response = await PUT({
        json: async () => ({}),
      } as Request);
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: 'Failed to update settings' });
    } finally {
      process.env.DATABASE_URL = orig;
    }
  });

  it('handles GET error gracefully', async () => {
    mockSql.mockImplementation(() => Promise.reject(new Error('Mock DB Error')));
    const response = await GET();
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Failed to fetch settings' });
  });

  it('handles PUT error gracefully', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation(() => Promise.reject(new Error('Mock DB Error')));
    const response = await PUT({
      json: async () => ({}),
    } as Request);
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Failed to update settings' });
  });

  it('uses default fallback values when db settings have null values for GET', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([{
          signup_open_day_of_week: null,
          signup_open_time: null,
          signup_close_day_of_week: null,
          signup_close_time: null,
          available_days: null,
        }]);
      }
      return Promise.resolve([]);
    });

    const response = await GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      signupOpenDayOfWeek: 0,
      signupOpenTime: '12:00',
      signupCloseDayOfWeek: 0,
      signupCloseTime: '16:00',
      availableDays: ['Monday', 'Tuesday', 'Thursday'],
      dayGameTimes: DEFAULT_DAY_GAME_TIMES,
      smsRemindersEnabled: false,
      smsRemindersDayOfWeek: 3,
      smsRemindersTime: '12:00',
    });
  });

  it('returns and persists SMS reminder configuration', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'settings') {
        return Promise.resolve([{
          signup_open_day_of_week: 0,
          signup_open_time: '12:00',
          signup_close_day_of_week: 0,
          signup_close_time: '16:00',
          available_days: '["Monday"]',
          sms_reminders_enabled: true,
          sms_reminders_day_of_week: 4,
          sms_reminders_time: '15:30:00',
        }]);
      }
      if (queryType === 'existing') {
        return Promise.resolve([{ id: 1 }]);
      }
      return Promise.resolve([]);
    });

    const getRes = await GET();
    expect(getRes.status).toBe(200);
    await expect(getRes.json()).resolves.toEqual(
      expect.objectContaining({
        smsRemindersEnabled: true,
        smsRemindersDayOfWeek: 4,
        smsRemindersTime: '15:30',
      })
    );

    const putRes = await PUT({
      json: async () => ({
        smsRemindersEnabled: true,
        smsRemindersDayOfWeek: 2,
        smsRemindersTime: '09:45',
      }),
    } as Request);

    expect(putRes.status).toBe(200);
    expect(mockSql).toHaveBeenCalledWith('update');
  });

  it('uses default fallback values when payload values are missing for PUT insert', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([]);
      }
      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        signupOpenTime: null,
        signupCloseTime: null,
        signupOpenDayOfWeek: null,
        signupCloseDayOfWeek: null,
        availableDays: null,
        adminPassword: null,
      }),
    } as Request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(mockSql).toHaveBeenCalledWith('insert');
  });

  it('uses default fallback values when payload values are missing for PUT update', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([{ id: 1 }]);
      }
      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        signupOpenTime: null,
        signupCloseTime: null,
        signupOpenDayOfWeek: null,
        signupCloseDayOfWeek: null,
        availableDays: null,
        adminPassword: null,
      }),
    } as Request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(mockSql).toHaveBeenCalledWith('update');
  });

  it('rejects non-object dayGameTimes with 400', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    const response = await PUT({
      json: async () => ({
        dayGameTimes: ['06:30'],
      }),
    } as Request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'Invalid dayGameTimes format' });
  });

  it('rejects invalid dayGameTimes range where endTime <= startTime with 400', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    const response = await PUT({
      json: async () => ({
        dayGameTimes: {
          Monday: { startTime: '08:00', endTime: '07:00' },
        },
      }),
    } as Request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'End time must be after start time for Monday' });
  });

  it('returns 503 when day_game_times column is missing and dayGameTimes is provided', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    let updateAttempts = 0;
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([{ id: 1 }]);
      }
      if (queryType === 'update') {
        updateAttempts += 1;
        return Promise.reject({ code: '42703', message: 'column "day_game_times" does not exist' });
      }
      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        dayGameTimes: {
          Monday: { startTime: '07:00', endTime: '08:30' },
        },
      }),
    } as Request);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: 'Day game times require the latest database migration to be applied',
    });
    expect(updateAttempts).toBe(1);
  });

  it('falls back to updating without day_game_times when column is missing and field is omitted', async () => {
    mockCookieStore.get.mockReturnValue({ value: 'true' });
    let updateAttempts = 0;
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'existing') {
        return Promise.resolve([{ id: 1 }]);
      }
      if (queryType === 'update') {
        updateAttempts += 1;
        if (updateAttempts === 1) {
          return Promise.reject({ code: '42703', message: 'column "day_game_times" does not exist' });
        }
        return Promise.resolve([]);
      }
      return Promise.resolve([]);
    });

    const response = await PUT({
      json: async () => ({
        signupOpenDayOfWeek: 1,
      }),
    } as Request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(updateAttempts).toBe(2);
    expect(recordedQueries.filter((q) => q.type === 'update')[1].query).not.toContain('day_game_times');
  });
});
