import { logger } from './logger';

export const BEATFLARE_LIST_FORMAT = 'beatflare-playlist' as const;
export const BEATFLARE_LIST_VERSION = 1 as const;
export const BEATFLARE_LIST_EXTENSION = '.beatflarelist' as const;
export const MAX_PLAYLIST_FILE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export type TrackSourceType = 'local-file' | 'sample' | 'authorized-url' | 'trimmed';

export interface BeatflarePlaylistTrack {
  id: string;
  order: number;
  title: string;
  artist?: string;
  album?: string;
  duration: number;
  sourceType: TrackSourceType;
  sourceRef: string;
  fileName: string;
  mimeType?: string;
  fileSize?: number;
  attribution?: string;
  license?: string;
  addedAt: string;
}

export interface BeatflarePlaylistDocument {
  format: typeof BEATFLARE_LIST_FORMAT;
  version: number;
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  artworkUrl?: string;
  tracks: BeatflarePlaylistTrack[];
  metadata?: {
    appVersion?: string;
    totalDuration?: number;
    trackCount?: number;
  };
}

export interface SavedPlaylistRecord extends BeatflarePlaylistDocument {
  origin: 'app-library' | 'imported-file';
  lastExportedAt?: string;
  lastExportFileName?: string;
}

export class PlaylistValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlaylistValidationError';
  }
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function sanitizeText(val: unknown, maxLen = 240): string {
  if (typeof val !== 'string') return '';
  // Strip ASCII control chars except basic whitespace; never interpret HTML/scripts
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isSafeSourceRef(sourceType: TrackSourceType, ref: string): boolean {
  const trimmed = ref.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html')
  ) {
    return false;
  }
  if (sourceType === 'authorized-url') {
    try {
      const url = new URL(trimmed);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return true;
}

function isSafeArtworkUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url.trim()) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('/') || trimmed.startsWith('./')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const VALID_SOURCE_TYPES: ReadonlySet<string> = new Set([
  'local-file',
  'sample',
  'authorized-url',
  'trimmed',
]);

export function validateBeatflareList(raw: unknown): BeatflarePlaylistDocument {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new PlaylistValidationError('Playlist file must contain a valid JSON object.');
  }

  const obj = raw as Record<string, unknown>;

  if (obj.format !== BEATFLARE_LIST_FORMAT) {
    throw new PlaylistValidationError(
      `Invalid playlist format. Expected "${BEATFLARE_LIST_FORMAT}".`
    );
  }

  if (typeof obj.version !== 'number' || !Number.isInteger(obj.version)) {
    throw new PlaylistValidationError('Playlist version is missing or invalid.');
  }

  if (obj.version < 1 || obj.version > BEATFLARE_LIST_VERSION) {
    throw new PlaylistValidationError(
      `Unsupported playlist version (${obj.version}). Supported version: ${BEATFLARE_LIST_VERSION}.`
    );
  }

  if (!isNonEmptyString(obj.name)) {
    throw new PlaylistValidationError('Playlist metadata is missing a valid "name".');
  }

  if (!isNonEmptyString(obj.createdAt) || Number.isNaN(Date.parse(obj.createdAt))) {
    throw new PlaylistValidationError('Playlist metadata has an invalid "createdAt" timestamp.');
  }

  if (!isNonEmptyString(obj.updatedAt) || Number.isNaN(Date.parse(obj.updatedAt))) {
    throw new PlaylistValidationError('Playlist metadata has an invalid "updatedAt" timestamp.');
  }

  if (!Array.isArray(obj.tracks)) {
    throw new PlaylistValidationError('Playlist is missing a valid "tracks" array.');
  }

  const validatedTracks: BeatflarePlaylistTrack[] = obj.tracks.map((item, idx) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new PlaylistValidationError(`Track at position ${idx + 1} is malformed.`);
    }
    const t = item as Record<string, unknown>;

    const title = sanitizeText(t.title, 200);
    if (!title) {
      throw new PlaylistValidationError(`Track at position ${idx + 1} is missing a title.`);
    }

    const sourceTypeRaw = typeof t.sourceType === 'string' ? t.sourceType : 'local-file';
    if (!VALID_SOURCE_TYPES.has(sourceTypeRaw)) {
      throw new PlaylistValidationError(
        `Track "${title}" has an unsupported sourceType ("${sourceTypeRaw}").`
      );
    }
    const sourceType = sourceTypeRaw as TrackSourceType;

    const sourceRef = sanitizeText(t.sourceRef, 1024);
    if (!isSafeSourceRef(sourceType, sourceRef)) {
      throw new PlaylistValidationError(
        `Track "${title}" contains an invalid or unsafe audio source reference.`
      );
    }

    const fileName = sanitizeText(t.fileName, 260) || sourceRef;
    const duration =
      typeof t.duration === 'number' && Number.isFinite(t.duration) && t.duration >= 0
        ? t.duration
        : 0;
    const order =
      typeof t.order === 'number' && Number.isInteger(t.order) && t.order >= 0 ? t.order : idx;

    return {
      id: sanitizeText(t.id, 120) || `track-${idx}-${Date.now()}`,
      order,
      title,
      artist: sanitizeText(t.artist, 160) || undefined,
      album: sanitizeText(t.album, 160) || undefined,
      duration,
      sourceType,
      sourceRef,
      fileName,
      mimeType: sanitizeText(t.mimeType, 80) || undefined,
      fileSize:
        typeof t.fileSize === 'number' && Number.isFinite(t.fileSize) && t.fileSize >= 0
          ? t.fileSize
          : undefined,
      attribution: sanitizeText(t.attribution, 800) || undefined,
      license: sanitizeText(t.license, 160) || undefined,
      addedAt:
        isNonEmptyString(t.addedAt) && !Number.isNaN(Date.parse(t.addedAt))
          ? t.addedAt
          : obj.createdAt as string,
    };
  });

  validatedTracks.sort((a, b) => a.order - b.order);
  const normalizedTracks = validatedTracks.map((tr, i) => ({ ...tr, order: i }));

  const totalDuration = normalizedTracks.reduce((sum, tr) => sum + tr.duration, 0);

  return {
    format: BEATFLARE_LIST_FORMAT,
    version: BEATFLARE_LIST_VERSION,
    id: sanitizeText(obj.id, 120) || `pl-${Date.now()}`,
    name: sanitizeText(obj.name, 140),
    description: sanitizeText(obj.description, 500) || undefined,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
    artworkUrl: isSafeArtworkUrl(obj.artworkUrl),
    tracks: normalizedTracks,
    metadata: {
      appVersion:
        typeof (obj.metadata as Record<string, unknown> | undefined)?.appVersion === 'string'
          ? sanitizeText((obj.metadata as Record<string, unknown>).appVersion, 40)
          : undefined,
      totalDuration,
      trackCount: normalizedTracks.length,
    },
  };
}

