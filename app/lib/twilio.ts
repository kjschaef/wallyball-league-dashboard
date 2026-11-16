import crypto from 'crypto';

export type SmsCommand =
  | { kind: 'opt_out' }
  | { kind: 'opt_in' }
  | { kind: 'status' }
  | { kind: 'none' }
  | { kind: 'all' }
  | { kind: 'modify'; addIndices: number[]; dropIndices: number[] }
  | { kind: 'set'; selectedIndices: number[] };

const OPT_OUT_KEYWORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'END', 'QUIT']);
const OPT_IN_KEYWORDS = new Set(['START', 'UNSTOP']);
const STATUS_KEYWORDS = new Set(['STATUS', '?', 'SCHEDULE', 'INFO']);
const NONE_KEYWORDS = new Set(['NONE', 'OUT', 'NO', 'N', 'SKIP']);
const ALL_KEYWORDS = new Set(['ALL', 'YES', 'Y', 'BOTH']);
const ADD_VERBS = new Set(['ADD', 'IN']);
const DROP_VERBS = new Set(['DROP', 'OUT', 'CANCEL']);

const DAY_NAME_TO_WEEKDAY: Record<string, number> = {
  SUN: 0,
  SUNDAY: 0,
  MON: 1,
  MONDAY: 1,
  TUE: 2,
  TUES: 2,
  TUESDAY: 2,
  WED: 3,
  WEDS: 3,
  WEDNESDAY: 3,
  THU: 4,
  THUR: 4,
  THURS: 4,
  THURSDAY: 4,
  FRI: 5,
  FRIDAY: 5,
  SAT: 6,
  SATURDAY: 6,
};

/**
 * Escapes XML special characters for safe TwiML responses.
 */
export function escapeTwiml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Normalizes a phone number string to E.164 format (defaulting 10-digit US numbers to +1).
 * Returns null if the input is empty or does not contain 10-15 digits.
 */
