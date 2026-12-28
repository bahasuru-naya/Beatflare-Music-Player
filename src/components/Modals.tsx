import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  ExternalLink,
  Image as ImageIcon,
  Info,
  ListMusic,
  Loader2,
  PartyPopper,
  Sparkles,
  Trash2,
  X,
  XCircle,
  Waves,
} from 'lucide-react';

interface BaseModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon: React.ReactNode;
  accentColor?: string;
  accentText?: string;
  children: React.ReactNode;
}

function ModalShell({
  open,
  onClose,
  title,
  icon,
  accentColor = 'var(--bf-accent)',
  accentText = 'var(--bf-accent-text)',
  children,
}: BaseModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="bf-panel relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-x-hidden overflow-y-auto rounded-3xl p-4 shadow-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-sm"
                  style={{ background: accentColor, color: accentText }}
                >
                  {icon}
                </span>
                <h3 className="min-w-0 text-base font-extrabold leading-tight sm:text-lg">{title}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="bf-subcard flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
              >
                <X size={16} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AlbumArtModal({
  open,
  onClose,
  imageUrl,
  songTitle,
  hasEmbeddedArt,
}: {
  open: boolean;
  onClose: () => void;
  imageUrl: string;
  songTitle: string;
  hasEmbeddedArt: boolean;
}) {
  return (
    <ModalShell open={open} onClose={onClose} title="Album Art" icon={<ImageIcon size={20} />}>
      <div className="flex flex-col items-center gap-4">
        <div
          className="flex aspect-square w-full max-w-[280px] items-center justify-center overflow-hidden rounded-2xl border shadow-xl"
          style={{
            background: '#0d1018',
            borderColor: 'var(--bf-border)',
          }}
        >
          <img
            src={imageUrl}
            alt={songTitle || 'Album art'}
            className={`h-full w-full ${hasEmbeddedArt ? 'object-cover' : 'object-contain p-10'}`}
          />
        </div>
        <p
          className="text-center text-sm font-semibold"
          style={{ color: 'var(--bf-text-muted)' }}
        >
          {songTitle
            ? hasEmbeddedArt
              ? songTitle
              : `No embedded artwork found for "${songTitle}"`
            : 'Add songs to your queue to inspect album artwork.'}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-full py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.01] active:scale-[0.98]"
          style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
        >
          Close
        </button>
      </div>
    </ModalShell>
  );
}

export function PartyWarningModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Party Mode Warning (Experimental)"
      icon={<PartyPopper size={20} />}
      accentColor="#e11d48"
      accentText="#ffffff"
    >
      <p className="mb-4 text-sm font-medium leading-relaxed" style={{ color: 'var(--bf-text-muted)' }}>
        <strong style={{ color: 'var(--bf-text)' }}>Party Mode (Experimental)</strong> rapidly shifts UI colors{' '}
        <strong style={{ color: 'var(--bf-text)' }}>while music is playing</strong> and fires confetti bursts. Visual timing and effects are still experimental and may cause discomfort for users sensitive to flashing colors or motion.
      </p>
      <a
        href="https://www.epilepsy.com/what-is-epilepsy/seizure-triggers/photosensitivity"
        target="_blank"
        rel="noopener noreferrer"
        className="mb-5 inline-flex items-center gap-1 text-xs font-bold underline"
        style={{ color: 'var(--bf-accent)' }}
      >
        Learn about photosensitivity safety <ExternalLink size={12} />
      </a>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 cursor-pointer rounded-full bg-rose-600 py-2.5 text-sm font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] hover:bg-rose-500 active:scale-95"
        >
          Enable Party Mode
        </button>
        <button
          type="button"
          onClick={onClose}
          className="bf-subcard flex-1 cursor-pointer rounded-full py-2.5 text-sm font-bold"
        >
          Cancel
        </button>
      </div>
    </ModalShell>
  );
}

