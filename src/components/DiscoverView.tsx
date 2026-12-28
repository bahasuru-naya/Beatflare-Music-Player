import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileAudio,
  Globe,
  Link2,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Scale,
  Scissors,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SAMPLE_TRACKS } from '../data/audioConstants';
import {
  downloadDiscoveredAudioFile,
  getConfiguredCorsRelay,
  saveCorsRelay,
  scrapeAudioLinksFromUrl,
  searchWebAudioSources,
  type DiscoveredAudioSource,
} from '../services/webAudioDiscoveryService';
import { fetchAuthorizedAudioFromUrl } from '../utils/audioTrimmer';
import type { SavedPlaylistRecord } from '../utils/playlistFormat';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ActiveDownloadState {
  title: string;
  loadedBytes: number;
  totalBytes?: number;
  percent?: number;
}

interface DiscoverViewProps {
  agreementAccepted: boolean;
  savedPlaylists: SavedPlaylistRecord[];
  onRequestAgreement: () => void;
  onReviewAgreement: () => void;
  onPauseLocalPlayer: () => void;
  onImportTrackToPlaylist: (params: {
    file: File;
    source: DiscoveredAudioSource;
    target: { kind: 'queue' } | { kind: 'existing-playlist'; playlistId: string };
  }) => Promise<void>;
  onOpenTrimmerWithFile: (
    file: File,
    meta?: { title?: string; artist?: string; attribution?: string; license?: string },
    defaultTarget?: {
      kind: 'queue' | 'existing' | 'new';
      playlistId?: string;
      playlistName?: string;
    }
  ) => void;
}

type DiscoverTab = 'web-search' | 'page-scraper' | 'device-trim';
type ConsentActionType = 'download-mp3' | 'import-playlist' | 'trim-audio';

interface PendingConsentAction {
  source: DiscoveredAudioSource;
  action: ConsentActionType;
}

