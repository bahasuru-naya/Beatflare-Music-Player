import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  FileAudio,
  FolderOpen,
  Info,
  Music,
  PictureInPicture2,
  Plus,
  Save,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import { SAMPLE_ATTRIBUTION_MAP } from '../data/audioConstants';
import { cleanSongTitle } from '../utils/storage';
import { VisualizerPanel } from './VisualizerPanel';
import type { VisualizerId } from '../visualizers/renderers';

export interface PlaylistItem {
  id: string;
  file: File;
  displayName: string;
  artist?: string;
}

interface PlayerSectionProps {
  playlist: PlaylistItem[];
  currentIndex: number;
  isPlaying: boolean;
  artworkUrl: string;
  hasEmbeddedArt: boolean;
  visualizerEnabled: boolean;
  isPipOpen: boolean;
  activeVisualizer: VisualizerId;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  searchFocusSignal: number;
  scrollActiveSignal: number;
  onChangeVisualizer: (id: VisualizerId) => void;
  onToggleVisualizer: () => void;
  onTogglePip: () => void;
  onTriggerFileImport: () => void;
  onTriggerFolderImport: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onLoadSamples: () => void;
  onPlayIndex: (index: number) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onRemoveTrack: (index: number) => void;
  onOpenClearModal: () => void;
  onOpenArtModal: () => void;
  onShowAttribution: (fileName: string) => void;
  onSaveQueueAsPlaylist?: () => void;
  onTrimTrack?: (file: File) => void;
}

