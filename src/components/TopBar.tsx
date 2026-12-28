import { motion } from 'framer-motion';
import {
  ListMusic,
  Moon,
  PartyPopper,
  Plus,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ViewId } from './Sidebar';

interface TopBarProps {
  activeView: ViewId;
  darkMode: boolean;
  partyMode: boolean;
  themeLabel: string;
  onToggleDarkMode: () => void;
  onQuickSearch: () => void;
  onQuickAdd: () => void;
  onOpenThemes: () => void;
}

const VIEW_META: Record<ViewId, { title: string; subtitle: string }> = {
  home: { title: 'Home', subtitle: 'Your personal music stage' },
  player: { title: 'Now Playing', subtitle: 'Live visualizers & interactive queue' },
  playlists: {
    title: 'Saved Playlists',
    subtitle: 'Manage App Library & portable .beatflarelist files',
  },
  discover: {
    title: 'Discover & Import',
    subtitle: 'Internet audio search, source pages, MP3 import & audio trimmer',
  },
  settings: { title: 'Settings', subtitle: 'Equalizer, filters, themes & Party Mode' },
  about: { title: 'About Beatflare', subtitle: 'Creator & open-source project details' },
};

export function TopBar({
  activeView,
  darkMode,
  partyMode,
  themeLabel,
  onToggleDarkMode,
  onQuickSearch,
  onQuickAdd,
  onOpenThemes,
}: TopBarProps) {
  const meta = VIEW_META[activeView];

  return (
    <header
      className="bf-panel bf-theme-transition flex h-12 shrink-0 items-center justify-between gap-3 rounded-2xl px-3.5 sm:h-[52px] sm:px-5"
    >
      {/* Left: Brand on mobile + View heading */}
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border-0 lg:hidden"
          style={{ background: '#000' }}
        >
          <img
            src={`${import.meta.env.BASE_URL}images/art.png`}
            alt=""
            className="h-6 w-6 object-cover"
          />
        </span>

        <div className="min-w-0">
          <h1 className="truncate text-base font-extrabold leading-tight sm:text-lg">
            {meta.title}
          </h1>
          <p
            className="hidden truncate text-xs font-semibold sm:block"
            style={{ color: 'var(--bf-text-muted)' }}
          >
            {meta.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Quick Spotify-style actions */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {partyMode && (
          <span
            className="hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold sm:inline-flex"
            style={{
              background: 'var(--bf-accent)',
              color: 'var(--bf-accent-text)',
            }}
          >
            <PartyPopper size={13} />
            Party
          </span>
        )}

        <button
          type="button"
          onClick={onQuickSearch}
          title="Search your queue"
          aria-label="Search your queue"
          className="bf-subcard inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs font-bold transition-transform hover:scale-[1.03] active:scale-95 md:h-auto md:w-auto md:gap-1.5 md:px-3 md:py-1.5"
        >
          <Search size={14} />
          <span className="hidden md:inline">Search</span>
        </button>

        <button
          type="button"
          onClick={onOpenThemes}
          title="Switch color theme"
          aria-label="Switch color theme"
          className="bf-subcard inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs font-bold transition-transform hover:scale-[1.03] active:scale-95 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5"
        >
          <Sparkles size={13} style={{ color: 'var(--bf-accent)' }} />
          <span className="hidden sm:inline">{darkMode ? 'Dark' : themeLabel}</span>
        </button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onQuickAdd}
          aria-label="Add songs"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.03]"
          style={{
            background: 'var(--bf-accent)',
            color: 'var(--bf-accent-text)',
          }}
        >
          <Plus size={14} />
          <span className="hidden whitespace-nowrap sm:inline">Add Songs</span>
        </motion.button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          disabled={partyMode}
          title={
            partyMode
              ? 'Turn off Party Mode to switch Dark Mode'
              : darkMode
              ? 'Switch to light theme'
              : 'Switch to dark mode'
          }
          className="bf-subcard flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {darkMode ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </header>
  );
}

export { ListMusic };
