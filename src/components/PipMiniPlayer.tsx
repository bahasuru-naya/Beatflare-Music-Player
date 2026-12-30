import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatTime } from '../utils/storage';

interface PipMiniPlayerProps {
  mountNode: HTMLElement | null;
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
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onClose: () => void;
}

export function PipMiniPlayer({
  mountNode,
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
  analyserRef,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleRepeat,
  onToggleShuffle,
  onClose,
}: PipMiniPlayerProps) {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Subtle live mini spectrum bar inside the PiP window
  useEffect(() => {
    if (!mountNode) return;
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freq = new Uint8Array(64);
    let phase = 0;
    let lastDraw = 0;
    let lastStyleRead = 0;
    let accent = '#1db954';

    const draw = (now: number) => {
      if (!isPlaying && now - lastDraw < 42) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;
      phase += 0.04;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (now - lastStyleRead > 450) {
        accent =
          getComputedStyle(mountNode.ownerDocument.documentElement)
            .getPropertyValue('--bf-accent')
            .trim() || '#1db954';
        lastStyleRead = now;
      }

      const analyser = analyserRef.current;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freq);
      } else {
        for (let i = 0; i < 28; i++) {
          freq[i] = 22 + Math.sin(phase + i * 0.45) * 14;
        }
      }

      const bars = 28;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;

      ctx.fillStyle = accent;
      ctx.globalAlpha = isPlaying ? 0.92 : 0.45;
      for (let i = 0; i < bars; i++) {
        const norm = (freq[i] || 0) / 255;
        const barH = Math.max(3, norm * h);
        ctx.fillRect(i * (barW + gap), h - barH, barW, barH);
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [mountNode, isPlaying, analyserRef]);

  if (!mountNode) return null;

  const effectiveVol = isMuted ? 0 : volume;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return createPortal(
    <div
      className="bf-theme-transition flex h-full w-full flex-col justify-between p-3.5 select-none"
      style={{
        background: 'var(--bf-shell)',
        color: 'var(--bf-text)',
        fontFamily: '"Rethink Sans", system-ui, sans-serif',
      }}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${isPlaying ? 'animate-pulse' : ''}`}
            style={{ background: 'var(--bf-accent)' }}
          />
          <span className="text-xs font-extrabold tracking-tight">Beatflare Mini</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Return to main player"
          className="bf-subcard flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
        >
          <X size={14} />
        </button>
      </div>

      {/* Album Art + Live Mini Spectrum */}
      <div className="bf-panel relative my-2 flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl p-3">
        <div
          className="relative flex h-36 w-36 items-center justify-center overflow-hidden rounded-2xl border bg-[#0d1018] shadow-xl"
          style={{ borderColor: 'var(--bf-border)' }}
        >
          <img
            src={artworkUrl}
            alt={currentTitle || 'Beatflare'}
            className={`h-full w-full ${
              hasEmbeddedArt ? 'object-cover' : 'object-contain p-5'
            }`}
          />
        </div>

        <canvas
          ref={miniCanvasRef}
          width={260}
          height={28}
          className="mt-3 h-7 w-full max-w-[260px]"
        />
      </div>

      {/* Track Info + Controls */}
      <div className="bf-panel flex flex-col gap-2.5 rounded-2xl p-3">
        <div className="min-w-0 text-center">
          <p className="truncate text-sm font-extrabold leading-tight">
            {currentTitle || 'No track playing'}
          </p>
          <p
            className="mt-0.5 truncate text-[11px] font-semibold"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {currentTitle ? statusPrefix.replace(':', '') : 'Add songs to start'}
          </p>
        </div>

        {/* Seek Bar */}
        <div className="flex items-center gap-2">
          <span
            className="w-8 text-[10px] font-bold tabular-nums"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            disabled={!hasSongs || !duration}
            value={Math.min(currentTime, duration || 100)}
            aria-label="Seek track"
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="bf-range flex-1"
            style={{
              background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${progressPct}%, var(--bf-track) ${progressPct}%, var(--bf-track) 100%)`,
            }}
          />
          <span
            className="w-8 text-right text-[10px] font-bold tabular-nums"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {formatTime(duration)}
          </span>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={!canShuffle}
            onClick={onToggleShuffle}
            title="Shuffle"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bf-surface-hover)] disabled:cursor-not-allowed disabled:opacity-35"
            style={{ color: shuffle ? 'var(--bf-accent)' : 'var(--bf-text-muted)' }}
          >
            <Shuffle size={15} />
          </button>

          <button
            type="button"
            disabled={!hasSongs || currentIndex <= 0}
            onClick={onPrev}
            title="Previous"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bf-surface-hover)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipBack size={17} fill="currentColor" />
          </button>

          <button
            type="button"
            disabled={!hasSongs}
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full ring-2 ring-white/25 transition-all hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              background:
                'linear-gradient(145deg, color-mix(in srgb, var(--bf-accent) 82%, #ffffff), var(--bf-accent))',
              color: 'var(--bf-accent-text)',
              boxShadow:
                hasSongs && isPlaying
                  ? '0 0 18px color-mix(in srgb, var(--bf-accent) 60%, transparent)'
                  : '0 4px 12px rgba(0,0,0,0.28)',
            }}
          >
            {isPlaying ? (
              <Pause size={19} fill="currentColor" />
            ) : (
              <Play size={19} fill="currentColor" className="translate-x-[1.5px]" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasSongs || currentIndex >= playlistLength - 1}
            onClick={onNext}
            title="Next"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bf-surface-hover)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipForward size={17} fill="currentColor" />
          </button>

          <button
            type="button"
            disabled={!hasSongs}
            onClick={onToggleRepeat}
            title="Repeat"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bf-surface-hover)] disabled:cursor-not-allowed disabled:opacity-35"
            style={{ color: repeat ? 'var(--bf-accent)' : 'var(--bf-text-muted)' }}
          >
            <Repeat size={15} />
          </button>
        </div>

        {/* Volume */}
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bf-surface-hover)]"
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
            className="bf-range flex-1"
            style={{
              background: `linear-gradient(to right, var(--bf-accent) 0%, var(--bf-accent) ${
                effectiveVol * 100
              }%, var(--bf-track) ${effectiveVol * 100}%, var(--bf-track) 100%)`,
            }}
          />
          <span
            className="w-8 text-right text-[10px] font-bold tabular-nums"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {Math.round(effectiveVol * 100)}%
          </span>
        </div>
      </div>
    </div>,
    mountNode
  );
}
