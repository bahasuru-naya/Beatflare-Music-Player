import { logger } from '../utils/logger';
import { SUPPORTED_AUDIO_EXTENSIONS } from '../data/audioConstants';

const SEARCH_TIMEOUT_MS = 14000;
const DOWNLOAD_TIMEOUT_MS = 30000;
const MAX_DOWNLOAD_BYTES = 120 * 1024 * 1024;
export const CORS_RELAY_STORAGE_KEY = 'beatflare-web-scrape-relay';

export type DiscoveryProvider = 'internet-archive' | 'wikimedia-commons' | 'audius' | 'web-scrape';

export interface DiscoveredAudioSource {
  id: string;
  provider: DiscoveryProvider;
  providerLabel: string;
  title: string;
  artist: string;
  sourcePageUrl: string;
  audioUrl: string;
  previewUrl?: string;
  formatLabel: string;
  isMp3: boolean;
  downloadable: boolean;
  thumbnailUrl?: string;
  durationSeconds?: number;
  durationFormatted?: string;
  licenseName: string;
  licenseUrl?: string;
  fileSizeBytes?: number;
}

export interface DownloadProgress {
  loadedBytes: number;
  totalBytes?: number;
  percent?: number;
}

export interface WebAudioSearchResult {
  items: DiscoveredAudioSource[];
  warnings: string[];
  hasMore: boolean;
}

export class WebDiscoveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebDiscoveryError';
  }
}