export function ClearPlaylistModal({
  open,
  onClose,
  onConfirm,
  count,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  count: number;
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Clear Queue?"
      icon={<Trash2 size={20} />}
      accentColor="#dc2626"
      accentText="#ffffff"
    >
      <p className="mb-5 text-sm font-medium leading-relaxed" style={{ color: 'var(--bf-text-muted)' }}>
        Remove all <strong style={{ color: 'var(--bf-text)' }}>{count}</strong>{' '}
        {count === 1 ? 'song' : 'songs'} from your queue? This clears the saved IndexedDB list and cannot be undone.
      </p>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 cursor-pointer rounded-full bg-red-600 py-2.5 text-sm font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] hover:bg-red-500 active:scale-95"
        >
          Clear Queue
        </button>
        <button
          type="button"
          onClick={onClose}
          className="bf-subcard flex-1 cursor-pointer rounded-full py-2.5 text-sm font-bold"
        >
          Cancel
        </button>
      </div>
    </ModalShell>
  );
}

export function ErrorModal({
  open,
  message,
  onClose,
}: {
  open: boolean;
  message: string;
  onClose: () => void;
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Something went wrong"
      icon={<XCircle size={20} />}
      accentColor="#dc2626"
      accentText="#ffffff"
    >
      <p className="mb-5 text-sm font-medium leading-relaxed" style={{ color: 'var(--bf-text-muted)' }}>
        {message}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="w-full cursor-pointer rounded-full py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.01] active:scale-95"
        style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
      >
        OK
      </button>
    </ModalShell>
  );
}

export function InfoModal({
  open,
  title,
  body,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  onClose: () => void;
}) {
  return (
    <ModalShell open={open} onClose={onClose} title={title} icon={<Info size={20} />}>
      <div className="bf-subcard mb-5 whitespace-pre-line rounded-2xl p-4 text-sm font-medium leading-relaxed">
        {body}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="w-full cursor-pointer rounded-full py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.01] active:scale-95"
        style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
      >
        Got it
      </button>
    </ModalShell>
  );
}

const VERSION_CHANGES = [
  {
    icon: <Sparkles size={16} />,
    title: 'A modern rebuild',
    description: 'The legacy HTML/CSS/JS app is now modular React 19 and TypeScript.',
  },
  {
    icon: <Waves size={16} />,
    title: 'Six live visualizers & PiP',
    description: 'Three new canvas modes, fullscreen viewing, and floating Picture-in-Picture.',
  },
  {
    icon: <ListMusic size={16} />,
    title: 'Queue & mobile upgrades',
    description: 'Search, reorder, IndexedDB restore, and responsive playback controls.',
  },
];

export function VersionUpdateModal({
  open,
  onClose,
  version,
}: {
  open: boolean;
  onClose: () => void;
  version: string;
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`Beatflare Music Player updated to version ${version}`}
      icon={<Disc3 size={20} />}
    >
      <p className="mb-3 text-sm font-medium leading-relaxed" style={{ color: 'var(--bf-text-muted)' }}>
        The legacy player now has a modern interface, more visualizers, and easier mobile controls.
      </p>
      <div className="mb-4 space-y-2">
        {VERSION_CHANGES.map(({ icon, title, description }) => (
          <div key={title} className="bf-subcard flex items-start gap-2.5 rounded-2xl p-2.5">
            <span
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: 'var(--bf-badge-bg)',
                color: 'var(--bf-badge-text)',
              }}
            >
              {icon}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold">{title}</p>
              <p className="text-[11px] font-medium leading-snug" style={{ color: 'var(--bf-text-muted)' }}>
                {description}
              </p>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="w-full cursor-pointer rounded-full py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.01] active:scale-95"
        style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
      >
        Explore version {version}
      </button>
    </ModalShell>
  );
}

export function LoadingOverlay({ open, message }: { open: boolean; message: string }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            className="bf-panel flex flex-col items-center gap-3 rounded-3xl px-8 py-6 text-center shadow-2xl"
          >
            <Loader2 size={32} className="animate-spin" style={{ color: 'var(--bf-accent)' }} />
            <p className="text-sm font-bold">{message}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
