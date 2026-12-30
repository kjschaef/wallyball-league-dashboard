import crypto from 'crypto';
import {
  normalizePhoneNumber,
  parseOptionalPhoneInput,
  validateTwilioWebhookSignature,
  sendTwilioMessage,
  parseSmsCommand,
} from '../twilio';

describe('twilio utilities', () => {
  const openDates = ['2026-11-16', '2026-11-17', '2026-11-19']; // Mon, Tue, Thu

  describe('normalizePhoneNumber', () => {
    it('returns null for empty or invalid inputs', () => {
      expect(normalizePhoneNumber(null)).toBeNull();
      expect(normalizePhoneNumber(undefined)).toBeNull();
      expect(normalizePhoneNumber('')).toBeNull();
      expect(normalizePhoneNumber('   ')).toBeNull();
      expect(normalizePhoneNumber('12345')).toBeNull();
      expect(normalizePhoneNumber('1234567890123456')).toBeNull();
    });

    it('normalizes 10-digit US numbers to E.164', () => {
      expect(normalizePhoneNumber('5551234567')).toBe('+15551234567');
      expect(normalizePhoneNumber('(555) 123-4567')).toBe('+15551234567');
      expect(normalizePhoneNumber('555.123.4567')).toBe('+15551234567');
    });

    it('normalizes 11-digit US numbers starting with 1', () => {
      expect(normalizePhoneNumber('15551234567')).toBe('+15551234567');
      expect(normalizePhoneNumber('+1 555-123-4567')).toBe('+15551234567');
    });

    it('preserves international 10-15 digit numbers with leading plus', () => {
      expect(normalizePhoneNumber('+44 20 7946 0958')).toBe('+442079460958');
    });
  });

  describe('parseOptionalPhoneInput', () => {
    it('preserves undefined and maps empty or null to null', () => {
      expect(parseOptionalPhoneInput(undefined)).toEqual({ ok: true, value: undefined });
      expect(parseOptionalPhoneInput(null)).toEqual({ ok: true, value: null });
      expect(parseOptionalPhoneInput('')).toEqual({ ok: true, value: null });
      expect(parseOptionalPhoneInput('   ')).toEqual({ ok: true, value: null });
    });

    it('normalizes valid phone numbers and rejects malformed non-empty strings', () => {
      expect(parseOptionalPhoneInput('(555) 123-4567')).toEqual({ ok: true, value: '+15551234567' });
      expect(parseOptionalPhoneInput('12345')).toEqual({
        ok: false,
        error: 'Invalid phone number format',
      });
      expect(parseOptionalPhoneInput(12345)).toEqual({
        ok: false,
        error: 'Invalid phone number format',
      });
    });
  });

  describe('validateTwilioWebhookSignature', () => {
    it('validates a genuine Twilio HMAC-SHA1 signature', () => {
      const authToken = 'test-auth-token';
      const url = 'https://example.com/api/notifications/incoming-sms';
      const params = {
        Body: '1 3',
        From: '+15551234567',
      };

      const data = url + 'Body1 3' + 'From+15551234567';
      const validSignature = crypto
        .createHmac('sha1', authToken)
        .update(Buffer.from(data, 'utf-8'))
        .digest('base64');

      expect(validateTwilioWebhookSignature(authToken, validSignature, url, params)).toBe(true);
      expect(validateTwilioWebhookSignature(authToken, 'invalid-sig', url, params)).toBe(false);
      expect(validateTwilioWebhookSignature('', validSignature, url, params)).toBe(false);
      expect(validateTwilioWebhookSignature(authToken, '', url, params)).toBe(false);
    });
  });

  describe('sendTwilioMessage', () => {
    const originalEnv = process.env;
    const originalFetch = global.fetch;

    beforeEach(() => {
      process.env = { ...originalEnv };
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      process.env = originalEnv;
      global.fetch = originalFetch;
      jest.restoreAllMocks();
    });

    it('returns false when Twilio env vars are missing', async () => {
      delete process.env.TWILIO_ACCOUNT_SID;
      delete process.env.TWILIO_AUTH_TOKEN;
      delete process.env.TWILIO_PHONE_NUMBER;

      await expect(sendTwilioMessage('+15551234567', 'Hello')).resolves.toBe(false);
    });

    it('posts form-encoded message to Twilio REST API with Basic auth', async () => {
      process.env.TWILIO_ACCOUNT_SID = 'AC123';
      process.env.TWILIO_AUTH_TOKEN = 'secret-token';
      process.env.TWILIO_PHONE_NUMBER = '+15550009999';

      const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201 });
      global.fetch = fetchMock as unknown as typeof fetch;

      const sent = await sendTwilioMessage('+15551234567', 'Hi player');
      expect(sent).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: `Basic ${Buffer.from('AC123:secret-token').toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
        })
      );
      const bodyStr = (fetchMock.mock.calls[0][1] as RequestInit).body as string;
      expect(bodyStr).toContain('To=%2B15551234567');
      expect(bodyStr).toContain('From=%2B15550009999');
      expect(bodyStr).toContain('Body=Hi+player');
    });

    it('returns false when Twilio API responds with an error', async () => {
      process.env.TWILIO_ACCOUNT_SID = 'AC123';
      process.env.TWILIO_AUTH_TOKEN = 'secret-token';
      process.env.TWILIO_PHONE_NUMBER = '+15550009999';

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'Bad Request',
      }) as unknown as typeof fetch;

      await expect(sendTwilioMessage('+15551234567', 'Hi')).resolves.toBe(false);
    });
  });

  describe('parseSmsCommand', () => {
    it('parses consent opt-out and opt-in keywords', () => {
      expect(parseSmsCommand('STOP', openDates)).toEqual({ kind: 'opt_out' });
      expect(parseSmsCommand('unsubscribe', openDates)).toEqual({ kind: 'opt_out' });
      expect(parseSmsCommand('start', openDates)).toEqual({ kind: 'opt_in' });
      expect(parseSmsCommand('UNSTOP', openDates)).toEqual({ kind: 'opt_in' });
    });

    it('parses status keywords', () => {
      expect(parseSmsCommand('status', openDates)).toEqual({ kind: 'status' });
      expect(parseSmsCommand('?', openDates)).toEqual({ kind: 'status' });
      expect(parseSmsCommand('schedule', openDates)).toEqual({ kind: 'status' });
    });

    it('parses all and none keywords', () => {
      expect(parseSmsCommand('all', openDates)).toEqual({ kind: 'all' });
      expect(parseSmsCommand('YES!', openDates)).toEqual({ kind: 'all' });
      expect(parseSmsCommand('none', openDates)).toEqual({ kind: 'none' });
      expect(parseSmsCommand('out', openDates)).toEqual({ kind: 'none' });
      expect(parseSmsCommand('N', openDates)).toEqual({ kind: 'none' });
    });

    it('parses full-week set commands using numbers and day names', () => {
      expect(parseSmsCommand('1', openDates)).toEqual({ kind: 'set', selectedIndices: [0] });
      expect(parseSmsCommand('1 3', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 2] });
      expect(parseSmsCommand('1, 2', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 1] });
      expect(parseSmsCommand('1 & 3', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 2] });
      expect(parseSmsCommand('1 and 3', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 2] });
      expect(parseSmsCommand('13', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 2] });
      expect(parseSmsCommand('MON THU', openDates)).toEqual({ kind: 'set', selectedIndices: [0, 2] });
      expect(parseSmsCommand('Tue, Thursday', openDates)).toEqual({ kind: 'set', selectedIndices: [1, 2] });
    });

    it('parses incremental add/drop commands with +/- prefixes', () => {
      expect(parseSmsCommand('+2', openDates)).toEqual({
        kind: 'modify',
        addIndices: [1],
        dropIndices: [],
      });
      expect(parseSmsCommand('-1', openDates)).toEqual({
        kind: 'modify',
        addIndices: [],
        dropIndices: [0],
      });
      expect(parseSmsCommand('+3 -1', openDates)).toEqual({
        kind: 'modify',
        addIndices: [2],
        dropIndices: [0],
      });
      expect(parseSmsCommand('+tue -mon', openDates)).toEqual({
        kind: 'modify',
        addIndices: [1],
        dropIndices: [0],
      });
    });

    it('parses incremental add/drop commands with verbs', () => {
      expect(parseSmsCommand('ADD 2', openDates)).toEqual({
        kind: 'modify',
        addIndices: [1],
        dropIndices: [],
      });
      expect(parseSmsCommand('add tue thu', openDates)).toEqual({
        kind: 'modify',
        addIndices: [1, 2],
        dropIndices: [],
      });
      expect(parseSmsCommand('IN 2', openDates)).toEqual({
        kind: 'modify',
        addIndices: [1],
        dropIndices: [],
      });
      expect(parseSmsCommand('DROP 1', openDates)).toEqual({
        kind: 'modify',
        addIndices: [],
        dropIndices: [0],
      });
      expect(parseSmsCommand('OUT MON', openDates)).toEqual({
        kind: 'modify',
        addIndices: [],
        dropIndices: [0],
      });
      expect(parseSmsCommand('CANCEL 3', openDates)).toEqual({
        kind: 'modify',
        addIndices: [],
        dropIndices: [2],
      });
      expect(parseSmsCommand('ADD THU DROP MON', openDates)).toEqual({
        kind: 'modify',
        addIndices: [2],
        dropIndices: [0],
      });
      expect(parseSmsCommand('IN 3 OUT 1', openDates)).toEqual({
        kind: 'modify',
        addIndices: [2],
        dropIndices: [0],
      });
    });

    it('rejects ambiguous, out-of-range, or unrecognized messages', () => {
      expect(parseSmsCommand('', openDates)).toBeNull();
      expect(parseSmsCommand('4', openDates)).toBeNull();
      expect(parseSmsCommand('1 4', openDates)).toBeNull();
      expect(parseSmsCommand('14', openDates)).toBeNull();
      expect(parseSmsCommand('hello 1', openDates)).toBeNull();
      expect(parseSmsCommand("I can't make the 12th", openDates)).toBeNull();
      expect(parseSmsCommand('100% out', openDates)).toBeNull();
      expect(parseSmsCommand('DROP FRI', openDates)).toBeNull();
      expect(parseSmsCommand('ADD', openDates)).toBeNull();
      expect(parseSmsCommand('2 -1', openDates)).toBeNull();
    });
  });
});