export function DiscoverView({
  agreementAccepted,
  savedPlaylists,
  onRequestAgreement,
  onReviewAgreement,
  onPauseLocalPlayer,
  onImportTrackToPlaylist,
  onOpenTrimmerWithFile,
}: DiscoverViewProps) {
  const [tab, setTab] = useState<DiscoverTab>('web-search');

  // Internet Audio Search state
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<DiscoveredAudioSource[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchWarnings, setSearchWarnings] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Page Scraper state
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [corsRelayInput, setCorsRelayInput] = useState(() => getConfiguredCorsRelay());
  const [showRelayConfig, setShowRelayConfig] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapedResults, setScrapedResults] = useState<DiscoveredAudioSource[]>([]);
  const [hasScraped, setHasScraped] = useState(false);

  // Separate inline preview audio player (kept separate from main Beatflare player)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Consent & Legal Check modal state before downloading or editing
  const [pendingAction, setPendingAction] = useState<PendingConsentAction | null>(null);
  const [legalChecked, setLegalChecked] = useState(false);
  const [importTarget, setImportTarget] = useState<'queue' | string>('queue');
  const [processingAction, setProcessingAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [activeDownload, setActiveDownload] = useState<ActiveDownloadState | null>(null);

  // Device / Direct URL import state
  const [directUrl, setDirectUrl] = useState('');
  const [sourceAttribution, setSourceAttribution] = useState('');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [loadingSampleName, setLoadingSampleName] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const deviceFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      downloadAbortRef.current?.abort();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
      }
    };
  }, []);

  if (!agreementAccepted) {
    return (
      <div className="bf-panel bf-theme-transition flex h-full flex-col items-center justify-center rounded-2xl p-6 text-center">
        <span
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md"
          style={{ background: 'var(--bf-badge-bg)', color: 'var(--bf-badge-text)' }}
        >
          <ShieldAlert size={28} />
        </span>
        <h2 className="text-lg font-extrabold sm:text-xl">
          Web Discovery & External Import Disabled
        </h2>
        <p
          className="mt-2 max-w-md text-xs font-medium leading-relaxed sm:text-sm"
          style={{ color: 'var(--bf-text-muted)' }}
        >
          Before searching external sources or downloading/editing external audio, you must accept Beatflare&apos;s{' '}
          <strong>Content Usage and Copyright Agreement</strong> confirming you will verify each source&apos;s legal status and permissions. Your local player and Saved Playlists continue working normally.
        </p>
        <button
          type="button"
          onClick={onRequestAgreement}
          className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-6 py-2.5 text-sm font-extrabold shadow-md transition-transform hover:scale-[1.02] active:scale-95"
          style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
        >
          <ShieldCheck size={16} />
          Review & Accept Agreement
        </button>
      </div>
    );
  }

  const runWebSearch = async (loadMore = false) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const targetPage = loadMore ? page + 1 : 1;
    setSearchError(null);
    setSearchWarnings([]);
    if (loadMore) setLoadingMore(true);
    else {
      setSearching(true);
      setHasSearched(true);
    }

    try {
      const res = await searchWebAudioSources({
        query: trimmed,
        page: targetPage,
        signal: controller.signal,
      });
      setResults((prev) => (loadMore ? [...prev, ...res.items] : res.items));
      setHasMore(res.hasMore);
      setPage(targetPage);
      setSearchWarnings(res.warnings);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setSearchError(err instanceof Error ? err.message : 'Unable to search web audio sources.');
    } finally {
      setSearching(false);
      setLoadingMore(false);
    }
  };

  const runPageScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scrapeUrl.trim()) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScraping(true);
    setScrapeError(null);
    setHasScraped(true);
    try {
      const items = await scrapeAudioLinksFromUrl(scrapeUrl, corsRelayInput, controller.signal);
      setScrapedResults(items);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setScrapeError(
        err instanceof Error
          ? err.message
          : 'Could not scan this page. The site may block cross-origin requests without a relay.'
      );
      setScrapedResults([]);
    } finally {
      setScraping(false);
    }
  };

  const togglePreview = async (item: DiscoveredAudioSource) => {
    const el = previewAudioRef.current;
    if (!el || !item.previewUrl) return;
    setPreviewError(null);

    if (previewingId === item.id) {
      el.pause();
      setPreviewingId(null);
      return;
    }

    onPauseLocalPlayer();
    try {
      el.src = item.previewUrl;
      await el.play();
      setPreviewingId(item.id);
    } catch {
      setPreviewingId(null);
      setPreviewError(
        `Browser could not stream "${item.title}" directly. Use "Visit Source" to preview on the source website.`
      );
    }
  };

  const cancelActiveDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setActiveDownload(null);
    setProcessingAction(false);
    setImportingUrl(false);
    setActionFeedback({ type: 'error', text: 'Download cancelled.' });
  };

  const openConsentForAction = (source: DiscoveredAudioSource, action: ConsentActionType) => {
    if (activeDownload) return;
    setLegalChecked(false);
    setImportTarget('queue');
    setActionFeedback(null);
    setPendingAction({ source, action });
  };

  const executeConsentedAction = async () => {
    if (!pendingAction || !legalChecked) return;
    const { source, action } = pendingAction;
    const chosenTarget = importTarget;

    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    // Close dialog right away so user sees the live progress bar and Cancel button
    setPendingAction(null);
    setProcessingAction(true);
    setActionFeedback(null);
    setActiveDownload({
      title: source.title,
      loadedBytes: 0,
      percent: 0,
    });

    try {
      const file = await downloadDiscoveredAudioFile(source, {
        signal: controller.signal,
        onProgress: (p) => {
          setActiveDownload({
            title: source.title,
            loadedBytes: p.loadedBytes,
            totalBytes: p.totalBytes,
            percent: p.percent,
          });
        },
      });

      if (controller.signal.aborted) return;

      if (action === 'import-playlist') {
        const target =
          chosenTarget === 'queue'
            ? ({ kind: 'queue' } as const)
            : ({ kind: 'existing-playlist', playlistId: chosenTarget } as const);
        await onImportTrackToPlaylist({ file, source, target });
        setActionFeedback({
          type: 'success',
          text: `Imported "${source.title}" into ${
            chosenTarget === 'queue'
              ? 'Active Play Queue'
              : savedPlaylists.find((p) => p.id === chosenTarget)?.name || 'Saved Playlist'
          }.`,
        });
        return;
      }

      // action === 'download-mp3' or 'trim-audio': open in Trim window so user can trim & save to playlist
      const trimmerTarget =
        chosenTarget === 'queue'
          ? ({ kind: 'queue' } as const)
          : ({ kind: 'existing', playlistId: chosenTarget } as const);

      setActionFeedback({
        type: 'success',
        text: `Downloaded "${file.name}". Opened in Trim & Save studio.`,
      });
      onOpenTrimmerWithFile(
        file,
        {
          title: source.title,
          artist: source.artist,
          attribution: `Source: ${source.sourcePageUrl}`,
          license: source.licenseName,
        },
        trimmerTarget
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Download failed.',
      });
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
      setActiveDownload(null);
      setProcessingAction(false);
    }
  };

  const handleImportAuthorizedUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rightsConfirmed) {
      setImportError('Confirm that you checked the legal status and have rights to import this audio.');
      return;
    }
    if (activeDownload) return;

    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    setImportingUrl(true);
    setImportError(null);
    setActiveDownload({
      title: directUrl.trim(),
      loadedBytes: 0,
      percent: 0,
    });
    try {
      const file = await fetchAuthorizedAudioFromUrl(directUrl, {
        signal: controller.signal,
        onProgress: (p) => {
          setActiveDownload({
            title: directUrl.trim(),
            loadedBytes: p.loadedBytes,
            totalBytes: p.totalBytes,
            percent: p.percent,
          });
        },
      });
      if (controller.signal.aborted) return;
      onOpenTrimmerWithFile(file, {
        attribution: sourceAttribution.trim() || `Source: ${directUrl.trim()}`,
        license: 'User-verified legal source',
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setImportError(err instanceof Error ? err.message : 'Could not import this audio URL.');
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
      setActiveDownload(null);
      setImportingUrl(false);
    }
  };

  const handleTrimSample = async (track: (typeof SAMPLE_TRACKS)[number]) => {
    setLoadingSampleName(track.fileName);
    setImportError(null);
    try {
      const res = await fetch(track.url);
      if (!res.ok) throw new Error(`Failed loading ${track.displayName}`);
      const blob = await res.blob();
      const file = new File([blob], track.fileName, { type: blob.type || 'audio/mpeg' });
      onOpenTrimmerWithFile(file, {
        title: track.displayName,
        artist: track.artist,
        attribution: track.attribution,
        license: 'NCS Free Release (Attribution)',
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not load sample audio.');
    } finally {
      setLoadingSampleName(null);
    }
  };

  const renderSourceCard = (item: DiscoveredAudioSource) => {
    const isPreviewing = previewingId === item.id;
    return (
      <div
        key={item.id}
        className="bf-subcard flex flex-col justify-between gap-2.5 rounded-2xl p-3"
      >
        <div className="space-y-2">
          <div className="flex items-start gap-2.5">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#0e121e]">
              {item.thumbnailUrl ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-white/60">
                  <FileAudio size={22} />
                </div>
              )}
              {item.durationFormatted && (
                <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[9px] font-extrabold tabular-nums text-white">
                  {item.durationFormatted}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-1">
                <span
                  className="rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase"
                  style={{ background: 'var(--bf-badge-bg)', color: 'var(--bf-badge-text)' }}
                >
                  {item.providerLabel}
                </span>
                <span className="bf-panel rounded-full px-2 py-0.5 text-[9px] font-extrabold">
                  {item.formatLabel}
                </span>
              </div>
              <p className="line-clamp-2 text-xs font-extrabold leading-snug">{item.title}</p>
              <p className="truncate text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                {item.artist}
              </p>
            </div>
          </div>

          {/* License & Source Website Info */}
          <div className="bf-panel space-y-1 rounded-xl px-2.5 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--bf-text-muted)' }}>
                <Scale size={11} /> License:
              </span>
              {item.licenseUrl ? (
                <a
                  href={item.licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate font-extrabold underline"
                  style={{ color: 'var(--bf-accent)' }}
                >
                  {item.licenseName}
                </a>
              ) : (
                <span className="truncate font-bold">{item.licenseName}</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--bf-text-muted)' }}>
                <Globe size={11} /> Source:
              </span>
              <a
                href={item.sourcePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-[72%] items-center gap-1 truncate font-extrabold underline"
                style={{ color: 'var(--bf-accent)' }}
                title={item.sourcePageUrl}
              >
                <span className="truncate">Visit Source</span>
                <ExternalLink size={10} className="shrink-0" />
              </a>
            </div>
          </div>
        </div>

        {/* Action Row: Preview, Download MP3, Add to Playlist, Trim */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {item.previewUrl && (
            <button
              type="button"
              onClick={() => void togglePreview(item)}
              className="bf-panel inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold"
            >
              {isPreviewing ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              <span>{isPreviewing ? 'Stop' : 'Preview'}</span>
            </button>
          )}

          {item.downloadable ? (
            <>
              <button
                type="button"
                disabled={Boolean(activeDownload)}
                onClick={() => openConsentForAction(item, 'download-mp3')}
                className="bf-panel inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold disabled:opacity-45"
                title="Download MP3 & open in Trim window to save to playlist"
              >
                <Download size={12} />
                <span>{item.isMp3 ? 'Download MP3' : 'Download'}</span>
              </button>

              <button
                type="button"
                disabled={Boolean(activeDownload)}
                onClick={() => openConsentForAction(item, 'import-playlist')}
                className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold shadow-sm disabled:opacity-45"
                style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
              >
                <ListPlus size={12} />
                <span>Add to Playlist</span>
              </button>

              <button
                type="button"
                disabled={Boolean(activeDownload)}
                onClick={() => openConsentForAction(item, 'trim-audio')}
                title="Download & Trim (requires legal verification consent)"
                aria-label={`Trim ${item.title}`}
                className="bf-panel flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-45"
              >
                <Scissors size={12} />
              </button>
            </>
          ) : (
            <a
              href={item.sourcePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold"
              style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
            >
              <span>Visit Source Website</span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bf-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
      {/* Isolated preview audio element */}
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewingId(null)}
        onError={() => {
          setPreviewingId(null);
          setPreviewError('Could not stream preview directly in browser. Visit the source URL instead.');
        }}
      />

      <input
        ref={deviceFileRef}
        type="file"
        accept=".mp3,.wav,.ogg,.flac,.m4a,.aac,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenTrimmerWithFile(f, { license: 'User local device file' });
          e.target.value = '';
        }}
      />

      {/* Top Sub-Navigation */}
      <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2">
        <div
          className="bf-scroll inline-flex max-w-full overflow-x-auto rounded-full p-1"
          style={{ background: 'var(--bf-surface-hover)' }}
        >
          {(
            [
              { id: 'web-search', label: 'Internet Audio Search', icon: Globe },
              { id: 'page-scraper', label: 'Web Page Scraper', icon: Compass },
              { id: 'device-trim', label: 'Device / URL Trim', icon: Scissors },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="relative flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors"
                style={{ color: active ? 'var(--bf-accent-text)' : 'var(--bf-text)' }}
              >
                {active && (
                  <motion.span
                    layoutId="discover-tab-pill"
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

        <button
          type="button"
          onClick={onReviewAgreement}
          className="bf-subcard inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold"
        >
          <ShieldCheck size={13} style={{ color: 'var(--bf-accent)' }} />
          <span>Usage Agreement</span>
        </button>
      </div>

      {activeDownload && (
        <div
          role="region"
          aria-label="Active audio download progress"
          className="bf-panel bf-theme-transition shrink-0 space-y-2 rounded-2xl p-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Loader2
                size={16}
                className="shrink-0 animate-spin"
                style={{ color: 'var(--bf-accent)' }}
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold">
                  Downloading: {activeDownload.title}
                </p>
                <p className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--bf-text-muted)' }}>
                  {formatBytes(activeDownload.loadedBytes)}
                  {activeDownload.totalBytes
                    ? ` / ${formatBytes(activeDownload.totalBytes)}`
                    : ' downloaded'}
                  {typeof activeDownload.percent === 'number'
                    ? ` (${activeDownload.percent}%)`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={cancelActiveDownload}
              aria-label="Cancel download"
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full bg-red-500/15 px-3 py-1 text-[11px] font-extrabold text-red-500 transition-colors hover:bg-red-500/25"
            >
              <X size={13} />
              <span>Cancel Download</span>
            </button>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ background: 'var(--bf-track)' }}
          >
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={activeDownload.percent ?? undefined}
              className={`h-full rounded-full transition-all duration-150 ${
                typeof activeDownload.percent === 'number' ? '' : 'animate-pulse'
              }`}
              style={{
                width:
                  typeof activeDownload.percent === 'number'
                    ? `${Math.max(4, activeDownload.percent)}%`
                    : '65%',
                background: 'var(--bf-accent)',
              }}
            />
          </div>
        </div>
      )}

      {actionFeedback && (
        <div
          className={`flex shrink-0 items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-500'
              : 'bg-red-500/15 text-red-500'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 size={15} />
            ) : (
              <AlertCircle size={15} />
            )}
            <span>{actionFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer p-1"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {previewError && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-500">
          <span>{previewError}</span>
          <button type="button" onClick={() => setPreviewError(null)} className="cursor-pointer p-1">
            <X size={13} />
          </button>
        </div>
      )}

      {tab === 'web-search' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          {/* Search Input Bar */}
          <div className="bf-panel bf-theme-transition shrink-0 space-y-2 rounded-2xl p-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runWebSearch(false);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="bf-subcard flex min-w-[200px] flex-1 items-center gap-2 rounded-full px-3.5 py-2">
                <Search size={15} style={{ color: 'var(--bf-text-muted)' }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search songs, artists, or tracks across open internet archives..."
                  aria-label="Search internet audio sources"
                  className="w-full bg-transparent text-xs font-bold focus:outline-none sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-45"
                style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
              >
                {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                <span>Search Web</span>
              </button>
            </form>

            {searchWarnings.length > 0 && (
              <p className="text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                Note: {searchWarnings.join(' ')}
              </p>
            )}

            {searchError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-500">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{searchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void runWebSearch(false)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-red-500 px-3 py-1 text-[11px] font-extrabold text-white"
                >
                  <RefreshCw size={11} /> Retry
                </button>
              </div>
            )}
          </div>

          {/* Results Grid */}
          <div className="bf-panel bf-theme-transition flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-2xl p-3.5 lg:min-h-0">
            {searching ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                <Loader2 size={28} className="animate-spin" style={{ color: 'var(--bf-accent)' }} />
                <p className="text-xs font-bold">Searching Internet Archive, Audius & Wikimedia...</p>
              </div>
            ) : results.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-6 text-center">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-2xl"
                  style={{ background: 'var(--bf-badge-bg)', color: 'var(--bf-badge-text)' }}
                >
                  <Globe size={24} />
                </span>
                <p className="text-sm font-extrabold">
                  {hasSearched ? 'No matching audio sources found' : 'Search All Open Internet Audio Sources'}
                </p>
                <p
                  className="max-w-md text-xs font-medium leading-relaxed"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  {hasSearched
                    ? 'Try another song title, artist, or keyword.'
                    : 'Searches Internet Archive, Audius, and Wikimedia Commons with zero API keys required. Every result displays its source location, detected license, MP3 download, and playlist import — you are responsible for checking legal status before downloading or editing.'}
                </p>
              </div>
            ) : (
              <div className="bf-scroll flex-1 space-y-3 overflow-y-auto pr-0.5">
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map(renderSourceCard)}
                </div>

                {hasMore && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void runWebSearch(true)}
                      className="bf-subcard inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-6 py-2 text-xs font-extrabold"
                    >
                      {loadingMore && <Loader2 size={14} className="animate-spin" />}
                      <span>{loadingMore ? 'Loading more...' : 'Load More Sources'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'page-scraper' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="bf-panel bf-theme-transition shrink-0 space-y-2.5 rounded-2xl p-3.5">
            <form onSubmit={(e) => void runPageScrape(e)} className="flex flex-wrap items-center gap-2">
              <div className="bf-subcard flex min-w-[200px] flex-1 items-center gap-2 rounded-full px-3.5 py-2">
                <Link2 size={15} style={{ color: 'var(--bf-text-muted)' }} />
                <input
                  type="url"
                  required
                  value={scrapeUrl}
                  onChange={(e) => setScrapeUrl(e.target.value)}
                  placeholder="Paste any public webpage URL to scrape audio links & licenses..."
                  aria-label="Webpage URL to scan for audio"
                  className="w-full bg-transparent text-xs font-bold focus:outline-none sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={scraping || !scrapeUrl.trim()}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold shadow-sm disabled:opacity-45"
                style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
              >
                {scraping ? <Loader2 size={14} className="animate-spin" /> : <Compass size={14} />}
                <span>Scrape Page</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRelayConfig((v) => !v)}
                title="Optional CORS relay URL for pages without CORS headers"
                className="bf-subcard inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
              >
                <Settings2 size={14} />
                <span className="hidden sm:inline">Relay</span>
              </button>
            </form>

            {showRelayConfig && (
              <div className="bf-subcard flex flex-wrap items-center gap-2 rounded-2xl p-3">
                <input
                  type="url"
                  value={corsRelayInput}
                  onChange={(e) => setCorsRelayInput(e.target.value)}
                  placeholder="Optional CORS relay prefix (e.g. https://your-relay.example/?url={url})"
                  aria-label="Optional CORS relay URL"
                  className="bf-panel min-w-[220px] flex-1 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    saveCorsRelay(corsRelayInput);
                    setShowRelayConfig(false);
                  }}
                  className="cursor-pointer rounded-full px-4 py-2 text-xs font-extrabold"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  Save Relay
                </button>
              </div>
            )}

            {scrapeError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-500">
                <AlertCircle size={15} className="shrink-0" />
                <span>{scrapeError}</span>
              </div>
            )}
          </div>

          <div className="bf-panel bf-theme-transition flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-2xl p-3.5 lg:min-h-0">
            {scraping ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                <Loader2 size={28} className="animate-spin" style={{ color: 'var(--bf-accent)' }} />
                <p className="text-xs font-bold">Scanning page HTML for audio files & license tags...</p>
              </div>
            ) : scrapedResults.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-6 text-center">
                <Compass size={28} style={{ color: 'var(--bf-accent)' }} />
                <p className="text-sm font-extrabold">
                  {hasScraped ? 'No audio files found on that page' : 'Web Page Audio Link Scraper'}
                </p>
                <p className="max-w-md text-xs font-medium leading-relaxed" style={{ color: 'var(--bf-text-muted)' }}>
                  Extracts <code>&lt;audio&gt;</code>, <code>&lt;source&gt;</code>, MP3/WAV/OGG/FLAC links, metadata, and <code>rel=&quot;license&quot;</code> tags from any CORS-accessible webpage (or through your own configured relay).
                </p>
              </div>
            ) : (
              <div className="bf-scroll grid flex-1 content-start gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-3">
                {scrapedResults.map(renderSourceCard)}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'device-trim' && (
        <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-2">
          <form
            onSubmit={(e) => void handleImportAuthorizedUrl(e)}
            className="bf-panel bf-theme-transition flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  <Link2 size={17} />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold">Direct Audio URL Import</h3>
                  <p className="text-[11px] font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                    Import any direct MP3/WAV/OGG audio link into the waveform trimmer
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="url"
                  required
                  value={directUrl}
                  onChange={(e) => setDirectUrl(e.target.value)}
                  placeholder="https://example.com/track.mp3"
                  aria-label="Direct audio URL"
                  className="bf-subcard w-full rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none"
                />
                <input
                  type="text"
                  value={sourceAttribution}
                  onChange={(e) => setSourceAttribution(e.target.value)}
                  placeholder="Attribution / License note (optional)"
                  aria-label="Source attribution"
                  className="bf-subcard w-full rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none"
                />
              </div>

              <label className="bf-subcard flex cursor-pointer items-start gap-2.5 rounded-xl p-3 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span>
                  I confirm I checked the legal status of this URL and have permission to import and edit this audio.
                </span>
              </label>

              {importError && (
                <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-bold text-red-500">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{importError}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={importingUrl || !directUrl.trim()}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold shadow-sm disabled:opacity-45"
              style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
            >
              {importingUrl ? <Loader2 size={15} className="animate-spin" /> : <Scissors size={15} />}
              <span>{importingUrl ? 'Fetching Audio...' : 'Import & Open Trimmer'}</span>
            </button>
          </form>

          <div className="bf-panel bf-theme-transition flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  <FileAudio size={17} />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold">Trim Device Audio or Licensed Samples</h3>
                  <p className="text-[11px] font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                    Pick a local audio file or bundled NCS track to trim & add to a playlist
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => deviceFileRef.current?.click()}
                className="bf-subcard flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-3 text-xs font-extrabold transition-colors hover:border-[var(--bf-accent)]"
              >
                <FileAudio size={18} style={{ color: 'var(--bf-accent)' }} />
                <span>Select Audio File from Device to Trim</span>
              </button>

              <div className="space-y-1.5">
                <p
                  className="text-[11px] font-extrabold uppercase tracking-wide"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  Licensed Bundled Samples (NCS)
                </p>
                {SAMPLE_TRACKS.map((track) => (
                  <div
                    key={track.fileName}
                    className="bf-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold">{track.displayName}</p>
                      <p className="truncate text-[10px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                        {track.artist} · NCS Release
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={loadingSampleName === track.fileName}
                      onClick={() => void handleTrimSample(track)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold"
                      style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                    >
                      {loadingSampleName === track.fileName ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      <span>Trim & Add</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Per-Download / Edit Legal Verification & Consent Modal */}
      <AnimatePresence>
        {pendingAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !processingAction && setPendingAction(null)}
            className="fixed inset-0 z-[106] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="bf-consent-title"
              className="bf-panel w-full max-w-md space-y-4 rounded-3xl p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                    style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                  >
                    <Scale size={18} />
                  </span>
                  <div>
                    <h3 id="bf-consent-title" className="text-base font-extrabold">
                      Verify Legal Status & Consent
                    </h3>
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                      Required before downloading or editing external audio
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processingAction}
                  onClick={() => setPendingAction(null)}
                  aria-label="Close consent dialog"
                  className="bf-subcard flex h-8 w-8 cursor-pointer items-center justify-center rounded-full"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="bf-subcard space-y-1.5 rounded-2xl p-3.5 text-xs">
                <p className="font-extrabold">{pendingAction.source.title}</p>
                <p className="font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                  License: <strong style={{ color: 'var(--bf-text)' }}>{pendingAction.source.licenseName}</strong>
                </p>
                <a
                  href={pendingAction.source.sourcePageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline"
                  style={{ color: 'var(--bf-accent)' }}
                >
                  Inspect Source Website <ExternalLink size={11} />
                </a>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="bf-import-dest" className="block text-xs font-extrabold">
                  Destination Playlist
                </label>
                <select
                  id="bf-import-dest"
                  value={importTarget}
                  onChange={(e) => setImportTarget(e.target.value)}
                  className="bf-subcard w-full rounded-xl px-3 py-2 text-xs font-bold focus:outline-none"
                >
                  <option value="queue">Active Play Queue (Current Session)</option>
                  {savedPlaylists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      Saved Playlist: {pl.name} ({pl.tracks.length} tracks)
                    </option>
                  ))}
                </select>
                {pendingAction.action !== 'import-playlist' && (
                  <p className="text-[11px] font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                    After download completes, the track opens in the Trim studio ready to save to this playlist.
                  </p>
                )}
              </div>

              <label className="bf-subcard flex cursor-pointer items-start gap-2.5 rounded-2xl p-3 text-xs font-semibold leading-relaxed">
                <input
                  type="checkbox"
                  checked={legalChecked}
                  onChange={(e) => setLegalChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span>
                  I have checked the source location and license status of this track, and I confirm I have the legal right/consent to download and/or edit it.
                </span>
              </label>

              {actionFeedback?.type === 'error' && (
                <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-bold text-red-500">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{actionFeedback.text}</span>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={processingAction}
                  onClick={() => setPendingAction(null)}
                  className="bf-subcard flex-1 cursor-pointer rounded-full py-2.5 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!legalChecked || processingAction}
                  onClick={() => void executeConsentedAction()}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-extrabold shadow-md disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  {processingAction && <Loader2 size={14} className="animate-spin" />}
                  <span>
                    {pendingAction.action === 'download-mp3'
                      ? 'Confirm & Download MP3'
                      : pendingAction.action === 'import-playlist'
                      ? 'Confirm & Import'
                      : 'Confirm & Open Trimmer'}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
