import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc3,
  Download,
  Edit3,
  FileUp,
  FolderHeart,
  HardDrive,
  ListMusic,
  Music,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedPlaylistRecord } from '../utils/playlistFormat';
import { formatTime } from '../utils/storage';

interface PlaylistsViewProps {
  playlists: SavedPlaylistRecord[];
  activeQueueCount: number;
  onSaveCurrentQueue: (name: string, description: string) => Promise<void>;
  onImportPlaylistFile: (file: File) => Promise<void>;
  onPlayPlaylist: (playlistId: string) => Promise<void>;
  onExportPlaylist: (playlist: SavedPlaylistRecord) => Promise<void>;
  onRenamePlaylist: (playlistId: string, newName: string, newDesc?: string) => Promise<void>;
  onUpdatePlaylistTracks: (
    playlistId: string,
    updater: (prev: SavedPlaylistRecord) => SavedPlaylistRecord
  ) => Promise<void>;
  onDeletePlaylist: (playlistId: string) => Promise<void>;
  onAddCurrentQueueToPlaylist: (playlistId: string) => Promise<number>;
}

export function PlaylistsView({
  playlists,
  activeQueueCount,
  onSaveCurrentQueue,
  onImportPlaylistFile,
  onPlayPlaylist,
  onExportPlaylist,
  onRenamePlaylist,
  onUpdatePlaylistTracks,
  onDeletePlaylist,
  onAddCurrentQueueToPlaylist,
}: PlaylistsViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameDescValue, setRenameDescValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<SavedPlaylistRecord | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const editingPlaylist = playlists.find((p) => p.id === editingId) || null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || activeQueueCount === 0) return;
    setSaving(true);
    try {
      await onSaveCurrentQueue(newName.trim(), newDesc.trim());
      setNewName('');
      setNewDesc('');
      setCreateOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleMoveTrack = async (
    pl: SavedPlaylistRecord,
    idx: number,
    dir: -1 | 1
  ) => {
    const target = idx + dir;
    if (target < 0 || target >= pl.tracks.length) return;
    await onUpdatePlaylistTracks(pl.id, (prev) => {
      const nextTracks = [...prev.tracks];
      [nextTracks[idx], nextTracks[target]] = [nextTracks[target], nextTracks[idx]];
      const normalized = nextTracks.map((tr, i) => ({ ...tr, order: i }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        tracks: normalized,
      };
    });
  };

  const handleRemoveTrack = async (pl: SavedPlaylistRecord, trackId: string) => {
    await onUpdatePlaylistTracks(pl.id, (prev) => {
      const nextTracks = prev.tracks
        .filter((tr) => tr.id !== trackId)
        .map((tr, i) => ({ ...tr, order: i }));
      const totalDuration = nextTracks.reduce((sum, tr) => sum + (tr.duration || 0), 0);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        tracks: nextTracks,
        metadata: {
          ...prev.metadata,
          totalDuration,
          trackCount: nextTracks.length,
        },
      };
    });
  };

  return (
    <div className="bf-scroll flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
      <input
        ref={importInputRef}
        type="file"
        accept=".beatflarelist,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onImportPlaylistFile(f);
          e.target.value = '';
        }}
      />

      {/* Top Action Bar */}
      <div className="bf-panel bf-theme-transition flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5 sm:px-4">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
          >
            <FolderHeart size={18} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold sm:text-base">Saved Playlists</h2>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
              App Library (IndexedDB) & portable <code className="font-bold">.beatflarelist</code> files
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="bf-subcard inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-transform hover:scale-[1.02] active:scale-95"
          >
            <FileUp size={14} />
            <span>Import .beatflarelist</span>
          </button>

          <button
            type="button"
            disabled={activeQueueCount === 0}
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.02] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
            style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
          >
            <Plus size={14} />
            <span>Save Active Queue ({activeQueueCount})</span>
          </button>
        </div>
      </div>

      {/* Save Queue Form Drawer */}
      <AnimatePresence>
        {createOpen && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="bf-panel overflow-hidden rounded-2xl"
          >
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-extrabold">Save Current Queue to Library</p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  aria-label="Cancel saving playlist"
                  className="bf-subcard flex h-7 w-7 cursor-pointer items-center justify-center rounded-full"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Playlist name (e.g., Night Drive Mix)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="bf-subcard rounded-xl px-3.5 py-2 text-xs font-bold focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Optional description..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="bf-subcard rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="bf-subcard cursor-pointer rounded-full px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !newName.trim()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold shadow-sm disabled:opacity-45"
                  style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
                >
                  <Save size={14} />
                  <span>{saving ? 'Saving...' : 'Save Playlist'}</span>
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Main Content Grid: Library List + Optional Track Editor */}
      <div
        className={`grid min-h-0 flex-1 gap-2.5 ${
          editingPlaylist ? 'lg:grid-cols-[1fr_1.05fr]' : 'grid-cols-1'
        }`}
      >
        {/* Library Grid */}
        <div className="bf-panel bf-theme-transition flex min-h-[260px] flex-col overflow-hidden rounded-2xl p-3.5 lg:min-h-0">
          {playlists.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl shadow-md"
                style={{ background: 'var(--bf-accent)', color: 'var(--bf-accent-text)' }}
              >
                <ListMusic size={26} />
              </div>
              <div>
                <p className="text-sm font-extrabold">No Saved Playlists Yet</p>
                <p
                  className="mt-1 max-w-sm text-xs font-medium leading-relaxed"
                  style={{ color: 'var(--bf-text-muted)' }}
                >
                  Load songs into your queue and click <strong>Save Active Queue</strong>, or import an existing <code className="font-bold">.beatflarelist</code> file from your computer.
                </p>
              </div>
            </div>
          ) : (
            <div className="bf-scroll grid min-h-0 flex-1 content-start gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
              {playlists.map((pl) => {
                const totalDur =
                  pl.metadata?.totalDuration ??
                  pl.tracks.reduce((s, tr) => s + (tr.duration || 0), 0);
                const isRenaming = renamingId === pl.id;
                const isEditing = editingId === pl.id;

                return (
                  <div
                    key={pl.id}
                    data-playlist-item="true"
                    className="bf-subcard flex select-none flex-col justify-between gap-3 rounded-2xl p-3.5 transition-colors"
                    style={
                      isEditing
                        ? { borderColor: 'var(--bf-accent)', background: 'var(--bf-surface-active)' }
                        : undefined
                    }
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0e121e] shadow-md"
                      >
                        {pl.artworkUrl ? (
                          <img
                            src={pl.artworkUrl}
                            alt={pl.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Disc3 size={26} className="text-white/80" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              aria-label="Playlist name"
                              className="bf-panel w-full rounded-lg px-2.5 py-1 text-xs font-extrabold focus:outline-none"
                            />
                            <input
                              type="text"
                              value={renameDescValue}
                              onChange={(e) => setRenameDescValue(e.target.value)}
                              placeholder="Optional description"
                              aria-label="Playlist description"
                              className="bf-panel w-full rounded-lg px-2.5 py-1 text-[11px] font-semibold focus:outline-none"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameValue.trim()) {
                                    void onRenamePlaylist(
                                      pl.id,
                                      renameValue.trim(),
                                      renameDescValue.trim()
                                    );
                                  }
                                  setRenamingId(null);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold"
                                style={{
                                  background: 'var(--bf-accent)',
                                  color: 'var(--bf-accent-text)',
                                }}
                              >
                                <Check size={12} /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingId(null)}
                                className="bf-panel cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="truncate text-sm font-extrabold">{pl.name}</p>
                            {pl.description && (
                              <p
                                className="line-clamp-1 text-[11px] font-medium"
                                style={{ color: 'var(--bf-text-muted)' }}
                              >
                                {pl.description}
                              </p>
                            )}
                            <div
                              className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold"
                              style={{ color: 'var(--bf-text-muted)' }}
                            >
                              <span>
                                {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock size={11} /> {formatTime(totalDur)}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Storage distinction badges: App Library vs Imported/Exported file */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                        style={{
                          background: 'var(--bf-badge-bg)',
                          color: 'var(--bf-badge-text)',
                        }}
                      >
                        <HardDrive size={10} />
                        {pl.origin === 'imported-file' ? 'Imported to Library' : 'App Library'}
                      </span>
                      {pl.lastExportFileName && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            background: 'var(--bf-surface)',
                            color: 'var(--bf-text-muted)',
                            border: '1px solid var(--bf-border)',
                          }}
                          title={`Last exported as ${pl.lastExportFileName}`}
                        >
                          <Download size={10} />
                          Exported: {pl.lastExportFileName}
                        </span>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={pl.tracks.length === 0}
                        onClick={() => void onPlayPlaylist(pl.id)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          background: 'var(--bf-accent)',
                          color: 'var(--bf-accent-text)',
                        }}
                      >
                        <Play size={12} fill="currentColor" />
                        <span>Play</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingId((curr) => (curr === pl.id ? null : pl.id))
                          }
                          title="Edit playlist contents"
                          aria-label={`Edit ${pl.name}`}
                          className="bf-panel flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105"
                        >
                          <ListMusic size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(pl.id);
                            setRenameValue(pl.name);
                            setRenameDescValue(pl.description || '');
                          }}
                          title="Rename playlist"
                          aria-label={`Rename ${pl.name}`}
                          className="bf-panel flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onExportPlaylist(pl)}
                          title="Export as .beatflarelist file"
                          aria-label={`Export ${pl.name}`}
                          className="bf-panel flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105"
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(pl)}
                          title="Delete playlist"
                          aria-label={`Delete ${pl.name}`}
                          className="bf-panel flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-red-500 transition-transform hover:scale-105 hover:bg-red-500/15"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Playlist Content Editor Panel */}
        {editingPlaylist && (
          <div className="bf-panel bf-theme-transition flex min-h-[260px] flex-col overflow-hidden rounded-2xl p-3.5 lg:min-h-0">
            <div
              className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5"
              style={{ borderColor: 'var(--bf-border)' }}
            >
              <div className="min-w-0">
                <h3 className="truncate text-sm font-extrabold">
                  Editing: {editingPlaylist.name}
                </h3>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--bf-text-muted)' }}>
                  Reorder or remove tracks · updated {new Date(editingPlaylist.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {activeQueueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onAddCurrentQueueToPlaylist(editingPlaylist.id)}
                    className="bf-subcard inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold"
                  >
                    <Plus size={12} /> Merge Queue
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  aria-label="Close playlist editor"
                  className="bf-subcard flex h-7 w-7 cursor-pointer items-center justify-center rounded-full"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="bf-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
              {editingPlaylist.tracks.length === 0 ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 text-center">
                  <Music size={22} style={{ color: 'var(--bf-text-muted)' }} />
                  <p className="text-xs font-bold" style={{ color: 'var(--bf-text-muted)' }}>
                    This playlist has no tracks. Merge your active queue or trim/add new tracks.
                  </p>
                </div>
              ) : (
                editingPlaylist.tracks.map((tr, idx) => (
                  <div
                    key={tr.id}
                    data-playlist-item="true"
                    className="bf-subcard flex select-none items-center gap-2.5 rounded-xl px-3 py-2"
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tabular-nums"
                      style={{
                        background: 'var(--bf-surface)',
                        color: 'var(--bf-text-muted)',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold">{tr.title}</p>
                      <p
                        className="truncate text-[10px] font-semibold"
                        style={{ color: 'var(--bf-text-muted)' }}
                      >
                        {tr.artist || tr.sourceType} · {formatTime(tr.duration)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveTrack(editingPlaylist, idx, -1)}
                        aria-label="Move track up"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bf-surface)] disabled:opacity-25"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editingPlaylist.tracks.length - 1}
                        onClick={() => void handleMoveTrack(editingPlaylist, idx, 1)}
                        aria-label="Move track down"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bf-surface)] disabled:opacity-25"
                      >
                        <ChevronDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveTrack(editingPlaylist, tr.id)}
                        aria-label={`Remove ${tr.title}`}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-red-500 hover:bg-red-500/15"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmDelete(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="bf-panel w-full max-w-sm rounded-3xl p-6 shadow-2xl"
            >
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-600 text-white">
                  <Trash2 size={18} />
                </span>
                <h3 className="text-base font-extrabold">Delete Playlist?</h3>
              </div>
              <p className="mb-5 text-sm font-medium" style={{ color: 'var(--bf-text-muted)' }}>
                Delete <strong>"{confirmDelete.name}"</strong> from your Saved Playlists library? Any{' '}
                <code>.beatflarelist</code> files already exported to disk will not be affected.
              </p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = confirmDelete.id;
                    setConfirmDelete(null);
                    if (editingId === targetId) setEditingId(null);
                    void onDeletePlaylist(targetId);
                  }}
                  className="flex-1 cursor-pointer rounded-full bg-red-600 py-2.5 text-sm font-extrabold text-white"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="bf-subcard flex-1 cursor-pointer rounded-full py-2.5 text-sm font-bold"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
