'use client';

import { format } from 'date-fns';
import { Trash2, Copy, MessageSquare } from 'lucide-react';
import type { PlayerLike, SignupLike, UnavailableLike } from '../lib/signups';

interface SignupsStatusPanelsProps {
  unavailableThisWeek: Array<UnavailableLike & { id: number; name: string }>;
  noResponseThisWeek: Array<PlayerLike & { smsOptIn?: boolean | null }>;
  hasPlayerLoadError: boolean;
  onRemoveUnavailable: (entryId: number) => void;
  onSendSmsReminders: () => void;
  isSendingReminders: boolean;
  reminderFeedback: { tone: 'success' | 'error'; message: string } | null;
}

export function SignupsStatusPanels({
  unavailableThisWeek,
  noResponseThisWeek,
  hasPlayerLoadError,
  onRemoveUnavailable,
  onSendSmsReminders,
  isSendingReminders,
  reminderFeedback,
}: SignupsStatusPanelsProps) {
  const optedInNoResponseCount = noResponseThisWeek.filter(
    (p) => p.smsOptIn === true || p.sms_opt_in === true
  ).length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-rose-800">
          Unavailable This Week ({unavailableThisWeek.length})
        </h2>
        {unavailableThisWeek.length === 0 ? (
          <p className="mt-1 text-sm text-rose-700">No one has marked themselves out yet.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {unavailableThisWeek.map((player) => (
              <li
                key={player.id}
                className="flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1 text-sm text-rose-700"
              >
                <span>{player.name}</span>
                <button
                  onClick={() => onRemoveUnavailable(player.id)}
                  className="rounded-full p-1 text-rose-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  title="Remove unavailable player"
                  aria-label={`Remove ${player.name} from unavailable list`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
            No Response ({noResponseThisWeek.length})
          </h2>
          {!hasPlayerLoadError && noResponseThisWeek.length > 0 && (
            <button
              type="button"
              onClick={onSendSmsReminders}
              disabled={isSendingReminders}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 disabled:opacity-50"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>
                {isSendingReminders
                  ? 'Sending...'
                  : optedInNoResponseCount > 0
                    ? `Send SMS Reminders (${optedInNoResponseCount})`
                    : 'Send SMS Reminders'}
              </span>
            </button>
          )}
        </header>

        {reminderFeedback && (
          <p
            role="status"
            className={`mt-2 rounded border px-2.5 py-1.5 text-xs font-medium ${
              reminderFeedback.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {reminderFeedback.message}
          </p>
        )}

        {hasPlayerLoadError ? (
          <p className="mt-1 text-sm text-rose-600">Failed to load players.</p>
        ) : noResponseThisWeek.length === 0 ? (
          <p className="mt-1 text-sm font-medium text-emerald-700">Everyone has responded!</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {noResponseThisWeek.map((player) => (
              <li
                key={player.id}
                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 shadow-sm"
              >
                <span>{player.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface SignupCountdownCardProps {
  mode: 'open' | 'closed';
  targetDate: Date;
  now: Date | null;
}

export function SignupCountdownCard({ mode, targetDate, now }: SignupCountdownCardProps) {
  const rawDiff = now ? targetDate.getTime() - now.getTime() : 0;
  const diffMs = mode === 'open' ? Math.max(rawDiff, 0) : rawDiff;
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diffMs / 1000 / 60) % 60);
  const seconds = Math.floor((diffMs / 1000) % 60);

  if (mode === 'open') {
    return (
      <div className="mx-auto w-full max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-amber-900 md:w-1/2">
        <div className="text-sm">
          <span className="font-semibold">Signups close in: </span>
          <span className="font-mono tabular-nums">
            {days > 0 && `${days}d `}
            {hours.toString().padStart(2, '0')}:
            {minutes.toString().padStart(2, '0')}:
            {seconds.toString().padStart(2, '0')}
          </span>
        </div>
        <div className="mt-1 text-xs font-medium text-amber-700">
          Closes {format(targetDate, 'EEEE')} at {format(targetDate, 'h:mm a')}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-4 text-slate-700">
      <div className="mb-3 text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
        Next Week&apos;s Signups Open In
      </div>
      <div className="mx-auto grid max-w-2xl grid-cols-4 gap-2 text-center">
        {[
          { label: 'Days', value: days, accent: false },
          { label: 'Hours', value: hours, accent: false },
          { label: 'Minutes', value: minutes, accent: false },
          { label: 'Seconds', value: seconds, accent: true },
        ].map((unit) => (
          <div key={unit.label} className="rounded-md border border-slate-200/80 bg-white/85 px-2 py-2">
            <div
              className={`font-mono text-xl font-medium tabular-nums md:text-2xl ${
                unit.accent ? 'text-rose-500' : 'text-slate-700'
              }`}
            >
              {unit.value.toString().padStart(2, '0')}
            </div>
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              {unit.label}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 text-center">
        <span className="text-xs font-medium text-slate-500">
          Opens {format(targetDate, 'EEEE, MMMM do')} at {format(targetDate, 'h:mm a')}
        </span>
      </div>
    </div>
  );
}

interface CurrentWeekSignupsSectionProps {
  currentWeekDates: string[];
  currentWeekSunday: Date;
  signups: Array<SignupLike & { id: number; name: string }>;
  players: Array<{ id: number; name: string; matches?: Array<{ date: string }> }>;
  onExport: (sunday: Date, dates: string[]) => void;
}

export function CurrentWeekSignupsSection({
  currentWeekDates,
  currentWeekSunday,
  signups,
  players,
  onExport,
}: CurrentWeekSignupsSectionProps) {
  if (currentWeekDates.length === 0) return null;

  const currentWeekCards = currentWeekDates
    .map((dateStr) => {
      let daySignups = signups.filter((s) => s.date === dateStr && s.status === 'registered');
      if (daySignups.length === 0) {
        const matchPlayers = players.filter((p) =>
          p.matches?.some((m) => {
            const mDate =
              m.date.length >= 10 ? m.date.slice(0, 10) : format(new Date(m.date), 'yyyy-MM-dd');
            return mDate === dateStr;
          })
        );
        if (matchPlayers.length > 0) {
          daySignups = matchPlayers.map((p) => ({
            id: p.id,
            player_id: p.id,
            name: p.name,
            date: dateStr,
            status: 'registered' as const,
            created_at: '',
          }));
        }
      }
      return { dateStr, daySignups };
    })
    .filter(({ daySignups }) => daySignups.length > 0);

  if (currentWeekCards.length === 0) return null;

  return (
    <div className="pt-8 mt-8 border-t border-gray-200">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-gray-700">Current Week</h2>
        <button
          onClick={() => onExport(currentWeekSunday, currentWeekDates)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors"
        >
          <Copy className="w-4 h-4" />
          <span>Export Current Week</span>
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {currentWeekCards.map(({ dateStr, daySignups }) => {
          const dateObj = new Date(dateStr + 'T12:00:00');
          return (
            <div key={dateStr} className="bg-gray-50 rounded-lg border border-gray-200 p-4 opacity-80">
              <h3 className="font-semibold text-gray-800 mb-3">{format(dateObj, 'EEEE, MMM do')}</h3>
              <ul className="space-y-1">
                {daySignups.map((s, idx) => (
                  <li key={s.id} className="text-sm text-gray-600 flex items-center">
                    <span className="text-gray-400 font-mono w-4 mr-2">{idx + 1}.</span>
                    {s.name}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
