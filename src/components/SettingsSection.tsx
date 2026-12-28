import { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Gauge,
  Moon,
  Music4,
  Palette,
  PartyPopper,
  PictureInPicture2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  EQ_BAND_LABELS,
  EQ_PRESET_NAMES,
  QUAL_MUL,
  type EqPresetName,
} from '../data/audioConstants';
import { THEME_LIST, type ThemeKey } from '../data/themes';
import { expScaleFrequency } from '../utils/storage';

export type SettingsTab = 'audio' | 'themes';

interface SettingsSectionProps {
  activeTab: SettingsTab;
  onChangeTab: (tab: SettingsTab) => void;
  speed: number;
  pitch: number;
  eqGains: number[];
  eqPreset: EqPresetName;
  stereoPan: number;
  lowpassF: number;
  lowpassQ: number;
  highpassF: number;
  highpassQ: number;
  sampleRate: number;
  visualizerEnabled: boolean;
  autoPip: boolean;
  darkMode: boolean;
  partyMode: boolean;
  selectedTheme: ThemeKey;
  onSpeedChange: (v: number) => void;
  onPitchChange: (v: number) => void;
  onEqBandChange: (index: number, gain: number) => void;
  onEqPresetChange: (preset: EqPresetName) => void;
  onEqReset: () => void;
  onStereoPanChange: (v: number) => void;
  onLowpassChange: (f: number, q: number) => void;
  onHighpassChange: (f: number, q: number) => void;
  onResetAllAudio: () => void;
  onToggleVisualizer: () => void;
  onToggleAutoPip: () => void;
  onToggleDarkMode: () => void;
  onTogglePartyMode: () => void;
  onSelectTheme: (key: ThemeKey) => void;
  onReviewAgreement?: () => void;
  agreementAccepted?: boolean;
}

function ToggleRow({
  checked,
  disabled,
  onChange,
  label,
  badge,
  description,
  icon,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
  badge?: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bf-subcard flex items-center justify-between gap-3 rounded-xl p-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm"
          style={{
            background: 'var(--bf-accent)',
            color: 'var(--bf-accent-text)',
          }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-extrabold">{label}</p>
            {badge && (
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                style={{
                  background: 'var(--bf-badge-bg)',
                  color: 'var(--bf-badge-text)',
                }}
              >
                {badge}
              </span>
            )}
          </div>
          <p
            className="truncate text-xs font-medium"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {description}
          </p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-45"
        style={{
          background: checked ? 'var(--bf-accent)' : 'var(--bf-track)',
        }}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
          className={`block h-5 w-5 rounded-full bg-white shadow-md ${
            checked ? 'ml-auto' : 'mr-auto'
          }`}
        />
      </button>
    </div>
  );
}

function EqVerticalSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (gain: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pct = Math.max(0, Math.min(100, ((value + 12) / 24) * 100));

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const raw = ratio * 24 - 12;
    const rounded = Math.round(raw * 10) / 10;
    onChange(rounded);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(12, Math.round((value + 0.5) * 10) / 10));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(-12, Math.round((value - 0.5) * 10) / 10));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(-12);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(12);
    } else if (e.key === '0') {
      e.preventDefault();
      onChange(0);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={`${label}Hz gain`}
      aria-valuemin={-12}
      aria-valuemax={12}
      aria-valuenow={value}
      aria-valuetext={`${value > 0 ? '+' : ''}${value.toFixed(1)} dB`}
      title={`Drag to adjust ${label}Hz · Double-click to reset`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={() => onChange(0)}
      onKeyDown={handleKeyDown}
      className="group relative flex h-full w-full cursor-pointer touch-none select-none items-center justify-center focus:outline-none"
    >
      {/* Rail */}
      <div
        className="pointer-events-none relative h-full w-1.5 overflow-hidden rounded-full"
        style={{ background: 'var(--bf-track)' }}
      >
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full"
          style={{
            height: `${pct}%`,
            background: 'var(--bf-accent)',
          }}
        />
      </div>

      {/* Exact-synced thumb pill */}
      <span
        className="pointer-events-none absolute left-1/2 h-3.5 w-4 -translate-x-1/2 translate-y-1/2 rounded-full bg-white shadow-md transition-transform group-hover:scale-110 group-focus-visible:ring-4 sm:w-6"
        style={{
          bottom: `${pct}%`,
          border: '2.5px solid var(--bf-accent)',
          ['--tw-ring-color' as string]: 'color-mix(in srgb, var(--bf-accent) 32%, transparent)',
        }}
      />
    </div>
  );
}

