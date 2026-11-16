import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { neon } from '@neondatabase/serverless';
import { addDays, format } from 'date-fns';
import {
  DEFAULT_SIGNUP_SETTINGS,
  DEFAULT_SMS_SETTINGS,
  getCurrentWeekDates,
  getEasternWallTimeNow,
  getNoResponsePlayers,
  getSignupCycleState,
  getSunday,
  normalizeTimeInputValue,
  parseAvailableDays,
  parseTime,
  type PlayerLike,
  type SignupSettings,
  type UnavailableLike,
} from '../../../lib/signups';
import { sendTwilioMessage } from '../../../lib/twilio';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type SettingsRow = {
  signup_open_day_of_week: number | null;
  signup_open_time: string | null;
  signup_close_day_of_week: number | null;
  signup_close_time: string | null;
  available_days: string | null;
  sms_reminders_enabled: boolean | null;
  sms_reminders_day_of_week: number | null;
  sms_reminders_time: string | null;
  sms_last_reminder_week: string | null;
};

interface FullReminderSettings extends SignupSettings {
  smsRemindersEnabled: boolean;
  smsRemindersDayOfWeek: number;
  smsRemindersTime: string;
  smsLastReminderWeek: string | null;
}

function buildFullSettings(rows: SettingsRow[]): FullReminderSettings {
  if (rows.length === 0) {
    return {
      ...DEFAULT_SIGNUP_SETTINGS,
      ...DEFAULT_SMS_SETTINGS,
    };
  }

  const row = rows[0];
  return {
    signupOpenDayOfWeek: row.signup_open_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupOpenDayOfWeek,
    signupOpenTime: normalizeTimeInputValue(
      row.signup_open_time,
      DEFAULT_SIGNUP_SETTINGS.signupOpenTime
    ),
    signupCloseDayOfWeek: row.signup_close_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupCloseDayOfWeek,
    signupCloseTime: normalizeTimeInputValue(
      row.signup_close_time,
      DEFAULT_SIGNUP_SETTINGS.signupCloseTime
    ),
    availableDays: parseAvailableDays(row.available_days),
    smsRemindersEnabled: row.sms_reminders_enabled ?? DEFAULT_SMS_SETTINGS.smsRemindersEnabled,
    smsRemindersDayOfWeek: row.sms_reminders_day_of_week ?? DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek,
    smsRemindersTime: normalizeTimeInputValue(
      row.sms_reminders_time,
      DEFAULT_SMS_SETTINGS.smsRemindersTime
    ),
    smsLastReminderWeek: row.sms_last_reminder_week ?? null,
  };
}

function verifyBearerCronSecret(authHeader: string | null, secret: string | undefined): boolean {
  if (!authHeader || !secret) {
    return false;
  }
  const expected = `Bearer ${secret}`;
  const actualBuf = Buffer.from(authHeader, 'utf-8');
  const expectedBuf = Buffer.from(expected, 'utf-8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

async function isAuthorizedRequest(request: Request): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    if (cookieStore.get('admin_token')?.value === 'true') {
      return true;
    }
  } catch {
    // Ignore cookie access errors and fall back to bearer check.
  }

  return verifyBearerCronSecret(request.headers.get('authorization'), process.env.CRON_SECRET);
}

function getScheduledReminderDateTime(
  openDateTime: Date,
  dayOfWeek: number,
  timeStr: string
): Date {
  const windowSunday = getSunday(openDateTime);
  const { hours, minutes } = parseTime(timeStr);
  const scheduled = addDays(windowSunday, dayOfWeek);
  scheduled.setHours(hours, minutes, 0, 0);
  if (scheduled < openDateTime) {
    scheduled.setDate(scheduled.getDate() + 7);
  }
  return scheduled;
}

function buildLastGameDateMap(matches: Array<Record<string, unknown>>): Map<number, string> {
  const map = new Map<number, { iso: string; ms: number }>();
  const playerFields = [
    'team_one_player_one_id',
    'team_one_player_two_id',
    'team_one_player_three_id',
    'team_two_player_one_id',
    'team_two_player_two_id',
    'team_two_player_three_id',
  ];

  for (const match of matches) {
    if (!match.date) continue;
    const dateObj = new Date(String(match.date));
    const ms = dateObj.getTime();
    if (Number.isNaN(ms)) continue;
    const iso = dateObj.toISOString();

    for (const field of playerFields) {
      const rawId = match[field];
      if (rawId === null || rawId === undefined) continue;
      const playerId = Number(rawId);
      if (!Number.isFinite(playerId)) continue;
      const existing = map.get(playerId);
      if (!existing || ms > existing.ms) {
        map.set(playerId, { iso, ms });
      }
    }
  }

  const result = new Map<number, string>();
  map.forEach((value, playerId) => {
    result.set(playerId, value.iso);
  });
  return result;
}

