import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Disc3,
  Headphones,
  Orbit,
  Play,
  Radio,
  Sparkles,
  Waves,
} from 'lucide-react';
import { SAMPLE_TRACKS } from '../data/audioConstants';
import { THEME_LIST, type ThemeKey } from '../data/themes';
import { VISUALIZERS, type VisualizerId } from '../visualizers/renderers';

interface HeroSectionProps {
  hasSongs: boolean;
  isPlaying: boolean;
  selectedTheme: ThemeKey;
  darkMode: boolean;
  partyMode: boolean;
  onOpenPlayer: () => void;
  onLoadSamples: () => void;
  onPlaySample: (fileName: string) => void;
  onPickVisualizer: (id: VisualizerId) => void;
  onSelectTheme: (key: ThemeKey) => void;
  onOpenAudioFx: () => void;
}

const VIZ_ICONS: Record<VisualizerId, typeof Waves> = {
  spectrum: Activity,
  radial: Disc3,
  waves: Radio,
  oscilloscope: Waves,
  galaxy: Orbit,
  horizon: Sparkles,
};

const QUICK_THEMES: ThemeKey[] = ['default', 'sunset', 'forest', 'lavender', 'neon', 'retro'];

const SAMPLE_GRADIENTS = [
  'linear-gradient(135deg, #0077b6, #00b4d8)',
  'linear-gradient(135deg, #6d28a8, #e056fd)',
  'linear-gradient(135deg, #d9480f, #ff9f1c)',
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HeroSection({
  hasSongs,
  isPlaying,
  selectedTheme,
  darkMode,
  partyMode,
  onOpenPlayer,
  onLoadSamples,
  onPlaySample,
  onPickVisualizer,
  onSelectTheme,
  onOpenAudioFx,
}: HeroSectionProps) {
  return (
    <div className="bf-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
      {/* Compact Spotify-style Hero Banner with Signature Beatflare Blobs */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex shrink-0 flex-col items-center justify-between gap-4 overflow-hidden rounded-2xl border px-5 py-4 sm:flex-row sm:px-7 sm:py-5"
        style={{
          background:
            'linear-gradient(125deg, var(--home-c1-color) 0%, var(--home-c2-color) 55%, var(--home-c3-color) 100%)',
          borderColor: 'var(--bf-border)',
          color: 'var(--bf-hero-text)',
        }}
      >
        {/* Signature organic animated blobs */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          preserveAspectRatio="xMidYMid slice"
          viewBox="10 10 80 80"
        >
          <path
            className="bf-blob-1"
            fill="rgba(255,255,255,0.22)"
            d="M37-5C25.1-14.7,5.7-19.1-9.2-10-28.5,1.8-32.7,31.1-19.8,49c15.5,21.5,52.6,22,67.2,2.3C59.4,35,53.7,8.5,37-5Z"
          />
          <path
            className="bf-blob-3"
            fill="rgba(0,0,0,0.18)"
            d="M105.9,48.6c-12.4-8.2-29.3-4.8-39.4.8-23.4,12.8-37.7,51.9-19.1,74.1s63.9,15.3,76-5.6c7.6-13.3,1.8-31.1-2.3-43.8C117.6,63.3,114.7,54.3,105.9,48.6Z"
          />
        </svg>

        {/* Left Copy & Actions */}
        <div className="relative z-10 flex max-w-xl flex-col items-center text-center sm:items-start sm:text-left">
          <p
            className="mb-0.5 text-[11px] font-extrabold uppercase tracking-wide"
            style={{ color: 'var(--bf-hero-muted)' }}
          >
            {getGreeting()} · Beatflare Studio
          </p>
          <h2 className="text-2xl font-extrabold leading-[1.08] tracking-tight sm:text-3xl xl:text-[34px]">
            Your music, your stage.
          </h2>
          <p
            className="mt-1.5 max-w-lg text-xs font-medium leading-relaxed sm:text-[13px]"
            style={{ color: 'var(--bf-hero-muted)' }}
          >
            Play local tracks privately with 6 live visualizers, a 10-band studio equalizer, real-time pitch &amp; filter FX, 10 color themes, and Party Mode (Experimental).
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onOpenPlayer}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-slate-900 shadow-lg transition-shadow hover:shadow-xl sm:px-5 sm:text-sm"
            >
              <Play size={15} fill="currentColor" />
              <span>{hasSongs ? 'Open Player' : 'Start Listening'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onLoadSamples}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/40 bg-black/25 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-black/40 sm:text-sm"
            >
              <Sparkles size={14} />
              <span>Load Sample Tracks</span>
            </motion.button>

            <button
              type="button"
              onClick={onOpenAudioFx}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-white/95 underline-offset-4 hover:underline"
            >
              <span>Settings</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Right Vinyl Emblem */}
        <div className="relative z-10 hidden shrink-0 items-center justify-center sm:flex">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/35 bg-[#0e111a] shadow-2xl xl:h-28 xl:w-28">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full border border-white/15 xl:h-20 xl:w-20 ${
                isPlaying ? 'bf-spin' : ''
              }`}
            >
              <div
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/60 shadow-inner xl:h-11 xl:w-11"
                style={{ background: 'var(--bf-accent)' }}
              >
                <img
                  src={`${import.meta.env.BASE_URL}images/logo.png`}
                  alt="Beatflare logo"
                  className="h-6 w-6 object-contain xl:h-7 xl:w-7"
                />
              </div>
            </div>
          </div>
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-900 shadow-lg">
            <Headphones size={15} />
          </span>
        </div>
      </motion.div>

      {/* Middle: Spotify-style Quick Play Sample Tracks + Visualizer Grid */}
      <div className="grid min-h-0 flex-none gap-2.5 lg:min-h-[210px] lg:flex-1 lg:grid-cols-[1.05fr_1fr]">
        {/* Quick Play Sample Tracks */}
        <div className="bf-panel bf-theme-transition flex min-h-0 flex-col overflow-hidden rounded-2xl p-3.5">
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold leading-tight sm:text-[15px]">Quick Play</h3>
              <p className="truncate text-[11px] font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                Bundled NCS sample tracks ready to play offline
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadSamples}
              className="shrink-0 cursor-pointer text-xs font-bold hover:underline"
              style={{ color: 'var(--bf-accent)' }}
            >
              Add all 3
            </button>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
            {SAMPLE_TRACKS.map((track, idx) => (
              <motion.button
                key={track.fileName}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onPlaySample(track.fileName)}
                className="bf-subcard group flex min-h-0 cursor-pointer items-center gap-2.5 rounded-xl p-2.5 text-left transition-colors sm:flex-col sm:items-start sm:justify-between"
              >
                <div
                  className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md sm:min-h-[56px] sm:w-full sm:flex-1"
                  style={{ background: SAMPLE_GRADIENTS[idx % SAMPLE_GRADIENTS.length] }}
                >
                  <Disc3
                    size={22}
                    className="opacity-90 transition-transform duration-500 group-hover:rotate-90"
                  />
                  <span className="absolute bottom-1.5 right-1.5 flex h-7 w-7 translate-y-1 items-center justify-center rounded-full bg-white text-slate-900 opacity-0 shadow-md transition-all group-hover:translate-y-0 group-hover:opacity-100">
                    <Play size={12} fill="currentColor" className="translate-x-[0.5px]" />
                  </span>
                </div>
                <div className="min-w-0 shrink-0">
                  <p className="truncate text-sm font-extrabold leading-tight">
                    {track.displayName}
                  </p>
                  <p
                    className="truncate text-[11px] font-semibold"
                    style={{ color: 'var(--bf-text-muted)' }}
                  >
                    {track.artist}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Live Visualizers Launcher */}
        <div className="bf-panel bf-theme-transition flex min-h-0 flex-col overflow-hidden rounded-2xl p-3.5">
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold leading-tight sm:text-[15px]">
                Live Visualizers
              </h3>
              <p className="truncate text-[11px] font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                Jump straight into any audio-reactive canvas
              </p>
            </div>
            <span
              className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{
                background: 'var(--bf-badge-bg)',
                color: 'var(--bf-badge-text)',
              }}
            >
              6 modes
            </span>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
            {VISUALIZERS.map((viz) => {
              const Icon = VIZ_ICONS[viz.id];
              return (
                <motion.button
                  key={viz.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onPickVisualizer(viz.id)}
                  className="bf-subcard flex min-h-0 cursor-pointer flex-col items-start justify-between gap-1.5 rounded-xl p-2.5 text-left transition-colors"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: 'var(--bf-badge-bg)',
                        color: 'var(--bf-badge-text)',
                      }}
                    >
                      <Icon size={15} />
                    </span>
                    {viz.isNew && (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase"
                        style={{
                          background: 'var(--bf-accent)',
                          color: 'var(--bf-accent-text)',
                        }}
                      >
                        New
                      </span>
                    )}
                  </div>
                  <div className="w-full min-w-0">
                    <p className="truncate text-xs font-extrabold leading-tight">
                      {viz.label}
                    </p>
                    <p
                      className="truncate text-[10px] font-medium"
                      style={{ color: 'var(--bf-text-muted)' }}
                    >
                      {viz.description}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom: Quick Theme Mood Strip */}
      <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2">
        <span className="text-xs font-extrabold">Quick Moods</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_THEMES.map((key) => {
            const meta = THEME_LIST.find((t) => t.key === key)!;
            const active = selectedTheme === key && !darkMode;
            return (
              <button
                key={key}
                type="button"
                disabled={darkMode || partyMode}
                onClick={() => onSelectTheme(key)}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                style={{
                  background: active ? 'var(--bf-surface-active)' : 'var(--bf-surface-hover)',
                  borderColor: active ? 'var(--bf-accent)' : 'var(--bf-border)',
                  color: 'var(--bf-text)',
                }}
              >
                <span className="flex h-3 w-3 overflow-hidden rounded-full border border-black/15">
                  <span className="h-full flex-1" style={{ background: meta.swatches[0] }} />
                  <span className="h-full flex-1" style={{ background: meta.swatches[1] }} />
                </span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
