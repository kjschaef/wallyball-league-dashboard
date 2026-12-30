'use client';

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Copy, Check } from 'lucide-react';
import { useAdmin } from '../components/AdminProvider';
import { useAppActions } from '../components/AppActionsProvider';
import { SignupDayCard, type SignupDayItem } from '../components/SignupDayCard';
import {
  SignupsStatusPanels,
  SignupCountdownCard,
  CurrentWeekSignupsSection,
  SignupRemovalDialog,
  type PendingRemoval,
} from '../components/SignupsStatusPanels';
import {
  getCurrentWeekDates,
  getEasternWallTimeNow,
  getSignupCycleState,
  getNoResponsePlayers,
  formatSignupExport,
  type SignupSettings,
} from '../lib/signups';

const PLAYER_STORAGE_KEY = 'cfa_wallyball_player_id';

interface Player {
  id: number;
  name: string;
  lastGameDate?: string | null;
  matches?: Array<{ date: string }>;
  smsOptIn?: boolean | null;
  sms_opt_in?: boolean | null;
}

interface UnavailablePlayer {
  id: number;
  player_id: number;
  name: string;
  week_start: string;
  created_at: string;
}

type Settings = SignupSettings;

export default function SignupsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [signups, setSignups] = useState<SignupDayItem[]>([]);
  const [unavailablePlayers, setUnavailablePlayers] = useState<UnavailablePlayer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasPlayerLoadError, setHasPlayerLoadError] = useState(false);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(null);
  const [isSendingReminders, setIsSendingReminders] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const { requireAdmin } = useAdmin();
  const { showToast } = useAppActions();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setNow(getEasternWallTimeNow());
    const interval = setInterval(() => setNow(getEasternWallTimeNow()), 1000);
    fetchData();
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = async () => {
    try {
      const [settingsRes, playersRes, signupsRes, unavailableRes] = await Promise.all([
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/players', { cache: 'no-store' }),
        fetch('/api/signups', { cache: 'no-store' }),
        fetch('/api/signups?unavailable=1', { cache: 'no-store' }),
      ]);
      if (settingsRes.ok) setSettings(await settingsRes.json());
      if (playersRes.ok) {
        const loadedPlayers: Player[] = await playersRes.json();
        setPlayers(loadedPlayers);
        setHasPlayerLoadError(false);

        try {
          const savedId = window.localStorage.getItem(PLAYER_STORAGE_KEY);
          if (savedId && loadedPlayers.some((p) => String(p.id) === savedId)) {
            setSelectedPlayerId((prev) => prev || savedId);
          }
        } catch {
          // Ignore storage errors (e.g. private browsing)
        }
      } else {
        setHasPlayerLoadError(true);
      }
      if (signupsRes.ok) setSignups(await signupsRes.json());
      if (unavailableRes.ok) setUnavailablePlayers(await unavailableRes.json());
    } catch (error) {
      console.error('Failed to load data:', error);
      setHasPlayerLoadError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlayerChange = (newPlayerId: string) => {
    setSelectedPlayerId(newPlayerId);
    try {
      if (newPlayerId) {
        window.localStorage.setItem(PLAYER_STORAGE_KEY, newPlayerId);
      } else {
        window.localStorage.removeItem(PLAYER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const runWithAdminRetry = async (
    action: () => Promise<void>,
    fallbackErrorMessage: string
  ) => {
    try {
      await action();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        await requireAdmin(action);
        return;
      }
      showToast(error instanceof Error ? error.message : fallbackErrorMessage, 'error');
    }
  };

  const handleSignup = async (date: string) => {
    if (!selectedPlayerId) {
      showToast('Please select a player first', 'error');
      return;
    }
    const submit = async () => {
      const res = await fetch('/api/signups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: parseInt(selectedPlayerId, 10), date }),
      });
      if (res.status === 401 || res.status === 403) throw new Error('UNAUTHORIZED');
      if (res.ok) {
        const playerIdNum = parseInt(selectedPlayerId, 10);
        setUnavailablePlayers((prev) => prev.filter((p) => p.player_id !== playerIdNum));
        await fetchData();
        const selectedName = players.find((p) => p.id === playerIdNum)?.name ?? 'Player';
        showToast(`Signed up ${selectedName}`, 'success');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to sign up');
      }
    };
    await runWithAdminRetry(submit, 'Failed to sign up');
  };

  const performDeleteSignup = async (signupId: number, successLabel = 'Player removed') => {
    const submit = async () => {
      const res = await fetch('/api/signups', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: signupId }),
      });
      if (res.status === 401 || res.status === 403) throw new Error('UNAUTHORIZED');
      if (res.ok) {
        await fetchData();
        showToast(successLabel, 'success');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove player');
      }
    };
    await runWithAdminRetry(submit, 'Failed to remove player');
  };

  const performRemoveUnavailable = async (entryId: number) => {
    const submit = async () => {
      const res = await fetch('/api/signups', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entryId, unavailable: true }),
      });
      if (res.status === 401 || res.status === 403) throw new Error('UNAUTHORIZED');
      if (res.ok) {
        await fetchData();
        showToast('Removed from unavailable list', 'success');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove unavailable player');
      }
    };
    await runWithAdminRetry(submit, 'Failed to remove unavailable player');
  };

  const handleConfirmRemoval = async () => {
    if (!pendingRemoval) return;
    const removal = pendingRemoval;
    setPendingRemoval(null);
    if (removal.type === 'signup') {
      await performDeleteSignup(removal.id, `Removed ${removal.name}`);
    } else {
      await performRemoveUnavailable(removal.id);
    }
  };

  const handleMarkUnavailable = async () => {
    if (!selectedPlayerId) {
      showToast('Please select a player first', 'error');
      return;
    }
    const selectedId = parseInt(selectedPlayerId, 10);
    const existingUnavailable = unavailablePlayers.find((entry) => entry.player_id === selectedId);

    const res = await fetch('/api/signups', {
      method: existingUnavailable ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        existingUnavailable
          ? { id: existingUnavailable.id, unavailable: true }
          : { playerId: selectedId, unavailable: true }
      ),
    });

    if (res.ok) {
      await fetchData();
      showToast(existingUnavailable ? 'Marked back in for this week' : 'Marked out for this week', 'success');
      return;
    }

    const data = await res.json();
    showToast(data.error || 'Failed to update unavailable status', 'error');
  };

  const handleSendSmsReminders = async () => {
    setReminderFeedback(null);
    const submit = async () => {
      setIsSendingReminders(true);
      try {
        const res = await fetch('/api/notifications/reminders?manual=true', { method: 'POST' });
        if (res.status === 401) throw new Error('UNAUTHORIZED');
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to send SMS reminders');
        }
        const sentCount = Number(data.sentCount ?? 0);
        const msg =
          sentCount > 0
            ? `Sent SMS reminders to ${sentCount} player${sentCount === 1 ? '' : 's'}.`
            : data.message || data.reason || 'No SMS reminders were sent.';
        setReminderFeedback({ tone: 'success', message: msg });
        showToast(msg, 'success');
      } finally {
        setIsSendingReminders(false);
      }
    };

    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        await requireAdmin(submit);
        return;
      }
      const msg = error instanceof Error ? error.message : 'Failed to send SMS reminders';
      setReminderFeedback({ tone: 'error', message: msg });
      showToast(msg, 'error');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-10 w-56 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-16 varsity-card animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="h-64 varsity-card animate-pulse" />
          <div className="h-64 varsity-card animate-pulse" />
        </div>
      </div>
    );
  }

  const state = settings && now ? getSignupCycleState(now, settings) : null;
  const { isOpen, closeDateTime, nextOpenDateTime, signupWeekSunday, currentWeekSunday } = state ?? {
    isOpen: false,
    closeDateTime: new Date(),
    nextOpenDateTime: new Date(),
    signupWeekSunday: null,
    currentWeekSunday: new Date(),
    openDateTime: null,
  };

  const signupWeekStart = signupWeekSunday ? format(signupWeekSunday, 'yyyy-MM-dd') : null;
  const unavailableThisWeek = signupWeekStart
    ? unavailablePlayers.filter((player) => player.week_start === signupWeekStart)
    : [];
  const selectedIdNum = selectedPlayerId ? parseInt(selectedPlayerId, 10) : null;
  const selectedPlayer = selectedIdNum !== null ? players.find((p) => p.id === selectedIdNum) : null;
  const selectedPlayerUnavailable = selectedIdNum !== null
    ? unavailableThisWeek.some((player) => player.player_id === selectedIdNum)
    : false;

  const allPlayerMatches = players.flatMap((p) => p.matches ?? []);

  const upcomingDates: string[] =
    settings && isOpen && signupWeekSunday
      ? getCurrentWeekDates({
          weekSunday: signupWeekSunday,
          availableDays: settings.availableDays,
          signups,
        })
      : [];

  const noResponseThisWeek =
    isOpen && signupWeekStart && upcomingDates.length > 0
      ? getNoResponsePlayers(players, signups, unavailablePlayers, upcomingDates, signupWeekStart)
      : [];

  const currentWeekDates: string[] = settings
    ? getCurrentWeekDates({
        weekSunday: currentWeekSunday,
        availableDays: settings.availableDays,
        signups,
        matches: allPlayerMatches,
      })
    : [];

  const handleExport = async (sunday: Date, dates: string[]) => {
    if (!sunday || dates.length === 0) return;

    const exportSignups = [...signups];
    for (const d of dates) {
      const hasSignups = exportSignups.some((s) => s.date === d && s.status === 'registered');
      if (!hasSignups) {
        const matchPlayers = players.filter((p) =>
          p.matches?.some((m) => {
            const mDate = m.date.length >= 10 ? m.date.slice(0, 10) : format(new Date(m.date), 'yyyy-MM-dd');
            return mDate === d;
          })
        );
        for (const p of matchPlayers) {
          exportSignups.push({
            id: p.id,
            player_id: p.id,
            name: p.name,
            date: d,
            status: 'registered',
            created_at: '',
          });
        }
      }
    }

    const text = formatSignupExport({
      sunday,
      dates,
      signups: exportSignups,
      unavailablePlayers,
      players,
      dayGameTimes: settings?.dayGameTimes,
    });

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('Copied weekly signup roster to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Failed to copy text', 'error');
    }
  };

  const daysGridClass =
    upcomingDates.length === 1
      ? 'grid grid-cols-1 max-w-xl'
      : upcomingDates.length === 2
        ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
        : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b-2 border-[#191D23] flex flex-col sm:flex-row justify-between sm:items-end gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191D23]">
              Weekly Signups
            </h1>
            <button
              type="button"
              onClick={() =>
                handleExport(
                  isOpen && signupWeekSunday ? signupWeekSunday : currentWeekSunday,
                  isOpen && upcomingDates.length > 0 ? upcomingDates : currentWeekDates
                )
              }
              className="varsity-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#191D23] bg-white hover:bg-[#F1ECE1] rounded-md cursor-pointer"
              title="Copy to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? <span className="text-[#15803D]">Copied!</span> : <span>Export</span>}
            </button>
          </div>
          <p className="text-xs sm:text-sm text-[#525866] mt-1">
            {isOpen
              ? 'Opt in for the upcoming week on the 3v3 court sheet. Max 6 players per day.'
              : 'Signups are currently closed.'}
          </p>
        </div>
      </div>

      {hasPlayerLoadError && (
        <div className="rounded-[10px] border-[1.5px] border-red-700 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
          Failed to load players. Please refresh the page to try again.
        </div>
      )}

      {/* OPEN STATE */}
      {isOpen ? (
        <div className="space-y-5">
          {/* Identity Clipboard Bar */}
          <div className="varsity-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="signup-player-select"
                className="text-xs font-bold uppercase tracking-wider text-[#525866]"
              >
                Playing as
              </label>
              <select
                id="signup-player-select"
                value={selectedPlayerId}
                onChange={(e) => handlePlayerChange(e.target.value)}
                className="px-3 py-2 border-[1.5px] border-[#191D23] rounded-md text-sm font-bold bg-[#FAF7F2] text-[#191D23] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] w-full sm:w-52"
              >
                <option value="">
                  {hasPlayerLoadError ? 'Error loading players' : '-- Who are you? --'}
                </option>
                {[...players]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              {selectedPlayer && (
                <span className="text-xs text-[#525866]">Remembered on this device</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleMarkUnavailable}
              disabled={!selectedPlayerId}
              className={`varsity-btn px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                selectedPlayerUnavailable
                  ? 'bg-[#DCFCE7] text-[#14532D] hover:bg-[#BBF7D0]'
                  : 'bg-[#F1ECE1] text-[#191D23] hover:bg-[#E7E0D0]'
              }`}
            >
              {selectedPlayerUnavailable ? "I'm Back In" : 'Out This Week'}
            </button>
          </div>

          <SignupCountdownCard mode="open" targetDate={closeDateTime} now={now} />

          {/* 3v3 Court Sheet Day Cards */}
          {upcomingDates.length === 0 ? (
            <div className="varsity-card text-center text-[#525866] py-10 px-4 text-sm">
              {!settings || settings.availableDays.length === 0
                ? 'No available playing days configured. Ask an admin to check settings.'
                : 'Signups are not currently open for any upcoming days.'}
            </div>
          ) : (
            <div className={daysGridClass}>
              {upcomingDates.map((dateStr) => (
                <SignupDayCard
                  key={dateStr}
                  dateStr={dateStr}
                  signups={signups.filter((s) => s.date === dateStr)}
                  selectedIdNum={selectedIdNum}
                  dayGameTimes={settings?.dayGameTimes}
                  onSignup={(date) => void handleSignup(date)}
                  onDeleteSignup={(id, label) => void performDeleteSignup(id, label)}
                  onRequestRemoveSignup={(signup) =>
                    setPendingRemoval({ type: 'signup', id: signup.id, name: signup.name })
                  }
                />
              ))}
            </div>
          )}

          <SignupsStatusPanels
            unavailableThisWeek={unavailableThisWeek}
            noResponseThisWeek={noResponseThisWeek}
            hasPlayerLoadError={hasPlayerLoadError}
            onRemoveUnavailable={(entry) =>
              setPendingRemoval({ type: 'unavailable', id: entry.id, name: entry.name })
            }
            onSendSmsReminders={() => void handleSendSmsReminders()}
            isSendingReminders={isSendingReminders}
            reminderFeedback={reminderFeedback}
          />
        </div>
      ) : (
        nextOpenDateTime && (
          <SignupCountdownCard mode="closed" targetDate={nextOpenDateTime} now={now} />
        )
      )}

      <CurrentWeekSignupsSection
        currentWeekDates={currentWeekDates}
        currentWeekSunday={currentWeekSunday}
        signups={signups}
        players={players}
        dayGameTimes={settings?.dayGameTimes}
        onExportCurrentWeek={() => handleExport(currentWeekSunday, currentWeekDates)}
      />

      <SignupRemovalDialog
        pendingRemoval={pendingRemoval}
        onCancel={() => setPendingRemoval(null)}
        onConfirm={() => void handleConfirmRemoval()}
      />
    </div>
  );
}
