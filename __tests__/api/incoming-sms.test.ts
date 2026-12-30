import crypto from 'crypto';
import { POST } from '@/app/api/notifications/incoming-sms/route';

const mockSql = jest.fn();
const mockSendTwilioMessage = jest.fn();

const createMockSql = () =>
  jest.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

    if (query.includes('from players') && query.includes('right(regexp_replace')) {
      return mockSql('lookup-player', values);
    }
    if (query.includes('update players') && query.includes('set sms_opt_in =')) {
      return mockSql('update-opt-in', values);
    }
    if (query.includes('from site_settings')) {
      return mockSql('settings', values);
    }
    if (query.includes('select date from weekly_signups')) {
      return mockSql('week-dates-signups', values);
    }
    if (query.includes('select id, status from weekly_signups')) {
      return mockSql('player-signup-for-date', values);
    }
    if (query.includes('select id from weekly_signups') && query.includes('any(')) {
      return mockSql('remaining-signups', values);
    }
    if (query.includes("select count(*) as total from weekly_signups where date")) {
      return mockSql('signup-count', values);
    }
    if (query.includes('insert into weekly_signups')) {
      return mockSql('insert-signup', values);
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
    if (query.includes('select id from weekly_unavailable')) {
      return mockSql('existing-unavailable', values);
    }
    if (query.includes('insert into weekly_unavailable')) {
      return mockSql('insert-unavailable', values);
    }
    if (query.includes('delete from weekly_unavailable')) {
      return mockSql('delete-unavailable', values);
    }
    if (query.includes('select status, created_at from weekly_signups')) {
      return mockSql('confirm-signup', values);
    }
    if (query.includes('select count(*) as position from weekly_signups')) {
      return mockSql('waitlist-position', values);
    }

    return mockSql('unknown', values);
  });

jest.mock('@neondatabase/serverless', () => ({
  neon: jest.fn(() => createMockSql()),
}));

jest.mock('@/app/lib/twilio', () => {
  const actual = jest.requireActual('@/app/lib/twilio');
  return {
    ...actual,
    sendTwilioMessage: (...args: unknown[]) => mockSendTwilioMessage(...args),
  };
});

function createFormRequest(
  params: Record<string, string>,
  headers: Record<string, string> = {}
): Request {
  const formData = new FormData();
  Object.entries(params).forEach(([k, v]) => formData.append(k, v));
  return {
    url: 'https://example.com/api/notifications/incoming-sms',
    headers: new Headers(headers),
    formData: async () => formData,
  } as unknown as Request;
}