export function PlayerSection({
  playlist,
  currentIndex,
  isPlaying,
  artworkUrl,
  hasEmbeddedArt,
  visualizerEnabled,
  isPipOpen,
  activeVisualizer,
  analyserRef,
  searchFocusSignal,
  scrollActiveSignal,
  onChangeVisualizer,
  onToggleVisualizer,
  onTogglePip,
  onTriggerFileImport,
  onTriggerFolderImport,
  onImportFiles,
  onLoadSamples,
  onPlayIndex,
  onMoveUp,
  onMoveDown,
  onRemoveTrack,
  onOpenClearModal,
  onOpenArtModal,
  onShowAttribution,
  onSaveQueueAsPlaylist,
  onTrimTrack,
}: PlayerSectionProps) {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [blinkIndex, setBlinkIndex] = useState<number | null>(null);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounter = useRef(0);

  const currentTrack = currentIndex >= 0 ? playlist[currentIndex] : undefined;
  const currentTitle = currentTrack ? cleanSongTitle(currentTrack.file.name) : '';
  const hasSongs = playlist.length > 0;

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (searchFocusSignal > 0 && hasSongs) {
      setSearchOpen(true);
      setTimeout(() => searchInputRef.current?.focus(), 80);
    }
  }, [searchFocusSignal, hasSongs]);

  useEffect(() => {
    if (scrollActiveSignal > 0 && currentIndex >= 0) {
      setSearchOpen(false);
      setSearchQuery('');
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector(
          `[data-track-index="${currentIndex}"]`
        ) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setBlinkIndex(currentIndex);
          setTimeout(() => setBlinkIndex(null), 1500);
        }
      });
    }
  }, [scrollActiveSignal, currentIndex]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playlist.map((item, idx) => ({ item, idx }));
    return playlist
      .map((item, idx) => ({ item, idx }))
      .filter(
        ({ item }) =>
          item.file.name.toLowerCase().includes(q) ||
          item.displayName.toLowerCase().includes(q)
      );
  }, [playlist, searchQuery]);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current += 1;
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files?.length) onImportFiles(e.dataTransfer.files);
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative grid h-full min-h-0 gap-3 overflow-y-auto pr-0.5 lg:overflow-hidden ${
        visualizerEnabled
          ? 'lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.85fr)]'
          : 'grid-cols-1'
      }`}
    >
      {/* Drag-and-drop overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-1 z-40 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-black/80 text-white backdrop-blur-sm"
            style={{ borderColor: 'var(--bf-accent)' }}
          >
            <Upload size={36} style={{ color: 'var(--bf-accent)' }} />
            <p className="text-base font-extrabold">Drop audio files to add to your queue</p>
            <p className="text-xs text-white/75">MP3, WAV, OGG, FLAC, M4A & AAC supported</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left: Live Visualizer Stage (or Artwork Showcase when Visualizer disabled) */}
      {visualizerEnabled ? (
        <div className="h-[290px] min-w-0 sm:h-[340px] lg:h-auto lg:min-h-0">
          <VisualizerPanel
            analyserRef={analyserRef}
            isPlaying={isPlaying}
            artworkUrl={artworkUrl}
            activeVisualizer={activeVisualizer}
            onChangeVisualizer={onChangeVisualizer}
            trackTitle={currentTitle}
          />
        </div>
      ) : null}

      {/* Right: Spotify-style Interactive Queue & Track Panel */}
      <div className="bf-panel bf-theme-transition flex min-h-[300px] min-w-0 flex-col overflow-hidden rounded-2xl lg:min-h-0">
        {/* Compact Now Playing Banner inside Queue when Visualizer is off OR quick art header */}
        <div
          className="flex items-center gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--bf-border)' }}
        >
          <button
            type="button"
            onClick={onOpenArtModal}
            title="Inspect album art"
            className="relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border bg-[#0f1320] shadow-sm transition-transform hover:scale-105"
            style={{ borderColor: 'var(--bf-border)' }}
          >
            <img
              src={artworkUrl}
              alt={currentTitle || 'Album art'}
              className={`h-full w-full ${
                hasEmbeddedArt ? 'object-cover' : 'object-contain p-2'
              }`}
            />
          </button>

          <div className="min-w-0 flex-1">
            <p
              className="text-[11px] font-bold uppercase tracking-wide"
              style={{ color: 'var(--bf-text-muted)' }}
            >
              {isPlaying ? 'Now Playing' : hasSongs ? 'Queue Paused' : 'Queue Empty'}
            </p>
            <p className="truncate text-sm font-extrabold">
              {currentTitle || 'Select a song to start'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePip}
              title={isPipOpen ? 'Close Mini Player' : 'Picture-in-Picture Mini Player'}
              className="bf-subcard inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold transition-transform hover:scale-105 active:scale-95"
              style={
                isPipOpen
                  ? {
                      background: 'var(--bf-badge-bg)',
                      color: 'var(--bf-badge-text)',
                      borderColor: 'transparent',
                    }
                  : undefined
              }
            >
              <PictureInPicture2 size={14} />
              <span className="hidden xl:inline">{isPipOpen ? 'PiP On' : 'Mini'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVisualizer}
              title={visualizerEnabled ? 'Hide visualizer' : 'Show visualizer'}
              className="bf-subcard inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-transform hover:scale-105 active:scale-95"
              style={
                visualizerEnabled
                  ? {
                      background: 'var(--bf-badge-bg)',
                      color: 'var(--bf-badge-text)',
                      borderColor: 'transparent',
                    }
                  : undefined
              }
            >
              <Waves size={14} />
              <span className="hidden sm:inline">
                {visualizerEnabled ? 'Visualizer On' : 'Show Viz'}
              </span>
            </button>
          </div>
        </div>

        {/* Queue Toolbar */}
        <div
          className="flex items-center gap-2 border-b px-3 py-2.5"
          style={{ borderColor: 'var(--bf-border)' }}
        >
          {!searchOpen ? (
            <>
              <div ref={dropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAddMenuOpen((v) => !v)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.03] active:scale-95"
                  style={{
                    background: 'var(--bf-accent)',
                    color: 'var(--bf-accent-text)',
                  }}
                >
                  <Plus size={14} />
                  <span>Add</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-200 ${
                      addMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {addMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="bf-panel absolute left-0 top-10 z-30 w-48 overflow-hidden rounded-xl p-1.5 shadow-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          onTriggerFileImport();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold transition-colors hover:bg-[var(--bf-surface-hover)]"
                      >
                        <FileAudio size={15} style={{ color: 'var(--bf-accent)' }} />
                        Import Files
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          onTriggerFolderImport();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold transition-colors hover:bg-[var(--bf-surface-hover)]"
                      >
                        <FolderOpen size={15} style={{ color: 'var(--bf-accent)' }} />
                        Import Folder
                      </button>
                      <div className="my-1 h-px" style={{ background: 'var(--bf-border)' }} />
                      <button
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          onLoadSamples();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold transition-colors hover:bg-[var(--bf-surface-hover)]"
                      >
                        <Sparkles size={15} style={{ color: 'var(--bf-accent)' }} />
                        Sample Music
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                disabled={!hasSongs}
                onClick={onOpenClearModal}
                className="bf-subcard inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold text-red-500 transition-colors hover:bg-red-500/12 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 size={13} />
                <span>Clear</span>
              </button>

              {onSaveQueueAsPlaylist && (
                <button
                  type="button"
                  disabled={!hasSongs}
                  onClick={onSaveQueueAsPlaylist}
                  title="Save queue to Saved Playlists"
                  className="bf-subcard inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Save size={13} />
                  <span className="hidden sm:inline">Save List</span>
                </button>
              )}

              <button
                type="button"
                disabled={!hasSongs}
                onClick={() => {
                  setSearchOpen(true);
                  setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                className="bf-subcard ml-auto inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Search size={13} />
                <span>Search</span>
              </button>
            </>
          ) : (
            <div className="bf-subcard flex w-full items-center gap-2 rounded-full px-3 py-1">
              <Search size={14} style={{ color: 'var(--bf-text-muted)' }} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter queue..."
                className="w-full bg-transparent text-xs font-semibold focus:outline-none"
                style={{ color: 'var(--bf-text)' }}
              />
              {searchQuery && (
                <span
                  className="text-[11px] font-bold tabular-nums"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  {filteredItems.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                aria-label="Close search"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bf-surface-active)]"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Track List */}
        <div className="bf-scroll min-h-0 flex-1 overflow-y-auto p-2">
          {!hasSongs ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 px-6 text-center">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl shadow-md"
                style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
              >
                <Music size={26} />
              </div>
              <div>
                <p className="text-sm font-extrabold">Your queue is empty</p>
                <p
                  className="mt-1 max-w-xs text-xs font-medium leading-relaxed"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  Drag & drop MP3, WAV, OGG, or FLAC files right here — or load the bundled sample tracks.
                </p>
              </div>
              <button
                type="button"
                onClick={onLoadSamples}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold shadow-sm transition-transform hover:scale-105 active:scale-95"
                style={{
                  background: 'var(--bf-accent)',
                  color: 'var(--bf-accent-text)',
                }}
              >
                <Sparkles size={13} />
                Load Sample Music
              </button>
            </div>
          ) : (
            <ul ref={listRef} className="space-y-1">
              {searchOpen && searchQuery.trim() && filteredItems.length === 0 && (
                <li
                  className="px-3 py-6 text-center text-xs font-bold"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  No tracks match "{searchQuery}"
                </li>
              )}

              <AnimatePresence initial={false}>
                {filteredItems.map(({ item, idx }) => {
                  const isActive = idx === currentIndex;
                  const isSample = item.file.name in SAMPLE_ATTRIBUTION_MAP;
                  return (
                    <motion.li
                      key={item.id}
                      layout
                      data-track-index={idx}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      onClick={() => onPlayIndex(idx)}
                      className={`group flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${
                        blinkIndex === idx ? 'bf-blink' : ''
                      }`}
                      style={{
                        background: isActive ? 'var(--bf-surface-active)' : 'transparent',
                        border: isActive
                          ? '1px solid var(--bf-accent)'
                          : '1px solid transparent',
                      }}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold tabular-nums"
                        style={{
                          background: isActive
                            ? 'var(--bf-accent)'
                            : 'var(--bf-surface-hover)',
                          color: isActive
                            ? 'var(--bf-accent-text)'
                            : 'var(--bf-text-muted)',
                        }}
                      >
                        {isActive && isPlaying ? (
                          <span className="flex h-3.5 items-end gap-[2px]">
                            {[0, 0.2, 0.4, 0.1].map((d, bi) => (
                              <span
                                key={bi}
                                className="bf-eq-bar w-[2.5px] rounded-full bg-current"
                                style={{ height: '100%', animationDelay: `${d}s` }}
                              />
                            ))}
                          </span>
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <span
                        className={`min-w-0 flex-1 truncate text-sm ${
                          isActive ? 'font-extrabold' : 'font-semibold'
                        }`}
                      >
                        {cleanSongTitle(item.file.name)}
                      </span>

                      <div className="flex shrink-0 items-center gap-0.5">
                        {isSample && (
                          <button
                            type="button"
                            title="See attribution"
                            onClick={(e) => {
                              e.stopPropagation();
                              onShowAttribution(item.file.name);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-75 transition-opacity hover:bg-[var(--bf-surface-hover)] hover:opacity-100"
                          >
                            <Info size={14} />
                          </button>
                        )}
                        {onTrimTrack && (
                          <button
                            type="button"
                            title="Trim track"
                            aria-label={`Trim ${cleanSongTitle(item.file.name)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onTrimTrack(item.file);
                            }}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-70 transition-opacity hover:bg-[var(--bf-surface-hover)] hover:opacity-100"
                          >
                            <Scissors size={13} />
                          </button>
                        )}
                        {!searchOpen && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              title="Move up"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveUp(idx);
                              }}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-65 transition-opacity hover:bg-[var(--bf-surface-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-20"
                            >
                              <ChevronUp size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === playlist.length - 1}
                              title="Move down"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveDown(idx);
                              }}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg opacity-65 transition-opacity hover:bg-[var(--bf-surface-hover)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-20"
                            >
                              <ChevronDown size={15} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          title="Remove track"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveTrack(idx);
                          }}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-red-500 opacity-75 hover:bg-red-500/15 hover:opacity-100"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
