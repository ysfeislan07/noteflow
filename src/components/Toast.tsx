import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check } from 'lucide-react';

export interface ToastState {
  message: string;
  variant?: 'success' | 'error';
}

interface ToastProps {
  toast: ToastState | null;
}

export function Toast({ toast }: ToastProps) {
  const isError = toast?.variant === 'error';

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-lg border bg-[var(--nf-surface)] px-3.5 py-2.5 text-xs font-medium shadow-lg ${
            isError
              ? 'border-red-500/40 text-red-500'
              : 'border-[var(--nf-border)] text-[var(--nf-text)]'
          }`}
        >
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
              isError
                ? 'bg-red-500/20 text-red-500'
                : 'bg-[#6366F1]/20 text-[#6366F1]'
            }`}
          >
            {isError ? (
              <AlertCircle className="h-3 w-3" />
            ) : (
              <Check className="h-3 w-3" />
            )}
          </span>
          <span className="truncate">{toast.message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
