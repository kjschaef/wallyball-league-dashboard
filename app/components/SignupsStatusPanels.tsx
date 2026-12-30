'use client';

import { format } from 'date-fns';
import { Trash2, Copy, Clock, MessageSquare } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';
import {
  formatGameTimeRange,
  getGameTimeForDate,
  type DayGameTimes,
  type PlayerLike,
  type SignupLike,
  type UnavailableLike,
} from '../lib/signups';

interface SignupsStatusPanelsProps {
  unavailableThisWeek: Array<UnavailableLike & { id: number; name: string }>;
  noResponseThisWeek: Array<PlayerLike & { smsOptIn?: boolean | null }>;
  hasPlayerLoadError: boolean;
  onRemoveUnavailable: (entry: { id: number; name: string }) => void;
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
      <div className="varsity-card-sm p-4 space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#DC2626]">
          Unavailable This Week ({unavailableThisWeek.length})
        </h2>
        {unavailableThisWeek.length === 0 ? (
          <p className="text-xs text-[#525866]">No one has marked themselves out yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {unavailableThisWeek.map((player) => (
              <li
                key={player.id}
                className="flex items-center gap-1 rounded-md border-[1.5px] border-[#191D23] bg-[#FEE2E2]/60 px-2.5 py-1 text-xs font-bold text-[#7F1D1D]"
              >
                <span>{player.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveUnavailable({ id: player.id, name: player.name })}
                  className="rounded p-0.5 text-[#7F1D1D]/70 transition-colors hover:bg-red-200 hover:text-[#7F1D1D] cursor-pointer"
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

      <div className="varsity-card-sm p-4 space-y-2.5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#525866]">
            No Response ({noResponseThisWeek.length})
          </h2>
          {!hasPlayerLoadError && noResponseThisWeek.length > 0 && (
            <button
              type="button"
              onClick={onSendSmsReminders}
              disabled={isSendingReminders}
              className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-2.5 py-1 text-xs font-bold text-[#1D4ED8] shadow-[1px_1px_0_#191D23] transition-colors hover:bg-[#DBEAFE]/50 disabled:opacity-50 cursor-pointer"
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
            className={`rounded-md border-[1.5px] border-[#191D23] px-2.5 py-1.5 text-xs font-semibold ${
              reminderFeedback.tone === 'success'
                ? 'bg-[#DCFCE7] text-[#14532D]'
                : 'bg-[#FEE2E2] text-[#7F1D1D]'
            }`}
          >
            {reminderFeedback.message}
          </p>
        )}

        {hasPlayerLoadError ? (
          <p className="text-xs text-red-700 font-semibold">Failed to load players.</p>
        ) : noResponseThisWeek.length === 0 ? (
          <p className="text-xs font-bold text-[#15803D]">Everyone has responded!</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {noResponseThisWeek.map((player) => (
              <li
                key={player.id}
                className="inline-flex items-center rounded-md border border-[#191D23]/40 bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-[#191D23]"
              >
                {player.name}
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
      <div className="scoreboard-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#F59E0B]">
            Signups close in:
          </div>
          <div className="text-xs text-slate-300 mt-0.5">
            Closes {format(targetDate, 'EEEE')} at {format(targetDate, 'h:mm a')} EST
          </div>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-sm font-extrabold">
          {days > 0 && (
            <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
              {days.toString().padStart(2, '0')}D
            </span>
          )}
          <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
            {hours.toString().padStart(2, '0')}H
          </span>
          <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
            {minutes.toString().padStart(2, '0')}M
          </span>
          <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-white tabular-nums">
            {seconds.toString().padStart(2, '0')}S
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="scoreboard-panel shadow-[4px_4px_0_#1D4ED8] p-5 sm:p-6">
      <div className="mb-4 text-center text-xs font-extrabold uppercase tracking-[0.16em] text-[#F59E0B]">
        Next Week&apos;s Signups Open In
      </div>
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-2.5 text-center">
        <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
          <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
            {days.toString().padStart(2, '0')}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Days
          </div>
        </div>
        <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
          <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
            {hours.toString().padStart(2, '0')}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Hours
          </div>
        </div>
        <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
          <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
            {minutes.toString().padStart(2, '0')}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Minutes
          </div>
        </div>
        <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
          <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
            {seconds.toString().padStart(2, '0')}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Seconds
          </div>
        </div>
      </div>
      <div className="mt-4 text-center text-xs font-medium text-slate-300">
        Opens {format(targetDate, 'EEEE, MMMM do')} at {format(targetDate, 'h:mm a')} EST
      </div>
    </div>
  );
}

interface CurrentWeekSignupsSectionProps {
  currentWeekDates: string[];
  currentWeekSunday: Date;
  signups: Array<SignupLike & { id: number; name: string; status: 'registered' | 'waitlisted' }>;
  players: Array<PlayerLike & { matches?: Array<{ date: string }> }>;
  dayGameTimes?: DayGameTimes;
  onExportCurrentWeek: () => void;
}

export function CurrentWeekSignupsSection({
  currentWeekDates,
  signups,
  players,
  dayGameTimes,
  onExportCurrentWeek,
}: CurrentWeekSignupsSectionProps) {
  if (currentWeekDates.length === 0) return null;

  const currentWeekCards = currentWeekDates
    .map((dateStr) => {
      let daySignups = signups.filter((s) => s.date === dateStr && s.status === 'registered');
      if (daySignups.length === 0) {
        const matchPlayers = players.filter((p) =>
          p.matches?.some((m) => {
            const mDate = m.date.length >= 10 ? m.date.slice(0, 10) : format(new Date(m.date), 'yyyy-MM-dd');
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
    <div className="pt-6 border-t-2 border-[#191D23]/20 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-display text-xl font-extrabold text-[#191D23]">
          Current Week
        </h2>
        <button
          type="button"
          onClick={onExportCurrentWeek}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#191D23] bg-[#F1ECE1] hover:bg-[#E7E0D0] rounded-md border-[1.5px] border-[#191D23] transition-colors cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Export Current Week</span>
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {currentWeekCards.map(({ dateStr, daySignups }) => {
          const dateObj = new Date(dateStr + 'T12:00:00');
          const gameTime = formatGameTimeRange(getGameTimeForDate(dateStr, dayGameTimes));
          return (
            <div
              key={dateStr}
              className="bg-[#F1ECE1] rounded-[10px] border-[1.5px] border-[#191D23]/50 p-4"
            >
              <h3 className="font-display font-bold text-[#191D23]">
                {format(dateObj, 'EEEE, MMM do')}
              </h3>
              <p
                data-testid={`current-week-game-time-${dateStr}`}
                className="mt-0.5 mb-2.5 inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#525866]"
              >
                <Clock className="w-3 h-3 text-[#1D4ED8]" aria-hidden="true" />
                {gameTime}
              </p>
              <ul className="space-y-1">
                {daySignups.map((s, idx) => (
                  <li key={s.id} className="text-xs font-semibold text-[#191D23] flex items-center">
                    <span className="text-[#525866] font-mono w-5">{idx + 1}.</span>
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

export interface PendingRemoval {
  type: 'signup' | 'unavailable';
  id: number;
  name: string;
}

interface SignupRemovalDialogProps {
  pendingRemoval: PendingRemoval | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SignupRemovalDialog({
  pendingRemoval,
  onCancel,
  onConfirm,
}: SignupRemovalDialogProps) {
  return (
    <AlertDialog
      open={pendingRemoval !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {pendingRemoval?.type === 'unavailable'
              ? 'Remove Unavailable Player'
              : 'Remove Player Signup'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {pendingRemoval?.type === 'unavailable'
              ? `Are you sure you want to remove ${pendingRemoval.name} from the unavailable list?`
              : `Are you sure you want to remove ${pendingRemoval?.name ?? 'this player'}? If someone is waitlisted, they will be promoted automatically.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
