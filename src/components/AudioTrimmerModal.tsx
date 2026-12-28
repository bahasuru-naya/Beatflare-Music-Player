import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderPlus,
  Loader2,
  Pause,
  Play,
  Plus,
  Scissors,
  X,
} from 'lucide-react';
import {
  decodeAudioFile,
  extractWaveformPeaks,
  saveAudioFileToPreferredLocation,
  trimAudioFileToWav,
  validateTrimRange,
} from '../utils/audioTrimmer';
import type { SavedPlaylistRecord } from '../utils/playlistFormat';
import { cleanSongTitle, formatTime } from '../utils/storage';
import { logger } from '../utils/logger';

export interface TrimmedTrackPayload {
  file: File;
  title: string;
  artist?: string;
  duration: number;
  attribution?: string;
  license?: string;
  target:
    | { kind: 'queue' }
    | { kind: 'existing-playlist'; playlistId: string }
    | { kind: 'new-playlist'; playlistName: string };
}

interface AudioTrimmerModalProps {
  open: boolean;
  sourceFile: File | null;
  sourceMeta?: {
    title?: string;
    artist?: string;
    attribution?: string;
    license?: string;
  };
  defaultTarget?: {
    kind: 'queue' | 'existing' | 'new';
    playlistId?: string;
    playlistName?: string;
  };
  savedPlaylists: SavedPlaylistRecord[];
  onClose: () => void;
  onAddResult: (payload: TrimmedTrackPayload) => Promise<void>;
}

