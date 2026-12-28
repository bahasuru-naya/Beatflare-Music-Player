import { SUPPORTED_AUDIO_EXTENSIONS } from '../data/audioConstants';
import { logger } from './logger';

const AUTHORIZED_FETCH_TIMEOUT_MS = 20000;
const MAX_AUTHORIZED_AUDIO_BYTES = 120 * 1024 * 1024; // 120 MB safety guard

export class AudioTrimError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AudioTrimError';
  }
}

export interface TrimRangeValidation {
  valid: boolean;
  error?: string;
}

export function validateTrimRange(
  startTime: number,
  endTime: number,
  duration: number
): TrimRangeValidation {
  if (!Number.isFinite(duration) || duration <= 0) {
    return { valid: false, error: 'Audio duration is invalid or zero.' };
  }
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
    return { valid: false, error: 'Start and end timestamps must be valid numbers.' };
  }
  if (startTime < 0) {
    return { valid: false, error: 'Start time cannot be negative.' };
  }
  if (endTime > duration + 0.015) {
    return { valid: false, error: 'End time cannot exceed the original audio duration.' };
  }
  if (endTime - startTime < 0.25) {
    return { valid: false, error: 'Selected segment must be at least 0.25 seconds long.' };
  }
  return { valid: true };
}

/** Downsamples an AudioBuffer into normalized waveform peak buckets [0..1] without blocking UI. */
export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 180): number[] {
  const safeBuckets = Math.max(24, Math.min(600, Math.floor(bucketCount)));
  const totalSamples = buffer.length;
  if (totalSamples === 0 || buffer.numberOfChannels === 0) {
    return new Array(safeBuckets).fill(0.05);
  }

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  const blockSize = Math.max(1, Math.floor(totalSamples / safeBuckets));
  const step = Math.max(1, Math.floor(blockSize / 64)); // stride for huge files
  const peaks: number[] = new Array(safeBuckets).fill(0);
  let maxPeak = 0;

  for (let i = 0; i < safeBuckets; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let peak = 0;

    for (let s = start; s < end; s += step) {
      for (let ch = 0; ch < channels.length; ch++) {
        const v = Math.abs(channels[ch][s]);
        if (v > peak) peak = v;
      }
    }
    peaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  const norm = maxPeak > 0 ? maxPeak : 1;
  return peaks.map((p) => Math.max(0.04, p / norm));
}

export function sliceAudioBuffer(
  context: BaseAudioContext,
  source: AudioBuffer,
  startTime: number,
  endTime: number
): AudioBuffer {
  const validation = validateTrimRange(startTime, endTime, source.duration);
  if (!validation.valid) {
    throw new AudioTrimError(validation.error || 'Invalid trim range.');
  }

  const sampleRate = source.sampleRate;
  const clampedStart = Math.max(0, Math.min(startTime, source.duration));
  const clampedEnd = Math.max(clampedStart, Math.min(endTime, source.duration));
  const startOffset = Math.max(0, Math.floor(clampedStart * sampleRate));
  const endOffset = Math.min(source.length, Math.ceil(clampedEnd * sampleRate));
  const frameCount = Math.max(1, endOffset - startOffset);

  const trimmed = context.createBuffer(source.numberOfChannels, frameCount, sampleRate);
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const srcData = source.getChannelData(ch);
    const dstData = trimmed.getChannelData(ch);
    dstData.set(srcData.subarray(startOffset, endOffset));
  }
  return trimmed;
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/** Encodes a Web Audio AudioBuffer into a standard 16-bit PCM WAV Blob. */
export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1)));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new AudioTrimError('Web Audio API is not supported in this browser.');
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuf = await file.arrayBuffer();
    // Copy slice so decodeAudioData never detaches shared memory
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch (err) {
    logger.warn('AudioTrimmer', 'Failed decoding audio buffer', err);
    throw new AudioTrimError(
      'Unable to decode this audio file. The codec may be unsupported or the file may be corrupted.'
    );
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function trimAudioFileToWav(params: {
  sourceFile: File;
  startTime: number;
  endTime: number;
  outputBaseName?: string;
}): Promise<{ file: File; duration: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new AudioTrimError('Web Audio API is not supported in this browser.');
  }

  const decoded = await decodeAudioFile(params.sourceFile);
  const validation = validateTrimRange(params.startTime, params.endTime, decoded.duration);
  if (!validation.valid) {
    throw new AudioTrimError(validation.error || 'Invalid trim boundaries.');
  }

  const ctx = new AudioCtx();
  try {
    const sliced = sliceAudioBuffer(ctx, decoded, params.startTime, params.endTime);
    const wavBlob = encodeAudioBufferToWavBlob(sliced);
    const base = (params.outputBaseName || params.sourceFile.name.replace(/\.[^/.]+$/, ''))
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .trim();
    const finalName = `${base || 'trimmed-track'}-trimmed.wav`;
    const file = new File([wavBlob], finalName, { type: 'audio/wav' });
    return { file, duration: sliced.duration };
  } catch (err) {
    if (err instanceof AudioTrimError) throw err;
    logger.error('AudioTrimmer', 'Audio encoding failed', err);
    throw new AudioTrimError('Failed encoding the trimmed audio segment.');
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function isAuthorizedDirectAudioUrl(urlInput: string): { valid: boolean; url?: URL; error?: string } {
  const trimmed = urlInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a direct audio download URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a valid URL starting with https:// or http://.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP/HTTPS authorized direct audio links are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host === 'music.youtube.com'
  ) {
    return {
      valid: false,
      error:
        'Direct YouTube stream extraction is not permitted. Use YouTube Discovery to preview videos, or import an authorized audio file directly from a permitted source.',
    };
  }

  return { valid: true, url: parsed };
}

export interface UrlDownloadProgress {
  loadedBytes: number;
  totalBytes?: number;
  percent?: number;
}

export async function fetchAuthorizedAudioFromUrl(
  urlInput: string,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: UrlDownloadProgress) => void;
  }
): Promise<File> {
  const check = isAuthorizedDirectAudioUrl(urlInput);
  if (!check.valid || !check.url) {
    throw new AudioTrimError(check.error || 'Invalid URL.');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AudioTrimError('You appear to be offline. Check your connection and try again.');
  }

  const externalSignal = options?.signal;
  if (externalSignal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), AUTHORIZED_FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(check.url.toString(), { signal: controller.signal });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new AudioTrimError('Access denied (HTTP 403). Ensure this link permits direct downloading.');
      }
      if (res.status === 404) {
        throw new AudioTrimError('Audio file was not found at this URL (HTTP 404).');
      }
      throw new AudioTrimError(`Download failed (HTTP ${res.status}).`);
    }

    const lenHeader = res.headers.get('content-length');
    const parsedLen = lenHeader ? parseInt(lenHeader, 10) : NaN;
    const totalBytes = Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined;
    if (totalBytes && totalBytes > MAX_AUTHORIZED_AUDIO_BYTES) {
      throw new AudioTrimError('Audio file exceeds the 120 MB browser import limit.');
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const pathName = check.url.pathname.split('/').pop() || 'authorized-audio.mp3';
    const ext = pathName.split('.').pop()?.toLowerCase() || '';
    const hasAudioExt = (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);

    if (
      contentType &&
      !contentType.startsWith('audio/') &&
      !contentType.includes('octet-stream') &&
      !hasAudioExt
    ) {
      throw new AudioTrimError(
        `The URL returned "${contentType}" instead of a supported audio file.`
      );
    }

    let blob: Blob;
    const reader = res.body?.getReader?.();
    if (reader) {
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;
      options?.onProgress?.({
        loadedBytes: 0,
        totalBytes,
        percent: totalBytes ? 0 : undefined,
      });
      const onReaderAbort = () => {
        void reader.cancel().catch(() => {});
      };
      controller.signal.addEventListener('abort', onReaderAbort, { once: true });
      try {
        while (true) {
          if (externalSignal?.aborted) {
            throw new DOMException('Download cancelled', 'AbortError');
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            loadedBytes += value.byteLength;
            if (loadedBytes > MAX_AUTHORIZED_AUDIO_BYTES) {
              void reader.cancel().catch(() => {});
              throw new AudioTrimError('Audio file exceeds the 120 MB browser import limit.');
            }
            chunks.push(value);
            options?.onProgress?.({
              loadedBytes,
              totalBytes,
              percent: totalBytes
                ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
                : undefined,
            });
          }
        }
      } finally {
        controller.signal.removeEventListener('abort', onReaderAbort);
      }
      blob = new Blob(chunks as BlobPart[], { type: contentType || 'audio/mpeg' });
    } else {
      blob = await res.blob();
    }

    if (blob.size === 0) {
      throw new AudioTrimError('Downloaded file is empty.');
    }
    if (blob.size > MAX_AUTHORIZED_AUDIO_BYTES) {
      throw new AudioTrimError('Audio file exceeds the 120 MB browser import limit.');
    }

    options?.onProgress?.({
      loadedBytes: blob.size,
      totalBytes: totalBytes ?? blob.size,
      percent: 100,
    });

    const safeFileName = hasAudioExt ? pathName : `${pathName.replace(/\.[^/.]+$/, '') || 'imported-track'}.mp3`;
    return new File([blob], safeFileName, { type: blob.type || 'audio/mpeg' });
  } catch (err) {
    if (err instanceof AudioTrimError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (externalSignal?.aborted) throw err;
      throw new AudioTrimError('Audio download timed out. Please check your connection and retry.');
    }
    logger.warn('AuthorizedImport', 'Failed fetching authorized audio URL', err);
    throw new AudioTrimError(
      'Could not download this audio URL (it may block cross-origin requests or be unavailable). You can download permitted files directly and import them from your device.'
    );
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<{
    name: string;
    getFileHandle: (
      name: string,
      opts?: { create?: boolean }
    ) => Promise<{
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  }>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    name: string;
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export async function saveAudioFileToPreferredLocation(file: File): Promise<{
  saved: boolean;
  canceled?: boolean;
  locationLabel: string;
}> {
  const win = window as DirectoryPickerWindow;

  if (typeof win.showDirectoryPicker === 'function') {
    try {
      const dir = await win.showDirectoryPicker({ mode: 'readwrite' });
      const handle = await dir.getFileHandle(file.name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(file);
      await writable.close();
      return { saved: true, locationLabel: `folder "${dir.name}"` };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { saved: false, canceled: true, locationLabel: '' };
      }
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        throw new AudioTrimError('Folder write permission was denied.');
      }
      logger.warn('AudioSave', 'Directory picker failed, falling back to file save', err);
    }
  }

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: file.name,
        types: [
          {
            description: 'Audio File',
            accept: { 'audio/wav': ['.wav'], 'audio/mpeg': ['.mp3'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(file);
      await writable.close();
      return { saved: true, locationLabel: handle.name || file.name };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { saved: false, canceled: true, locationLabel: '' };
      }
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        throw new AudioTrimError('File save permission was denied.');
      }
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { saved: true, locationLabel: file.name };
}
