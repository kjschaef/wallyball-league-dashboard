'use client';

import { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import { useAdmin } from '../components/AdminProvider';
import { SmsRemindersSettingsCard } from '../components/SmsRemindersSettingsCard';
import {
  DAYS_OF_WEEK,
  DEFAULT_GAME_TIME_RANGE,
  DEFAULT_SIGNUP_SETTINGS,
  DEFAULT_SMS_SETTINGS,
  isValidGameTimeRange,
  normalizeDayGameTimes,
  normalizeTimeInputValue,
  type DayOfWeekName,
  type GameTimeRange,
  type NormalizedDayGameTimes,
} from '../lib/signups';

interface Settings {
  signupOpenDayOfWeek: number;
  signupOpenTime: string;
  signupCloseDayOfWeek: number;
  signupCloseTime: string;
  availableDays: string[];
  dayGameTimes: NormalizedDayGameTimes;
  smsRemindersEnabled: boolean;
  smsRemindersDayOfWeek: number;
  smsRemindersTime: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>({
    ...DEFAULT_SIGNUP_SETTINGS,
    dayGameTimes: normalizeDayGameTimes(DEFAULT_SIGNUP_SETTINGS.dayGameTimes),
    smsRemindersEnabled: DEFAULT_SMS_SETTINGS.smsRemindersEnabled,
    smsRemindersDayOfWeek: DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek,
    smsRemindersTime: DEFAULT_SMS_SETTINGS.smsRemindersTime,
  });
  const [adminPassword, setAdminPassword] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { requireAdmin } = useAdmin();
  const [message, setMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch('/api/settings', { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json();
          setSettings({
            signupOpenDayOfWeek: data.signupOpenDayOfWeek ?? DEFAULT_SIGNUP_SETTINGS.signupOpenDayOfWeek,
            signupOpenTime: normalizeTimeInputValue(
              data.signupOpenTime,
              DEFAULT_SIGNUP_SETTINGS.signupOpenTime
            ),
            signupCloseDayOfWeek: data.signupCloseDayOfWeek ?? DEFAULT_SIGNUP_SETTINGS.signupCloseDayOfWeek,
            signupCloseTime: normalizeTimeInputValue(
              data.signupCloseTime,
              DEFAULT_SIGNUP_SETTINGS.signupCloseTime
            ),
            availableDays: Array.isArray(data.availableDays) ? data.availableDays : DEFAULT_SIGNUP_SETTINGS.availableDays,
            dayGameTimes: normalizeDayGameTimes(data.dayGameTimes),
            smsRemindersEnabled: data.smsRemindersEnabled ?? DEFAULT_SMS_SETTINGS.smsRemindersEnabled,
            smsRemindersDayOfWeek: data.smsRemindersDayOfWeek ?? DEFAULT_SMS_SETTINGS.smsRemindersDayOfWeek,
            smsRemindersTime: normalizeTimeInputValue(
              data.smsRemindersTime,
              DEFAULT_SMS_SETTINGS.smsRemindersTime,
            ),
          });
        }
      } catch (error) {
        console.error('Failed to fetch settings:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSettings();
  }, []);

  const handleSave = async (): Promise<boolean> => {
    const selectedDays = DAYS_OF_WEEK.filter((day) => settings.availableDays.includes(day));
    for (const day of selectedDays) {
      if (!isValidGameTimeRange(settings.dayGameTimes[day])) {
        setMessage({ text: `End time must be after start time for ${day}.`, type: 'error' });
        return false;
      }
    }

    setIsSaving(true);
    setMessage({ text: '', type: '' });

    const submit = async () => {
      const sanitizedDayGameTimes = {} as NormalizedDayGameTimes;
      for (const day of DAYS_OF_WEEK) {
        const range: GameTimeRange = settings.dayGameTimes[day];
        sanitizedDayGameTimes[day] = isValidGameTimeRange(range)
          ? {
              startTime: normalizeTimeInputValue(range.startTime, DEFAULT_GAME_TIME_RANGE.startTime),
              endTime: normalizeTimeInputValue(range.endTime, DEFAULT_GAME_TIME_RANGE.endTime),
            }
          : { ...DEFAULT_GAME_TIME_RANGE };
      }

      const payload: Settings & { adminPassword?: string } = {
        ...settings,
        dayGameTimes: sanitizedDayGameTimes,
      };
      payload.signupOpenTime = normalizeTimeInputValue(
        payload.signupOpenTime,
        DEFAULT_SIGNUP_SETTINGS.signupOpenTime
      );
      payload.signupCloseTime = normalizeTimeInputValue(
        payload.signupCloseTime,
        DEFAULT_SIGNUP_SETTINGS.signupCloseTime
      );
      payload.smsRemindersTime = normalizeTimeInputValue(
        payload.smsRemindersTime,
        DEFAULT_SMS_SETTINGS.smsRemindersTime,
      );
      if (adminPassword) {
        payload.adminPassword = adminPassword;
      }

      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        throw new Error('UNAUTHORIZED');
      }

      if (response.ok) {
        setMessage({ text: 'Settings saved successfully!', type: 'success' });
        setAdminPassword('');
      } else {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save settings');
      }
    };

    try {
      try {
        await submit();
        return true;
      } catch (error: unknown) {
        if (error instanceof Error && error.message === 'UNAUTHORIZED') {
          return await requireAdmin(submit);
        }
        throw error;
      }
    } catch (error: unknown) {
      setMessage({
        text: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailableDay = (day: string) => {
    setSettings((prev) => {
      const currentDays = [...prev.availableDays];
      if (currentDays.includes(day)) {
        return { ...prev, availableDays: currentDays.filter((d) => d !== day) };
      }
      return { ...prev, availableDays: [...currentDays, day] };
    });
  };

  const handleDayGameTimeChange = (
    day: DayOfWeekName,
    field: 'startTime' | 'endTime',
    value: string,
  ) => {
    setSettings((prev) => ({
      ...prev,
      dayGameTimes: {
        ...prev.dayGameTimes,
        [day]: {
          ...prev.dayGameTimes[day],
          [field]: value,
        },
      },
    }));
  };

  const selectedDays = DAYS_OF_WEEK.filter((day) => settings.availableDays.includes(day));

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="h-10 w-48 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-64 varsity-card animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-3 border-b-2 border-[#191D23]">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191D23]">
          Site Settings
        </h1>
        <p className="text-xs sm:text-sm text-[#525866] mt-0.5">
          Configure weekly signup windows and admin controls.
        </p>
      </div>

      {message.text && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-[10px] border-[1.5px] border-[#191D23] shadow-[2px_2px_0_#191D23] text-sm font-semibold ${
            message.type === 'success'
              ? 'bg-[#DCFCE7] text-[#14532D]'
              : 'bg-[#FEE2E2] text-[#7F1D1D]'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="varsity-card p-5 sm:p-6 space-y-6">
        <h2 className="font-display text-xl font-extrabold text-[#191D23] pb-2 border-b border-[#E5DEC9]">
          Signup Configuration
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="signup-open-day" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
              Signups Open Day
            </label>
            <select
              id="signup-open-day"
              value={settings.signupOpenDayOfWeek}
              onChange={(e) => setSettings({ ...settings, signupOpenDayOfWeek: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            >
              {DAYS_OF_WEEK.map((day, idx) => (
                <option key={day} value={idx}>{day}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-open-time" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
              Signups Open Time (EST)
            </label>
            <input
              id="signup-open-time"
              type="time"
              value={settings.signupOpenTime}
              onChange={(e) => setSettings({ ...settings, signupOpenTime: e.target.value })}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] font-mono text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="signup-close-day" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
              Signups Close Day
            </label>
            <select
              id="signup-close-day"
              value={settings.signupCloseDayOfWeek}
              onChange={(e) => setSettings({ ...settings, signupCloseDayOfWeek: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            >
              {DAYS_OF_WEEK.map((day, idx) => (
                <option key={day} value={idx}>{day}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-close-time" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
              Signups Close Time (EST)
            </label>
            <input
              id="signup-close-time"
              type="time"
              value={settings.signupCloseTime}
              onChange={(e) => setSettings({ ...settings, signupCloseTime: e.target.value })}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] font-mono text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E5DEC9]">
          <p id="available-days-label" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
            Available Days (Target Play Days)
          </p>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map((day) => {
              const isActive = settings.availableDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={isActive}
                  aria-describedby="available-days-label"
                  onClick={() => handleToggleAvailableDay(day)}
                  className={`px-3.5 py-2 border-[1.5px] border-[#191D23] rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1D4ED8] text-white shadow-[2px_2px_0_#191D23]'
                      : 'bg-[#FAF7F2] text-[#191D23] hover:bg-[#F1ECE1]'
                  }`}
                >
                  {isActive && <Check className="w-3.5 h-3.5" />}
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E5DEC9]">
          <div>
            <p className="block text-xs font-bold uppercase tracking-wider text-[#525866]">Game Times (EST)</p>
            <p className="text-xs text-[#525866] mt-0.5">Configure the start and end time shown on weekly signups and exports for each active play day.</p>
          </div>
          {selectedDays.length === 0 ? (
            <p className="text-xs text-[#525866]">Select at least one available day above to configure game times.</p>
          ) : (
            <div className="space-y-2.5">
              {selectedDays.map((day) => {
                const range = settings.dayGameTimes[day];
                const hasRangeError = Boolean(range.startTime && range.endTime && !isValidGameTimeRange(range));
                return (
                  <div
                    key={day}
                    className="rounded-md border-[1.5px] border-[#191D23]/60 bg-[#F1ECE1]/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="font-display font-bold text-[#191D23]">{day}</div>
                      {hasRangeError && (
                        <p className="text-xs font-semibold text-[#DC2626]">End time must be after start time.</p>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`game-start-${day.toLowerCase()}`} className="text-xs font-bold uppercase tracking-wider text-[#525866] whitespace-nowrap">
                          <span className="sr-only">{day} </span>Start Time
                        </label>
                        <input
                          id={`game-start-${day.toLowerCase()}`}
                          type="time"
                          value={range.startTime}
                          onChange={(e) => handleDayGameTimeChange(day, 'startTime', e.target.value)}
                          className="px-3 py-1.5 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] font-mono text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label htmlFor={`game-end-${day.toLowerCase()}`} className="text-xs font-bold uppercase tracking-wider text-[#525866] whitespace-nowrap">
                          <span className="sr-only">{day} </span>End Time
                        </label>
                        <input
                          id={`game-end-${day.toLowerCase()}`}
                          type="time"
                          value={range.endTime}
                          onChange={(e) => handleDayGameTimeChange(day, 'endTime', e.target.value)}
                          className="px-3 py-1.5 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] font-mono text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <SmsRemindersSettingsCard
        smsRemindersEnabled={settings.smsRemindersEnabled}
        smsRemindersDayOfWeek={settings.smsRemindersDayOfWeek}
        smsRemindersTime={settings.smsRemindersTime}
        onEnabledChange={(smsRemindersEnabled) =>
          setSettings((prev) => ({ ...prev, smsRemindersEnabled }))
        }
        onDayChange={(smsRemindersDayOfWeek) =>
          setSettings((prev) => ({ ...prev, smsRemindersDayOfWeek }))
        }
        onTimeChange={(smsRemindersTime) =>
          setSettings((prev) => ({ ...prev, smsRemindersTime }))
        }
      />

      <div className="varsity-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl font-extrabold text-[#191D23] pb-2 border-b border-[#E5DEC9]">
          Admin Controls
        </h2>

        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
            Change Admin Password
          </label>
          <input
            id="admin-password"
            type="password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            className="w-full max-w-sm px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
          />
          <p className="text-xs text-[#525866] pt-1">
            You will be prompted for your current admin password when saving changes.
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            void handleSave();
          }}
          disabled={isSaving}
          className="varsity-btn px-6 py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold rounded-md cursor-pointer disabled:opacity-50"
        >
          {isSaving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>
    </div>
  );
}
