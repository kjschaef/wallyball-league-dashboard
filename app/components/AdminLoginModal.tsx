'use client';

import { useEffect, useId, useRef, useState } from 'react';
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

  const dialogRef = useRef<HTMLDialogElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const closingFromCodeRef = useRef(false);
  const titleId = useId();
  const errorId = useId();

  const closeDialogElement = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closingFromCodeRef.current = true;
    if (typeof dialog.close === 'function') {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    closingFromCodeRef.current = false;
    const dialog = dialogRef.current;
    const input = passwordInputRef.current;

    // Set DOM autofocus property before showModal() so the browser's native
    // modal focusing steps target the password field directly (without touching
    // the header Close button first) while avoiding JSX `autoFocus` lint errors.
    if (input) {
      input.autofocus = true;
    }

    if (dialog && !dialog.open && !dialog.hasAttribute('open')) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }

    // Explicit focus ensures focus moves in JSDOM and across reopen transitions.
    input?.focus();

    return () => {
      if (!dialog) return;
      closingFromCodeRef.current = true;
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDismiss = () => {
    if (isSubmitting) return;
    setError('');
    closeDialogElement();
    onClose();
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    handleDismiss();
  };

  const handleDialogClose = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (closingFromCodeRef.current || e.currentTarget.open) return;
    setError('');
    onClose();
  };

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
        closeDialogElement();
        await onSuccess();
      } else {
        const data = await response.json();
        setError(data.error || 'Invalid password');
        passwordInputRef.current?.focus();
      }
    } catch {
      setError('An error occurred. Please try again.');
      passwordInputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClose={handleDialogClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md p-0 bg-white border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] rounded-[12px] overflow-hidden text-[#191D23] backdrop:bg-[#191D23]/65 backdrop:backdrop-blur-[1px] pointer-events-auto"
    >
      <div className="bg-[#191D23] text-white px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
          <h1 id={titleId} className="font-display text-lg font-extrabold">
            Admin Authentication Required
          </h1>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          disabled={isSubmitting}
          className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-50"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-[#525866]">
            Admin Password
          </label>
          <input
            ref={passwordInputRef}
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="w-full px-3 py-2 border-[1.5px] border-[#191D23] rounded-md bg-[#FAF7F2] text-sm text-[#191D23] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            placeholder="Enter admin password"
          />
        </div>

        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-red-800 bg-red-50 border border-red-300 rounded px-3 py-2 text-xs font-semibold"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleDismiss}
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
    </dialog>
  );
}
