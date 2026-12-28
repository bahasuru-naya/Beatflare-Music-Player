import { motion } from 'framer-motion';
import {
  Compass,
  FolderHeart,
  Home,
  Library,
  Music2,
  PartyPopper,
  Plus,
  Sliders,
  Sparkles,
  User,
} from 'lucide-react';
import { cleanSongTitle } from '../utils/storage';
import type { PlaylistItem } from './PlayerSection';

export type ViewId = 'home' | 'player' | 'playlists' | 'discover' | 'settings' | 'about';

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  playlist: PlaylistItem[];
  currentIndex: number;
  isPlaying: boolean;
  partyMode: boolean;
  onPlayIndex: (idx: number) => void;
  onQuickAdd: () => void;
  onLoadSamples: () => void;
}

export const NAV_ITEMS: Array<{ id: ViewId; label: string; mobileLabel: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'player', label: 'Now Playing', mobileLabel: 'Player', icon: Music2 },
  { id: 'playlists', label: 'Saved Playlists', mobileLabel: 'Playlists', icon: FolderHeart },
  { id: 'discover', label: 'Discover & Trim', mobileLabel: 'Discover', icon: Compass },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Sliders },
  { id: 'about', label: 'About', mobileLabel: 'About', icon: User },
];

export function Sidebar({
  activeView,
  onNavigate,
  playlist,
  currentIndex,
  isPlaying,
  partyMode,
  onPlayIndex,
  onQuickAdd,
  onLoadSamples,
}: SidebarProps) {
  return (
    <aside className="hidden h-full w-[252px] shrink-0 flex-col gap-2.5 lg:flex">
      {/* Top Navigation Card (Spotify style) */}
      <div className="bf-sidebar-panel bf-theme-transition rounded-2xl p-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="mb-3 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--bf-surface-hover)]"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-0"
            style={{ background: '#000' }}
          >
            <img
              src={`${import.meta.env.BASE_URL}images/art.png`}
              alt=""
              className="h-7 w-7 object-cover"
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold leading-tight tracking-tight">
              Beatflare
            </p>
            <p
              className="truncate text-[11px] font-semibold"
              style={{ color: 'var(--bf-text-muted)' }}
            >
              {partyMode ? 'Party Mode live' : 'Studio Music Player'}
            </p>
          </div>
          {partyMode && (
            <PartyPopper size={15} style={{ color: 'var(--bf-accent)' }} />
          )}
        </button>

        {/* Nav Links */}
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className="relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold transition-colors"
                style={{
                  color: active ? 'var(--bf-accent-text)' : 'var(--bf-text)',
                }}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl shadow-sm"
                    style={{ background: 'var(--bf-accent)' }}
                  />
                )}
                <Icon size={18} className="relative z-10 shrink-0" />
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Your Library / Queue Card (Spotify style) */}
      <div className="bf-sidebar-panel bf-theme-transition flex min-h-0 flex-1 flex-col rounded-2xl p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1.5">
          <div className="flex items-center gap-2">
            <Library size={17} style={{ color: 'var(--bf-accent)' }} />
            <span className="text-sm font-extrabold">Your Queue</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
              style={{
                background: 'var(--bf-badge-bg)',
                color: 'var(--bf-badge-text)',
              }}
            >
              {playlist.length}
            </span>
            <button
              type="button"
              onClick={onQuickAdd}
              title="Add songs to queue"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--bf-surface-hover)]"
              style={{ color: 'var(--bf-text)' }}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div className="bf-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
          {playlist.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2.5 rounded-xl p-4 text-center"
              style={{ background: 'var(--bf-surface-hover)' }}
            >
              <Music2 size={24} style={{ color: 'var(--bf-text-muted)' }} />
              <p className="text-xs font-bold leading-snug">
                No tracks queued yet
              </p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--bf-text-muted)' }}>
                Import your own files or start with bundled samples.
              </p>
              <button
                type="button"
                onClick={onLoadSamples}
                className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-transform hover:scale-105 active:scale-95"
                style={{
                  background: 'var(--bf-accent)',
                  color: 'var(--bf-accent-text)',
                }}
              >
                <Sparkles size={12} />
                Load Samples
              </button>
            </div>
          ) : (
            <ul className="space-y-1">
              {playlist.map((item, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onPlayIndex(idx)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors"
                      style={{
                        background: isActive ? 'var(--bf-surface-active)' : 'transparent',
                        color: 'var(--bf-text)',
                      }}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tabular-nums"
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
                            {[0, 0.2, 0.4].map((d, i) => (
                              <span
                                key={i}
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
                        className={`min-w-0 flex-1 truncate text-xs ${
                          isActive ? 'font-extrabold' : 'font-semibold'
                        }`}
                      >
                        {cleanSongTitle(item.file.name)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}

export function MobileBottomNav({
  activeView,
  onNavigate,
}: {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
}) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="bf-theme-transition grid grid-cols-6 border-t px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
      style={{
        background: 'var(--bf-bar)',
        borderColor: 'rgba(255,255,255,0.1)',
        color: '#ffffff',
      }}
    >
      {NAV_ITEMS.map(({ id, mobileLabel, icon: Icon }) => {
        const active = activeView === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            className="flex min-h-[40px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-bold transition-opacity"
            style={{
              opacity: active ? 1 : 0.65,
              color: active ? 'var(--bf-accent)' : '#ffffff',
            }}
          >
            <Icon size={17} />
            <span className="truncate">{mobileLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
