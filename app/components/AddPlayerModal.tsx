'use client';

import { useState } from 'react';
import { X } from 'lucide-react';

export interface PlayerData {
  name: string;
  startYear: number | null;
  phoneNumber: string | null;
  smsOptIn: boolean;
}

interface AddPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PlayerData) => Promise<void>;
}

export function AddPlayerModal({ isOpen, onClose, onSubmit }: AddPlayerModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const startYear = formData.get('startYear') as string;
    const phoneNumber = (formData.get('phoneNumber') as string) || '';
    const smsOptIn = formData.get('smsOptIn') === 'on';

    const playerData: PlayerData = {
      name,
      startYear: startYear ? parseInt(startYear, 10) : null,
      phoneNumber: phoneNumber.trim() || null,
      smsOptIn,
    };

    try {
      await onSubmit(playerData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#191D23]/65 backdrop-blur-[1px] flex justify-center items-center z-50 p-4">
      <div className="bg-white border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] rounded-[12px] p-6 w-full max-w-md relative">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1 rounded-md text-[#525866] hover:bg-[#F1ECE1] hover:text-[#191D23] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="font-display text-xl font-extrabold text-[#191D23] mb-1">
          Add New Player
        </h2>
        <p className="text-xs text-[#525866] mb-4">
          Add a player to the CFA Wallyball league roster.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name" className="block text-sm font-semibold text-[#191D23]">
              Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23]/40 rounded-md bg-white text-[#191D23] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="Enter player name"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="startYear" className="block text-sm font-semibold text-[#191D23]">
              Start Year (Optional)
            </label>
            <input
              id="startYear"
              name="startYear"
              type="number"
              min="1900"
              max="2100"
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23]/40 rounded-md bg-white text-[#191D23] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="e.g., 2024"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="phoneNumber" className="block text-sm font-semibold text-[#191D23]">
              Phone Number (Optional)
            </label>
            <input
              id="phoneNumber"
              name="phoneNumber"
              type="tel"
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23]/40 rounded-md bg-white text-[#191D23] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="+1 555-123-4567"
            />
          </div>
          <div className="flex items-center space-x-2 pt-1">
            <input
              id="smsOptIn"
              name="smsOptIn"
              type="checkbox"
              className="h-4 w-4 rounded border-[#191D23]/40 text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            <label htmlFor="smsOptIn" className="text-sm font-semibold text-[#191D23] cursor-pointer">
              Opt in to weekly SMS RSVP reminders
            </label>
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 border-[1.5px] border-[#191D23] bg-white text-[#191D23] font-semibold rounded-md hover:bg-[#F1ECE1] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 bg-[#1D4ED8] text-white font-bold rounded-md varsity-btn hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isSubmitting ? 'Adding...' : 'Add Player'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
