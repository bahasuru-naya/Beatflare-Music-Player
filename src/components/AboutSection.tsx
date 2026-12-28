import { motion } from 'framer-motion';
import { APP_VERSION } from '../data/appInfo';
import {
  Disc3,
  ExternalLink,
  FolderOpen,
  Github,
  Linkedin,
  ListMusic,
  Mail,
  Palette,
  PartyPopper,
  PictureInPicture2,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';

const FEATURES = [
  { icon: Disc3, text: 'Play, pause, skip, shuffle & repeat' },
  { icon: FolderOpen, text: 'Import files, folders & drag-and-drop' },
  { icon: Palette, text: '10 color themes + Light & Dark mode' },
  { icon: PictureInPicture2, text: 'Picture-in-Picture floating mini player' },
  { icon: Sliders, text: '10-band EQ, speed, pitch, pan & filters' },
  { icon: Sparkles, text: '6 live audio-reactive visualizers' },
  { icon: ListMusic, text: '.beatflarelist & IndexedDB Saved Playlists' },
  { icon: PartyPopper, text: 'Audio-reactive Party Mode with confetti (Experimental)' },
];

export function AboutSection({
  onReviewAgreement,
}: {
  onReviewAgreement?: () => void;
}) {
  return (
    <div className="bf-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
      <div className="grid min-h-max flex-none gap-2.5 lg:min-h-0 lg:flex-1 lg:grid-cols-[0.88fr_1.12fr]">
        {/* Creator Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="bf-panel bf-theme-transition flex flex-col items-center justify-center rounded-2xl p-5 text-center sm:p-6"
        >
          <span
            className="mb-3 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide"
            style={{
              background: 'var(--bf-badge-bg)',
              color: 'var(--bf-badge-text)',
            }}
          >
            About Creator
          </span>

          <div
            className="mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 bg-white shadow-xl sm:h-28 sm:w-28"
            style={{ borderColor: 'var(--bf-accent)' }}
          >
            <img
              src={`${import.meta.env.BASE_URL}images/logo.jpg`}
              alt="Bahasuru Nayanakantha"
              className="h-full w-full object-cover object-top"
            />
          </div>

          <h2 className="text-2xl font-extrabold tracking-tight">
            Bahasuru Nayanakantha
          </h2>
          <p
            className="mt-2.5 max-w-md text-sm font-medium leading-relaxed"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            A passionate developer and music enthusiast dedicated to crafting seamless digital experiences. Built with love, blending a sleek modern UI with real-time Web Audio effects so every beat feels alive.
          </p>

          <div className="mt-6 flex items-center gap-3">
            {[
              {
                href: 'https://www.linkedin.com/in/bahasuru-nayanakantha/',
                label: 'LinkedIn',
                icon: Linkedin,
              },
              {
                href: 'https://github.com/bahasuru-naya',
                label: 'GitHub',
                icon: Github,
              },
              {
                href: 'mailto:bahasuru_nayanakantha@hotmail.com',
                label: 'Email',
                icon: Mail,
              },
            ].map(({ href, label, icon: Icon }) => (
              <a
                key={label}
                href={href}
                target={href.startsWith('http') ? '_blank' : undefined}
                rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
                aria-label={label}
                title={label}
                className="bf-subcard flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:-translate-y-0.5 hover:scale-105"
              >
                <Icon size={18} />
              </a>
            ))}
          </div>
        </motion.div>

        {/* Project Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="bf-panel bf-theme-transition flex flex-col justify-between rounded-2xl p-5 sm:p-6"
        >
          <div>
            <div className="mb-3 flex items-center gap-3.5">
              <div
                className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-0 bg-black p-2.5"
              >
                <img
                  src={`${import.meta.env.BASE_URL}images/art.png`}
                  alt="Beatflare logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h2 className="text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
                  Beatflare Music Player
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p
                    className="text-xs font-bold"
                    style={{ color: 'var(--bf-text-muted)' }}
                  >
                    Open-source · Licensed under GNU GPL-3.0
                  </p>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                    style={{
                      background: 'var(--bf-badge-bg)',
                      color: 'var(--bf-badge-text)',
                    }}
                  >
                    v{APP_VERSION}
                  </span>
                </div>
              </div>
            </div>

            <p
              className="mb-3.5 text-sm font-medium leading-relaxed"
              style={{ color: 'var(--bf-text-muted)' }}
            >
              Free, open-source music player running completely locally in your browser. Zero tracking, instant bundled sample tracks, and full Web Audio API customization.
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEATURES.map(({ icon: Icon, text }) => (
                <div
                  key={text}
                  className="bf-subcard flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <Icon size={14} className="shrink-0" style={{ color: 'var(--bf-accent)' }} />
                  <span className="truncate">{text}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3.5"
            style={{ borderColor: 'var(--bf-border)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://github.com/bahasuru-naya/Beatflare-Music-Player"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold shadow-md transition-transform hover:-translate-y-0.5 hover:scale-[1.02] active:scale-95"
                style={{
                  background: 'var(--bf-accent)',
                  color: 'var(--bf-accent-text)',
                }}
              >
                <Github size={16} />
                View on GitHub
                <ExternalLink size={14} />
              </a>

              {onReviewAgreement && (
                <button
                  type="button"
                  onClick={onReviewAgreement}
                  className="bf-subcard inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-extrabold"
                >
                  <ShieldCheck size={14} style={{ color: 'var(--bf-accent)' }} />
                  <span>Usage Agreement</span>
                </button>
              )}
            </div>
            <span
              className="text-xs font-semibold"
              style={{ color: 'var(--bf-text-muted)' }}
            >
              Contributions welcome · React 19 & Web Audio API
            </span>
          </div>
        </motion.div>
      </div>

      {/* Compact Keyboard Shortcuts Strip */}
      <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold">
        <span style={{ color: 'var(--bf-text-muted)' }}>Keyboard Shortcuts</span>
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['Space', 'Play / Pause'],
            ['← / →', 'Seek ±5s'],
            ['Shift + ← / →', 'Prev / Next'],
            ['M', 'Mute'],
            ['Esc', 'Exit Fullscreen Viz'],
          ].map(([key, action]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <kbd className="bf-subcard rounded-md px-2 py-0.5 text-[11px] font-extrabold">
                {key}
              </kbd>
              <span style={{ color: 'var(--bf-text-muted)' }}>{action}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
