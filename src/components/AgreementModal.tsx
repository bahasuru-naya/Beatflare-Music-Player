import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import {
  AGREEMENT_ACCEPTANCE_COPY,
  AGREEMENT_CLAUSES,
  AGREEMENT_INTRO,
  AGREEMENT_TITLE,
  AGREEMENT_VERSION,
  type AgreementState,
} from '../data/agreement';

interface AgreementModalProps {
  open: boolean;
  reviewOnly?: boolean;
  existingState?: AgreementState | null;
  onAgree: () => void;
  onDecline: () => void;
  onClose: () => void;
}

export function AgreementModal({
  open,
  reviewOnly = false,
  existingState,
  onAgree,
  onDecline,
  onClose,
}: AgreementModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={reviewOnly ? onClose : onDecline}
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/65 p-3 backdrop-blur-md sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bf-agreement-title"
            className="bf-panel relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-2xl"
          >
            {/* Header */}
            <div
              className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6"
              style={{ borderColor: 'var(--bf-border)' }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-sm"
                  style={{
                    background: 'var(--bf-accent)',
                    color: 'var(--bf-accent-text)',
                  }}
                >
                  {existingState?.accepted ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
                </span>
                <div className="min-w-0">
                  <h2 id="bf-agreement-title" className="text-base font-extrabold leading-snug sm:text-lg">
                    {AGREEMENT_TITLE}
                  </h2>
                  <p className="text-xs font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                    Version {AGREEMENT_VERSION}
                    {existingState?.accepted && existingState.version === AGREEMENT_VERSION
                      ? ` · Accepted on ${new Date(existingState.timestamp).toLocaleString()}`
                      : existingState && !existingState.accepted
                      ? ` · Declined on ${new Date(existingState.timestamp).toLocaleString()}`
                      : ' · Required before accessing external discovery & import'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={reviewOnly ? onClose : onDecline}
                aria-label="Close agreement dialog"
                className="bf-subcard flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="bf-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm sm:px-6">
              <p className="font-bold">{AGREEMENT_INTRO}</p>

              <div className="space-y-2.5">
                {AGREEMENT_CLAUSES.map((clause) => (
                  <div
                    key={clause}
                    className="bf-subcard rounded-2xl px-4 py-3 text-xs font-medium leading-relaxed sm:text-[13px]"
                  >
                    {clause}
                  </div>
                ))}
              </div>

              <div
                className="rounded-2xl border p-4 text-xs font-semibold leading-relaxed sm:text-[13px]"
                style={{
                  background: 'var(--bf-badge-bg)',
                  borderColor: 'var(--bf-accent)',
                }}
              >
                <p className="mb-1 text-xs font-extrabold uppercase tracking-wide">Acceptance</p>
                <p>{AGREEMENT_ACCEPTANCE_COPY}</p>
              </div>
            </div>

            {/* Actions */}
            <div
              className="flex flex-wrap items-center justify-end gap-2.5 border-t px-5 py-3.5 sm:px-6"
              style={{ borderColor: 'var(--bf-border)' }}
            >
              {reviewOnly ? (
                <>
                  {(!existingState?.accepted || existingState.version !== AGREEMENT_VERSION) && (
                    <button
                      type="button"
                      onClick={onAgree}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.02] active:scale-95"
                      style={{
                        background: 'var(--bf-accent)',
                        color: 'var(--bf-accent-text)',
                      }}
                    >
                      <CheckCircle2 size={16} />
                      I Agree
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="bf-subcard cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold"
                  >
                    Close
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onDecline}
                    className="bf-subcard min-h-[44px] flex-1 cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold transition-colors hover:bg-red-500/10 sm:flex-none"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={onAgree}
                    className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.02] active:scale-95 sm:flex-none"
                    style={{
                      background: 'var(--bf-accent)',
                      color: 'var(--bf-accent-text)',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    I Agree
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
