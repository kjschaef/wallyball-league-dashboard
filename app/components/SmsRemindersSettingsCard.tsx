'use client';

import { DAYS_OF_WEEK } from '../lib/signups';

interface SmsRemindersSettingsCardProps {
  smsRemindersEnabled: boolean;
  smsRemindersDayOfWeek: number;
  smsRemindersTime: string;
  onEnabledChange: (enabled: boolean) => void;
  onDayChange: (dayOfWeek: number) => void;
  onTimeChange: (time: string) => void;
}

export function SmsRemindersSettingsCard({
  smsRemindersEnabled,
  smsRemindersDayOfWeek,
  smsRemindersTime,
  onEnabledChange,
  onDayChange,
  onTimeChange,
}: SmsRemindersSettingsCardProps) {
  return (
    <div className="varsity-card p-5 sm:p-6 space-y-5">
      <h2 className="font-display text-xl font-extrabold text-[#191D23] pb-2 border-b border-[#E5DEC9]">
        SMS Reminders Configuration
      </h2>

      <div className="flex items-center space-x-3">
        <input
          id="sms-reminders-enabled"
          type="checkbox"
          checked={smsRemindersEnabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
          className="h-4 w-4 text-[#1D4ED8] focus:ring-[#1D4ED8] border-[#191D23] rounded"
        />
        <label
          htmlFor="sms-reminders-enabled"
          className="text-sm font-semibold text-[#191D23] cursor-pointer"
        >
          Enable Automatic Weekly SMS Reminders
        </label>
      </div>

      {smsRemindersEnabled && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[#E5DEC9]">
          <div className="space-y-1.5">
            <label
              htmlFor="sms-reminders-day"
              className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
            >
              Send Reminders On
            </label>
            <select
              id="sms-reminders-day"
              value={smsRemindersDayOfWeek}
              onChange={(e) => onDayChange(parseInt(e.target.value, 10))}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            >
              {DAYS_OF_WEEK.map((day, idx) => (
                <option key={day} value={idx}>
                  {day}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sms-reminders-time"
              className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
            >
              Send Reminders Time (EST)
            </label>
            <input
              id="sms-reminders-time"
              type="time"
              value={smsRemindersTime}
              onChange={(e) => onTimeChange(e.target.value)}
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] font-mono text-sm font-semibold text-[#191D23] focus:ring-2 focus:ring-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
