import { logger } from './logger';
import {
  BEATFLARE_LIST_FORMAT,
  BEATFLARE_LIST_VERSION,
  type BeatflarePlaylistTrack,
  type SavedPlaylistRecord,
} from './playlistFormat';

const PLAYLIST_DB_NAME = 'BeatflarePlaylistsDB';
const PLAYLIST_DB_VERSION = 1;
const PLAYLIST_STORE = 'playlists';
const TRACK_BLOB_STORE = 'trackBlobs';

interface StoredTrackBlob {
  key: string;
  file: File;
  updatedAt: string;
}

function openPlaylistDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PLAYLIST_DB_NAME, PLAYLIST_DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(PLAYLIST_STORE)) {
        db.createObjectStore(PLAYLIST_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(TRACK_BLOB_STORE)) {
        db.createObjectStore(TRACK_BLOB_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Failed to open Saved Playlists database.'));
  });
}

export async function loadSavedPlaylistsFromDB(): Promise<SavedPlaylistRecord[]> {
  try {
    const db = await openPlaylistDB();
    return await new Promise<SavedPlaylistRecord[]>((resolve, reject) => {
      const tx = db.transaction(PLAYLIST_STORE, 'readonly');
      const store = tx.objectStore(PLAYLIST_STORE);
      const req = store.getAll();

      req.onsuccess = () => {
        const items = (req.result as SavedPlaylistRecord[]) || [];
        items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        resolve(items);
      };
      req.onerror = () => reject(new Error('Failed to read saved playlists from storage.'));
    });
  } catch (err) {
    logger.error('PlaylistStore', 'Error loading saved playlists', err);
    return [];
  }
}

export async function putSavedPlaylistToDB(record: SavedPlaylistRecord): Promise<void> {
  const db = await openPlaylistDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PLAYLIST_STORE, 'readwrite');
    tx.objectStore(PLAYLIST_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Failed to save playlist to library.'));
  });
}

export async function deleteSavedPlaylistFromDB(id: string): Promise<void> {
  const db = await openPlaylistDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PLAYLIST_STORE, 'readwrite');
    tx.objectStore(PLAYLIST_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Failed to delete playlist from library.'));
  });
}

export function buildTrackBlobKey(sourceRef: string, fileSize?: number): string {
  return `${sourceRef}::${fileSize ?? 'na'}`;
}

export async function saveTrackBlobToDB(file: File, sourceRef = file.name): Promise<void> {
  try {
    const db = await openPlaylistDB();
    const entry: StoredTrackBlob = {
      key: buildTrackBlobKey(sourceRef, file.size),
      file,
      updatedAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACK_BLOB_STORE, 'readwrite');
      tx.objectStore(TRACK_BLOB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('Failed to cache track audio in IndexedDB.'));
    });
  } catch (err) {
    logger.warn('PlaylistStore', `Could not cache track blob "${file.name}"`, err);
  }
}

export async function getTrackBlobFromDB(
  sourceRef: string,
  fileSize?: number
): Promise<File | null> {
  try {
    const db = await openPlaylistDB();
    return await new Promise<File | null>((resolve) => {
      const tx = db.transaction(TRACK_BLOB_STORE, 'readonly');
      const store = tx.objectStore(TRACK_BLOB_STORE);
      const req = store.get(buildTrackBlobKey(sourceRef, fileSize));
      req.onsuccess = () => {
        const res = req.result as StoredTrackBlob | undefined;
        resolve(res?.file instanceof Blob ? res.file : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function createSavedPlaylistRecord(params: {
  name: string;
  description?: string;
  tracks: BeatflarePlaylistTrack[];
  artworkUrl?: string;
  origin?: 'app-library' | 'imported-file';
  id?: string;
  createdAt?: string;
}): SavedPlaylistRecord {
  const now = new Date().toISOString();
  const normalized = params.tracks.map((tr, i) => ({ ...tr, order: i }));
  const totalDuration = normalized.reduce((sum, tr) => sum + (tr.duration || 0), 0);

  return {
    format: BEATFLARE_LIST_FORMAT,
    version: BEATFLARE_LIST_VERSION,
    id: params.id || `pl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: params.name.trim() || 'Untitled Playlist',
    description: params.description?.trim() || undefined,
    createdAt: params.createdAt || now,
    updatedAt: now,
    artworkUrl: params.artworkUrl,
    tracks: normalized,
    origin: params.origin ?? 'app-library',
    metadata: {
      appVersion: '2.1.0',
      totalDuration,
      trackCount: normalized.length,
    },
  };
}

export function isDuplicateTrackInList(
  tracks: BeatflarePlaylistTrack[],
  candidate: Pick<BeatflarePlaylistTrack, 'sourceRef' | 'fileName' | 'fileSize'>
): boolean {
  return tracks.some((tr) => {
    if (tr.sourceRef.toLowerCase() === candidate.sourceRef.toLowerCase()) {
      if (tr.fileSize !== undefined && candidate.fileSize !== undefined) {
        return tr.fileSize === candidate.fileSize;
      }
      return true;
    }
    return (
      tr.fileName.toLowerCase() === candidate.fileName.toLowerCase() &&
      tr.fileSize !== undefined &&
      candidate.fileSize !== undefined &&
      tr.fileSize === candidate.fileSize
    );
  });
}