export function getConfiguredCorsRelay(): string {
  try {
    return (localStorage.getItem(CORS_RELAY_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveCorsRelay(url: string): void {
  const trimmed = url.trim();
  if (!trimmed) {
    localStorage.removeItem(CORS_RELAY_STORAGE_KEY);
  } else {
    localStorage.setItem(CORS_RELAY_STORAGE_KEY, trimmed);
  }
}

export function formatDurationSeconds(totalSeconds: number | undefined): string | undefined {
  if (totalSeconds === undefined || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return undefined;
  }
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function parseArchiveDuration(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const n = parseFloat(trimmed);
    return n > 0 ? n : undefined;
  }
  const parts = trimmed.split(':').map((p) => parseFloat(p));
  if (parts.some((p) => !Number.isFinite(p))) return undefined;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return undefined;
}

export function describeLicenseFromUrl(licenseUrl?: string, fallbackName?: string): {
  licenseName: string;
  licenseUrl?: string;
} {
  if (fallbackName && fallbackName.trim()) {
    return { licenseName: fallbackName.trim(), licenseUrl };
  }
  if (!licenseUrl || !licenseUrl.trim()) {
    return { licenseName: 'Check source page for license' };
  }
  const lower = licenseUrl.toLowerCase();
  if (lower.includes('publicdomain/zero') || lower.includes('cc0')) {
    return { licenseName: 'CC0 Public Domain', licenseUrl };
  }
  if (lower.includes('publicdomain/mark')) {
    return { licenseName: 'Public Domain Mark', licenseUrl };
  }
  const ccMatch = /creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/i.exec(lower);
  if (ccMatch) {
    return {
      licenseName: `CC ${ccMatch[1].toUpperCase()} ${ccMatch[2]}`,
      licenseUrl,
    };
  }
  return { licenseName: 'See License Link', licenseUrl };
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = SEARCH_TIMEOUT_MS,
  signal?: AbortSignal
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new WebDiscoveryError('You appear to be offline. Reconnect and try again.');
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    return await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (signal?.aborted) throw err;
      throw new WebDiscoveryError('Request timed out while contacting the remote source.');
    }
    throw new WebDiscoveryError('Network or CORS restriction blocked the request.');
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  licenseurl?: string;
}

interface ArchiveMetadataFile {
  name?: string;
  format?: string;
  length?: string;
  size?: string;
}

function firstString(val: string | string[] | undefined, fallback = ''): string {
  if (Array.isArray(val)) return (val[0] || fallback).trim();
  return typeof val === 'string' ? val.trim() : fallback;
}

/** Searches Internet Archive audio items and resolves direct MP3 / audio files + licenses. */
export async function searchInternetArchiveAudio(
  query: string,
  page = 1,
  rows = 8,
  signal?: AbortSignal
): Promise<{ items: DiscoveredAudioSource[]; hasMore: boolean }> {
  const clean = query.trim();
  if (!clean) return { items: [], hasMore: false };

  const escaped = clean.replace(/"/g, '');
  const q = `mediatype:(audio) AND (title:("${escaped}") OR creator:("${escaped}") OR "${escaped}")`;
  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', q);
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'creator');
  url.searchParams.append('fl[]', 'licenseurl');
  url.searchParams.append('sort[]', 'downloads desc');
  url.searchParams.set('rows', String(rows));
  url.searchParams.set('page', String(page));
  url.searchParams.set('output', 'json');

  const res = await fetchWithTimeout(url.toString(), SEARCH_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new WebDiscoveryError(`Internet Archive returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    response?: { numFound?: number; docs?: ArchiveDoc[] };
  };
  const docs = data?.response?.docs ?? [];
  const total = data?.response?.numFound ?? 0;

  const resolved = await Promise.all(
    docs.map(async (doc): Promise<DiscoveredAudioSource | null> => {
      const id = doc.identifier;
      if (!id) return null;

      const title = firstString(doc.title, id);
      const artist = firstString(doc.creator, 'Unknown Artist');
      const sourcePageUrl = `https://archive.org/details/${encodeURIComponent(id)}`;
      const fallbackLicense = describeLicenseFromUrl(doc.licenseurl);

      try {
        const metaRes = await fetchWithTimeout(
          `https://archive.org/metadata/${encodeURIComponent(id)}`,
          8000,
          signal
        );
        if (!metaRes.ok) {
          return {
            id: `ia-${id}`,
            provider: 'internet-archive',
            providerLabel: 'Internet Archive',
            title,
            artist,
            sourcePageUrl,
            audioUrl: sourcePageUrl,
            formatLabel: 'Archive Page',
            isMp3: false,
            downloadable: false,
            thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
            ...fallbackLicense,
          };
        }

        const meta = (await metaRes.json()) as {
          metadata?: { licenseurl?: string; creator?: string | string[]; title?: string | string[] };
          files?: ArchiveMetadataFile[];
        };

        const files = meta.files ?? [];
        const mp3File =
          files.find((f) => f.name?.toLowerCase().endsWith('.mp3') && /vbr mp3/i.test(f.format || '')) ||
          files.find((f) => f.name?.toLowerCase().endsWith('.mp3'));

        const anyAudio =
          mp3File ||
          files.find((f) => {
            const ext = f.name?.split('.').pop()?.toLowerCase() ?? '';
            return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
          });

        const licInfo = describeLicenseFromUrl(meta.metadata?.licenseurl || doc.licenseurl);
        const dur = parseArchiveDuration(anyAudio?.length);
        const sizeNum = anyAudio?.size ? parseInt(anyAudio.size, 10) : undefined;
        const encodedFile = anyAudio?.name
          ? anyAudio.name.split('/').map(encodeURIComponent).join('/')
          : '';
        const audioUrl = encodedFile
          ? `https://archive.org/download/${encodeURIComponent(id)}/${encodedFile}`
          : sourcePageUrl;
        const isMp3 = Boolean(anyAudio?.name?.toLowerCase().endsWith('.mp3'));

        return {
          id: `ia-${id}`,
          provider: 'internet-archive',
          providerLabel: 'Internet Archive',
          title: firstString(meta.metadata?.title, title),
          artist: firstString(meta.metadata?.creator, artist),
          sourcePageUrl,
          audioUrl,
          previewUrl: anyAudio ? audioUrl : undefined,
          formatLabel: isMp3
            ? 'MP3'
            : anyAudio?.name?.split('.').pop()?.toUpperCase() || 'Visit Page',
          isMp3,
          downloadable: Boolean(anyAudio),
          thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          durationSeconds: dur,
          durationFormatted: formatDurationSeconds(dur),
          fileSizeBytes: Number.isFinite(sizeNum) ? sizeNum : undefined,
          ...licInfo,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        return {
          id: `ia-${id}`,
          provider: 'internet-archive',
          providerLabel: 'Internet Archive',
          title,
          artist,
          sourcePageUrl,
          audioUrl: sourcePageUrl,
          formatLabel: 'Visit Page',
          isMp3: false,
          downloadable: false,
          thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          ...fallbackLicense,
        };
      }
    })
  );

  const items = resolved.filter((item): item is DiscoveredAudioSource => item !== null);
  return {
    items,
    hasMore: page * rows < total,
  };
}

/** Searches Audius open discovery API for tracks, source links, and downloadable flags. */
export async function searchAudiusTracks(
  query: string,
  signal?: AbortSignal
): Promise<DiscoveredAudioSource[]> {
  const clean = query.trim();
  if (!clean) return [];

  const url = new URL('https://api.audius.co/v1/tracks/search');
  url.searchParams.set('query', clean);
  url.searchParams.set('app_name', 'Beatflare');

  const res = await fetchWithTimeout(url.toString(), SEARCH_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new WebDiscoveryError(`Audius returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    data?: Array<{
      id?: string;
      title?: string;
      duration?: number;
      is_downloadable?: boolean;
      permalink?: string;
      artwork?: { '150x150'?: string; '480x480'?: string };
      user?: { name?: string };
    }>;
  };

  const list = (json.data ?? []).slice(0, 8);
  return list
    .filter((t) => Boolean(t.id && t.title))
    .map((t) => {
      const id = t.id!;
      const sourcePageUrl = t.permalink
        ? `https://audius.co${t.permalink.startsWith('/') ? '' : '/'}${t.permalink}`
        : `https://audius.co`;
      const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=Beatflare`;

      return {
        id: `audius-${id}`,
        provider: 'audius',
        providerLabel: 'Audius',
        title: t.title!,
        artist: t.user?.name || 'Audius Creator',
        sourcePageUrl,
        audioUrl: streamUrl,
        previewUrl: streamUrl,
        formatLabel: t.is_downloadable ? 'MP3 Stream' : 'Stream / Visit',
        isMp3: Boolean(t.is_downloadable),
        downloadable: Boolean(t.is_downloadable),
        thumbnailUrl: t.artwork?.['480x480'] || t.artwork?.['150x150'],
        durationSeconds: t.duration,
        durationFormatted: formatDurationSeconds(t.duration),
        licenseName: t.is_downloadable
          ? 'Creator Download Permitted on Audius'
          : 'Stream Only — Check Audius Source',
        licenseUrl: sourcePageUrl,
      };
    });
}

/** Searches Wikimedia Commons open audio files via MediaWiki API (with origin=* CORS). */
export async function searchWikimediaCommonsAudio(
  query: string,
  signal?: AbortSignal
): Promise<DiscoveredAudioSource[]> {
  const clean = query.trim();
  if (!clean) return [];

  const searchUrl = new URL('https://commons.wikimedia.org/w/api.php');
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('list', 'search');
  searchUrl.searchParams.set('srsearch', `filetype:audio ${clean}`);
  searchUrl.searchParams.set('srnamespace', '6');
  searchUrl.searchParams.set('srlimit', '6');
  searchUrl.searchParams.set('format', 'json');
  searchUrl.searchParams.set('origin', '*');

  const res = await fetchWithTimeout(searchUrl.toString(), SEARCH_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new WebDiscoveryError(`Wikimedia Commons returned HTTP ${res.status}`);
  }
  const searchJson = (await res.json()) as {
    error?: { info?: string };
    query?: { search?: Array<{ title?: string }> };
  };
  if (searchJson.error) {
    throw new WebDiscoveryError(searchJson.error.info || 'Wikimedia search unavailable.');
  }

  const titles = (searchJson.query?.search ?? [])
    .map((s) => s.title)
    .filter((t): t is string => Boolean(t));
  if (titles.length === 0) return [];

  const infoUrl = new URL('https://commons.wikimedia.org/w/api.php');
  infoUrl.searchParams.set('action', 'query');
  infoUrl.searchParams.set('titles', titles.join('|'));
  infoUrl.searchParams.set('prop', 'imageinfo');
  infoUrl.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  infoUrl.searchParams.set('format', 'json');
  infoUrl.searchParams.set('origin', '*');

  const infoRes = await fetchWithTimeout(infoUrl.toString(), SEARCH_TIMEOUT_MS, signal);
  if (!infoRes.ok) return [];

  const infoJson = (await infoRes.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            descriptionurl?: string;
            size?: number;
            mime?: string;
            extmetadata?: {
              Artist?: { value?: string };
              LicenseShortName?: { value?: string };
              LicenseUrl?: { value?: string };
            };
          }>;
        }
      >;
    };
  };

  const pages = Object.values(infoJson.query?.pages ?? {});
  const results: DiscoveredAudioSource[] = [];

  for (const page of pages) {
    const ii = page.imageinfo?.[0];
    if (!ii?.url || !page.title) continue;

    const cleanTitle = page.title
      .replace(/^File:/i, '')
      .replace(/\.[^/.]+$/, '')
      .replace(/_/g, ' ');
    const artistHtml = ii.extmetadata?.Artist?.value || '';
    const artistPlain = artistHtml.replace(/<[^>]+>/g, '').trim() || 'Wikimedia Contributor';
    const ext = ii.url.split('.').pop()?.split('?')[0]?.toLowerCase() || 'audio';
    const isMp3 = ext === 'mp3' || (ii.mime || '').includes('mpeg');

    results.push({
      id: `wm-${page.title}`,
      provider: 'wikimedia-commons',
      providerLabel: 'Wikimedia Commons',
      title: cleanTitle,
      artist: artistPlain.slice(0, 80),
      sourcePageUrl: ii.descriptionurl || ii.url,
      audioUrl: ii.url,
      previewUrl: ii.url,
      formatLabel: ext.toUpperCase(),
      isMp3,
      downloadable: true,
      licenseName: ii.extmetadata?.LicenseShortName?.value || 'Verify on Wikimedia Commons',
      licenseUrl: ii.extmetadata?.LicenseUrl?.value,
      fileSizeBytes: ii.size,
    });
  }

  return results;
}

/** Searches across open internet audio providers in parallel, surfacing all sources & licenses. */
export async function searchWebAudioSources(params: {
  query: string;
  page?: number;
  signal?: AbortSignal;
}): Promise<WebAudioSearchResult> {
  const clean = params.query.trim();
  const page = params.page ?? 1;
  if (!clean) return { items: [], warnings: [], hasMore: false };

  const warnings: string[] = [];

  const [iaRes, audiusRes, wmRes] = await Promise.allSettled([
    searchInternetArchiveAudio(clean, page, 8, params.signal),
    page === 1 ? searchAudiusTracks(clean, params.signal) : Promise.resolve([]),
    page === 1 ? searchWikimediaCommonsAudio(clean, params.signal) : Promise.resolve([]),
  ]);

  const combined: DiscoveredAudioSource[] = [];
  let hasMore = false;

  if (iaRes.status === 'fulfilled') {
    combined.push(...iaRes.value.items);
    hasMore = iaRes.value.hasMore;
  } else if (!(iaRes.reason instanceof DOMException && iaRes.reason.name === 'AbortError')) {
    logger.warn('WebDiscovery', 'Internet Archive search warning', iaRes.reason);
    warnings.push('Internet Archive search could not complete.');
  }

  if (audiusRes.status === 'fulfilled') {
    combined.push(...audiusRes.value);
  } else if (!(audiusRes.reason instanceof DOMException && audiusRes.reason.name === 'AbortError')) {
    logger.warn('WebDiscovery', 'Audius search warning', audiusRes.reason);
    warnings.push('Audius search could not complete.');
  }

  if (wmRes.status === 'fulfilled') {
    combined.push(...wmRes.value);
  } else if (!(wmRes.reason instanceof DOMException && wmRes.reason.name === 'AbortError')) {
    logger.warn('WebDiscovery', 'Wikimedia search warning', wmRes.reason);
    warnings.push('Wikimedia Commons search was temporarily busy.');
  }

  if (
    combined.length === 0 &&
    warnings.length === 3 &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    throw new WebDiscoveryError('You are offline. Reconnect to search internet audio sources.');
  }

  return { items: combined, warnings, hasMore };
}

/** Scrapes audio links, metadata, and license references from a public HTML webpage. */
export function parseAudioSourcesFromHtml(
  html: string,
  pageUrl: string
): DiscoveredAudioSource[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const baseUrl = new URL(pageUrl);

  const pageTitle =
    doc.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() ||
    doc.title?.trim() ||
    baseUrl.hostname;
  const pageImage =
    doc.querySelector('meta[property="og:image"]')?.getAttribute('content')?.trim() || undefined;
  const pageAuthor =
    doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() ||
    baseUrl.hostname;

  const licenseAnchor =
    doc.querySelector('a[rel~="license"]') ||
    doc.querySelector('link[rel~="license"]') ||
    doc.querySelector('a[href*="creativecommons.org/licenses/"]');
  const licenseHref = licenseAnchor?.getAttribute('href') || undefined;
  const resolvedLicenseUrl = licenseHref
    ? (() => {
        try {
          return new URL(licenseHref, baseUrl).toString();
        } catch {
          return undefined;
        }
      })()
    : undefined;
  const licenseText = licenseAnchor?.textContent?.trim() || undefined;
  const licInfo = describeLicenseFromUrl(resolvedLicenseUrl, licenseText);

  const foundUrls = new Map<string, { label: string }>();

  const tryAddUrl = (rawHref: string | null | undefined, label: string) => {
    if (!rawHref) return;
    const trimmed = rawHref.trim();
    if (!trimmed || trimmed.startsWith('javascript:') || trimmed.startsWith('data:')) return;
    try {
      const abs = new URL(trimmed, baseUrl);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return;
      const key = abs.toString();
      if (!foundUrls.has(key)) {
        foundUrls.set(key, { label });
      }
    } catch {
      // ignore invalid relative URLs
    }
  };

  // Scrape <audio src>, <source src>, and <a href="...audioExt">
  doc.querySelectorAll('audio[src]').forEach((el) => {
    tryAddUrl(el.getAttribute('src'), el.getAttribute('title') || '');
  });

  doc.querySelectorAll('audio source[src], source[type^="audio/"]').forEach((el) => {
    tryAddUrl(el.getAttribute('src'), el.getAttribute('title') || '');
  });

  doc.querySelectorAll('a[href]').forEach((el) => {
    const href = el.getAttribute('href') || '';
    const cleanPath = href.split('?')[0].split('#')[0].toLowerCase();
    const ext = cleanPath.split('.').pop() || '';
    if ((SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext)) {
      tryAddUrl(href, el.textContent?.trim() || '');
    }
  });

  const ogAudio = doc.querySelector('meta[property="og:audio"]')?.getAttribute('content');
  if (ogAudio) tryAddUrl(ogAudio, pageTitle);

  const results: DiscoveredAudioSource[] = [];
  let idx = 0;
  for (const [audioUrl, meta] of foundUrls.entries()) {
    idx += 1;
    const pathname = new URL(audioUrl).pathname;
    const rawName = decodeURIComponent(pathname.split('/').pop() || `track-${idx}.mp3`);
    const ext = rawName.split('.').pop()?.toLowerCase() || 'audio';
    const isMp3 = ext === 'mp3';
    const title =
      meta.label && meta.label.length > 1
        ? meta.label
        : rawName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

    results.push({
      id: `scrape-${idx}-${rawName}`,
      provider: 'web-scrape',
      providerLabel: 'Web Page Scrape',
      title,
      artist: pageAuthor,
      sourcePageUrl: pageUrl,
      audioUrl,
      previewUrl: audioUrl,
      formatLabel: ext.toUpperCase(),
      isMp3,
      downloadable: true,
      thumbnailUrl: pageImage,
      ...licInfo,
    });
  }

  return results;
}

export async function scrapeAudioLinksFromUrl(
  targetUrlInput: string,
  corsRelayTemplate?: string,
  signal?: AbortSignal
): Promise<DiscoveredAudioSource[]> {
  let parsed: URL;
  try {
    parsed = new URL(targetUrlInput.trim());
  } catch {
    throw new WebDiscoveryError('Please enter a valid webpage URL (e.g., https://archive.org/details/...).');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new WebDiscoveryError('Only HTTP and HTTPS webpage URLs are supported.');
  }

  const relay = (corsRelayTemplate ?? getConfiguredCorsRelay()).trim();
  const fetchTarget = relay
    ? relay.includes('{url}')
      ? relay.replace('{url}', encodeURIComponent(parsed.toString()))
      : `${relay}${encodeURIComponent(parsed.toString())}`
    : parsed.toString();

  const res = await fetchWithTimeout(fetchTarget, SEARCH_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new WebDiscoveryError(`Target webpage returned HTTP ${res.status}.`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.startsWith('audio/')) {
    const rawName = decodeURIComponent(parsed.pathname.split('/').pop() || 'audio.mp3');
    const ext = rawName.split('.').pop()?.toLowerCase() || 'mp3';
    return [
      {
        id: `scrape-direct-${rawName}`,
        provider: 'web-scrape',
        providerLabel: 'Direct Audio Link',
        title: rawName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
        artist: parsed.hostname,
        sourcePageUrl: parsed.toString(),
        audioUrl: parsed.toString(),
        previewUrl: parsed.toString(),
        formatLabel: ext.toUpperCase(),
        isMp3: ext === 'mp3',
        downloadable: true,
        licenseName: 'Check source site for license',
      },
    ];
  }

  const html = await res.text();
  return parseAudioSourcesFromHtml(html, parsed.toString());
}

/** Reads a Response body stream incrementally and emits byte/percentage progress. */
export async function readResponseBlobWithProgress(
  res: Response,
  maxBytes: number,
  onProgress?: (progress: DownloadProgress) => void,
  signal?: AbortSignal
): Promise<Blob> {
  const lenHeader = res.headers.get('content-length');
  const parsedLen = lenHeader ? parseInt(lenHeader, 10) : NaN;
  const totalBytes = Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined;

  if (totalBytes && totalBytes > maxBytes) {
    throw new WebDiscoveryError('Audio file exceeds the 120 MB browser limit.');
  }

  if (signal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError');
  }

  const reader = res.body?.getReader?.();
  if (!reader) {
    const blob = await res.blob();
    if (signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError');
    }
    if (blob.size > maxBytes) {
      throw new WebDiscoveryError('Audio file exceeds the 120 MB browser limit.');
    }
    onProgress?.({
      loadedBytes: blob.size,
      totalBytes: totalBytes ?? blob.size,
      percent: 100,
    });
    return blob;
  }

  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  onProgress?.({
    loadedBytes: 0,
    totalBytes,
    percent: totalBytes ? 0 : undefined,
  });

  const onAbort = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        loadedBytes += value.byteLength;
        if (loadedBytes > maxBytes) {
          void reader.cancel().catch(() => {});
          throw new WebDiscoveryError('Audio file exceeds the 120 MB browser limit.');
        }
        chunks.push(value);
        onProgress?.({
          loadedBytes,
          totalBytes,
          percent: totalBytes
            ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
            : undefined,
        });
      }
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }

  const blob = new Blob(chunks as BlobPart[], {
    type: res.headers.get('content-type') || 'audio/mpeg',
  });
  onProgress?.({
    loadedBytes: blob.size,
    totalBytes: totalBytes ?? blob.size,
    percent: 100,
  });
  return blob;
}

/** Downloads a discovered audio file as MP3 (when MP3/audio stream) into a File object with optional progress. */
export async function downloadDiscoveredAudioFile(
  source: DiscoveredAudioSource,
  signalOrOptions?:
    | AbortSignal
    | {
        signal?: AbortSignal;
        onProgress?: (progress: DownloadProgress) => void;
      }
): Promise<File> {
  if (!source.downloadable || !source.audioUrl) {
    throw new WebDiscoveryError(
      'This source page does not expose a direct downloadable audio file. Click "Visit Source" to check the original website.'
    );
  }

  const isSignalOnly =
    signalOrOptions &&
    typeof (signalOrOptions as AbortSignal).aborted === 'boolean' &&
    !('signal' in signalOrOptions) &&
    !('onProgress' in signalOrOptions);
  const signal = isSignalOnly
    ? (signalOrOptions as AbortSignal)
    : (signalOrOptions as { signal?: AbortSignal } | undefined)?.signal;
  const onProgress = isSignalOnly
    ? undefined
    : (signalOrOptions as { onProgress?: (p: DownloadProgress) => void } | undefined)?.onProgress;

  const res = await fetchWithTimeout(source.audioUrl, DOWNLOAD_TIMEOUT_MS, signal);
  if (!res.ok) {
    if (res.status === 403 || res.status === 401) {
      throw new WebDiscoveryError('Access denied by source server (HTTP 403). Visit the source page to verify permissions.');
    }
    throw new WebDiscoveryError(`Download failed (HTTP ${res.status}).`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (
    contentType &&
    !contentType.startsWith('audio/') &&
    !contentType.includes('octet-stream') &&
    !contentType.includes('video/mp4') &&
    (contentType.includes('text/html') ||
      contentType.includes('application/json') ||
      contentType.startsWith('text/'))
  ) {
    throw new WebDiscoveryError(
      `Source returned "${contentType}" instead of a downloadable audio file. Visit the source page directly to download.`
    );
  }

  const blob = await readResponseBlobWithProgress(
    res,
    MAX_DOWNLOAD_BYTES,
    onProgress,
    signal
  );
  if (blob.size === 0) {
    throw new WebDiscoveryError('Source returned an empty audio file.');
  }

  const safeBase = source.title
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim() || 'beatflare-track';

  const ext = source.isMp3
    ? 'mp3'
    : source.audioUrl.split('?')[0].split('.').pop()?.toLowerCase() || 'mp3';
  const finalExt = (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext) ? ext : 'mp3';
  const mime = finalExt === 'mp3' ? 'audio/mpeg' : blob.type || `audio/${finalExt}`;

  return new File([blob], `${safeBase}.${finalExt}`, { type: mime });
}
