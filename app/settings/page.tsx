'use client';

import { useState, useEffect } from 'react';
import { useAdmin } from '../components/AdminProvider';
import { Check } from 'lucide-react';
import {
  DAYS_OF_WEEK,
  DEFAULT_GAME_TIME_RANGE,
  DEFAULT_SIGNUP_SETTINGS,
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
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>({
    ...DEFAULT_SIGNUP_SETTINGS,
    dayGameTimes: normalizeDayGameTimes(DEFAULT_SIGNUP_SETTINGS.dayGameTimes),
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
              DEFAULT_SIGNUP_SETTINGS.signupOpenTime,
            ),
            signupCloseDayOfWeek: data.signupCloseDayOfWeek ?? DEFAULT_SIGNUP_SETTINGS.signupCloseDayOfWeek,
            signupCloseTime: normalizeTimeInputValue(
              data.signupCloseTime,
              DEFAULT_SIGNUP_SETTINGS.signupCloseTime,
            ),
            availableDays: Array.isArray(data.availableDays) ? data.availableDays : DEFAULT_SIGNUP_SETTINGS.availableDays,
            dayGameTimes: normalizeDayGameTimes(data.dayGameTimes),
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
        DEFAULT_SIGNUP_SETTINGS.signupOpenTime,
      );
      payload.signupCloseTime = normalizeTimeInputValue(
        payload.signupCloseTime,
        DEFAULT_SIGNUP_SETTINGS.signupCloseTime,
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
      if (error instanceof Error) {
        setMessage({ text: error.message, type: 'error' });
      } else {
        setMessage({ text: String(error), type: 'error' });
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailableDay = (day: string) => {
    setSettings(prev => {
      const currentDays = [...prev.availableDays];
      if (currentDays.includes(day)) {
         return { ...prev, availableDays: currentDays.filter(d => d !== day) };
      } else {
         return { ...prev, availableDays: [...currentDays, day] };
      }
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

  if (isLoading) return <div className="p-8 text-center text-gray-500">Loading settings...</div>;

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-8">
      <div className="border-b border-gray-200 pb-4">
        <h1 className="text-2xl font-bold text-gray-800">Site Settings</h1>
        <p className="text-gray-500 mt-1">Configure weekly signups and admin controls.</p>
      </div>

      {message.text && (
        <div className={`p-4 rounded-md ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-800">Signup Configuration</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label htmlFor="signup-open-day" className="block text-sm font-medium text-gray-700">Signups Open Day</label>
            <select
              id="signup-open-day"
              value={settings.signupOpenDayOfWeek}
              onChange={(e) => setSettings({...settings, signupOpenDayOfWeek: parseInt(e.target.value)})}
              className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {DAYS_OF_WEEK.map((day, idx) => (
                <option key={day} value={idx}>{day}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="signup-open-time" className="block text-sm font-medium text-gray-700">Signups Open Time (EST)</label>
            <input
              id="signup-open-time"
              type="time"
              value={settings.signupOpenTime}
              onChange={(e) => setSettings({...settings, signupOpenTime: e.target.value})}
              className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label htmlFor="signup-close-day" className="block text-sm font-medium text-gray-700">Signups Close Day</label>
            <select
              id="signup-close-day"
              value={settings.signupCloseDayOfWeek}
              onChange={(e) => setSettings({...settings, signupCloseDayOfWeek: parseInt(e.target.value)})}
              className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {DAYS_OF_WEEK.map((day, idx) => (
                <option key={day} value={idx}>{day}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="signup-close-time" className="block text-sm font-medium text-gray-700">Signups Close Time (EST)</label>
            <input
              id="signup-close-time"
              type="time"
              value={settings.signupCloseTime}
              onChange={(e) => setSettings({...settings, signupCloseTime: e.target.value})}
              className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-gray-100">
          <p id="available-days-label" className="block text-sm font-medium text-gray-700">Available Days (Target Play Days)</p>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map(day => {
              const isActive = settings.availableDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={isActive}
                  aria-describedby="available-days-label"
                  onClick={() => handleToggleAvailableDay(day)}
                  className={`px-4 py-2 border rounded-full flex items-center gap-2 transition-colors
                    ${isActive ? 'bg-blue-50 border-blue-500 text-blue-700' : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'}
                  `}
                >
                  {isActive && <Check className="w-4 h-4" />}
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-gray-100">
          <div>
            <p className="block text-sm font-medium text-gray-700">Game Times (EST)</p>
            <p className="text-xs text-gray-500 mt-0.5">Configure the start and end time shown on weekly signups and exports for each active play day.</p>
          </div>
          {selectedDays.length === 0 ? (
            <p className="text-sm text-gray-500">Select at least one available day above to configure game times.</p>
          ) : (
            <div className="space-y-3">
              {selectedDays.map((day) => {
                const range = settings.dayGameTimes[day];
                const hasRangeError = Boolean(range.startTime && range.endTime && !isValidGameTimeRange(range));
                return (
                  <div
                    key={day}
                    className="rounded-md border border-gray-200 bg-gray-50/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-gray-800">{day}</div>
                      {hasRangeError && (
                        <p className="text-xs text-red-600">End time must be after start time.</p>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`game-start-${day.toLowerCase()}`} className="text-xs font-medium text-gray-600 whitespace-nowrap">
                          <span className="sr-only">{day} </span>Start Time
                        </label>
                        <input
                          id={`game-start-${day.toLowerCase()}`}
                          type="time"
                          value={range.startTime}
                          onChange={(e) => handleDayGameTimeChange(day, 'startTime', e.target.value)}
                          className="p-2 border rounded-md bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label htmlFor={`game-end-${day.toLowerCase()}`} className="text-xs font-medium text-gray-600 whitespace-nowrap">
                          <span className="sr-only">{day} </span>End Time
                        </label>
                        <input
                          id={`game-end-${day.toLowerCase()}`}
                          type="time"
                          value={range.endTime}
                          onChange={(e) => handleDayGameTimeChange(day, 'endTime', e.target.value)}
                          className="p-2 border rounded-md bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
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

      <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-800">Admin Controls</h2>
        
        <div className="space-y-2">
          <label htmlFor="admin-password" className="block text-sm font-medium text-gray-700">Change Admin Password</label>
          <input
            id="admin-password"
            type="password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            className="w-full p-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none max-w-sm"
          />
          <p className="text-sm text-gray-500 pt-1">You will be prompted for your current admin password when saving changes.</p>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            void handleSave();
          }}
          disabled={isSaving}
          className="px-6 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {isSaving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>

    </div>
  );
}
