import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Lock, X, ArrowRight, Sparkles } from 'lucide-react';

interface AuthPromptModalProps {
  isOpen: boolean;
  reason: string;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export const AuthPromptModal: React.FC<AuthPromptModalProps> = ({
  isOpen,
  reason,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-prompt-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#12151E] rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-white/15 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 dark:bg-teal-400/15 dark:border-teal-400/30 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 id="auth-prompt-title" className="text-base font-bold text-slate-950 dark:text-white">
                Sign in to unlock this feature
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Free 90-second household setup
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#0B0D13] p-3.5 rounded-xl border border-slate-200 dark:border-white/10 flex items-start gap-2.5">
          <Lock className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <span>{reason}</span>
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <Link
            to="/register"
            className="flex-1 py-2.5 px-4 rounded-lg bg-slate-900 text-white hover:bg-teal-600 dark:bg-white dark:text-slate-950 dark:hover:bg-teal-300 text-sm font-semibold flex items-center justify-center gap-1.5 transition"
          >
            Create Free Account
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/login"
            className="py-2.5 px-4 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 text-sm font-semibold dark:hover:bg-white/[0.06] flex items-center justify-center transition"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AuthPromptModal;
