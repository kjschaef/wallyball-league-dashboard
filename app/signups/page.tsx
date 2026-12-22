'use client';

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Trash2, Plus, Clock, Copy, Check, LogOut } from 'lucide-react';
import { useAdmin } from '../components/AdminProvider';
import { useAppActions } from '../components/AppActionsProvider';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import {
  getCurrentWeekDates,
  getEasternWallTimeNow,
  getSignupCycleState,
  getNoResponsePlayers,
  formatSignupExport,
  formatGameTimeRange,
  getGameTimeForDate,
  type SignupSettings,
} from '../lib/signups';

const PLAYER_STORAGE_KEY = 'cfa_wallyball_player_id';

interface Player {
  id: number;
  name: string;
  lastGameDate?: string | null;
  matches?: Array<{ date: string }>;
}

interface Signup {
  id: number;
  player_id: number;
  name: string;
  date: string;
  status: 'registered' | 'waitlisted';
  created_at: string;
}

interface UnavailablePlayer {
  id: number;
  player_id: number;
  name: string;
  week_start: string;
  created_at: string;
}

interface PendingRemoval {
  type: 'signup' | 'unavailable';
  id: number;
  name: string;
}

type Settings = SignupSettings;

export default function SignupsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [unavailablePlayers, setUnavailablePlayers] = useState<UnavailablePlayer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasPlayerLoadError, setHasPlayerLoadError] = useState(false);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(null);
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

        // Restore persisted player selection if valid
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
      if (res.status === 401 || res.status === 403) {
        throw new Error('UNAUTHORIZED');
      }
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
    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        await requireAdmin(submit);
        return;
      }
      showToast(error instanceof Error ? error.message : 'Failed to sign up', 'error');
    }
  };

  const performDeleteSignup = async (signupId: number, successLabel = 'Player removed') => {
    const submit = async () => {
      const res = await fetch('/api/signups', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: signupId }),
      });
      if (res.status === 401 || res.status === 403) {
        throw new Error('UNAUTHORIZED');
      }
      if (res.ok) {
        await fetchData();
        showToast(successLabel, 'success');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove player');
      }
    };
    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        await requireAdmin(submit);
        return;
      }
      showToast(error instanceof Error ? error.message : 'Failed to remove player', 'error');
    }
  };

  const performRemoveUnavailable = async (entryId: number) => {
    const submit = async () => {
      const res = await fetch('/api/signups', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entryId, unavailable: true }),
      });
      if (res.status === 401 || res.status === 403) {
        throw new Error('UNAUTHORIZED');
      }
      if (res.ok) {
        await fetchData();
        showToast('Removed from unavailable list', 'success');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove unavailable player');
      }
    };
    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        await requireAdmin(submit);
        return;
      }
      showToast(error instanceof Error ? error.message : 'Failed to remove unavailable player', 'error');
    }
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
      showToast(existingUnavailable ? "Marked back in for this week" : "Marked out for this week", 'success');
      return;
    }

    const data = await res.json();
    showToast(data.error || 'Failed to update unavailable status', 'error');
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

  const timeDiffMs = now && nextOpenDateTime ? Math.max(nextOpenDateTime.getTime() - now.getTime(), 0) : 0;
  const countdownDays = Math.floor(timeDiffMs / (1000 * 60 * 60 * 24));
  const countdownHours = Math.floor((timeDiffMs / (1000 * 60 * 60)) % 24);
  const countdownMinutes = Math.floor((timeDiffMs / 1000 / 60) % 60);
  const countdownSeconds = Math.floor((timeDiffMs / 1000) % 60);

  const closeTimeDiffMs = now && closeDateTime ? Math.max(closeDateTime.getTime() - now.getTime(), 0) : 0;
  const closeCountdownDays = Math.floor(closeTimeDiffMs / (1000 * 60 * 60 * 24));
  const closeCountdownHours = Math.floor((closeTimeDiffMs / (1000 * 60 * 60)) % 24);
  const closeCountdownMinutes = Math.floor((closeTimeDiffMs / 1000 / 60) % 60);
  const closeCountdownSeconds = Math.floor((closeTimeDiffMs / 1000) % 60);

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

  const renderCourtSlot = (signup: Signup | undefined, slotNumber: number) => {
    if (!signup) {
      return (
        <div
          key={`open-${slotNumber}`}
          className="px-2.5 py-2 rounded-md border-[1.5px] border-dashed border-[#191D23]/30 bg-white/50 text-xs font-medium text-[#525866] flex items-center gap-1.5 min-h-[38px]"
        >
          <span className="font-mono text-[#525866]/70">{slotNumber}.</span>
          <span>Open Slot</span>
        </div>
      );
    }

    const isYou = selectedIdNum !== null && signup.player_id === selectedIdNum;
    return (
      <div
        key={signup.id}
        className={`px-2 py-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white text-xs font-bold text-[#191D23] flex items-center justify-between gap-1 min-h-[38px] ${
          isYou ? 'ring-2 ring-[#1D4ED8] ring-offset-1' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[#525866] shrink-0">{slotNumber}.</span>
          <span className="truncate">{signup.name}</span>
          {isYou && (
            <span className="text-[10px] font-mono uppercase font-extrabold text-[#1D4ED8] shrink-0">
              You
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            isYou
              ? void performDeleteSignup(signup.id, `Removed ${signup.name}`)
              : setPendingRemoval({ type: 'signup', id: signup.id, name: signup.name })
          }
          className="p-1 rounded text-[#525866] hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
          title="Remove player"
          aria-label={`Remove ${signup.name}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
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
                <span className="text-xs text-[#525866]">
                  Remembered on this device
                </span>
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

          {/* Matte Charcoal Flip-Clock Close Countdown */}
          <div className="scoreboard-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#F59E0B]">
                Signups close in:
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Closes {format(closeDateTime, 'EEEE')} at {format(closeDateTime, 'h:mm a')} EST
              </div>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-sm font-extrabold">
              {closeCountdownDays > 0 && (
                <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
                  {closeCountdownDays.toString().padStart(2, '0')}D
                </span>
              )}
              <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
                {closeCountdownHours.toString().padStart(2, '0')}H
              </span>
              <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-[#F59E0B] tabular-nums">
                {closeCountdownMinutes.toString().padStart(2, '0')}M
              </span>
              <span className="px-2.5 py-1.5 rounded bg-slate-800 border border-white/10 text-white tabular-nums">
                {closeCountdownSeconds.toString().padStart(2, '0')}S
              </span>
            </div>
          </div>

          {/* 3v3 Court Sheet Day Cards */}
          {upcomingDates.length === 0 ? (
            <div className="varsity-card text-center text-[#525866] py-10 px-4 text-sm">
              {!settings || settings.availableDays.length === 0
                ? 'No available playing days configured. Ask an admin to check settings.'
                : 'Signups are not currently open for any upcoming days.'}
            </div>
          ) : (
            <div className={daysGridClass}>
              {upcomingDates.map((dateStr) => {
                const daySignups = signups.filter((s) => s.date === dateStr);
                const registered = daySignups.filter((s) => s.status === 'registered');
                const waitlisted = daySignups.filter((s) => s.status === 'waitlisted');
                const isFull = registered.length >= 6;
                const dateObj = new Date(dateStr + 'T12:00:00');
                const gameTime = formatGameTimeRange(getGameTimeForDate(dateStr, settings?.dayGameTimes));

                const myReg = selectedIdNum !== null
                  ? registered.find((s) => s.player_id === selectedIdNum)
                  : undefined;
                const myWait = selectedIdNum !== null
                  ? waitlisted.find((s) => s.player_id === selectedIdNum)
                  : undefined;

                const leftSlots = [0, 1, 2].map((i) => renderCourtSlot(registered[i], i + 1));
                const rightSlots = [3, 4, 5].map((i) => renderCourtSlot(registered[i], i + 1));

                return (
                  <div key={dateStr} className="varsity-card p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-display text-lg font-extrabold text-[#191D23] leading-tight">
                            {format(dateObj, 'EEEE, MMMM do')}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              data-testid={`upcoming-game-time-${dateStr}`}
                              className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#191D23] bg-[#F1ECE1] px-2 py-0.5 rounded border border-[#191D23]/30"
                            >
                              <Clock className="w-3 h-3 text-[#1D4ED8]" aria-hidden="true" />
                              {gameTime}
                            </span>
                            <span className="font-mono text-xs font-semibold text-[#525866]">
                              {registered.length}/6 spots filled
                            </span>
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-extrabold px-2 py-0.5 rounded border border-[#191D23] uppercase shrink-0 ${
                            isFull ? 'bg-[#DCFCE7] text-[#14532D]' : 'bg-[#DBEAFE] text-[#1E3A8A]'
                          }`}
                        >
                          {isFull ? 'Full' : 'Open'}
                        </span>
                      </div>

                      {/* Visual 3v3 Court Sheet */}
                      <div className="bg-[#F1ECE1] border-[1.5px] border-[#191D23] rounded-lg p-2.5 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-center text-[#525866]">
                          3v3 Court Sheet
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5 min-w-0">{leftSlots}</div>
                          <div className="space-y-1.5 min-w-0 pl-2 border-l-2 border-dashed border-[#191D23]">
                            {rightSlots}
                          </div>
                        </div>
                      </div>

                      {/* Waitlist */}
                      {waitlisted.length > 0 && (
                        <div className="bg-[#FEF3C7]/70 border-[1.5px] border-[#191D23] rounded-lg p-2.5 space-y-1.5">
                          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#92400E] flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Waitlist ({waitlisted.length})
                          </h3>
                          <ul className="space-y-1">
                            {waitlisted.map((signup, idx) => (
                              <li
                                key={signup.id}
                                className="flex justify-between items-center text-xs font-semibold text-[#191D23]"
                              >
                                <span className="truncate">
                                  <span className="font-mono text-[#92400E] mr-1">{idx + 1}.</span>
                                  {signup.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    selectedIdNum === signup.player_id
                                      ? void performDeleteSignup(signup.id, `Removed ${signup.name} from waitlist`)
                                      : setPendingRemoval({ type: 'signup', id: signup.id, name: signup.name })
                                  }
                                  className="text-[#92400E] hover:text-red-700 p-1 rounded cursor-pointer"
                                  title="Remove player"
                                  aria-label={`Remove ${signup.name} from waitlist`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* 1-Tap Action Button */}
                    {myReg ? (
                      <button
                        type="button"
                        onClick={() => void performDeleteSignup(myReg.id, `Removed ${myReg.name}`)}
                        className="varsity-btn w-full py-2 px-3 rounded-md text-xs font-bold bg-[#FAF7F2] text-[#DC2626] hover:bg-red-50 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Leave Spot</span>
                      </button>
                    ) : myWait ? (
                      <button
                        type="button"
                        onClick={() => void performDeleteSignup(myWait.id, `Removed ${myWait.name} from waitlist`)}
                        className="varsity-btn w-full py-2 px-3 rounded-md text-xs font-bold bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Leave Waitlist</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSignup(dateStr)}
                        className={`varsity-btn w-full py-2 px-3 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          isFull
                            ? 'bg-[#F59E0B] text-[#191D23] hover:bg-[#D97706]'
                            : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isFull ? 'Join Waitlist' : 'Sign Up'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Unavailable & No Response */}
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
                        onClick={() =>
                          setPendingRemoval({
                            type: 'unavailable',
                            id: player.id,
                            name: player.name,
                          })
                        }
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
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#525866]">
                No Response ({noResponseThisWeek.length})
              </h2>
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
        </div>
      ) : (
        /* CLOSED STATE: Matte Charcoal Digital Flip-Clock */
        nextOpenDateTime && (
          <div className="scoreboard-panel shadow-[4px_4px_0_#1D4ED8] p-5 sm:p-6">
            <div className="mb-4 text-center text-xs font-extrabold uppercase tracking-[0.16em] text-[#F59E0B]">
              Next Week&apos;s Signups Open In
            </div>
            <div className="mx-auto grid max-w-lg grid-cols-4 gap-2.5 text-center">
              <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
                  {countdownDays.toString().padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Days
                </div>
              </div>
              <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
                  {countdownHours.toString().padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Hours
                </div>
              </div>
              <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#F59E0B]">
                  {countdownMinutes.toString().padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Minutes
                </div>
              </div>
              <div className="rounded-lg border border-white/15 bg-slate-800/80 px-2 py-3">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
                  {countdownSeconds.toString().padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Seconds
                </div>
              </div>
            </div>
            <div className="mt-4 text-center text-xs font-medium text-slate-300">
              Opens {format(nextOpenDateTime, 'EEEE, MMMM do')} at {format(nextOpenDateTime, 'h:mm a')} EST
            </div>
          </div>
        )
      )}

      {/* Current Week Reference */}
      {currentWeekDates.length > 0 && (() => {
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
                onClick={() => handleExport(currentWeekSunday, currentWeekDates)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#191D23] bg-[#F1ECE1] hover:bg-[#E7E0D0] rounded-md border-[1.5px] border-[#191D23] transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Export Current Week</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentWeekCards.map(({ dateStr, daySignups }) => {
                const dateObj = new Date(dateStr + 'T12:00:00');
                const gameTime = formatGameTimeRange(getGameTimeForDate(dateStr, settings?.dayGameTimes));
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
      })()}

      {/* Styled Removal Confirmation Dialog */}
      <AlertDialog
        open={pendingRemoval !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoval(null);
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
              onClick={() => void handleConfirmRemoval()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