export function AudioTrimmerModal({
  open,
  sourceFile,
  sourceMeta,
  defaultTarget,
  savedPlaylists,
  onClose,
  onAddResult,
}: AudioTrimmerModalProps) {
  const [decoding, setDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewPlayhead, setPreviewPlayhead] = useState(0);

  const [trackTitle, setTrackTitle] = useState('');
  const [targetType, setTargetType] = useState<'queue' | 'existing' | 'new'>('queue');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const previewRafRef = useRef<number>(0);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeDragRef = useRef<'start' | 'end' | null>(null);

  const stopPreview = () => {
    if (previewRafRef.current) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = 0;
    }
    if (previewSrcRef.current) {
      try {
        previewSrcRef.current.onended = null;
        previewSrcRef.current.stop();
        previewSrcRef.current.disconnect();
      } catch {
        // already stopped
      }
      previewSrcRef.current = null;
    }
    if (previewCtxRef.current) {
      void previewCtxRef.current.close().catch(() => {});
      previewCtxRef.current = null;
    }
    setIsPreviewing(false);
  };

  // Decode audio & compute waveform whenever modal opens with a file
  useEffect(() => {
    if (!open || !sourceFile) {
      stopPreview();
      return;
    }

    let canceled = false;
    setDecoding(true);
    setDecodeError(null);
    setStatusMessage(null);
    setPeaks([]);
    setDuration(0);
    setStartTime(0);
    setEndTime(0);
    setTrackTitle(sourceMeta?.title || cleanSongTitle(sourceFile.name));
    if (
      defaultTarget?.kind === 'existing' &&
      defaultTarget.playlistId &&
      savedPlaylists.some((p) => p.id === defaultTarget.playlistId)
    ) {
      setTargetType('existing');
      setSelectedPlaylistId(defaultTarget.playlistId);
    } else if (defaultTarget?.kind === 'new') {
      setTargetType('new');
      setNewPlaylistName(defaultTarget.playlistName || '');
      setSelectedPlaylistId(savedPlaylists[0]?.id || '');
    } else {
      setTargetType('queue');
      setSelectedPlaylistId(savedPlaylists[0]?.id || '');
    }

    (async () => {
      try {
        const buffer = await decodeAudioFile(sourceFile);
        if (canceled) return;
        audioBufferRef.current = buffer;
        const computedPeaks = extractWaveformPeaks(buffer, 160);
        setPeaks(computedPeaks);
        setDuration(buffer.duration);
        setStartTime(0);
        setEndTime(buffer.duration);
        setPreviewPlayhead(0);
      } catch (err) {
        if (canceled) return;
        setDecodeError(
          err instanceof Error
            ? err.message
            : 'Could not decode this audio file for trimming.'
        );
      } finally {
        if (!canceled) setDecoding(false);
      }
    })();

    return () => {
      canceled = true;
      stopPreview();
    };
  }, [open, sourceFile, sourceMeta?.title, defaultTarget, savedPlaylists]);

  // Draw waveform canvas cleanly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0 || duration <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.floor(rect.width || 540));
    const h = Math.max(100, Math.floor(rect.height || 140));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, w, h);

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--bf-accent').trim() ||
      '#0077b6';
    const muted = 'rgba(148, 163, 184, 0.32)';

    const startRatio = startTime / duration;
    const endRatio = endTime / duration;

    // Highlighted selection region
    const sx = startRatio * w;
    const ex = endRatio * w;
    ctx.fillStyle = `color-mix(in srgb, ${accent} 16%, transparent)`;
    ctx.fillRect(sx, 0, Math.max(2, ex - sx), h);

    // Waveform bars
    const count = peaks.length;
    const step = w / count;
    const barW = Math.max(1.5, step * 0.65);
    const cy = h / 2;

    for (let i = 0; i < count; i++) {
      const ratio = (i + 0.5) / count;
      const inSelection = ratio >= startRatio && ratio <= endRatio;
      const barH = Math.max(4, peaks[i] * (h * 0.84));
      ctx.fillStyle = inSelection ? accent : muted;
      ctx.beginPath();
      ctx.roundRect(i * step, cy - barH / 2, barW, barH, 2);
      ctx.fill();
    }

    // Playhead during preview
    if (isPreviewing) {
      const px = (previewPlayhead / duration) * w;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  }, [peaks, duration, startTime, endTime, isPreviewing, previewPlayhead]);

  const togglePreview = async () => {
    if (isPreviewing) {
      stopPreview();
      return;
    }

    const buffer = audioBufferRef.current;
    if (!buffer) return;
    const validation = validateTrimRange(startTime, endTime, duration);
    if (!validation.valid) {
      setStatusMessage({ type: 'error', text: validation.error || 'Invalid range.' });
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      previewCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      const segDuration = endTime - startTime;
      const startedAt = ctx.currentTime;
      src.start(0, startTime, segDuration);
      previewSrcRef.current = src;
      setIsPreviewing(true);
      setPreviewPlayhead(startTime);

      src.onended = () => {
        stopPreview();
      };

      const tick = () => {
        if (!previewCtxRef.current) return;
        const elapsed = previewCtxRef.current.currentTime - startedAt;
        const pos = Math.min(endTime, startTime + elapsed);
        setPreviewPlayhead(pos);
        if (elapsed < segDuration) {
          previewRafRef.current = requestAnimationFrame(tick);
        }
      };
      previewRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      logger.error('AudioTrimmer', 'Preview playback failed', err);
      stopPreview();
      setStatusMessage({ type: 'error', text: 'Failed to preview audio segment.' });
    }
  };

  const timeFromClientX = (clientX: number): number => {
    const el = waveformRef.current;
    if (!el || duration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.min(duration, Math.round(ratio * duration * 100) / 100);
  };

  const handleWaveformPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    forceHandle?: 'start' | 'end'
  ) => {
    if (duration <= 0) return;
    e.preventDefault();
    const t = timeFromClientX(e.clientX);
    const chosen =
      forceHandle ??
      (Math.abs(t - startTime) <= Math.abs(t - endTime) ? 'start' : 'end');
    activeDragRef.current = chosen;
    waveformRef.current?.setPointerCapture(e.pointerId);

    if (chosen === 'start') {
      setStartTime(Math.min(t, Math.max(0, endTime - 0.3)));
    } else {
      setEndTime(Math.max(t, Math.min(duration, startTime + 0.3)));
    }
  };

  const handleWaveformPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDragRef.current || duration <= 0) return;
    const t = timeFromClientX(e.clientX);
    if (activeDragRef.current === 'start') {
      setStartTime(Math.max(0, Math.min(t, endTime - 0.3)));
    } else {
      setEndTime(Math.min(duration, Math.max(t, startTime + 0.3)));
    }
  };

  const handleWaveformPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current && waveformRef.current?.hasPointerCapture(e.pointerId)) {
      waveformRef.current.releasePointerCapture(e.pointerId);
    }
    activeDragRef.current = null;
  };

  const validation = validateTrimRange(startTime, endTime, duration);
  const startPct = duration > 0 ? (startTime / duration) * 100 : 0;
  const endPct = duration > 0 ? (endTime / duration) * 100 : 100;

  const handleExportToDisk = async () => {
    if (!sourceFile || !validation.valid) return;
    setExporting(true);
    setStatusMessage(null);
    try {
      const isFullUnchanged =
        Math.abs(startTime) < 0.05 && Math.abs(endTime - duration) < 0.05;
      const file = isFullUnchanged
        ? sourceFile
        : (
            await trimAudioFileToWav({
              sourceFile,
              startTime,
              endTime,
              outputBaseName: trackTitle,
            })
          ).file;
      const res = await saveAudioFileToPreferredLocation(file);
      if (res.canceled) {
        setStatusMessage({ type: 'error', text: 'Save was canceled.' });
      } else {
        setStatusMessage({
          type: 'success',
          text: `Exported audio (${file.name}) to ${res.locationLabel}.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed exporting audio.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleCommitToPlaylist = async (saveCopyToDisk: boolean) => {
    if (!sourceFile || !validation.valid) return;
    if (targetType === 'new' && !newPlaylistName.trim()) {
      setStatusMessage({ type: 'error', text: 'Enter a name for your new playlist.' });
      return;
    }
    if (targetType === 'existing' && !selectedPlaylistId) {
      setStatusMessage({ type: 'error', text: 'Select an existing playlist.' });
      return;
    }

    setExporting(true);
    setStatusMessage(null);
    stopPreview();

    try {
      const isFullUnchanged =
        Math.abs(startTime) < 0.05 && Math.abs(endTime - duration) < 0.05;

      const result = isFullUnchanged
        ? { file: sourceFile, duration }
        : await trimAudioFileToWav({
            sourceFile,
            startTime,
            endTime,
            outputBaseName: trackTitle,
          });

      if (saveCopyToDisk) {
        const saved = await saveAudioFileToPreferredLocation(result.file);
        if (saved.canceled) {
          setExporting(false);
          setStatusMessage({ type: 'error', text: 'Folder/file export was canceled.' });
          return;
        }
      }

      const target: TrimmedTrackPayload['target'] =
        targetType === 'existing'
          ? { kind: 'existing-playlist', playlistId: selectedPlaylistId }
          : targetType === 'new'
          ? { kind: 'new-playlist', playlistName: newPlaylistName.trim() }
          : { kind: 'queue' };

      await onAddResult({
        file: result.file,
        title: trackTitle.trim() || cleanSongTitle(result.file.name),
        artist: sourceMeta?.artist,
        duration: result.duration,
        attribution: sourceMeta?.attribution,
        license: sourceMeta?.license,
        target,
      });

      onClose();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed adding audio track.',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[104] flex items-center justify-center bg-black/65 p-3 backdrop-blur-md sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Audio Trimmer and Import Studio"
            className="bf-panel flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-2xl"
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-3 border-b px-5 py-3.5"
              style={{ borderColor: 'var(--bf-border)' }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  <Scissors size={18} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold">Trim & Add Audio</h2>
                  <p className="truncate text-xs font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                    {sourceFile?.name || 'Select segment boundaries'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close trimmer"
                className="bf-subcard flex h-8 w-8 cursor-pointer items-center justify-center rounded-full"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="bf-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {decoding ? (
                <div className="bf-subcard flex h-44 flex-col items-center justify-center gap-2 rounded-2xl">
                  <Loader2 size={28} className="animate-spin" style={{ color: 'var(--bf-accent)' }} />
                  <p className="text-xs font-bold">Decoding audio waveform...</p>
                </div>
              ) : decodeError ? (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-500">
                  <div className="flex items-center gap-2 font-extrabold">
                    <AlertCircle size={18} />
                    <span>Cannot Decode Audio</span>
                  </div>
                  <p className="mt-1 text-xs">{decodeError}</p>
                </div>
              ) : (
                <>
                  {/* Track Name Input */}
                  <div>
                    <label
                      htmlFor="bf-trim-title"
                      className="mb-1 block text-xs font-extrabold"
                    >
                      Track Title
                    </label>
                    <input
                      id="bf-trim-title"
                      type="text"
                      value={trackTitle}
                      onChange={(e) => setTrackTitle(e.target.value)}
                      className="bf-subcard w-full rounded-xl px-3.5 py-2 text-sm font-bold focus:outline-none"
                    />
                  </div>

                  {/* Interactive Touch + Mouse Waveform */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                      <span>Interactive Waveform</span>
                      <span className="tabular-nums" style={{ color: 'var(--bf-text-muted)' }}>
                        Selected: {formatTime(Math.max(0, endTime - startTime))} / {formatTime(duration)}
                      </span>
                    </div>

                    <div className="bf-subcard rounded-2xl px-4">
                      <div
                        ref={waveformRef}
                        onPointerDown={(e) => handleWaveformPointerDown(e)}
                        onPointerMove={handleWaveformPointerMove}
                        onPointerUp={handleWaveformPointerUp}
                        onPointerCancel={handleWaveformPointerUp}
                        className="relative h-32 w-full cursor-crosshair touch-none select-none"
                      >
                        <canvas ref={canvasRef} className="block h-full w-full" />

                        {/* Start Drag Handle */}
                        <div
                          role="slider"
                          tabIndex={0}
                          aria-label="Trim start handle"
                          aria-valuemin={0}
                          aria-valuemax={duration}
                          aria-valuenow={startTime}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            handleWaveformPointerDown(e, 'start');
                          }}
                          style={{ left: `${startPct}%`, background: 'var(--bf-accent)' }}
                          className="absolute bottom-0 top-0 z-10 w-1.5 -translate-x-1/2 cursor-ew-resize"
                        >
                          <span
                            className="absolute left-1/2 top-2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white text-[10px] font-extrabold text-white shadow-md"
                            style={{ background: 'var(--bf-accent)' }}
                          >
                            S
                          </span>
                        </div>

                        {/* End Drag Handle */}
                        <div
                          role="slider"
                          tabIndex={0}
                          aria-label="Trim end handle"
                          aria-valuemin={0}
                          aria-valuemax={duration}
                          aria-valuenow={endTime}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            handleWaveformPointerDown(e, 'end');
                          }}
                          style={{ left: `${endPct}%`, background: 'var(--bf-accent)' }}
                          className="absolute bottom-0 top-0 z-10 w-1.5 -translate-x-1/2 cursor-ew-resize"
                        >
                          <span
                            className="absolute bottom-2 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white text-[10px] font-extrabold text-white shadow-md"
                            style={{ background: 'var(--bf-accent)' }}
                          >
                            E
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Fine Timestamp Controls + Segment Preview */}
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
                      <div className="bf-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <label htmlFor="bf-trim-start" className="text-xs font-extrabold">
                          Start (s)
                        </label>
                        <input
                          id="bf-trim-start"
                          type="number"
                          min={0}
                          max={Math.max(0, endTime - 0.3)}
                          step={0.1}
                          value={Number(startTime.toFixed(2))}
                          onChange={(e) => setStartTime(parseFloat(e.target.value) || 0)}
                          className="w-20 bg-transparent text-right text-xs font-extrabold tabular-nums focus:outline-none"
                        />
                      </div>

                      <div className="bf-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <label htmlFor="bf-trim-end" className="text-xs font-extrabold">
                          End (s)
                        </label>
                        <input
                          id="bf-trim-end"
                          type="number"
                          min={Math.min(duration, startTime + 0.3)}
                          max={Number(duration.toFixed(2))}
                          step={0.1}
                          value={Math.min(Number(duration.toFixed(2)), Number(endTime.toFixed(2)))}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setEndTime(Number.isFinite(val) ? Math.min(duration, val) : duration);
                          }}
                          className="w-20 bg-transparent text-right text-xs font-extrabold tabular-nums focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!validation.valid}
                        onClick={() => void togglePreview()}
                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-45"
                        style={{
                          background: 'var(--bf-accent)',
                          color: 'var(--bf-accent-text)',
                        }}
                      >
                        {isPreviewing ? <Pause size={14} /> : <Play size={14} />}
                        <span>{isPreviewing ? 'Stop Preview' : 'Preview Segment'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Destination Selection: Queue / Existing Playlist / New Playlist */}
                  <div className="bf-subcard space-y-3 rounded-2xl p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide">
                      Add To Destination
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          { id: 'queue', label: 'Play Queue' },
                          { id: 'existing', label: 'Saved Playlist' },
                          { id: 'new', label: 'New Playlist' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={opt.id === 'existing' && savedPlaylists.length === 0}
                          onClick={() => setTargetType(opt.id)}
                          className="min-h-[38px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            background:
                              targetType === opt.id ? 'var(--bf-accent)' : 'var(--bf-surface)',
                            color:
                              targetType === opt.id ? 'var(--bf-accent-text)' : 'var(--bf-text)',
                            borderColor:
                              targetType === opt.id ? 'transparent' : 'var(--bf-border)',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {targetType === 'existing' && savedPlaylists.length > 0 && (
                      <select
                        aria-label="Choose saved playlist"
                        value={selectedPlaylistId}
                        onChange={(e) => setSelectedPlaylistId(e.target.value)}
                        className="bf-panel w-full rounded-xl px-3 py-2 text-xs font-bold focus:outline-none"
                      >
                        {savedPlaylists.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.name} ({pl.tracks.length} tracks)
                          </option>
                        ))}
                      </select>
                    )}

                    {targetType === 'new' && (
                      <input
                        type="text"
                        placeholder="New playlist name..."
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        className="bf-panel w-full rounded-xl px-3 py-2 text-xs font-bold focus:outline-none"
                      />
                    )}
                  </div>
                </>
              )}

              {!validation.valid && !decoding && !decodeError && (
                <p className="text-xs font-bold text-red-500">{validation.error}</p>
              )}

              {statusMessage && (
                <div
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                    statusMessage.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-red-500/15 text-red-500'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <AlertCircle size={15} />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5"
              style={{ borderColor: 'var(--bf-border)' }}
            >
              <button
                type="button"
                disabled={decoding || Boolean(decodeError) || exporting || !validation.valid}
                onClick={() => void handleExportToDisk()}
                className="bf-subcard inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download size={14} />
                <span>Export WAV</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={decoding || Boolean(decodeError) || exporting || !validation.valid}
                  onClick={() => void handleCommitToPlaylist(true)}
                  className="bf-subcard inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FolderPlus size={14} />
                  <span>Save to Folder & Add</span>
                </button>

                <button
                  type="button"
                  disabled={decoding || Boolean(decodeError) || exporting || !validation.valid}
                  onClick={() => void handleCommitToPlaylist(false)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold shadow-md transition-transform hover:scale-[1.02] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    background: 'var(--bf-accent)',
                    color: 'var(--bf-accent-text)',
                  }}
                >
                  {exporting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>Save to Playlist</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
