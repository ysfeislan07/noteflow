import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Info, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect } from 'react';

interface QrSyncModalProps {
  isOpen: boolean;
  workspaceKey: string;
  onClose: () => void;
  onCopySyncLink: (syncUrl: string) => void;
}

export function QrSyncModal({
  isOpen,
  workspaceKey,
  onClose,
  onCopySyncLink,
}: QrSyncModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const syncUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?sync=${encodeURIComponent(workspaceKey)}`
      : `?sync=${encodeURIComponent(workspaceKey)}`;

  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="qr-sync-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <motion.div
            key="qr-sync-card"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-sync-title"
            className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-[var(--nf-border)] bg-[var(--nf-surface)] p-5 shadow-2xl sm:p-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6366F1]/15 text-[#6366F1]">
                  <Smartphone className="h-4 w-4" />
                </span>
                <h2
                  id="qr-sync-title"
                  className="text-sm font-semibold text-[var(--nf-text)]"
                >
                  Sync Other Device
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal QR"
                className="rounded-md p-1 text-[var(--nf-subtle)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* QR Code */}
            <div className="mt-5 flex flex-col items-center">
              <div className="rounded-xl border border-[var(--nf-border)] bg-white p-3.5 shadow-sm">
                <QRCodeSVG
                  value={syncUrl}
                  size={176}
                  bgColor="#FFFFFF"
                  fgColor="#0A0A0C"
                  level="M"
                />
              </div>

              <p className="mt-4 text-center text-xs leading-relaxed text-[var(--nf-muted)]">
                Scan QR atau salin link untuk langsung menyinkronkan catatan ini
                di perangkat lain.
              </p>
            </div>

            {/* Localhost Notice */}
            {isLocalhost && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--nf-border)] bg-[var(--nf-bg)] p-3 text-[11px] leading-relaxed text-[var(--nf-muted)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
                <span>
                  Saat mengakses lewat{' '}
                  <code className="text-[var(--nf-text)]">localhost</code>,
                  pastikan perangkat lain berada di Wi-Fi yang sama dan buka
                  menggunakan IP lokal jaringan (mis.{' '}
                  <code className="text-[var(--nf-text)]">
                    192.168.x.x:5173
                  </code>
                  ) atau domain deploy.
                </span>
              </div>
            )}

            {/* Copy Sync Link */}
            <button
              type="button"
              onClick={() => onCopySyncLink(syncUrl)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#5558E6] active:scale-[0.99]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Salin Link Sync</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
