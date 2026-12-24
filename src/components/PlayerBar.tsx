import { AnimatePresence, motion } from 'framer-motion';
import {
  ListMusic,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { formatTime } from '../utils/storage';

interface PlayerBarProps {
  hasSongs: boolean;
  canShuffle: boolean;
  currentIndex: number;
  playlistLength: number;
  currentTitle: string;
  statusPrefix: string;
  artworkUrl: string;
  hasEmbeddedArt: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  repeat: boolean;
  shuffle: boolean;
  visualizerEnabled: boolean;
  isPipOpen: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onToggleVisualizer: () => void;
  onTogglePip: () => void;
  onOpenArtModal: () => void;
  onJumpToActive: () => void;
  onJumpToSettings: () => void;
}

export function PlayerBar({
  hasSongs,
  canShuffle,
  currentIndex,
  playlistLength,
  currentTitle,
  statusPrefix,
  artworkUrl,
  hasEmbeddedArt,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  repeat,
  shuffle,
  visualizerEnabled,
  isPipOpen,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleRepeat,
  onToggleShuffle,
  onToggleVisualizer,
  onTogglePip,
  onOpenArtModal,
  onJumpToActive,
  onJumpToSettings,
}: PlayerBarProps) {
  const effectiveVol = isMuted ? 0 : volume;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <footer
      aria-label="Playback controls"
      className="bf-theme-transition relative z-30 shrink-0 border-t border-white/10 text-white"
      style={{ background: 'var(--bf-bar)' }}
    >
      <div className="grid h-[54px] grid-cols-[1fr_auto] items-center gap-2.5 px-3 sm:px-4 md:h-[76px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)_minmax(0,1fr)] md:gap-4">
        {/* Left: Track Info + Art */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenArtModal}
            title="Inspect album artwork"
            className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/15 bg-black/40 shadow-md transition-transform hover:scale-105 active:scale-95 md:h-14 md:w-14"
          >
            <img
              src={artworkUrl}
              alt={currentTitle || 'Beatflare'}
              className={`h-full w-full ${
                hasEmbeddedArt ? 'object-cover' : 'object-contain p-2'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onJumpToActive}
            disabled={!currentTitle}
            title={currentTitle ? 'Show in Now Playing queue' : undefined}
            className="bf-marquee-wrapper min-w-0 flex-1 cursor-pointer overflow-hidden text-left disabled:cursor-default"
          >
            {currentTitle.length > 26 ? (
              <div className="bf-marquee-track text-sm font-bold text-white">
                <span className="pr-10">{currentTitle}</span>
                <span className="pr-10" aria-hidden="true">
                  {currentTitle}
                </span>
              </div>
            ) : (
              <p className="truncate text-sm font-bold text-white">
                {currentTitle || 'No track playing'}
              </p>
            )}
            <p className="truncate text-xs font-medium text-white/65">
              {currentTitle
                ? statusPrefix.replace(':', '')
                : 'Add songs or load samples to play'}
            </p>
          </button>
        </div>

        {/* Center: Transport Controls + Desktop Seek Bar */}
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div className="flex items-center gap-2 md:gap-4">
            <button
              type="button"
              disabled={!canShuffle}
              onClick={onToggleShuffle}
              title="Shuffle queue"
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all hover:bg-white/10 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35 md:flex"
              style={{
                color: shuffle ? 'var(--bf-accent)' : 'rgba(255,255,255,0.8)',
              }}
            >
              <Shuffle size={16} />
            </button>

            <button
              type="button"
              disabled={!hasSongs || currentIndex <= 0}
              onClick={onPrev}
              title="Previous track (Shift + Left)"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition-all hover:bg-white/10 hover:text-white active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipBack size={18} fill="currentColor" />
            </button>

            <div className="relative flex items-center justify-center">
              {isPlaying && hasSongs && (
                <motion.span
                  aria-hidden="true"
                  initial={{ scale: 0.9, opacity: 0.55 }}
                  animate={{ scale: [1, 1.38, 1], opacity: [0.55, 0, 0.55] }}
                  transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-0 rounded-full"
                  style={{ background: 'var(--bf-accent)' }}
                />
              )}
              <motion.button
                type="button"
                whileHover={hasSongs ? { scale: 1.09, y: -1 } : undefined}
                whileTap={hasSongs ? { scale: 0.9 } : undefined}
                disabled={!hasSongs}
                onClick={onTogglePlay}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full ring-2 ring-white/25 transition-all disabled:cursor-not-allowed disabled:opacity-40 md:h-11 md:w-11"
                style={{
                  background:
                    'linear-gradient(145deg, color-mix(in srgb, var(--bf-accent) 82%, #ffffff), var(--bf-accent))',
                  color: 'var(--bf-accent-text)',
                  boxShadow:
                    hasSongs && isPlaying
                      ? '0 0 22px color-mix(in srgb, var(--bf-accent) 65%, transparent), 0 4px 12px rgba(0,0,0,0.4)'
                      : '0 4px 14px rgba(0,0,0,0.35)',
                }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isPlaying ? (
                    <motion.span
                      key="pause-icon"
                      initial={{ scale: 0.55, opacity: 0, rotate: -25 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.55, opacity: 0, rotate: 25 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="flex items-center justify-center"
                    >
                      <Pause size={18} fill="currentColor" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="play-icon"
                      initial={{ scale: 0.55, opacity: 0, rotate: 25 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.55, opacity: 0, rotate: -25 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="flex items-center justify-center"
                    >
                      <Play size={18} fill="currentColor" className="translate-x-[1.5px]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>

            <button
              type="button"
              disabled={!hasSongs || currentIndex >= playlistLength - 1}
              onClick={onNext}
              title="Next track (Shift + Right)"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition-all hover:bg-white/10 hover:text-white active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipForward size={18} fill="currentColor" />
            </button>

            <button
              type="button"
              disabled={!hasSongs}
              onClick={onToggleRepeat}
              title="Repeat current track"
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all hover:bg-white/10 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35 md:flex"
              style={{
                color: repeat ? 'var(--bf-accent)' : 'rgba(255,255,255,0.8)',
              }}
            >
              <Repeat size={16} />
            </button>
          </div>

          {/* Desktop Seekbar */}
          <div className="hidden w-full max-w-[520px] items-center gap-2.5 md:flex">
            <span className="w-9 text-right text-[11px] font-semibold tabular-nums text-white/70">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              disabled={!hasSongs || !duration}
              value={Math.min(currentTime, duration || 100)}
              aria-label="Seek track position"
              onChange={(e) => onSeek(parseFloat(e.target.value))}
              className="bf-bar-range flex-1"
              style={{
                background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%, rgba(255,255,255,0.22) 100%)`,
              }}
            />
            <span className="w-9 text-[11px] font-semibold tabular-nums text-white/70">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Quick Studio Toggles + Volume */}
        <div className="hidden items-center justify-end gap-2 md:flex">
          <button
            type="button"
            onClick={onJumpToActive}
            title="Open Queue & Visualizer"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ListMusic size={16} />
          </button>

          <button
            type="button"
            onClick={onToggleVisualizer}
            title={visualizerEnabled ? 'Hide visualizer stage' : 'Show visualizer stage'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10"
            style={{
              color: visualizerEnabled ? 'var(--bf-accent)' : 'rgba(255,255,255,0.6)',
            }}
          >
            <Waves size={16} />
          </button>

          <button
            type="button"
            onClick={onJumpToSettings}
            title="Open Settings"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Sliders size={16} />
          </button>

          <button
            type="button"
            onClick={onTogglePip}
            title={isPipOpen ? 'Close Mini Player (Picture-in-Picture)' : 'Open Mini Player (Picture-in-Picture)'}
            aria-label={isPipOpen ? 'Close Picture-in-Picture' : 'Open Picture-in-Picture'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10"
            style={{
              color: isPipOpen ? 'var(--bf-accent)' : 'rgba(255,255,255,0.75)',
            }}
          >
            <PictureInPicture2 size={16} />
          </button>

          <div className="ml-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted || volume === 0 ? 'Unmute (M)' : 'Mute (M)'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveVol}
              aria-label="Volume"
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="bf-bar-range w-24"
              style={{
                background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${
                  effectiveVol * 100
                }%, rgba(255,255,255,0.22) ${effectiveVol * 100}%, rgba(255,255,255,0.22) 100%)`,
              }}
            />
            <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-white/70">
              {Math.round(effectiveVol * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Mobile: Dedicated playback seek slider row + compact controls/PiP/volume row */}
      <div className="flex flex-col gap-1 px-3 pb-2 md:hidden">
        {/* Separate Playback Slider Row */}
        <div className="flex items-center gap-2">
          <span className="w-8 text-[10px] font-bold tabular-nums text-white/70">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            disabled={!hasSongs || !duration}
            value={Math.min(currentTime, duration || 100)}
            aria-label="Seek track position"
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="bf-bar-range flex-1"
            style={{
              background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%, rgba(255,255,255,0.22) 100%)`,
            }}
          />
          <span className="w-8 text-right text-[10px] font-bold tabular-nums text-white/70">
            {formatTime(duration)}
          </span>
        </div>

        {/* Compact Bottom Action Row: Evenly spaced Shuffle, Repeat, PiP, Mute + full remaining Volume Slider */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canShuffle}
            onClick={onToggleShuffle}
            title="Shuffle queue"
            aria-label="Shuffle queue"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
            style={{
              color: shuffle ? 'var(--bf-accent)' : 'rgba(255,255,255,0.8)',
            }}
          >
            <Shuffle size={14} />
          </button>

          <button
            type="button"
            disabled={!hasSongs}
            onClick={onToggleRepeat}
            title="Repeat current track"
            aria-label="Repeat current track"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
            style={{
              color: repeat ? 'var(--bf-accent)' : 'rgba(255,255,255,0.8)',
            }}
          >
            <Repeat size={14} />
          </button>

          <button
            type="button"
            onClick={onTogglePip}
            title={isPipOpen ? 'Close Mini Player' : 'Picture-in-Picture'}
            aria-label={isPipOpen ? 'Close Picture-in-Picture' : 'Open Picture-in-Picture'}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10"
            style={{
              color: isPipOpen ? 'var(--bf-accent)' : 'rgba(255,255,255,0.85)',
            }}
          >
            <PictureInPicture2 size={14} />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted || volume === 0 ? 'Unmute (M)' : 'Mute (M)'}
            aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white"
          >
            {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={effectiveVol}
            aria-label="Volume"
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            className="bf-bar-range min-w-0 flex-1"
            style={{
              background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${
                effectiveVol * 100
              }%, rgba(255,255,255,0.22) ${effectiveVol * 100}%, rgba(255,255,255,0.22) 100%)`,
            }}
          />

          <span className="w-8 shrink-0 text-right text-[10px] font-semibold tabular-nums text-white/70">
            {Math.round(effectiveVol * 100)}%
          </span>
        </div>
      </div>
    </footer>
  );
}
