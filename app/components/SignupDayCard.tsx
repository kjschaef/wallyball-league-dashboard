'use client';

import { format } from 'date-fns';
import { Trash2, Plus, Clock, LogOut } from 'lucide-react';
import { formatGameTimeRange, getGameTimeForDate, type DayGameTimes } from '../lib/signups';

export interface SignupDayItem {
  id: number;
  player_id: number;
  name: string;
  date: string;
  status: 'registered' | 'waitlisted';
  created_at: string;
}

interface SignupDayCardProps {
  dateStr: string;
  signups: SignupDayItem[];
  selectedIdNum: number | null;
  dayGameTimes?: DayGameTimes;
  onSignup: (dateStr: string) => void;
  onDeleteSignup: (signupId: number, successMessage: string) => void;
  onRequestRemoveSignup: (signup: { id: number; name: string }) => void;
}

export function SignupDayCard({
  dateStr,
  signups,
  selectedIdNum,
  dayGameTimes,
  onSignup,
  onDeleteSignup,
  onRequestRemoveSignup,
}: SignupDayCardProps) {
  const registered = signups.filter((s) => s.status === 'registered');
  const waitlisted = signups.filter((s) => s.status === 'waitlisted');
  const isFull = registered.length >= 6;
  const dateObj = new Date(dateStr + 'T12:00:00');
  const gameTime = formatGameTimeRange(getGameTimeForDate(dateStr, dayGameTimes));

  const myReg = selectedIdNum !== null
    ? registered.find((s) => s.player_id === selectedIdNum)
    : undefined;
  const myWait = selectedIdNum !== null
    ? waitlisted.find((s) => s.player_id === selectedIdNum)
    : undefined;

  const renderCourtSlot = (signup: SignupDayItem | undefined, slotNumber: number) => {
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
              ? onDeleteSignup(signup.id, `Removed ${signup.name}`)
              : onRequestRemoveSignup({ id: signup.id, name: signup.name })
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

  const leftSlots = [0, 1, 2].map((i) => renderCourtSlot(registered[i], i + 1));
  const rightSlots = [3, 4, 5].map((i) => renderCourtSlot(registered[i], i + 1));

  return (
    <div className="varsity-card p-4 flex flex-col justify-between gap-4">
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
                        ? onDeleteSignup(signup.id, `Removed ${signup.name} from waitlist`)
                        : onRequestRemoveSignup({ id: signup.id, name: signup.name })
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
          onClick={() => onDeleteSignup(myReg.id, `Removed ${myReg.name}`)}
          className="varsity-btn w-full py-2 px-3 rounded-md text-xs font-bold bg-[#FAF7F2] text-[#DC2626] hover:bg-red-50 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave Spot</span>
        </button>
      ) : myWait ? (
        <button
          type="button"
          onClick={() => onDeleteSignup(myWait.id, `Removed ${myWait.name} from waitlist`)}
          className="varsity-btn w-full py-2 px-3 rounded-md text-xs font-bold bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave Waitlist</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSignup(dateStr)}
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
}