describe('POST /api/notifications/incoming-sms', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, DATABASE_URL: 'mock-db-url' };
    jest.useFakeTimers().setSystemTime(new Date('2026-01-11T18:30:00.000Z').getTime());
    mockSendTwilioMessage.mockResolvedValue(true);

    mockSql.mockImplementation((queryType) => {
      if (queryType === 'lookup-player') {
        return Promise.resolve([{ id: 10, name: 'Alex' }]);
      }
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
    process.env = originalEnv;
    jest.useRealTimers();
  });

  it('enforces Twilio webhook signature in production', async () => {
    (process.env as Record<string, string>).NODE_ENV = 'production';
    process.env.TWILIO_AUTH_TOKEN = 'secret-auth-token';

    const missingSigRes = await POST(
      createFormRequest({ From: '+15551234567', Body: '1 2' }, { host: 'example.com' })
    );
    expect(missingSigRes.status).toBe(401);

    const invalidSigRes = await POST(
      createFormRequest(
        { From: '+15551234567', Body: '1 2' },
        { host: 'example.com', 'x-twilio-signature': 'wrong-sig' }
      )
    );
    expect(invalidSigRes.status).toBe(403);

    const url = 'https://example.com/api/notifications/incoming-sms';
    const data = url + 'Body1 2' + 'From+15551234567';
    const validSig = crypto
      .createHmac('sha1', 'secret-auth-token')
      .update(Buffer.from(data, 'utf-8'))
      .digest('base64');

    const validRes = await POST(
      createFormRequest(
        { From: '+15551234567', Body: '1 2' },
        { host: 'example.com', 'x-twilio-signature': validSig }
      )
    );
    expect(validRes.status).toBe(200);
  });

  it('handles STOP and START consent updates even when signups are closed', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-12T18:30:00.000Z').getTime());

    const stopRes = await POST(createFormRequest({ From: '+15551234567', Body: 'STOP' }));
    expect(stopRes.status).toBe(200);
    expect(await stopRes.text()).toContain('opted out');
    expect(mockSql).toHaveBeenCalledWith('update-opt-in', [false, 10]);

    const startRes = await POST(createFormRequest({ From: '+15551234567', Body: 'START' }));
    expect(startRes.status).toBe(200);
    expect(await startRes.text()).toContain('opted in');
    expect(mockSql).toHaveBeenCalledWith('update-opt-in', [true, 10]);
  });

  it('supports full-week set commands like "1 3"', async () => {
    const confirmStatuses = new Map<string, string>([
      ['2026-01-19', 'registered'],
      ['2026-01-22', 'registered'],
    ]);

    mockSql.mockImplementation((queryType, values) => {
      if (queryType === 'lookup-player') return Promise.resolve([{ id: 10, name: 'Alex' }]);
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
      if (queryType === 'signup-count') return Promise.resolve([{ total: '2' }]);
      if (queryType === 'confirm-signup') {
        const date = values[1] as string;
        const st = confirmStatuses.get(date);
        return Promise.resolve(st ? [{ status: st, created_at: new Date() }] : []);
      }
      return Promise.resolve([]);
    });

    const res = await POST(createFormRequest({ From: '+15551234567', Body: '1 3' }));
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('Mon, Jan 19 (Registered)');
    expect(xml).toContain('Tue, Jan 20 (Out)');
    expect(xml).toContain('Thu, Jan 22 (Registered)');
    expect(mockSql).toHaveBeenCalledWith('insert-signup', [10, '2026-01-19', 'registered']);
    expect(mockSql).toHaveBeenCalledWith('insert-signup', [10, '2026-01-22', 'registered']);
  });

  it('supports incremental add/drop (+2 / DROP MON) without clearing untouched days and promotes waitlist', async () => {
    mockSql.mockImplementation((queryType, values) => {
      if (queryType === 'lookup-player') return Promise.resolve([{ id: 10, name: 'Alex' }]);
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
      if (queryType === 'player-signup-for-date') {
        const date = values[1] as string;
        if (date === '2026-01-19') {
          return Promise.resolve([{ id: 50, status: 'registered' }]);
        }
        return Promise.resolve([]);
      }
      if (queryType === 'waitlisted') {
        return Promise.resolve([{ id: 60, player_id: 22 }]);
      }
      if (queryType === 'promoted-player') {
        return Promise.resolve([
          { id: 22, name: 'Jamie', phone_number: '+15558887777', sms_opt_in: true },
        ]);
      }
      if (queryType === 'signup-count') return Promise.resolve([{ total: '1' }]);
      if (queryType === 'remaining-signups') return Promise.resolve([{ id: 51 }]);
      if (queryType === 'confirm-signup') {
        const date = values[1] as string;
        if (date === '2026-01-20') {
          return Promise.resolve([{ status: 'registered', created_at: new Date() }]);
        }
        return Promise.resolve([]);
      }
      return Promise.resolve([]);
    });

    const res = await POST(createFormRequest({ From: '+15551234567', Body: 'ADD TUE DROP MON' }));
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('Mon, Jan 19 (Out)');
    expect(xml).toContain('Tue, Jan 20 (Registered)');
    expect(mockSql).toHaveBeenCalledWith('delete-signup', [50]);
    expect(mockSql).toHaveBeenCalledWith('promote-waitlisted', [60]);
    expect(mockSendTwilioMessage).toHaveBeenCalledWith('+15558887777', expect.stringContaining('Jamie'));
    expect(mockSql).toHaveBeenCalledWith('insert-signup', [10, '2026-01-20', 'registered']);
    expect(mockSql).not.toHaveBeenCalledWith('insert-unavailable', expect.anything());
  });

  it('marks player unavailable when dropping their last remaining day', async () => {
    mockSql.mockImplementation((queryType, _values) => {
      if (queryType === 'lookup-player') return Promise.resolve([{ id: 10, name: 'Alex' }]);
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
      if (queryType === 'player-signup-for-date') {
        return Promise.resolve([{ id: 50, status: 'registered' }]);
      }
      if (queryType === 'remaining-signups') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    const res = await POST(createFormRequest({ From: '+15551234567', Body: '-1' }));
    expect(res.status).toBe(200);
    expect(mockSql).toHaveBeenCalledWith('insert-unavailable', [10, '2026-01-18']);
  });

  it('returns schedule without mutating DB on STATUS', async () => {
    mockSql.mockImplementation((queryType, values) => {
      if (queryType === 'lookup-player') return Promise.resolve([{ id: 10, name: 'Alex' }]);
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
      if (queryType === 'confirm-signup' && values[1] === '2026-01-19') {
        return Promise.resolve([{ status: 'waitlisted', created_at: new Date() }]);
      }
      if (queryType === 'waitlist-position') {
        return Promise.resolve([{ position: '2' }]);
      }
      return Promise.resolve([]);
    });

    const res = await POST(createFormRequest({ From: '+15551234567', Body: 'STATUS' }));
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('Waitlisted - #2');
    expect(mockSql).not.toHaveBeenCalledWith('insert-signup', expect.anything());
    expect(mockSql).not.toHaveBeenCalledWith('delete-signup', expect.anything());
  });

  it('escapes XML characters and asks for clarification on unrecognized input', async () => {
    mockSql.mockImplementation((queryType) => {
      if (queryType === 'lookup-player') return Promise.resolve([{ id: 10, name: 'Alex & Co' }]);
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

    const badRes = await POST(createFormRequest({ From: '+15551234567', Body: 'maybe next week' }));
    expect(badRes.status).toBe(200);
    expect(await badRes.text()).toContain("couldn&apos;t understand");
  });
});
