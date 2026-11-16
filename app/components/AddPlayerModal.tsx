'use client';

import { useState } from 'react';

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
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <h2 className="text-xl font-bold mb-4">Add New Player</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="name" className="block text-sm font-medium text-gray-700">
              Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="w-full p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter player name"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="startYear" className="block text-sm font-medium text-gray-700">
              Start Year (Optional)
            </label>
            <input
              id="startYear"
              name="startYear"
              type="number"
              min="1900"
              max="2100"
              className="w-full p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g., 2024"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="phoneNumber" className="block text-sm font-medium text-gray-700">
              Phone Number (Optional)
            </label>
            <input
              id="phoneNumber"
              name="phoneNumber"
              type="tel"
              className="w-full p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="+1 555-123-4567"
            />
          </div>
          <div className="flex items-center space-x-2 pt-1">
            <input
              id="smsOptIn"
              name="smsOptIn"
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="smsOptIn" className="text-sm font-medium text-gray-700 cursor-pointer">
              Opt in to weekly SMS RSVP reminders
            </label>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              {isSubmitting ? 'Adding...' : 'Add Player'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