export function normalizePhoneNumber(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+1${digits}`;
  }

  if (digits.length === 11 && digits.startsWith('1')) {
    return `+${digits}`;
  }

  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }

  return null;
}

/**
 * Validates a Twilio webhook request signature using HMAC-SHA1 and constant-time comparison.
 */
export function validateTwilioWebhookSignature(
  authToken: string,
  signature: string,
  url: string,
  params: Record<string, string>
): boolean {
  if (!authToken || !signature || !url) {
    return false;
  }

  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += `${key}${params[key]}`;
  }

  const expectedSignature = crypto
    .createHmac('sha1', authToken)
    .update(Buffer.from(data, 'utf-8'))
    .digest('base64');

  const expectedBuf = Buffer.from(expectedSignature, 'utf-8');
  const actualBuf = Buffer.from(signature, 'utf-8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Sends an outbound SMS via Twilio's REST API without external SDK dependencies.
 */
export async function sendTwilioMessage(to: string, body: string): Promise<boolean> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    console.warn('Twilio environment variables are not configured.');
    return false;
  }

  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const payload = new URLSearchParams({
      To: to,
      From: fromNumber,
      Body: body,
    }).toString();

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: payload,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error(`Failed to send Twilio SMS (${response.status}):`, errorText);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Failed to send Twilio SMS:', error);
    return false;
  }
}

function buildWeekdayMap(openDates: string[]): Map<number, number> {
  const weekdayMap = new Map<number, number>();
  openDates.forEach((dateStr, index) => {
    const weekday = new Date(`${dateStr}T12:00:00`).getDay();
    if (!Number.isNaN(weekday)) {
      weekdayMap.set(weekday, index);
    }
  });
  return weekdayMap;
}

function resolveDayToken(
  token: string,
  openDatesCount: number,
  weekdayMap: Map<number, number>
): number | null {
  if (/^\d+$/.test(token)) {
    const num = Number(token);
    return num >= 1 && num <= openDatesCount ? num - 1 : null;
  }

  const weekday = DAY_NAME_TO_WEEKDAY[token];
  if (weekday !== undefined && weekdayMap.has(weekday)) {
    return weekdayMap.get(weekday)!;
  }

  return null;
}

function parseModifyTokens(
  tokens: string[],
  openDatesCount: number,
  weekdayMap: Map<number, number>
): SmsCommand | null {
  let currentAction: 'add' | 'drop' | null = null;
  const adds = new Set<number>();
  const drops = new Set<number>();

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'AND') {
      if (i === 0 || i === tokens.length - 1 || !currentAction) {
        return null;
      }
      continue;
    }

    if (ADD_VERBS.has(tok)) {
      currentAction = 'add';
      continue;
    }

    if (DROP_VERBS.has(tok)) {
      currentAction = 'drop';
      continue;
    }

    if (tok.startsWith('+') || tok.startsWith('-')) {
      const action: 'add' | 'drop' = tok.startsWith('+') ? 'add' : 'drop';
      const idx = resolveDayToken(tok.slice(1), openDatesCount, weekdayMap);
      if (idx === null) {
        return null;
      }
      currentAction = action;
      if (action === 'add') {
        adds.add(idx);
        drops.delete(idx);
      } else {
        drops.add(idx);
        adds.delete(idx);
      }
      continue;
    }

    if (!currentAction) {
      return null;
    }

    const idx = resolveDayToken(tok, openDatesCount, weekdayMap);
    if (idx === null) {
      return null;
    }

    if (currentAction === 'add') {
      adds.add(idx);
      drops.delete(idx);
    } else {
      drops.add(idx);
      adds.delete(idx);
    }
  }

  if (adds.size === 0 && drops.size === 0) {
    return null;
  }

  return {
    kind: 'modify',
    addIndices: Array.from(adds).sort((a, b) => a - b),
    dropIndices: Array.from(drops).sort((a, b) => a - b),
  };
}

/**
 * Parses an inbound SMS reply into a structured RSVP or consent command.
 * Returns null if the message cannot be unambiguously understood.
 */
export function parseSmsCommand(body: string, openDates: string[]): SmsCommand | null {
  const trimmed = body.trim();
  if (!trimmed) {
    return null;
  }

  const rawUpper = trimmed.toUpperCase();
  if (STATUS_KEYWORDS.has(rawUpper)) {
    return { kind: 'status' };
  }

  const strippedCompact = rawUpper.replace(/[!.,]+$/g, '');
  if (OPT_OUT_KEYWORDS.has(strippedCompact)) {
    return { kind: 'opt_out' };
  }
  if (OPT_IN_KEYWORDS.has(strippedCompact)) {
    return { kind: 'opt_in' };
  }
  if (STATUS_KEYWORDS.has(strippedCompact)) {
    return { kind: 'status' };
  }

  if (openDates.length === 0) {
    return null;
  }

  // Only split unspaced multi-digit strings like "13" when the entire body is digits 1..N.
  if (/^[1-9]+$/.test(strippedCompact) && strippedCompact.length > 1) {
    const indices = new Set<number>();
    for (const ch of strippedCompact) {
      const val = Number(ch);
      if (val < 1 || val > openDates.length) {
        return null;
      }
      indices.add(val - 1);
    }
    return {
      kind: 'set',
      selectedIndices: Array.from(indices).sort((a, b) => a - b),
    };
  }

  const tokens = rawUpper
    .split(/[\s,&]+/)
    .map((t) => t.replace(/[!.,]+$/g, ''))
    .filter(Boolean);

  if (tokens.length === 0) {
    return null;
  }

  if (tokens.length === 1) {
    const single = tokens[0];
    if (NONE_KEYWORDS.has(single)) {
      return { kind: 'none' };
    }
    if (ALL_KEYWORDS.has(single)) {
      return { kind: 'all' };
    }
  }

  const weekdayMap = buildWeekdayMap(openDates);
  const isModify = tokens.some(
    (t) => t.startsWith('+') || t.startsWith('-') || ADD_VERBS.has(t) || DROP_VERBS.has(t)
  );

  if (isModify) {
    return parseModifyTokens(tokens, openDates.length, weekdayMap);
  }

  const selected = new Set<number>();
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'AND') {
      if (i === 0 || i === tokens.length - 1) {
        return null;
      }
      continue;
    }

    const idx = resolveDayToken(tok, openDates.length, weekdayMap);
    if (idx === null) {
      return null;
    }
    selected.add(idx);
  }

  if (selected.size === 0) {
    return null;
  }

  return {
    kind: 'set',
    selectedIndices: Array.from(selected).sort((a, b) => a - b),
  };
}

/**
 * Compatibility helper mapping full-week RSVP commands into rsvpIn and rsvpOut index arrays.
 */
export function parseSmsResponse(
  body: string,
  openDatesOrCount: string[] | number
): { rsvpIn: number[]; rsvpOut: number[] } | null {
  const openDates =
    typeof openDatesOrCount === 'number'
      ? Array.from({ length: openDatesOrCount }, (_, i) => {
          const day = String(5 + i).padStart(2, '0');
          return `2026-01-${day}`;
        })
      : openDatesOrCount;

  const cmd = parseSmsCommand(body, openDates);
  if (!cmd) {
    return null;
  }

  const allIndices = Array.from({ length: openDates.length }, (_, i) => i);
  if (cmd.kind === 'all') {
    return { rsvpIn: allIndices, rsvpOut: [] };
  }
  if (cmd.kind === 'none') {
    return { rsvpIn: [], rsvpOut: allIndices };
  }
  if (cmd.kind === 'set') {
    const inSet = new Set(cmd.selectedIndices);
    return {
      rsvpIn: cmd.selectedIndices,
      rsvpOut: allIndices.filter((i) => !inSet.has(i)),
    };
  }

  return null;
}