export function SettingsSection({
  activeTab,
  onChangeTab,
  speed,
  pitch,
  eqGains,
  eqPreset,
  stereoPan,
  lowpassF,
  lowpassQ,
  highpassF,
  highpassQ,
  sampleRate,
  visualizerEnabled,
  autoPip,
  darkMode,
  partyMode,
  selectedTheme,
  onSpeedChange,
  onPitchChange,
  onEqBandChange,
  onEqPresetChange,
  onEqReset,
  onStereoPanChange,
  onLowpassChange,
  onHighpassChange,
  onResetAllAudio,
  onToggleVisualizer,
  onToggleAutoPip,
  onToggleDarkMode,
  onTogglePartyMode,
  onSelectTheme,
  onReviewAgreement,
  agreementAccepted,
}: SettingsSectionProps) {
  const leftVol = 1 - stereoPan;
  const rightVol = 1 + stereoPan;
  const lowHz = expScaleFrequency(lowpassF, sampleRate);
  const highHz = expScaleFrequency(highpassF, sampleRate);

  const eqCurvePath = (() => {
    const w = 1000;
    const h = 100;
    const pts = eqGains.map((g, idx) => ({
      x: ((idx + 0.5) / eqGains.length) * w,
      y: 100 - ((g + 12) / 24) * h,
    }));
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const cpx = (prev.x + curr.x) / 2;
      d += ` C ${cpx} ${prev.y}, ${cpx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return d;
  })();

  const eqAreaPath = `${eqCurvePath} L ${((eqGains.length - 0.5) / eqGains.length) * 1000} 100 L ${(0.5 / eqGains.length) * 1000} 100 Z`;

  return (
    <div className="bf-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5 lg:overflow-hidden">
      {/* Studio Sub-Navigation Header */}
      <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2">
        <div
          className="inline-flex rounded-full p-1"
          style={{ background: 'var(--bf-surface-hover)' }}
        >
          {(
            [
              { id: 'audio', label: 'Sound & Equalizer', icon: SlidersHorizontal },
              { id: 'themes', label: 'Themes & Vibe', icon: Palette },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className="relative flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors"
                style={{
                  color: active ? 'var(--bf-accent-text)' : 'var(--bf-text)',
                }}
              >
                {active && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 rounded-full shadow-sm"
                    style={{ background: 'var(--bf-accent)' }}
                  />
                )}
                <Icon size={14} className="relative z-10" />
                <span className="relative z-10 whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'audio' ? (
          <button
            type="button"
            onClick={onResetAllAudio}
            className="bf-subcard inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition-transform hover:scale-[1.03] active:scale-95"
          >
            <RotateCcw size={12} />
            Reset All FX
          </button>
        ) : (
          <span
            className="px-2 text-xs font-bold"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {partyMode
              ? 'Party Mode is cycling themes dynamically'
              : darkMode
              ? 'Dark Mode active · toggle off to switch light themes'
              : '10 original Beatflare palettes'}
          </span>
        )}
      </div>

      {/* Viewport-fitted Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'audio' ? (
          <motion.div
            key="tab-audio"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-max flex-none flex-col gap-2.5 lg:min-h-0 lg:flex-1"
          >
            {/* Top Row: Speed, Pitch, Stereo Balance */}
            <div className="grid shrink-0 gap-2.5 md:grid-cols-3">
              {/* Speed */}
              <div className="bf-panel bf-theme-transition min-w-0 rounded-2xl px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gauge size={16} style={{ color: 'var(--bf-accent)' }} />
                    <span className="text-sm font-extrabold">Speed</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums"
                      style={{
                        background: 'var(--bf-badge-bg)',
                        color: 'var(--bf-badge-text)',
                      }}
                    >
                      {speed.toFixed(1)}x
                    </span>
                    <button
                      type="button"
                      onClick={() => onSpeedChange(1)}
                      title="Reset speed"
                      className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[var(--bf-surface-hover)]"
                      style={{ color: 'var(--bf-text-muted)' }}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1.7}
                  step={0.1}
                  value={speed}
                  aria-label="Playback speed"
                  onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
                  className="bf-range"
                  style={{
                    background: `linear-gradient(to right, var(--bf-accent) ${
                      ((speed - 0.3) / 1.4) * 100
                    }%, var(--bf-track) ${((speed - 0.3) / 1.4) * 100}%)`,
                  }}
                />
                <div
                  className="mt-1 flex justify-between text-[10px] font-bold"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  <span>0.3x</span>
                  <span>1.0x</span>
                  <span>1.7x</span>
                </div>
              </div>

              {/* Pitch */}
              <div className="bf-panel bf-theme-transition min-w-0 rounded-2xl px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Music4 size={16} style={{ color: 'var(--bf-accent)' }} />
                    <span className="text-sm font-extrabold">Pitch Shift</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums"
                      style={{
                        background: 'var(--bf-badge-bg)',
                        color: 'var(--bf-badge-text)',
                      }}
                    >
                      {pitch > 0 ? `+${pitch.toFixed(1)}` : pitch.toFixed(1)} st
                    </span>
                    <button
                      type="button"
                      onClick={() => onPitchChange(0)}
                      title="Reset pitch"
                      className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[var(--bf-surface-hover)]"
                      style={{ color: 'var(--bf-text-muted)' }}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.1}
                  value={pitch}
                  aria-label="Pitch shift"
                  onChange={(e) => onPitchChange(parseFloat(e.target.value))}
                  className="bf-range"
                  style={{
                    background: `linear-gradient(to right, var(--bf-accent) ${
                      ((pitch + 12) / 24) * 100
                    }%, var(--bf-track) ${((pitch + 12) / 24) * 100}%)`,
                  }}
                />
                <div
                  className="mt-1 flex justify-between text-[10px] font-bold"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  <span>-12 st</span>
                  <span>0</span>
                  <span>+12 st</span>
                </div>
              </div>

              {/* Stereo Balance */}
              <div className="bf-panel bf-theme-transition min-w-0 rounded-2xl px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Volume2 size={16} style={{ color: 'var(--bf-accent)' }} />
                    <span className="text-sm font-extrabold">Stereo Balance</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStereoPanChange(0)}
                    title="Center stereo pan"
                    className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[var(--bf-surface-hover)]"
                    style={{ color: 'var(--bf-text-muted)' }}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-10 text-xs font-extrabold tabular-nums">
                    L {leftVol.toFixed(1)}
                  </span>
                  <div className="relative flex flex-1 items-center">
                    <span
                      className="pointer-events-none absolute left-1/2 top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{ background: 'var(--bf-text-muted)' }}
                    />
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.1}
                      value={stereoPan}
                      aria-label="Stereo balance"
                      onChange={(e) => onStereoPanChange(parseFloat(e.target.value))}
                      className="bf-range"
                      style={{ background: 'var(--bf-track)' }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs font-extrabold tabular-nums">
                    R {rightVol.toFixed(1)}
                  </span>
                </div>
                <p
                  className="mt-1 text-center text-[10px] font-bold"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  {stereoPan === 0
                    ? 'Centered'
                    : stereoPan < 0
                    ? 'Panned Left'
                    : 'Panned Right'}
                </p>
              </div>
            </div>

            {/* Bottom Row: 10-Band Equalizer (wide) + Low-Pass / High-Pass Filters */}
            <div className="grid min-h-max flex-none gap-2.5 lg:min-h-[240px] lg:flex-1 lg:grid-cols-[minmax(0,1.65fr)_minmax(250px,0.75fr)]">
              {/* 10-Band EQ Card */}
              <div className="bf-panel bf-theme-transition flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-2xl p-3.5 lg:min-h-0">
                <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal size={17} style={{ color: 'var(--bf-accent)' }} />
                    <h3 className="text-sm font-extrabold sm:text-[15px]">
                      10-Band Graphic Equalizer
                    </h3>
                    {eqPreset === 'Custom' && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          background: 'var(--bf-badge-bg)',
                          color: 'var(--bf-badge-text)',
                        }}
                      >
                        Custom
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onEqReset}
                    className="bf-subcard inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-transform hover:scale-105 active:scale-95"
                  >
                    <RotateCcw size={11} /> Reset EQ
                  </button>
                </div>

                {/* Presets */}
                <div className="mb-2.5 flex shrink-0 flex-wrap gap-1.5">
                  {EQ_PRESET_NAMES.map((preset) => {
                    const active = eqPreset === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onEqPresetChange(preset)}
                        className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition-transform hover:scale-[1.03] active:scale-95"
                        style={{
                          background: active ? 'var(--bf-accent)' : 'var(--bf-surface-hover)',
                          color: active ? 'var(--bf-accent-text)' : 'var(--bf-text)',
                          borderColor: active ? 'transparent' : 'var(--bf-border)',
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                {/* Slider Bank with Perfectly Aligned Live SVG Curve */}
                <div className="bf-subcard flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl px-2 py-2.5 sm:px-3">
                  <div className="flex min-h-0 w-full flex-1 flex-col gap-1">
                    {/* Top dB Values */}
                    <div className="grid shrink-0 grid-cols-10 gap-0.5 sm:gap-1">
                      {eqGains.map((gain, idx) => (
                        <span
                          key={`val-${EQ_BAND_LABELS[idx]}`}
                          className="text-center text-[10px] font-extrabold tabular-nums sm:text-[11px]"
                        >
                          {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                        </span>
                      ))}
                    </div>

                    {/* Track & SVG Curve share exact same box with safe thumb padding */}
                    <div className="relative min-h-[110px] flex-1 py-2">
                      <div className="relative h-full w-full">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 1000 100"
                          preserveAspectRatio="none"
                          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
                        >
                          <defs>
                            <linearGradient id="bf-eq-area" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="0%"
                                style={{ stopColor: 'var(--bf-accent)', stopOpacity: 0.42 }}
                              />
                              <stop
                                offset="100%"
                                style={{ stopColor: 'var(--bf-accent)', stopOpacity: 0 }}
                              />
                            </linearGradient>
                          </defs>
                          <line
                            x1="50"
                            y1="50"
                            x2="950"
                            y2="50"
                            stroke="currentColor"
                            strokeOpacity="0.22"
                            strokeDasharray="6 6"
                            strokeWidth="1.5"
                          />
                          <path d={eqAreaPath} fill="url(#bf-eq-area)" />
                          <path
                            d={eqCurvePath}
                            fill="none"
                            style={{ stroke: 'var(--bf-accent)' }}
                            strokeWidth="3.5"
                            strokeLinecap="round"
                          />
                        </svg>

                        <div className="relative z-10 grid h-full grid-cols-10 gap-0.5 sm:gap-1">
                          {eqGains.map((gain, idx) => (
                            <EqVerticalSlider
                              key={EQ_BAND_LABELS[idx]}
                              label={EQ_BAND_LABELS[idx]}
                              value={gain}
                              onChange={(val) => onEqBandChange(idx, val)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Frequency Labels */}
                    <div className="grid shrink-0 grid-cols-10 gap-0.5 sm:gap-1">
                      {EQ_BAND_LABELS.map((label) => (
                        <span
                          key={`lbl-${label}`}
                          className="text-center text-[10px] font-bold sm:text-[11px]"
                          style={{ color: 'var(--bf-text-muted)' }}
                        >
                          {label}
                          <span className="hidden sm:inline">Hz</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Filter Cards Stack */}
              <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
                {/* Low-Pass */}
                <div className="bf-panel bf-theme-transition flex flex-1 flex-col justify-center rounded-2xl px-4 py-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Waves size={16} style={{ color: 'var(--bf-accent)' }} />
                      <h3 className="text-sm font-extrabold">Low-Pass Filter</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLowpassChange(1, 0)}
                      title="Reset low-pass filter"
                      className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[var(--bf-surface-hover)]"
                      style={{ color: 'var(--bf-text-muted)' }}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span style={{ color: 'var(--bf-text-muted)' }}>Cutoff Frequency</span>
                        <span className="tabular-nums">{lowHz.toFixed(0)} Hz</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={lowpassF}
                        aria-label="Low-pass frequency"
                        onChange={(e) => onLowpassChange(parseFloat(e.target.value), lowpassQ)}
                        className="bf-range"
                        style={{
                          background: `linear-gradient(to right, var(--bf-accent) ${
                            lowpassF * 100
                          }%, var(--bf-track) ${lowpassF * 100}%)`,
                        }}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span style={{ color: 'var(--bf-text-muted)' }}>Resonance (Q)</span>
                        <span className="tabular-nums">{(lowpassQ * QUAL_MUL).toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={lowpassQ}
                        aria-label="Low-pass quality"
                        onChange={(e) => onLowpassChange(lowpassF, parseFloat(e.target.value))}
                        className="bf-range"
                        style={{
                          background: `linear-gradient(to right, var(--bf-accent) ${
                            lowpassQ * 100
                          }%, var(--bf-track) ${lowpassQ * 100}%)`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* High-Pass */}
                <div className="bf-panel bf-theme-transition flex flex-1 flex-col justify-center rounded-2xl px-4 py-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Waves size={16} style={{ color: 'var(--bf-accent)' }} />
                      <h3 className="text-sm font-extrabold">High-Pass Filter</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onHighpassChange(0, 0)}
                      title="Reset high-pass filter"
                      className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[var(--bf-surface-hover)]"
                      style={{ color: 'var(--bf-text-muted)' }}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span style={{ color: 'var(--bf-text-muted)' }}>Cutoff Frequency</span>
                        <span className="tabular-nums">{highHz.toFixed(0)} Hz</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={highpassF}
                        aria-label="High-pass frequency"
                        onChange={(e) => onHighpassChange(parseFloat(e.target.value), highpassQ)}
                        className="bf-range"
                        style={{
                          background: `linear-gradient(to right, var(--bf-accent) ${
                            highpassF * 100
                          }%, var(--bf-track) ${highpassF * 100}%)`,
                        }}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span style={{ color: 'var(--bf-text-muted)' }}>Resonance (Q)</span>
                        <span className="tabular-nums">{(highpassQ * QUAL_MUL).toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={highpassQ}
                        aria-label="High-pass quality"
                        onChange={(e) => onHighpassChange(highpassF, parseFloat(e.target.value))}
                        className="bf-range"
                        style={{
                          background: `linear-gradient(to right, var(--bf-accent) ${
                            highpassQ * 100
                          }%, var(--bf-track) ${highpassQ * 100}%)`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="tab-themes"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-max flex-none flex-col gap-2.5 lg:min-h-0 lg:flex-1"
          >
            {/* Interface & Vibe Toggles Row */}
            <div className="bf-panel bf-theme-transition grid shrink-0 gap-2.5 rounded-2xl p-3 sm:grid-cols-2 xl:grid-cols-4">
              <ToggleRow
                checked={visualizerEnabled}
                onChange={onToggleVisualizer}
                label="Visualizer Stage"
                description="Show live audio-reactive canvas"
                icon={<Waves size={16} />}
              />
              <ToggleRow
                checked={autoPip}
                onChange={onToggleAutoPip}
                label="Auto Mini Player"
                description="Open PiP on tab switch while playing"
                icon={<PictureInPicture2 size={16} />}
              />
              <ToggleRow
                checked={darkMode}
                disabled={partyMode}
                onChange={onToggleDarkMode}
                label="Dark Mode"
                description="Spotify obsidian night theme"
                icon={<Moon size={16} />}
              />
              <ToggleRow
                checked={partyMode}
                onChange={onTogglePartyMode}
                label="Party Mode"
                badge="Experimental"
                description="Experimental beat-reactive colors & confetti"
                icon={<PartyPopper size={16} />}
              />
            </div>

            {onReviewAgreement && (
              <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={16} style={{ color: 'var(--bf-accent)' }} />
                  <div>
                    <p className="text-xs font-extrabold">
                      Content Usage & Copyright Agreement
                    </p>
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                      {agreementAccepted
                        ? 'Accepted · External discovery & authorized import enabled'
                        : 'Not accepted · External discovery & import disabled'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onReviewAgreement}
                  className="bf-subcard cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold"
                >
                  Review Agreement
                </button>
              </div>
            )}

            {/* 10 Color Themes Grid */}
            <div className="bf-panel bf-theme-transition flex min-h-max flex-none flex-col overflow-hidden rounded-2xl p-4 lg:min-h-0 lg:flex-1">
              <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Palette size={17} style={{ color: 'var(--bf-accent)' }} />
                  <h3 className="text-sm font-extrabold sm:text-base">Color Themes</h3>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    background: 'var(--bf-badge-bg)',
                    color: 'var(--bf-badge-text)',
                  }}
                >
                  Active: {darkMode ? 'Dark Mode' : THEME_LIST.find((t) => t.key === selectedTheme)?.label}
                </span>
              </div>

              <div className="grid min-h-max flex-none grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:min-h-0 lg:flex-1">
                {THEME_LIST.map((theme) => {
                  const isSelected = selectedTheme === theme.key && !darkMode;
                  const disabled = darkMode || partyMode;
                  return (
                    <motion.button
                      key={theme.key}
                      type="button"
                      whileHover={!disabled ? { y: -2, scale: 1.02 } : undefined}
                      whileTap={!disabled ? { scale: 0.97 } : undefined}
                      disabled={disabled}
                      onClick={() => onSelectTheme(theme.key)}
                      className="flex min-h-0 cursor-pointer flex-col justify-between gap-2 rounded-2xl border-2 p-2.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45"
                      style={{
                        background: isSelected
                          ? 'var(--bf-surface-active)'
                          : 'var(--bf-surface-hover)',
                        borderColor: isSelected ? 'var(--bf-accent)' : 'var(--bf-border)',
                        color: 'var(--bf-text)',
                      }}
                    >
                      <div className="flex min-h-[34px] w-full flex-1 overflow-hidden rounded-xl border border-black/10 shadow-inner">
                        {theme.swatches.map((hex, i) => (
                          <span key={i} className="h-full flex-1" style={{ background: hex }} />
                        ))}
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-1.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold sm:text-[13px]">
                            {theme.label}
                          </p>
                          <p
                            className="truncate text-[10px] font-semibold"
                            style={{ color: 'var(--bf-text-muted)' }}
                          >
                            {theme.subtitle}
                          </p>
                        </div>
                        {isSelected && (
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full shadow-sm"
                            style={{
                              background: 'var(--bf-accent)',
                              color: 'var(--bf-accent-text)',
                            }}
                          >
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
