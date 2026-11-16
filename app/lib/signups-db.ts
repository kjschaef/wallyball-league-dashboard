import { format } from 'date-fns';
import { sendTwilioMessage } from './twilio';

export type SqlRow = Record<string, unknown>;
export type NeonSql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<SqlRow[]>;

export function isMissingWeeklyUnavailableTable(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const pgError = error as { code?: string; message?: string };
  return pgError.code === '42P01' && (pgError.message ?? '').includes('weekly_unavailable');
}

/**
 * Promotes the earliest waitlisted player for a date to 'registered' and sends
 * an SMS notification if that player is opted in.
 */
export async function promoteNextWaitlistedPlayer(
  sql: NeonSql,
  date: string
): Promise<{ promotedSignupId: number; playerId?: number; smsSent: boolean } | null> {
  const waitlisted = await sql`
    SELECT id, player_id FROM weekly_signups
    WHERE date = ${date} AND status = 'waitlisted'
    ORDER BY created_at ASC
    LIMIT 1
  `;

  if (waitlisted.length === 0) {
    return null;
  }

  const promotedSignupId = Number(waitlisted[0].id);
  await sql`
    UPDATE weekly_signups
    SET status = 'registered'
    WHERE id = ${promotedSignupId}
  `;

  const rawPlayerId = waitlisted[0].player_id;
  const playerId =
    rawPlayerId !== undefined && rawPlayerId !== null ? Number(rawPlayerId) : undefined;

  let smsSent = false;
  if (playerId !== undefined && Number.isFinite(playerId)) {
    try {
      const players = await sql`
        SELECT id, name, phone_number, sms_opt_in FROM players
        WHERE id = ${playerId} AND deleted_at IS NULL
        LIMIT 1
      `;

      if (players.length > 0) {
        const player = players[0];
        const phone = typeof player.phone_number === 'string' ? player.phone_number : '';
        const optedIn = player.sms_opt_in === true;

        if (optedIn && phone) {
          const dateObj = new Date(`${date}T12:00:00`);
          const dayLabel = format(dateObj, 'EEE, MMM d');
          const dayAbbrev = format(dateObj, 'EEE');
          const name = typeof player.name === 'string' ? player.name : 'Player';
          const message =
            `Wallyball League:\n` +
            `Good news, ${name}! A spot opened up and you are now REGISTERED for ${dayLabel}. ` +
            `Reply 'DROP ${dayAbbrev}' if you can no longer make it.`;

          smsSent = await sendTwilioMessage(phone, message);
        }
      }
    } catch (error) {
      console.warn('Failed to send waitlist promotion SMS:', error);
    }
  }

  return { promotedSignupId, playerId, smsSent };
}

/**
 * Adds a player signup for a specific date (registered if < 6, otherwise waitlisted)
 * and clears any weekly_unavailable mark for that week.
 */
export async function addPlayerSignupForDate(
  sql: NeonSql,
  playerId: number,
  date: string,
  weekStart: string
): Promise<SqlRow> {
  const existing = await sql`
    SELECT id, status FROM weekly_signups
    WHERE player_id = ${playerId} AND date = ${date}
  `;

  let signupRow: SqlRow;
  if (existing.length > 0) {
    signupRow = existing[0];
  } else {
    const countRes = await sql`
      SELECT count(*) as total FROM weekly_signups
      WHERE date = ${date} AND status = 'registered'
    `;
    const count = parseInt(String(countRes[0]?.total ?? '0'), 10);
    const status = count < 6 ? 'registered' : 'waitlisted';

    const inserted = await sql`
      INSERT INTO weekly_signups (player_id, date, status)
      VALUES (${playerId}, ${date}, ${status})
      RETURNING *
    `;
    signupRow = inserted[0] ?? { player_id: playerId, date, status };
  }

  await clearPlayerUnavailableForWeek(sql, playerId, weekStart);
  return signupRow;
}

/**
 * Removes a player's signup for a specific date and promotes the next waitlisted
 * player (notifying them via SMS if opted in) when a registered spot opens.
 */
export async function removePlayerSignupForDate(
  sql: NeonSql,
  playerId: number,
  date: string
): Promise<{
  removed: boolean;
  promoted: Awaited<ReturnType<typeof promoteNextWaitlistedPlayer>>;
}> {
  const existing = await sql`
    SELECT id, status FROM weekly_signups
    WHERE player_id = ${playerId} AND date = ${date}
  `;

  if (existing.length === 0) {
    return { removed: false, promoted: null };
  }

  const signupId = Number(existing[0].id);
  const status = String(existing[0].status ?? '');

  await sql`DELETE FROM weekly_signups WHERE id = ${signupId}`;

  const promoted =
    status === 'registered' ? await promoteNextWaitlistedPlayer(sql, date) : null;

  return { removed: true, promoted };
}

/**
 * Records a player as unavailable for the given week if not already recorded.
 */
export async function markPlayerUnavailableForWeek(
  sql: NeonSql,
  playerId: number,
  weekStart: string
): Promise<void> {
  const existing = await sql`
    SELECT id FROM weekly_unavailable
    WHERE player_id = ${playerId} AND week_start = ${weekStart}
  `;
  if (existing.length === 0) {
    await sql`
      INSERT INTO weekly_unavailable (player_id, week_start)
      VALUES (${playerId}, ${weekStart})
    `;
  }
}

/**
 * Removes a player's unavailable entry for the given week.
 */
export async function clearPlayerUnavailableForWeek(
  sql: NeonSql,
  playerId: number,
  weekStart: string
): Promise<void> {
  try {
    await sql`
      DELETE FROM weekly_unavailable
      WHERE player_id = ${playerId} AND week_start = ${weekStart}
    `;
  } catch (error) {
    if (!isMissingWeeklyUnavailableTable(error)) {
      console.warn('Failed to clear weekly_unavailable entry:', error);
    }
  }
}
