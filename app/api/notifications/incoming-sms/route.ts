import { NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { addDays, format } from 'date-fns';
import {
  DEFAULT_SIGNUP_SETTINGS,
  getCurrentWeekDates,
  getEasternWallTimeNow,
  getSignupCycleState,
  parseAvailableDays,
  type SignupSettings,
} from '../../../lib/signups';
import {
  addPlayerSignupForDate,
  clearPlayerUnavailableForWeek,
  markPlayerUnavailableForWeek,
  removePlayerSignupForDate,
  type NeonSql,
} from '../../../lib/signups-db';
import {
  escapeTwiml,
  normalizePhoneNumber,
  parseSmsCommand,
  validateTwilioWebhookSignature,
} from '../../../lib/twilio';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type SignupSettingsRow = {
  signup_open_day_of_week: number | null;
  signup_open_time: string | null;
  signup_close_day_of_week: number | null;
  signup_close_time: string | null;
  available_days: string | null;
};

function twimlResponse(message: string, status = 200): NextResponse {
  return new NextResponse(
    `<Response><Message>${escapeTwiml(message)}</Message></Response>`,
    { status, headers: { 'Content-Type': 'application/xml' } }
  );
}

function buildSignupSettings(settingsRows: SignupSettingsRow[]): SignupSettings {
  if (settingsRows.length === 0) {
    return DEFAULT_SIGNUP_SETTINGS;
  }
  const row = settingsRows[0];
  return {
    signupOpenDayOfWeek: row.signup_open_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupOpenDayOfWeek,
    signupOpenTime: row.signup_open_time ?? DEFAULT_SIGNUP_SETTINGS.signupOpenTime,
    signupCloseDayOfWeek: row.signup_close_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupCloseDayOfWeek,
    signupCloseTime: row.signup_close_time ?? DEFAULT_SIGNUP_SETTINGS.signupCloseTime,
    availableDays: parseAvailableDays(row.available_days),
  };
}

function verifyWebhookRequest(
  request: Request,
  formData: FormData
): { ok: true } | { ok: false; status: number; message: string } {
  const signature = request.headers.get('x-twilio-signature') || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN || '';
  const isProduction = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';

  const shouldVerify = (isProduction || Boolean(authToken)) && !isTest;
  if (!shouldVerify) {
    return { ok: true };
  }

  if (!signature || !authToken) {
    return { ok: false, status: 401, message: 'Error: Missing Twilio signature or configuration.' };
  }

  const urlObj = new URL(request.url);
  const proto = request.headers.get('x-forwarded-proto') || urlObj.protocol.replace(':', '') || 'https';
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || urlObj.host;
  const fullUrl = `${proto}://${host}${urlObj.pathname}${urlObj.search}`;

  const params: Record<string, string> = {};
  formData.forEach((value, key) => {
    params[key] = value.toString();
  });

  if (!validateTwilioWebhookSignature(authToken, signature, fullUrl, params)) {
    return { ok: false, status: 403, message: 'Error: Invalid request signature.' };
  }

  return { ok: true };
}

async function buildScheduleLines(
  sql: NeonSql,
  playerId: number,
  openDates: string[]
): Promise<string[]> {
  const lines: string[] = [];
  for (const date of openDates) {
    const dayLabel = format(new Date(`${date}T12:00:00`), 'EEE, MMM d');
    const signupRecord = await sql`
      SELECT status, created_at FROM weekly_signups
      WHERE player_id = ${playerId} AND date = ${date}
    `;

    if (signupRecord.length > 0) {
      const status = String(signupRecord[0].status ?? '');
      const createdAt = signupRecord[0].created_at;
      if (status === 'registered') {
        lines.push(`🟢 ${dayLabel} (Registered)`);
      } else {
        const positionRes = await sql`
          SELECT count(*) as position FROM weekly_signups
          WHERE date = ${date} AND status = 'waitlisted' AND created_at <= ${createdAt}
        `;
        const position = parseInt(String(positionRes[0]?.position ?? '1'), 10);
        lines.push(`⏳ ${dayLabel} (Waitlisted - #${position})`);
      }
    } else {
      lines.push(`🔴 ${dayLabel} (Out)`);
    }
  }
  return lines;
}

export async function POST(request: Request) {
  try {
    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }

    const formData = await request.formData();
    const verification = verifyWebhookRequest(request, formData);
    if (!verification.ok) {
      return twimlResponse(verification.message, verification.status);
    }

    const fromPhone = (formData.get('From') as string) || '';
    const messageBody = (formData.get('Body') as string) || '';

    if (!fromPhone || !messageBody) {
      return twimlResponse('Error: Missing sender or message body.', 400);
    }

    const sql = neon(process.env.DATABASE_URL) as unknown as NeonSql;

    // 1. Identify player by phone number (normalized E.164 or trailing 10 digits)
    const normalizedFrom = normalizePhoneNumber(fromPhone);
    const cleanFrom = fromPhone.replace(/\D/g, '');
    const last10 = cleanFrom.slice(-10);

    if (!last10 || last10.length < 10) {
      return twimlResponse("Wallyball League: We couldn't recognize your phone number.");
    }

    const matchedPlayers = await sql`
      SELECT id, name FROM players
      WHERE deleted_at IS NULL
        AND (
          phone_number = ${fromPhone}
          OR phone_number = ${normalizedFrom ?? fromPhone}
          OR phone_number = ${cleanFrom}
          OR (
            phone_number IS NOT NULL
            AND phone_number != ''
            AND RIGHT(REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g'), 10) = ${last10}
          )
        )
      LIMIT 1
    `;

    if (matchedPlayers.length === 0) {
      return twimlResponse(
        "Wallyball League: We couldn't find a player registered with this number. Please check with your admin."
      );
    }

    const player = {
      id: Number(matchedPlayers[0].id),
      name: String(matchedPlayers[0].name),
    };

    // 2. Process carrier-style opt-in/opt-out keywords 24/7 regardless of signup window
    const preCommand = parseSmsCommand(messageBody, []);
    if (preCommand?.kind === 'opt_out' || preCommand?.kind === 'opt_in') {
      const nextOptIn = preCommand.kind === 'opt_in';
      await sql`UPDATE players SET sms_opt_in = ${nextOptIn} WHERE id = ${player.id}`;
      return twimlResponse(
        nextOptIn
          ? `Wallyball League: Welcome back, ${player.name}! You are opted in to weekly SMS RSVP reminders.`
          : `Wallyball League: You've been opted out of weekly SMS reminders, ${player.name}. Reply START anytime to re-subscribe.`
      );
    }

    // 3. Fetch site settings and active signup cycle
    const settingsRows = (await sql`
      SELECT signup_open_day_of_week, signup_open_time, signup_close_day_of_week, signup_close_time, available_days
      FROM site_settings
      LIMIT 1
    `) as SignupSettingsRow[];

    const signupSettings = buildSignupSettings(settingsRows);
    const signupState = getSignupCycleState(getEasternWallTimeNow(), signupSettings);

    if (!signupState.isOpen || !signupState.signupWeekSunday) {
      return twimlResponse('Wallyball League: Signups are currently closed. No active games found.');
    }

    const weekStart = format(signupState.signupWeekSunday, 'yyyy-MM-dd');
    const weekEnd = format(addDays(signupState.signupWeekSunday, 6), 'yyyy-MM-dd');
    const weekSignups = await sql`
      SELECT date FROM weekly_signups
      WHERE date >= ${weekStart} AND date <= ${weekEnd}
    `;

    const openDates = getCurrentWeekDates({
      weekSunday: signupState.signupWeekSunday,
      availableDays: signupSettings.availableDays,
      signups: weekSignups.map((row) => ({ date: String(row.date) })),
    });

    if (openDates.length === 0) {
      return twimlResponse('Wallyball League: No game days scheduled for this week.');
    }

    // 4. Parse command
    const command = parseSmsCommand(messageBody, openDates);
    if (!command) {
      const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
      const helpLink = baseUrl ? ` Or update online at ${baseUrl}/signups` : '';
      return twimlResponse(
        `Wallyball League: Sorry, we couldn't understand that. Reply with numbers/days (e.g. '1 2' or 'Mon Thu'), '+2'/'-1' to add/drop a day, 'NONE', or 'STATUS'.${helpLink}`
      );
    }

    // 5. Apply command mutations
    if (command.kind === 'none') {
      for (const date of openDates) {
        await removePlayerSignupForDate(sql, player.id, date);
      }
      await markPlayerUnavailableForWeek(sql, player.id, weekStart);
    } else if (command.kind === 'all' || command.kind === 'set') {
      const selectedSet = new Set(
        command.kind === 'all' ? openDates.map((_, idx) => idx) : command.selectedIndices
      );
      for (let i = 0; i < openDates.length; i += 1) {
        if (selectedSet.has(i)) {
          await addPlayerSignupForDate(sql, player.id, openDates[i], weekStart);
        } else {
          await removePlayerSignupForDate(sql, player.id, openDates[i]);
        }
      }
    } else if (command.kind === 'modify') {
      for (const dropIdx of command.dropIndices) {
        await removePlayerSignupForDate(sql, player.id, openDates[dropIdx]);
      }
      for (const addIdx of command.addIndices) {
        await addPlayerSignupForDate(sql, player.id, openDates[addIdx], weekStart);
      }

      const remaining = await sql`
        SELECT id FROM weekly_signups
        WHERE player_id = ${player.id} AND date = ANY(${openDates})
        LIMIT 1
      `;
      if (remaining.length > 0) {
        await clearPlayerUnavailableForWeek(sql, player.id, weekStart);
      } else if (command.dropIndices.length > 0) {
        await markPlayerUnavailableForWeek(sql, player.id, weekStart);
      }
    }

    // 6. Build confirmation TwiML reply
    const scheduleLines = await buildScheduleLines(sql, player.id, openDates);
    const header =
      command.kind === 'status'
        ? `Wallyball League:\nHere is your schedule for this week, ${player.name}:`
        : `Wallyball League:\nGot it, ${player.name}! Your schedule for this week:`;

    return twimlResponse(
      `${header}\n${scheduleLines.join('\n')}\n\nTip: Reply '+2' to add a day, '-1' to drop a day, or 'NONE' if out all week.`
    );
  } catch (error) {
    console.error('Error in incoming-sms webhook:', error);
    return twimlResponse(
      'Wallyball League: Sorry, there was an error processing your RSVP. Please contact your admin.',
      500
    );
  }
}
