import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BEATFLARE_LIST_EXTENSION,
  BEATFLARE_LIST_FORMAT,
  BEATFLARE_LIST_VERSION,
  ensureUniquePlaylistFileName,
  parseBeatflareListFile,
  PlaylistValidationError,
  saveBeatflareListToDisk,
  serializeBeatflareList,
  validateBeatflareList,
  type BeatflarePlaylistDocument,
} from '../utils/playlistFormat';
import {
  createSavedPlaylistRecord,
  isDuplicateTrackInList,
} from '../utils/playlistStore';

function makeValidDoc(overrides: Partial<BeatflarePlaylistDocument> = {}): BeatflarePlaylistDocument {
  return {
    format: BEATFLARE_LIST_FORMAT,
    version: BEATFLARE_LIST_VERSION,
    id: 'pl-1',
    name: 'Roadtrip Mix',
    description: 'Night drive favorites',
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    tracks: [
      {
        id: 't-1',
        order: 0,
        title: 'Energy',
        artist: 'Elektronomia',
        duration: 185,
        sourceType: 'sample',
        sourceRef: 'Elektronomia-Energy-Sample-Music.mp3',
        fileName: 'Elektronomia-Energy-Sample-Music.mp3',
        addedAt: '2026-12-20T10:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('.beatflarelist format, validation & disk export', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('serializes and validates a complete playlist document', async () => {
    const doc = makeValidDoc();
    const json = serializeBeatflareList(doc);
    const file = new File([json], `Roadtrip${BEATFLARE_LIST_EXTENSION}`, {
      type: 'application/json',
    });

    const parsed = await parseBeatflareListFile(file);
    expect(parsed.name).toBe('Roadtrip Mix');
    expect(parsed.description).toBe('Night drive favorites');
    expect(parsed.version).toBe(1);
    expect(parsed.tracks).toHaveLength(1);
    expect(parsed.metadata?.totalDuration).toBe(185);
    expect(parsed.metadata?.trackCount).toBe(1);
  });

  it('rejects malformed JSON and empty files gracefully', async () => {
    const emptyFile = new File([], 'empty.beatflarelist', { type: 'application/json' });
    await expect(parseBeatflareListFile(emptyFile)).rejects.toThrow(PlaylistValidationError);

    const badJsonFile = new File(['{broken json'], 'bad.beatflarelist', {
      type: 'application/json',
    });
    await expect(parseBeatflareListFile(badJsonFile)).rejects.toThrow(/Malformed JSON/i);
  });

  it('rejects unsupported versions, missing metadata, and unsafe track references', () => {
    expect(() =>
      validateBeatflareList({ ...makeValidDoc(), version: 99 })
    ).toThrow(/Unsupported playlist version/i);

    expect(() =>
      validateBeatflareList({ ...makeValidDoc(), name: '' })
    ).toThrow(/missing a valid "name"/i);

    expect(() =>
      validateBeatflareList({
        ...makeValidDoc(),
        tracks: [
          {
            id: 'bad',
            order: 0,
            title: 'Bad Track',
            duration: 10,
            sourceType: 'authorized-url',
            sourceRef: 'javascript:alert(1)',
            fileName: 'evil.mp3',
            addedAt: '2026-12-20T10:00:00.000Z',
          },
        ],
      })
    ).toThrow(/invalid or unsafe audio source reference/i);
  });

  it('generates unique filenames to prevent accidental overwriting', () => {
    const first = ensureUniquePlaylistFileName('Chill Vibes', []);
    expect(first).toBe('Chill Vibes.beatflarelist');

    const second = ensureUniquePlaylistFileName('Chill Vibes', [
      'Chill Vibes.beatflarelist',
      'Chill Vibes (2).beatflarelist',
    ]);
    expect(second).toBe('Chill Vibes (3).beatflarelist');
  });

  it('handles File System Access API success, cancel, and permission denied errors', async () => {
    const doc = makeValidDoc();
    const writeSpy = vi.fn().mockResolvedValue(undefined);
    const closeSpy = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        name: 'Roadtrip Mix.beatflarelist',
        createWritable: async () => ({ write: writeSpy, close: closeSpy }),
      }),
    });

    const okRes = await saveBeatflareListToDisk(doc);
    expect(okRes.method).toBe('file-picker');
    expect(okRes.canceled).toBeFalsy();
    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);

    // AbortError -> canceled gracefully
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException('Canceled', 'AbortError')),
    });
    const cancelRes = await saveBeatflareListToDisk(doc);
    expect(cancelRes.canceled).toBe(true);

    // NotAllowedError -> readable permission error
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
    });
    await expect(saveBeatflareListToDisk(doc)).rejects.toThrow(/permission denied/i);

    delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
  });

  it('creates saved playlist records and detects duplicate tracks accurately', () => {
    const doc = makeValidDoc();
    const rec = createSavedPlaylistRecord({
      name: doc.name,
      description: doc.description,
      tracks: doc.tracks,
      origin: 'app-library',
    });
    expect(rec.origin).toBe('app-library');
    expect(rec.metadata?.trackCount).toBe(1);

    expect(
      isDuplicateTrackInList(rec.tracks, {
        sourceRef: 'Elektronomia-Energy-Sample-Music.mp3',
        fileName: 'Elektronomia-Energy-Sample-Music.mp3',
      })
    ).toBe(true);
    expect(
      isDuplicateTrackInList(rec.tracks, {
        sourceRef: 'LFZ-Popsicle-Sample-Music.mp3',
        fileName: 'LFZ-Popsicle-Sample-Music.mp3',
      })
    ).toBe(false);
  });
});