export async function POST(request: Request) {
  try {
    if (!(await isAuthorizedRequest(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }

    const sql = neon(process.env.DATABASE_URL);
    const { searchParams } = new URL(request.url);
    const isManual = searchParams.get('manual') === 'true';

    // 1. Fetch site settings and active signup state
    const settingsRows = (await sql`
      SELECT
        signup_open_day_of_week,
        signup_open_time,
        signup_close_day_of_week,
        signup_close_time,
        available_days,
        sms_reminders_enabled,
        sms_reminders_day_of_week,
        sms_reminders_time,
        sms_last_reminder_week
      FROM site_settings
      LIMIT 1
    `) as SettingsRow[];

    const settings = buildFullSettings(settingsRows);
    const now = getEasternWallTimeNow();
    const signupState = getSignupCycleState(now, settings);

    if (!signupState.isOpen || !signupState.signupWeekSunday || !signupState.openDateTime) {
      return NextResponse.json({ status: 'skipped', reason: 'Signups are closed or no active week' });
    }

    const weekStart = format(signupState.signupWeekSunday, 'yyyy-MM-dd');
    const weekEnd = format(addDays(signupState.signupWeekSunday, 6), 'yyyy-MM-dd');

    // 2. Scheduled trigger guards (bypassed for manual admin trigger)
    if (!isManual) {
      if (!settings.smsRemindersEnabled) {
        return NextResponse.json({ status: 'skipped', reason: 'SMS reminders are disabled in settings' });
      }

      if (settings.smsLastReminderWeek === weekStart) {
        return NextResponse.json({
          status: 'skipped',
          reason: 'Reminders already sent for this signup week',
        });
      }

      const scheduledAt = getScheduledReminderDateTime(
        signupState.openDateTime,
        settings.smsRemindersDayOfWeek,
        settings.smsRemindersTime
      );
      if (now < scheduledAt) {
        return NextResponse.json({
          status: 'skipped',
          reason: `Scheduled reminder time (${format(scheduledAt, 'EEE HH:mm')}) has not been reached yet`,
        });
      }
    }

    // 3. Load current week signups, unavailable entries, players, and match activity
    const weekSignups = (await sql`
      SELECT player_id, date FROM weekly_signups
      WHERE date >= ${weekStart} AND date <= ${weekEnd}
    `) as Array<{ player_id: number; date: string }>;

    const openDates = getCurrentWeekDates({
      weekSunday: signupState.signupWeekSunday,
      availableDays: settings.availableDays,
      signups: weekSignups,
    });

    if (openDates.length === 0) {
      return NextResponse.json({ status: 'skipped', reason: 'No open game days for this week' });
    }

    let unavailableRows: UnavailableLike[] = [];
    try {
      unavailableRows = (await sql`
        SELECT player_id, week_start::text AS week_start
        FROM weekly_unavailable
        WHERE week_start = ${weekStart}
      `) as UnavailableLike[];
    } catch {
      unavailableRows = [];
    }

    const allPlayers = await sql`
      SELECT id, name, phone_number, sms_opt_in, is_active, deleted_at
      FROM players
      WHERE deleted_at IS NULL
    `;

    const allMatches = await sql`
      SELECT
        date,
        team_one_player_one_id,
        team_one_player_two_id,
        team_one_player_three_id,
        team_two_player_one_id,
        team_two_player_two_id,
        team_two_player_three_id
      FROM matches
      ORDER BY date DESC
    `;

    const lastGameDateByPlayer = buildLastGameDateMap(allMatches);
    const playerLikes: Array<PlayerLike & { phoneNumber: string | null; smsOptIn: boolean }> =
      allPlayers.map((p) => {
        const id = Number(p.id);
        return {
          id,
          name: String(p.name),
          isActive: p.is_active === true ? true : p.is_active === false ? false : null,
          deletedAt: p.deleted_at ? String(p.deleted_at) : null,
          lastGameDate: lastGameDateByPlayer.get(id) ?? null,
          phoneNumber: typeof p.phone_number === 'string' && p.phone_number ? p.phone_number : null,
          smsOptIn: p.sms_opt_in === true,
        };
      });

    const noResponsePlayers = getNoResponsePlayers(
      playerLikes,
      weekSignups,
      unavailableRows,
      openDates,
      weekStart,
      now
    );

    const targets = noResponsePlayers.filter((p) => p.smsOptIn && Boolean(p.phoneNumber));

    if (targets.length === 0) {
      return NextResponse.json({
        status: 'success',
        sentCount: 0,
        message: 'No opted-in active players waiting for reminders.',
      });
    }

    // 4. Dispatch SMS reminders
    const formattedDates = openDates.map((dateStr, idx) => {
      const dateObj = new Date(`${dateStr}T12:00:00`);
      return `${idx + 1}: ${format(dateObj, 'EEE, MMM d')}`;
    });

    const smsResults: Array<{ name: string; success: boolean }> = [];
    for (const target of targets) {
      const body =
        `Wallyball League:\n` +
        `Hey ${target.name}! Signups are open for this week:\n` +
        `${formattedDates.join('\n')}\n\n` +
        `Reply with the numbers/days you CAN play (e.g. '1 3' or 'Mon Thu'), '+2'/'-1' to add/drop a day, or 'NONE' to skip.`;

      const success = await sendTwilioMessage(target.phoneNumber!, body);
      smsResults.push({ name: target.name, success });
    }

    const sentCount = smsResults.filter((r) => r.success).length;
    if (!isManual && sentCount > 0) {
      await sql`
        UPDATE site_settings
        SET sms_last_reminder_week = ${weekStart}
      `;
    }

    return NextResponse.json({
      status: 'success',
      sentCount,
      results: smsResults,
    });
  } catch (error) {
    console.error('Error running reminders endpoint:', error);
    return NextResponse.json({ error: 'Failed to dispatch reminders' }, { status: 500 });
  }
}
