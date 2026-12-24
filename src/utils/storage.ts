const DB_NAME = 'FileStorageDB';
const DB_VERSION = 1;
const STORE_NAME = 'files';

interface StoredFileEntry {
  name: string;
  file: File;
  order: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'name' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Failed to open IndexedDB'));
  });
}

export async function saveFilesToIndexedDB(files: File[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const clearReq = store.clear();

      clearReq.onsuccess = () => {
        files.forEach((file, index) => {
          const entry: StoredFileEntry = {
            name: `${index}::${file.name}`,
            file,
            order: index,
          };
          store.put(entry);
        });
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Failed to save files to IndexedDB'));
    });
  } catch (err) {
    console.error('Error saving files to IndexedDB:', err);
  }
}

export async function loadFilesFromIndexedDB(): Promise<File[]> {
  try {
    const db = await openDatabase();
    return await new Promise<File[]>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const results = (request.result as StoredFileEntry[]) || [];
        results.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        resolve(results.map((entry) => entry.file).filter((f) => f instanceof Blob));
      };

      request.onerror = () => reject(new Error('Failed to load files from IndexedDB'));
    });
  } catch (err) {
    console.error('Error loading files from IndexedDB:', err);
    return [];
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}

export function cleanSongTitle(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/-Sample-Music$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function expScaleFrequency(normalizedValue: number, sampleRate = 48000): number {
  const minValue = 20;
  const maxValue = sampleRate / 2;
  const numberOfOctaves = Math.log(maxValue / minValue) / Math.LN2;
  const multiplier = Math.pow(2, numberOfOctaves * (normalizedValue - 1.0));
  return maxValue * multiplier;
}
