import { NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { cookies } from 'next/headers';
import {
  DAYS_OF_WEEK,
  DEFAULT_DAY_GAME_TIMES,
  DEFAULT_SIGNUP_SETTINGS,
  DEFAULT_SMS_SETTINGS,
  isValidGameTimeRange,
  isValidTimeInput,
  normalizeDayGameTimes,
  normalizeTimeInputValue,
  parseAvailableDays,
  parseDayGameTimes,
} from '../../lib/signups';
import { hashPassword } from '../../lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isMissingDayGameTimesColumn(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const pgError = error as { code?: string; message?: string };
  return pgError.code === '42703' && (pgError.message ?? '').includes('day_game_times');
}

export async function GET() {
  try {
    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }
    
    const sql = neon(process.env.DATABASE_URL);
    
    // Fetch settings or return defaults
    const settings = await sql`SELECT * FROM site_settings LIMIT 1`;
    
    if (settings.length > 0) {
      return NextResponse.json({
        signupOpenDayOfWeek: settings[0].signup_open_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupOpenDayOfWeek,
        signupOpenTime: normalizeTimeInputValue(
          settings[0].signup_open_time,
          DEFAULT_SIGNUP_SETTINGS.signupOpenTime,
        ),
        signupCloseDayOfWeek: settings[0].signup_close_day_of_week ?? DEFAULT_SIGNUP_SETTINGS.signupCloseDayOfWeek,
        signupCloseTime: normalizeTimeInputValue(
          settings[0].signup_close_time,
          DEFAULT_SIGNUP_SETTINGS.signupCloseTime,
        ),
        availableDays: parseAvailableDays(settings[0].available_days),
        dayGameTimes: parseDayGameTimes(settings[0].day_game_times),
        smsRemindersEnabled:
          settings[0].sms_reminders_enabled ?? DEFAULT_SMS_SETTINGS.smsRemindersEnabled,
        smsRemindersDayOfWeek:
          settings[0].sms_reminders_day_of_week ?? DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek,
        smsRemindersTime: normalizeTimeInputValue(
          settings[0].sms_reminders_time,
          DEFAULT_SMS_SETTINGS.smsRemindersTime,
        ),
      });
    }
    
    // Defaults matching our schema
    return NextResponse.json({
      ...DEFAULT_SIGNUP_SETTINGS,
      smsRemindersEnabled: DEFAULT_SMS_SETTINGS.smsRemindersEnabled,
      smsRemindersDayOfWeek: DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek,
      smsRemindersTime: DEFAULT_SMS_SETTINGS.smsRemindersTime,
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch settings' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    // Check admin auth
    const cookieStore = await cookies();
    const isAdmin = cookieStore.get('admin_token')?.value === 'true';
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const normalizedOpenTime = normalizeTimeInputValue(
      body.signupOpenTime,
      DEFAULT_SIGNUP_SETTINGS.signupOpenTime,
    );
    const normalizedCloseTime = normalizeTimeInputValue(
      body.signupCloseTime,
      DEFAULT_SIGNUP_SETTINGS.signupCloseTime,
    );
    const normalizedRemindersTime = normalizeTimeInputValue(
      body.smsRemindersTime,
      DEFAULT_SMS_SETTINGS.smsRemindersTime,
    );
    const updateRemindersTime =
      body.smsRemindersTime !== undefined && body.smsRemindersTime !== null
        ? normalizedRemindersTime
        : null;

    let dayGameTimesJson: string | null = null;
    if (body.dayGameTimes !== undefined && body.dayGameTimes !== null) {
      if (!isPlainRecord(body.dayGameTimes)) {
        return NextResponse.json({ error: 'Invalid dayGameTimes format' }, { status: 400 });
      }

      for (const day of DAYS_OF_WEEK) {
        if (!Object.prototype.hasOwnProperty.call(body.dayGameTimes, day)) {
          continue;
        }

        const entry = body.dayGameTimes[day];
        if (!isPlainRecord(entry) || !isValidTimeInput(entry.startTime) || !isValidTimeInput(entry.endTime)) {
          return NextResponse.json({ error: `Invalid game time format for ${day}` }, { status: 400 });
        }

        const normalizedRange = {
          startTime: normalizeTimeInputValue(entry.startTime, entry.startTime),
          endTime: normalizeTimeInputValue(entry.endTime, entry.endTime),
        };
        if (!isValidGameTimeRange(normalizedRange)) {
          return NextResponse.json({ error: `End time must be after start time for ${day}` }, { status: 400 });
        }
      }

      dayGameTimesJson = JSON.stringify(normalizeDayGameTimes(body.dayGameTimes));
    }

    // Hash admin password if provided
    const hashedPassword = body.adminPassword ? hashPassword(body.adminPassword) : null;
    
    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }
    
    const sql = neon(process.env.DATABASE_URL);

    // Upsert logic for site_settings
    const existing = await sql`SELECT id FROM site_settings LIMIT 1`;
    
    if (existing.length > 0) {
      try {
        await sql`
          UPDATE site_settings 
          SET 
            signup_open_day_of_week = COALESCE(${body.signupOpenDayOfWeek}, signup_open_day_of_week),
            signup_open_time = COALESCE(${normalizedOpenTime}, signup_open_time),
            signup_close_day_of_week = COALESCE(${body.signupCloseDayOfWeek}, signup_close_day_of_week),
            signup_close_time = COALESCE(${normalizedCloseTime}, signup_close_time),
            available_days = COALESCE(${JSON.stringify(body.availableDays)}, available_days),
            day_game_times = COALESCE(${dayGameTimesJson}, day_game_times),
            admin_password_hash = COALESCE(${hashedPassword}, admin_password_hash),
            sms_reminders_enabled = COALESCE(${body.smsRemindersEnabled ?? null}, sms_reminders_enabled),
            sms_reminders_day_of_week = COALESCE(${body.smsRemindersDayOfWeek ?? null}, sms_reminders_day_of_week),
            sms_reminders_time = COALESCE(${updateRemindersTime}, sms_reminders_time)
          WHERE id = ${existing[0].id}
        `;
      } catch (error) {
        if (isMissingDayGameTimesColumn(error)) {
          if (dayGameTimesJson !== null) {
            return NextResponse.json(
              { error: 'Day game times require the latest database migration to be applied' },
              { status: 503 },
            );
          }

          await sql`
            UPDATE site_settings 
            SET 
              signup_open_day_of_week = COALESCE(${body.signupOpenDayOfWeek}, signup_open_day_of_week),
              signup_open_time = COALESCE(${normalizedOpenTime}, signup_open_time),
              signup_close_day_of_week = COALESCE(${body.signupCloseDayOfWeek}, signup_close_day_of_week),
              signup_close_time = COALESCE(${normalizedCloseTime}, signup_close_time),
              available_days = COALESCE(${JSON.stringify(body.availableDays)}, available_days),
              admin_password_hash = COALESCE(${hashedPassword}, admin_password_hash),
              sms_reminders_enabled = COALESCE(${body.smsRemindersEnabled ?? null}, sms_reminders_enabled),
              sms_reminders_day_of_week = COALESCE(${body.smsRemindersDayOfWeek ?? null}, sms_reminders_day_of_week),
              sms_reminders_time = COALESCE(${updateRemindersTime}, sms_reminders_time)
            WHERE id = ${existing[0].id}
          `;
        } else {
          throw error;
        }
      }
    } else {
      try {
        await sql`
          INSERT INTO site_settings (
            signup_open_day_of_week,
            signup_open_time,
            signup_close_day_of_week,
            signup_close_time,
            available_days,
            day_game_times,
            admin_password_hash,
            sms_reminders_enabled,
            sms_reminders_day_of_week,
            sms_reminders_time
          )
          VALUES (
            ${body.signupOpenDayOfWeek ?? 0}, 
            ${normalizedOpenTime}, 
            ${body.signupCloseDayOfWeek ?? 0}, 
            ${normalizedCloseTime},
            ${JSON.stringify(body.availableDays || DEFAULT_SIGNUP_SETTINGS.availableDays)},
            ${dayGameTimesJson ?? JSON.stringify(DEFAULT_DAY_GAME_TIMES)},
            ${hashedPassword},
            ${body.smsRemindersEnabled ?? DEFAULT_SMS_SETTINGS.smsRemindersEnabled},
            ${body.smsRemindersDayOfWeek ?? DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek},
            ${normalizedRemindersTime}
          )
        `;
      } catch (error) {
        if (isMissingDayGameTimesColumn(error)) {
          if (dayGameTimesJson !== null) {
            return NextResponse.json(
              { error: 'Day game times require the latest database migration to be applied' },
              { status: 503 },
            );
          }

          await sql`
            INSERT INTO site_settings (
              signup_open_day_of_week,
              signup_open_time,
              signup_close_day_of_week,
              signup_close_time,
              available_days,
              admin_password_hash,
              sms_reminders_enabled,
              sms_reminders_day_of_week,
              sms_reminders_time
            )
            VALUES (
              ${body.signupOpenDayOfWeek ?? 0}, 
              ${normalizedOpenTime}, 
              ${body.signupCloseDayOfWeek ?? 0}, 
              ${normalizedCloseTime},
              ${JSON.stringify(body.availableDays || DEFAULT_SIGNUP_SETTINGS.availableDays)},
              ${hashedPassword},
              ${body.smsRemindersEnabled ?? DEFAULT_SMS_SETTINGS.smsRemindersEnabled},
              ${body.smsRemindersDayOfWeek ?? DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek},
              ${normalizedRemindersTime}
            )
          `;
        } else {
          throw error;
        }
      }
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating settings:', error);
    return NextResponse.json(
      { error: 'Failed to update settings' },
      { status: 500 }
    );
  }
}
