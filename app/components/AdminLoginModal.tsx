'use client';

import { useState } from 'react';
import { X, Lock } from 'lucide-react';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

export function AdminLoginModal({ isOpen, onClose, onSuccess }: AdminLoginModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      if (response.ok) {
        setPassword('');
        await onSuccess();
      } else {
        const data = await response.json();
        setError(data.error || 'Invalid password');
      }
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#191D23]/65 backdrop-blur-[1px] flex justify-center items-center z-[60] p-4">
      <div className="bg-white border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] rounded-[12px] overflow-hidden w-full max-w-md relative">
        <div className="bg-[#191D23] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="font-display text-lg font-extrabold">Admin Authentication Required</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
              Admin Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm text-[#191D23] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="Enter admin password"
            />
          </div>

          {error && (
            <p className="text-red-800 bg-red-50 border border-red-300 rounded px-3 py-2 text-xs font-semibold">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 border-[1.5px] border-[#191D23] bg-white text-[#191D23] text-xs font-bold rounded-md hover:bg-[#F1ECE1] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="varsity-btn px-4 py-2 bg-[#1D4ED8] text-white text-xs font-bold rounded-md hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isSubmitting ? 'Verifying...' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