export function serializeBeatflareList(playlist: BeatflarePlaylistDocument): string {
  const totalDuration = playlist.tracks.reduce((sum, tr) => sum + (tr.duration || 0), 0);
  const doc: BeatflarePlaylistDocument = {
    format: BEATFLARE_LIST_FORMAT,
    version: BEATFLARE_LIST_VERSION,
    id: playlist.id,
    name: sanitizeText(playlist.name, 140) || 'Untitled Playlist',
    description: playlist.description ? sanitizeText(playlist.description, 500) : undefined,
    createdAt: playlist.createdAt,
    updatedAt: playlist.updatedAt,
    artworkUrl: isSafeArtworkUrl(playlist.artworkUrl),
    tracks: playlist.tracks.map((tr, idx) => ({
      ...tr,
      order: idx,
    })),
    metadata: {
      appVersion: playlist.metadata?.appVersion ?? '2.1.0',
      totalDuration,
      trackCount: playlist.tracks.length,
    },
  };
  return JSON.stringify(doc, null, 2);
}

export async function parseBeatflareListFile(file: File): Promise<BeatflarePlaylistDocument> {
  if (!file) {
    throw new PlaylistValidationError('No playlist file provided.');
  }

  if (file.size === 0) {
    throw new PlaylistValidationError('The selected playlist file is empty.');
  }

  if (file.size > MAX_PLAYLIST_FILE_BYTES) {
    throw new PlaylistValidationError('Playlist file exceeds the 10 MB maximum allowed size.');
  }

  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(BEATFLARE_LIST_EXTENSION) && !lowerName.endsWith('.json')) {
    throw new PlaylistValidationError(
      `Unsupported file extension. Please select a "${BEATFLARE_LIST_EXTENSION}" file.`
    );
  }

  let text: string;
  try {
    text = await file.text();
  } catch (err) {
    logger.error('PlaylistImport', 'Failed reading playlist file text', err);
    throw new PlaylistValidationError('Could not read the playlist file. Check file permissions.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PlaylistValidationError(
      'Malformed JSON: this file is corrupted or not a valid .beatflarelist playlist.'
    );
  }

  return validateBeatflareList(parsed);
}

export function sanitizeBaseFileName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Beatflare-Playlist';
}

export function ensureUniquePlaylistFileName(
  desiredName: string,
  existingNames: Iterable<string>
): string {
  const base = sanitizeBaseFileName(desiredName).replace(/\.beatflarelist$/i, '');
  const existingSet = new Set(Array.from(existingNames, (n) => n.toLowerCase()));

  const first = `${base}${BEATFLARE_LIST_EXTENSION}`;
  if (!existingSet.has(first.toLowerCase())) {
    return first;
  }

  let counter = 2;
  while (counter < 1000) {
    const candidate = `${base} (${counter})${BEATFLARE_LIST_EXTENSION}`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${base}-${Date.now()}${BEATFLARE_LIST_EXTENSION}`;
}

export interface SavePlaylistResult {
  fileName: string;
  method: 'file-picker' | 'download';
  canceled?: boolean;
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: Array<{
      description: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    name: string;
    createWritable: () => Promise<{
      write: (data: string | Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export async function saveBeatflareListToDisk(
  playlist: BeatflarePlaylistDocument,
  existingExportNames: string[] = []
): Promise<SavePlaylistResult> {
  const json = serializeBeatflareList(playlist);
  const suggestedFileName = ensureUniquePlaylistFileName(playlist.name, existingExportNames);
  const win = window as SaveFilePickerWindow;

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: suggestedFileName,
        excludeAcceptAllOption: false,
        types: [
          {
            description: 'Beatflare Playlist (.beatflarelist)',
            accept: { 'application/json': [BEATFLARE_LIST_EXTENSION] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(new Blob([json], { type: 'application/json' }));
      await writable.close();
      return {
        fileName: handle.name || suggestedFileName,
        method: 'file-picker',
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { fileName: suggestedFileName, method: 'file-picker', canceled: true };
      }
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        throw new Error('Write permission denied by browser or operating system.');
      }
      logger.warn('PlaylistExport', 'showSaveFilePicker failed, falling back to download', err);
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = suggestedFileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    fileName: suggestedFileName,
    method: 'download',
  };
}
