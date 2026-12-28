import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  EQ_BANDS,
  EQ_PRESETS,
  QUAL_MUL,
  SAMPLE_ATTRIBUTION_MAP,
  SAMPLE_TRACKS,
  SUPPORTED_AUDIO_EXTENSIONS,
  type EqPresetName,
} from './data/audioConstants';
import {
  isAgreementAcceptedForCurrentVersion,
  readAgreementState,
  saveAgreementDecision,
  type AgreementState,
} from './data/agreement';
import { APP_VERSION } from './data/appInfo';
import {
  DARK_THEME,
  THEMES,
  THEME_KEYS,
  applyThemeVariables,
  type ThemeKey,
  type ThemeVariables,
} from './data/themes';
import { Jungle } from './utils/jungle';
import { readTrackMetadata } from './utils/id3Parser';
import { getUserFriendlyErrorMessage, logger } from './utils/logger';
import {
  parseBeatflareListFile,
  saveBeatflareListToDisk,
  type BeatflarePlaylistTrack,
  type SavedPlaylistRecord,
} from './utils/playlistFormat';
import {
  createSavedPlaylistRecord,
  deleteSavedPlaylistFromDB,
  getTrackBlobFromDB,
  isDuplicateTrackInList,
  loadSavedPlaylistsFromDB,
  putSavedPlaylistToDB,
  saveTrackBlobToDB,
} from './utils/playlistStore';
import {
  cleanSongTitle,
  expScaleFrequency,
  loadFilesFromIndexedDB,
  saveFilesToIndexedDB,
} from './utils/storage';
import { usePictureInPicture } from './hooks/usePictureInPicture';
import { MobileBottomNav, Sidebar, type ViewId } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PlayerBar } from './components/PlayerBar';
import { HeroSection } from './components/HeroSection';
import { PlayerSection, type PlaylistItem } from './components/PlayerSection';
import { PlaylistsView } from './components/PlaylistsView';
import { DiscoverView } from './components/DiscoverView';
import type { DiscoveredAudioSource } from './services/webAudioDiscoveryService';
import { SettingsSection, type SettingsTab } from './components/SettingsSection';
import { AboutSection } from './components/AboutSection';
import { PipMiniPlayer } from './components/PipMiniPlayer';
import { AgreementModal } from './components/AgreementModal';
import { AudioTrimmerModal, type TrimmedTrackPayload } from './components/AudioTrimmerModal';
import {
  AlbumArtModal,
  ClearPlaylistModal,
  ErrorModal,
  InfoModal,
  LoadingOverlay,
  PartyWarningModal,
  VersionUpdateModal,
} from './components/Modals';
import type { VisualizerId } from './visualizers/renderers';

const DEFAULT_ART = `${import.meta.env.BASE_URL}images/art.png`;
const VERSION_NOTICE_STORAGE_KEY = 'beatflare-notice-version';
const MIN_STARTUP_DURATION_MS = 780;

function readBool(key: string, fallback: boolean): boolean {
  const v = localStorage.getItem(key);
  if (v === null) return fallback;
  return v === 'true';
}

function readNum(key: string, fallback: number): number {
  const v = localStorage.getItem(key);
  if (v === null) return fallback;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function readEqGains(): number[] {
  try {
    const raw = localStorage.getItem('eqSettings');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === EQ_BANDS.length) {
        return parsed.map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0));
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return [...EQ_PRESETS.Flat];
}

function readThemeKey(): ThemeKey {
  const saved = localStorage.getItem('selectedTheme') as ThemeKey | null;
  if (saved && saved in THEMES) return saved;
  return 'default';
}

let trackSeq = 0;
function makePlaylistItem(file: File): PlaylistItem {
  trackSeq += 1;
  return {
    id: `${Date.now()}-${trackSeq}-${file.name}`,
    file,
    displayName: cleanSongTitle(file.name),
  };
}

async function probeAudioDuration(file: Blob): Promise<number> {
  return await new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('audio');
    probe.preload = 'metadata';
    const done = (val: number) => {
      probe.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };
    const timer = window.setTimeout(() => done(0), 2500);
    probe.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(probe.duration || 0);
    };
    probe.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    probe.src = url;
  });
}

export default function App() {
  // Active Spotify-style SPA view & sub-tab
  const [activeView, setActiveView] = useState<ViewId>('home');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('audio');
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);
  const [scrollActiveSignal, setScrollActiveSignal] = useState(0);

  // Core playlist & playback state
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const n = parseInt(localStorage.getItem('currentIndex') ?? '-1', 10);
    return Number.isFinite(n) ? n : -1;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [statusPrefix, setStatusPrefix] = useState('Paused:');
  const [artworkUrl, setArtworkUrl] = useState(DEFAULT_ART);
  const [hasEmbeddedArt, setHasEmbeddedArt] = useState(false);

  // Playback options
  const [volume, setVolume] = useState<number>(() =>
    Math.min(1, Math.max(0, readNum('playerVolume', 0.5)))
  );
  const [isMuted, setIsMuted] = useState<boolean>(() => readNum('playerVolume', 0.5) === 0);
  const [repeat, setRepeat] = useState<boolean>(() => readBool('repeatEnabled', false));
  const [shuffle, setShuffle] = useState<boolean>(() => readBool('randomEnabled', false));

  // Audio FX settings
  const [speed, setSpeed] = useState<number>(() => readNum('playbackSpeed', 1));
  const [pitch, setPitch] = useState<number>(() => readNum('pitchValue', 0));
  const [eqGains, setEqGains] = useState<number[]>(() => readEqGains());
  const [eqPreset, setEqPreset] = useState<EqPresetName>(() => {
    const saved = localStorage.getItem('eqPreset') as EqPresetName | null;
    return saved && saved in EQ_PRESETS ? saved : 'Flat';
  });
  const [stereoPan, setStereoPan] = useState<number>(() => readNum('stereoValue', 0));
  const [lowpassF, setLowpassF] = useState<number>(() => readNum('lowpassControlF', 1));
  const [lowpassQ, setLowpassQ] = useState<number>(() => readNum('lowpassControlQ', 0));
  const [highpassF, setHighpassF] = useState<number>(() => readNum('highpassControlF', 0));
  const [highpassQ, setHighpassQ] = useState<number>(() => readNum('highpassControlQ', 0));
  const [sampleRate, setSampleRate] = useState<number>(48000);

  // UI & Theme settings
  const [visualizerEnabled, setVisualizerEnabled] = useState<boolean>(() =>
    readBool('visualToggle', true)
  );
  const [activeVisualizer, setActiveVisualizer] = useState<VisualizerId>(() => {
    const saved = localStorage.getItem('activeVisualizer') as VisualizerId | null;
    const valid: VisualizerId[] = [
      'spectrum',
      'radial',
      'waves',
      'oscilloscope',
      'galaxy',
      'horizon',
    ];
    return saved && valid.includes(saved) ? saved : 'spectrum';
  });
  const [selectedTheme, setSelectedTheme] = useState<ThemeKey>(() => readThemeKey());
  const [darkMode, setDarkMode] = useState<boolean>(() => readBool('darkModeEnabled', false));
  const [autoPip, setAutoPip] = useState<boolean>(() => readBool('autoPipEnabled', true));
  const [partyMode, setPartyMode] = useState(false);
  const [partyAccepted, setPartyAccepted] = useState(false);
  const [activeThemeVars, setActiveThemeVars] = useState<ThemeVariables>(() =>
    readBool('darkModeEnabled', false) ? DARK_THEME : THEMES[readThemeKey()].vars
  );
  const [isBooting, setIsBooting] = useState(true);
  const [showVersionNotice, setShowVersionNotice] = useState(
    () => localStorage.getItem(VERSION_NOTICE_STORAGE_KEY) !== APP_VERSION
  );

  // Modals & Expansion Feature States
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistRecord[]>([]);
  const [agreementState, setAgreementState] = useState<AgreementState | null>(() =>
    readAgreementState()
  );
  const [agreementModalMode, setAgreementModalMode] = useState<'closed' | 'gate' | 'review'>(
    'closed'
  );
  const [trimmerState, setTrimmerState] = useState<{
    open: boolean;
    file: File | null;
    meta?: { title?: string; artist?: string; attribution?: string; license?: string };
    defaultTarget?: {
      kind: 'queue' | 'existing' | 'new';
      playlistId?: string;
      playlistName?: string;
    };
  }>({ open: false, file: null });
  const [toastMsg, setToastMsg] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const [showArtModal, setShowArtModal] = useState(false);
  const [showPartyWarning, setShowPartyWarning] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);

  // Refs for audio graph, inputs & persistence
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const isAudioConnectedRef = useRef(false);
  const jungleRef = useRef<Jungle | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const lowFilterRef = useRef<BiquadFilterNode | null>(null);
  const highFilterRef = useRef<BiquadFilterNode | null>(null);
  const panNodeRef = useRef<StereoPannerNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const lastUnmutedVolRef = useRef<number>(volume > 0 ? volume : 0.5);
  const playedShuffleRef = useRef<number[]>([]);
  const isHydratedRef = useRef(false);
  const startupStartedAtRef = useRef(Date.now());
  const playlistRef = useRef(playlist);
  const currentIndexRef = useRef(currentIndex);
  const repeatRef = useRef(repeat);
  const shuffleRef = useRef(shuffle);
  const speedRef = useRef(speed);

  playlistRef.current = playlist;
  currentIndexRef.current = currentIndex;
  repeatRef.current = repeat;
  shuffleRef.current = shuffle;
  speedRef.current = speed;

  // Apply base theme or dark mode variables
  useEffect(() => {
    if (partyMode) return;
    if (darkMode) {
      applyThemeVariables(DARK_THEME);
      setActiveThemeVars(DARK_THEME);
      document.documentElement.classList.add('dark-active');
    } else {
      applyThemeVariables(THEMES[selectedTheme].vars);
      setActiveThemeVars(THEMES[selectedTheme].vars);
      document.documentElement.classList.remove('dark-active');
    }
  }, [selectedTheme, darkMode, partyMode]);

  // Smoothly dismiss the instant HTML boot preloader once hydrated
  useEffect(() => {
    if (isBooting) return;
    const preloader = document.getElementById('bf-boot-preloader');
    if (!preloader) return;
    preloader.classList.add('is-hiding');
    const timer = window.setTimeout(() => {
      preloader.remove();
    }, 380);
    return () => window.clearTimeout(timer);
  }, [isBooting]);

  // Party Mode rapid theme cycling + confetti
  useEffect(() => {
    const root = document.documentElement;
    if (!partyMode) {
      root.classList.remove('party-active');
      return;
    }

    root.classList.add('party-active');
    root.classList.remove('dark-active');

    if (!isPlaying) {
      const pausedVars = THEMES[selectedTheme].vars;
      applyThemeVariables(pausedVars);
      setActiveThemeVars(pausedVars);
      return () => {
        root.classList.remove('party-active');
      };
    }

    let rafId = 0;
    let lastThemeSwap = 0;
    let lastConfetti = 0;
    const freq = new Uint8Array(128);

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const analyser = analyserRef.current;
      if (analyser) analyser.getByteFrequencyData(freq);
      if (now - lastThemeSwap > 280) {
        const avg = freq.reduce((a, b) => a + b, 0) / freq.length;
        const idx = Math.floor(avg + now / 260) % THEME_KEYS.length;
        const nextVars = THEMES[THEME_KEYS[idx]].vars;
        applyThemeVariables(nextVars);
        setActiveThemeVars(nextVars);
        lastThemeSwap = now;
      }
      if (window.innerWidth > 480 && now - lastConfetti > 520) {
        confetti({
          particleCount: 2,
          angle: 60,
          spread: 65,
          origin: { x: 0, y: 0.72 },
          disableForReducedMotion: true,
        });
        confetti({
          particleCount: 2,
          angle: 120,
          spread: 65,
          origin: { x: 1, y: 0.72 },
          disableForReducedMotion: true,
        });
        lastConfetti = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      root.classList.remove('party-active');
    };
  }, [partyMode, isPlaying, selectedTheme]);

  // Ensure Web Audio API processing graph is connected once
  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
      setSampleRate(audioCtxRef.current.sampleRate);
    }

    const ctx = audioCtxRef.current;

    if (!isAudioConnectedRef.current) {
      const src = ctx.createMediaElementSource(audio);
      const jungle = new Jungle(ctx);
      jungle.setPitchTranspose(0, pitch);

      const eqFilters = EQ_BANDS.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1;
        filter.gain.value = eqGains[idx] ?? 0;
        return filter;
      });

      eqFilters.reduce((prev, curr) => {
        prev.connect(curr);
        return curr;
      });

      const panNode = new StereoPannerNode(ctx);
      panNode.pan.value = stereoPan;

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowpass';
      lowFilter.frequency.value = expScaleFrequency(lowpassF, ctx.sampleRate);
      lowFilter.Q.value = lowpassQ * QUAL_MUL;

      const highFilter = ctx.createBiquadFilter();
      highFilter.type = 'highpass';
      highFilter.frequency.value = expScaleFrequency(highpassF, ctx.sampleRate);
      highFilter.Q.value = highpassQ * QUAL_MUL;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.82;

      src.connect(jungle.input);
      jungle.output.connect(eqFilters[0]);
      eqFilters[eqFilters.length - 1].connect(panNode);
      panNode.connect(lowFilter);
      lowFilter.connect(highFilter);
      highFilter.connect(analyser);
      analyser.connect(ctx.destination);

      jungleRef.current = jungle;
      eqFiltersRef.current = eqFilters;
      panNodeRef.current = panNode;
      lowFilterRef.current = lowFilter;
      highFilterRef.current = highFilter;
      analyserRef.current = analyser;
      isAudioConnectedRef.current = true;
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }, [pitch, eqGains, stereoPan, lowpassF, lowpassQ, highpassF, highpassQ]);

  const loadArtwork = useCallback(async (file: File | undefined) => {
    if (!file) {
      setArtworkUrl(DEFAULT_ART);
      setHasEmbeddedArt(false);
      return;
    }
    const meta = await readTrackMetadata(file);
    if (meta.artworkUrl) {
      setArtworkUrl(meta.artworkUrl);
      setHasEmbeddedArt(true);
    } else {
      setArtworkUrl(DEFAULT_ART);
      setHasEmbeddedArt(false);
    }
  }, []);

  const playTrackAt = useCallback(
    async (index: number, autoPlay = true) => {
      const list = playlistRef.current;
      const audio = audioRef.current;
      if (!audio || index < 0 || index >= list.length) return;

      const item = list[index];
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const nextUrl = URL.createObjectURL(item.file);
      objectUrlRef.current = nextUrl;

      audio.src = nextUrl;
      audio.currentTime = 0;
      audio.playbackRate = speedRef.current;
      audio.volume = isMuted ? 0 : volume;
      setCurrentIndex(index);
      setCurrentTime(0);
      localStorage.setItem('currentIndex', String(index));

      void loadArtwork(item.file);

      if (autoPlay) {
        try {
          ensureAudioGraph();
          await audio.play();
          setIsPlaying(true);
          setStatusPrefix('Now Playing:');
        } catch (err) {
          console.error('Playback error:', err);
          setIsPlaying(false);
          setStatusPrefix('Paused:');
        }
      } else {
        audio.pause();
        setIsPlaying(false);
        setStatusPrefix('Paused:');
      }
    },
    [ensureAudioGraph, isMuted, loadArtwork, volume]
  );

  // Hydrate playlist and Saved Playlists library from IndexedDB
  useEffect(() => {
    let active = true;
    let bootTimeout: number | undefined;
    (async () => {
      try {
        const [savedFiles, storedPlaylists] = await Promise.all([
          loadFilesFromIndexedDB(),
          loadSavedPlaylistsFromDB(),
        ]);
        if (!active) return;
        isHydratedRef.current = true;
        setSavedPlaylists(storedPlaylists);

        if (savedFiles.length > 0) {
          const items = savedFiles.map(makePlaylistItem);
          setPlaylist(items);
          const savedIdx = parseInt(localStorage.getItem('currentIndex') ?? '0', 10);
          const safeIdx =
            Number.isFinite(savedIdx) && savedIdx >= 0 && savedIdx < items.length ? savedIdx : 0;
          setCurrentIndex(safeIdx);

          const audio = audioRef.current;
          if (audio) {
            const url = URL.createObjectURL(items[safeIdx].file);
            objectUrlRef.current = url;
            audio.src = url;
            audio.playbackRate = speedRef.current;
            audio.volume = isMuted ? 0 : volume;
          }
          void loadArtwork(items[safeIdx].file);
          setStatusPrefix('Paused:');
        }
      } catch (err) {
        logger.error('Hydration', 'Failed hydrating local storage', err);
      } finally {
        if (active) {
          const remaining = Math.max(
            0,
            MIN_STARTUP_DURATION_MS - (Date.now() - startupStartedAtRef.current)
          );
          bootTimeout = window.setTimeout(() => {
            if (active) setIsBooting(false);
          }, remaining);
        }
      }
    })();

    return () => {
      active = false;
      if (bootTimeout !== undefined) window.clearTimeout(bootTimeout);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global stability: catch unhandled rejections and window errors safely
  useEffect(() => {
    const onUnhandled = (e: PromiseRejectionEvent) => {
      e.preventDefault();
      const msg = getUserFriendlyErrorMessage(e.reason, 'An unexpected background error occurred.');
      logger.error('UnhandledRejection', msg, e.reason);
      setToastMsg({ type: 'error', text: msg });
    };
    const onRuntimeError = (e: ErrorEvent) => {
      logger.error('GlobalError', e.message || 'Runtime exception', e.error);
    };
    window.addEventListener('unhandledrejection', onUnhandled);
    window.addEventListener('error', onRuntimeError);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandled);
      window.removeEventListener('error', onRuntimeError);
    };
  }, []);

  // Auto-dismiss non-blocking toast messages
  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 4200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    if (!isHydratedRef.current) return;
    void saveFilesToIndexedDB(playlist.map((p) => p.file));
  }, [playlist]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  const handleEnded = useCallback(() => {
    const list = playlistRef.current;
    const idx = currentIndexRef.current;
    if (list.length === 0) return;

    if (repeatRef.current) {
      void playTrackAt(idx, true);
      return;
    }
    if (shuffleRef.current && list.length > 1) {
      if (playedShuffleRef.current.length >= list.length - 1) {
        playedShuffleRef.current = [];
      }
      let nextIdx = idx;
      let tries = 0;
      while ((nextIdx === idx || playedShuffleRef.current.includes(nextIdx)) && tries < 40) {
        nextIdx = Math.floor(Math.random() * list.length);
        tries += 1;
      }
      playedShuffleRef.current.push(nextIdx);
      void playTrackAt(nextIdx, true);
      return;
    }
    if (idx < list.length - 1) {
      void playTrackAt(idx + 1, true);
    } else {
      setIsPlaying(false);
      setStatusPrefix('Finished:');
    }
  }, [playTrackAt]);

  const handleTogglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || playlistRef.current.length === 0) return;

    if (currentIndexRef.current < 0) {
      await playTrackAt(0, true);
      return;
    }

    if (audio.paused) {
      if (!audio.src) {
        await playTrackAt(currentIndexRef.current, true);
        return;
      }
      try {
        ensureAudioGraph();
        await audio.play();
        setIsPlaying(true);
        setStatusPrefix('Now Playing:');
      } catch {
        setErrorMsg('Unable to start playback for this file.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      setStatusPrefix('Paused:');
    }
  }, [ensureAudioGraph, playTrackAt]);

  const handleImportFiles = useCallback(
    (incoming: FileList | File[]) => {
      const arr = Array.from(incoming);
      if (arr.length === 0) {
        setErrorMsg('No files were selected.');
        return;
      }
      const validFiles = arr.filter((file) => {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
      });

      if (validFiles.length === 0) {
        setErrorMsg(
          'No supported audio files found. Please select .mp3, .wav, .ogg, .flac, .m4a, or .aac files.'
        );
        return;
      }

      const newItems = validFiles.map(makePlaylistItem);
      const wasEmpty = playlistRef.current.length === 0;
      const nextList = [...playlistRef.current, ...newItems];
      playlistRef.current = nextList;
      setPlaylist(nextList);

      if (wasEmpty) {
        void playTrackAt(0, true);
      }
      setActiveView('player');
    },
    [playTrackAt]
  );

  const handleLoadSamples = useCallback(async () => {
    setLoadingMsg('Loading bundled sample tracks...');
    try {
      const loadedFiles = await Promise.all(
        SAMPLE_TRACKS.map(async (track) => {
          const res = await fetch(track.url);
          if (!res.ok) throw new Error(`Could not load ${track.displayName}`);
          const blob = await res.blob();
          return new File([blob], track.fileName, { type: blob.type || 'audio/mpeg' });
        })
      );

      const newItems = loadedFiles.map(makePlaylistItem);
      const wasEmpty = playlistRef.current.length === 0;
      const nextList = [...playlistRef.current, ...newItems];
      playlistRef.current = nextList;
      setPlaylist(nextList);

      if (wasEmpty) {
        await playTrackAt(0, true);
      }
      setActiveView('player');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message}. Please try again.`
          : 'Failed to load sample music.'
      );
    } finally {
      setLoadingMsg(null);
    }
  }, [playTrackAt]);

  const handlePlaySample = useCallback(
    async (fileName: string) => {
      const existingIdx = playlistRef.current.findIndex((t) => t.file.name === fileName);
      if (existingIdx >= 0) {
        setActiveView('player');
        await playTrackAt(existingIdx, true);
        return;
      }
      const meta = SAMPLE_TRACKS.find((t) => t.fileName === fileName);
      if (!meta) return;
      setLoadingMsg(`Loading ${meta.displayName}...`);
      try {
        const res = await fetch(meta.url);
        if (!res.ok) throw new Error(`Could not load ${meta.displayName}`);
        const blob = await res.blob();
        const file = new File([blob], meta.fileName, { type: blob.type || 'audio/mpeg' });
        const item = makePlaylistItem(file);
        const nextList = [...playlistRef.current, item];
        playlistRef.current = nextList;
        setPlaylist(nextList);
        setActiveView('player');
        await playTrackAt(nextList.length - 1, true);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not load the selected track.'
        );
      } finally {
        setLoadingMsg(null);
      }
    },
    [playTrackAt]
  );

  const handleMoveUp = useCallback((index: number) => {
    if (index <= 0) return;
    setPlaylist((prev) => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
    setCurrentIndex((prev) => {
      const nextIdx = prev === index ? index - 1 : prev === index - 1 ? index : prev;
      localStorage.setItem('currentIndex', String(nextIdx));
      return nextIdx;
    });
  }, []);

  const handleMoveDown = useCallback((index: number) => {
    setPlaylist((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      [next[index], next[index + 1]] = [next[index + 1], next[index]];
      return next;
    });
    setCurrentIndex((prev) => {
      const nextIdx = prev === index ? index + 1 : prev === index + 1 ? index : prev;
      localStorage.setItem('currentIndex', String(nextIdx));
      return nextIdx;
    });
  }, []);

  const handleRemoveTrack = useCallback(
    (index: number) => {
      const list = playlistRef.current;
      const wasPlaying = isPlaying;
      const nextList = list.filter((_, i) => i !== index);
      playlistRef.current = nextList;
      setPlaylist(nextList);

      if (nextList.length === 0) {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
          audioRef.current.load();
        }
        setCurrentIndex(-1);
        setCurrentTime(0);
        setDuration(0);
        setIsPlaying(false);
        setArtworkUrl(DEFAULT_ART);
        setHasEmbeddedArt(false);
        localStorage.setItem('currentIndex', '-1');
        return;
      }

      if (index === currentIndexRef.current) {
        const nextIdx = Math.min(index, nextList.length - 1);
        void playTrackAt(nextIdx, wasPlaying);
      } else if (index < currentIndexRef.current) {
        const shifted = currentIndexRef.current - 1;
        setCurrentIndex(shifted);
        localStorage.setItem('currentIndex', String(shifted));
      }
    },
    [isPlaying, playTrackAt]
  );

  const handleClearPlaylist = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    playlistRef.current = [];
    setPlaylist([]);
    setCurrentIndex(-1);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setArtworkUrl(DEFAULT_ART);
    setHasEmbeddedArt(false);
    setShowClearModal(false);
    localStorage.setItem('currentIndex', '-1');
  }, []);

  const handleVolumeChange = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    if (clamped > 0) lastUnmutedVolRef.current = clamped;
    localStorage.setItem('playerVolume', String(clamped));
  }, []);

  const handleToggleMute = useCallback(() => {
    if (isMuted || volume === 0) {
      const restore = lastUnmutedVolRef.current > 0 ? lastUnmutedVolRef.current : 0.5;
      setIsMuted(false);
      setVolume(restore);
      localStorage.setItem('playerVolume', String(restore));
    } else {
      lastUnmutedVolRef.current = volume;
      setIsMuted(true);
      localStorage.setItem('playerVolume', '0');
    }
  }, [isMuted, volume]);

  const handleToggleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next = !prev;
      if (next) setShuffle(false);
      localStorage.setItem('repeatEnabled', String(next));
      if (next) localStorage.setItem('randomEnabled', 'false');
      return next;
    });
  }, []);

  const handleToggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      if (next) setRepeat(false);
      else playedShuffleRef.current = [];
      localStorage.setItem('randomEnabled', String(next));
      if (next) localStorage.setItem('repeatEnabled', 'false');
      return next;
    });
  }, []);

  // Audio FX handlers
  const handleSpeedChange = useCallback((val: number) => {
    const rounded = Math.round(val * 10) / 10;
    setSpeed(rounded);
    localStorage.setItem('playbackSpeed', String(rounded));
  }, []);

  const handlePitchChange = useCallback((val: number) => {
    const rounded = Math.round(val * 10) / 10;
    setPitch(rounded);
    if (jungleRef.current) jungleRef.current.setPitchTranspose(0, rounded);
    localStorage.setItem('pitchValue', String(rounded));
  }, []);

  const handleEqBandChange = useCallback((index: number, gain: number) => {
    setEqGains((prev) => {
      const next = [...prev];
      next[index] = gain;
      localStorage.setItem('eqSettings', JSON.stringify(next));
      return next;
    });
    if (eqFiltersRef.current[index]) eqFiltersRef.current[index].gain.value = gain;
    setEqPreset('Custom');
    localStorage.setItem('eqPreset', 'Custom');
  }, []);

  const handleEqPresetChange = useCallback((preset: EqPresetName) => {
    const gains = [...EQ_PRESETS[preset]];
    setEqPreset(preset);
    setEqGains(gains);
    gains.forEach((g, idx) => {
      if (eqFiltersRef.current[idx]) eqFiltersRef.current[idx].gain.value = g;
    });
    localStorage.setItem('eqPreset', preset);
    localStorage.setItem('eqSettings', JSON.stringify(gains));
  }, []);

  const handleStereoPanChange = useCallback((val: number) => {
    setStereoPan(val);
    if (panNodeRef.current) panNodeRef.current.pan.value = val;
    localStorage.setItem('stereoValue', String(val));
  }, []);

  const handleLowpassChange = useCallback(
    (f: number, q: number) => {
      setLowpassF(f);
      setLowpassQ(q);
      if (lowFilterRef.current) {
        const sr = audioCtxRef.current?.sampleRate ?? sampleRate;
        lowFilterRef.current.frequency.value = expScaleFrequency(f, sr);
        lowFilterRef.current.Q.value = q * QUAL_MUL;
      }
      localStorage.setItem('lowpassControlF', String(f));
      localStorage.setItem('lowpassControlQ', String(q));
    },
    [sampleRate]
  );

  const handleHighpassChange = useCallback(
    (f: number, q: number) => {
      setHighpassF(f);
      setHighpassQ(q);
      if (highFilterRef.current) {
        const sr = audioCtxRef.current?.sampleRate ?? sampleRate;
        highFilterRef.current.frequency.value = expScaleFrequency(f, sr);
        highFilterRef.current.Q.value = q * QUAL_MUL;
      }
      localStorage.setItem('highpassControlF', String(f));
      localStorage.setItem('highpassControlQ', String(q));
    },
    [sampleRate]
  );

  const handleResetAllAudio = useCallback(() => {
    handleSpeedChange(1);
    handlePitchChange(0);
    handleEqPresetChange('Flat');
    handleStereoPanChange(0);
    handleLowpassChange(1, 0);
    handleHighpassChange(0, 0);
  }, [
    handleEqPresetChange,
    handleHighpassChange,
    handleLowpassChange,
    handlePitchChange,
    handleSpeedChange,
    handleStereoPanChange,
  ]);

  const handleToggleVisualizer = useCallback(() => {
    setVisualizerEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('visualToggle', String(next));
      return next;
    });
  }, []);

  const handleChangeVisualizer = useCallback((id: VisualizerId) => {
    setActiveVisualizer(id);
    localStorage.setItem('activeVisualizer', id);
  }, []);

  const handleSelectTheme = useCallback((key: ThemeKey) => {
    setSelectedTheme(key);
    localStorage.setItem('selectedTheme', key);
  }, []);

  const handleToggleDarkMode = useCallback(() => {
    if (partyMode) return;
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('darkModeEnabled', String(next));
      return next;
    });
  }, [partyMode]);

  const handleToggleAutoPip = useCallback(() => {
    setAutoPip((prev) => {
      const next = !prev;
      localStorage.setItem('autoPipEnabled', String(next));
      return next;
    });
  }, []);

  const handleTogglePartyMode = useCallback(() => {
    if (partyMode) {
      setPartyMode(false);
      return;
    }
    if (!partyAccepted) {
      setShowPartyWarning(true);
    } else {
      setDarkMode(false);
      localStorage.setItem('darkModeEnabled', 'false');
      setPartyMode(true);
    }
  }, [partyAccepted, partyMode]);

  const handleConfirmPartyMode = useCallback(() => {
    setPartyAccepted(true);
    setShowPartyWarning(false);
    setDarkMode(false);
    localStorage.setItem('darkModeEnabled', 'false');
    setPartyMode(true);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        if (playlistRef.current.length > 0) {
          e.preventDefault();
          void handleTogglePlay();
        }
      } else if (e.code === 'ArrowRight' && e.shiftKey) {
        if (currentIndexRef.current < playlistRef.current.length - 1) {
          void playTrackAt(currentIndexRef.current + 1, true);
        }
      } else if (e.code === 'ArrowLeft' && e.shiftKey) {
        if (currentIndexRef.current > 0) {
          void playTrackAt(currentIndexRef.current - 1, true);
        }
      } else if (e.code === 'ArrowRight' && audioRef.current?.duration) {
        audioRef.current.currentTime = Math.min(
          audioRef.current.duration,
          audioRef.current.currentTime + 5
        );
      } else if (e.code === 'ArrowLeft' && audioRef.current) {
        audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleMute, handleTogglePlay, playTrackAt]);

  const agreementAccepted = Boolean(
    agreementState?.accepted && isAgreementAcceptedForCurrentVersion()
  );

  const handleNavigate = useCallback(
    (view: ViewId) => {
      if (view === 'discover' && !agreementAccepted && agreementState === null) {
        setAgreementModalMode('gate');
      }
      setActiveView(view);
    },
    [agreementAccepted, agreementState]
  );

  const handleSaveCurrentQueueAsPlaylist = useCallback(
    async (name: string, description: string) => {
      const currentList = playlistRef.current;
      if (currentList.length === 0) {
        setErrorMsg('Your queue is empty. Add songs before saving a playlist.');
        return;
      }

      setLoadingMsg('Saving playlist to library...');
      try {
        let coverArt: string | undefined;
        const tracks: BeatflarePlaylistTrack[] = await Promise.all(
          currentList.map(async (item, idx) => {
            const [meta, dur] = await Promise.all([
              readTrackMetadata(item.file),
              probeAudioDuration(item.file),
            ]);
            if (!coverArt && meta.artworkUrl) {
              coverArt = meta.artworkUrl;
            }
            const isSample = item.file.name in SAMPLE_ATTRIBUTION_MAP;
            await saveTrackBlobToDB(item.file, item.file.name);
            return {
              id: item.id,
              order: idx,
              title: meta.title || cleanSongTitle(item.file.name),
              artist: meta.artist,
              album: meta.album,
              duration: dur,
              sourceType: isSample ? 'sample' : 'local-file',
              sourceRef: item.file.name,
              fileName: item.file.name,
              mimeType: item.file.type || 'audio/mpeg',
              fileSize: item.file.size,
              attribution: isSample ? SAMPLE_ATTRIBUTION_MAP[item.file.name] : undefined,
              addedAt: new Date().toISOString(),
            };
          })
        );

        const record = createSavedPlaylistRecord({
          name,
          description,
          tracks,
          artworkUrl: coverArt,
          origin: 'app-library',
        });

        await putSavedPlaylistToDB(record);
        setSavedPlaylists((prev) => [record, ...prev.filter((p) => p.id !== record.id)]);
        setToastMsg({ type: 'info', text: `Saved "${record.name}" to your library.` });
      } catch (err) {
        const msg = getUserFriendlyErrorMessage(err, 'Failed saving playlist.');
        logger.error('Playlists', msg, err);
        setErrorMsg(msg);
      } finally {
        setLoadingMsg(null);
      }
    },
    []
  );

  const handleImportPlaylistFile = useCallback(async (file: File) => {
    setLoadingMsg('Validating .beatflarelist file...');
    try {
      const parsed = await parseBeatflareListFile(file);
      const record: SavedPlaylistRecord = {
        ...parsed,
        id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        origin: 'imported-file',
      };
      await putSavedPlaylistToDB(record);
      setSavedPlaylists((prev) => [record, ...prev]);
      setToastMsg({
        type: 'info',
        text: `Imported "${record.name}" (${record.tracks.length} tracks).`,
      });
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err, 'Invalid .beatflarelist file.');
      logger.warn('PlaylistImport', msg, err);
      setErrorMsg(msg);
    } finally {
      setLoadingMsg(null);
    }
  }, []);

  const handleExportPlaylist = useCallback(
    async (playlistRec: SavedPlaylistRecord) => {
      try {
        const existingNames = savedPlaylists
          .map((p) => p.lastExportFileName)
          .filter((n): n is string => Boolean(n));
        const res = await saveBeatflareListToDisk(playlistRec, existingNames);
        if (res.canceled) return;

        const updated: SavedPlaylistRecord = {
          ...playlistRec,
          lastExportedAt: new Date().toISOString(),
          lastExportFileName: res.fileName,
        };
        await putSavedPlaylistToDB(updated);
        setSavedPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        setToastMsg({
          type: 'info',
          text: `Exported "${res.fileName}" (${res.method === 'file-picker' ? 'chosen location' : 'downloads'}).`,
        });
      } catch (err) {
        const msg = getUserFriendlyErrorMessage(err, 'Failed exporting .beatflarelist file.');
        logger.error('PlaylistExport', msg, err);
        setErrorMsg(msg);
      }
    },
    [savedPlaylists]
  );

  const handlePlaySavedPlaylist = useCallback(
    async (playlistId: string) => {
      const target = savedPlaylists.find((p) => p.id === playlistId);
      if (!target || target.tracks.length === 0) {
        setErrorMsg('This saved playlist is empty.');
        return;
      }

      setLoadingMsg(`Loading "${target.name}"...`);
      try {
        const resolvedFiles: File[] = [];
        const missingTitles: string[] = [];

        for (const tr of target.tracks) {
          // 1. Check current queue match
          const inQueue = playlistRef.current.find(
            (q) => q.file.name === tr.fileName && (!tr.fileSize || q.file.size === tr.fileSize)
          );
          if (inQueue) {
            resolvedFiles.push(inQueue.file);
            continue;
          }

          // 2. Check IndexedDB cached blob
          const cached = await getTrackBlobFromDB(tr.sourceRef, tr.fileSize);
          if (cached) {
            resolvedFiles.push(cached);
            continue;
          }

          // 3. Bundled sample track
          if (tr.sourceType === 'sample') {
            const sampleMeta = SAMPLE_TRACKS.find((s) => s.fileName === tr.sourceRef);
            if (sampleMeta) {
              try {
                const res = await fetch(sampleMeta.url);
                if (res.ok) {
                  const blob = await res.blob();
                  resolvedFiles.push(
                    new File([blob], sampleMeta.fileName, { type: blob.type || 'audio/mpeg' })
                  );
                  continue;
                }
              } catch {
                // ignore and mark missing
              }
            }
          }

          missingTitles.push(tr.title);
        }

        if (resolvedFiles.length === 0) {
          setErrorMsg(
            `None of the audio files in "${target.name}" are stored locally in this browser. Import the audio files from your device to play them.`
          );
          return;
        }

        const nextItems = resolvedFiles.map(makePlaylistItem);
        playlistRef.current = nextItems;
        setPlaylist(nextItems);
        setActiveView('player');
        await playTrackAt(0, true);

        if (missingTitles.length > 0) {
          setToastMsg({
            type: 'error',
            text: `${missingTitles.length} external/local track(s) could not be resolved automatically and were skipped.`,
          });
        }
      } catch (err) {
        const msg = getUserFriendlyErrorMessage(err, 'Failed opening saved playlist.');
        logger.error('PlaylistOpen', msg, err);
        setErrorMsg(msg);
      } finally {
        setLoadingMsg(null);
      }
    },
    [playTrackAt, savedPlaylists]
  );

  const handleRenamePlaylist = useCallback(
    async (playlistId: string, newName: string, newDesc?: string) => {
      const existing = savedPlaylists.find((p) => p.id === playlistId);
      if (!existing) return;
      const updated: SavedPlaylistRecord = {
        ...existing,
        name: newName,
        description: newDesc || undefined,
        updatedAt: new Date().toISOString(),
      };
      await putSavedPlaylistToDB(updated);
      setSavedPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
      setToastMsg({ type: 'info', text: `Renamed playlist to "${newName}".` });
    },
    [savedPlaylists]
  );

  const handleUpdatePlaylistTracks = useCallback(
    async (playlistId: string, updater: (prev: SavedPlaylistRecord) => SavedPlaylistRecord) => {
      const existing = savedPlaylists.find((p) => p.id === playlistId);
      if (!existing) return;
      const updated = updater(existing);
      await putSavedPlaylistToDB(updated);
      setSavedPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    },
    [savedPlaylists]
  );

  const handleDeletePlaylist = useCallback(async (playlistId: string) => {
    try {
      await deleteSavedPlaylistFromDB(playlistId);
      setSavedPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      setToastMsg({ type: 'info', text: 'Playlist deleted from App Library.' });
    } catch (err) {
      setErrorMsg(getUserFriendlyErrorMessage(err, 'Failed deleting playlist.'));
    }
  }, []);

  const handleAddCurrentQueueToPlaylist = useCallback(
    async (playlistId: string): Promise<number> => {
      const existing = savedPlaylists.find((p) => p.id === playlistId);
      if (!existing) return 0;

      let addedCount = 0;
      const mergedTracks = [...existing.tracks];
      for (const qItem of playlistRef.current) {
        const candidate = {
          sourceRef: qItem.file.name,
          fileName: qItem.file.name,
          fileSize: qItem.file.size,
        };
        if (isDuplicateTrackInList(mergedTracks, candidate)) continue;
        const dur = await probeAudioDuration(qItem.file);
        await saveTrackBlobToDB(qItem.file, qItem.file.name);
        mergedTracks.push({
          id: qItem.id,
          order: mergedTracks.length,
          title: cleanSongTitle(qItem.file.name),
          duration: dur,
          sourceType: qItem.file.name in SAMPLE_ATTRIBUTION_MAP ? 'sample' : 'local-file',
          sourceRef: qItem.file.name,
          fileName: qItem.file.name,
          mimeType: qItem.file.type || 'audio/mpeg',
          fileSize: qItem.file.size,
          addedAt: new Date().toISOString(),
        });
        addedCount += 1;
      }

      const totalDuration = mergedTracks.reduce((s, tr) => s + (tr.duration || 0), 0);
      const updated: SavedPlaylistRecord = {
        ...existing,
        updatedAt: new Date().toISOString(),
        tracks: mergedTracks,
        metadata: {
          ...existing.metadata,
          totalDuration,
          trackCount: mergedTracks.length,
        },
      };
      await putSavedPlaylistToDB(updated);
      setSavedPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
      setToastMsg({
        type: 'info',
        text:
          addedCount > 0
            ? `Added ${addedCount} new track(s) to "${existing.name}".`
            : `All queue tracks are already in "${existing.name}".`,
      });
      return addedCount;
    },
    [savedPlaylists]
  );

  const commitFileAndTrackToTarget = useCallback(
    async (params: {
      file: File;
      trackMeta: BeatflarePlaylistTrack;
      target:
        | { kind: 'queue' }
        | { kind: 'existing-playlist'; playlistId: string }
        | { kind: 'new-playlist'; playlistName: string };
    }) => {
      const { file, trackMeta, target } = params;
      await saveTrackBlobToDB(file, file.name);

      if (target.kind === 'queue') {
        const dup = playlistRef.current.some(
          (item) =>
            item.file.name.toLowerCase() === file.name.toLowerCase() &&
            item.file.size === file.size
        );
        if (dup) {
          setToastMsg({ type: 'info', text: `"${trackMeta.title}" is already in your queue.` });
          return;
        }
        const item = makePlaylistItem(file);
        const wasEmpty = playlistRef.current.length === 0;
        const nextList = [...playlistRef.current, item];
        playlistRef.current = nextList;
        setPlaylist(nextList);
        if (wasEmpty) {
          await playTrackAt(0, true);
        }
        setActiveView('player');
        setToastMsg({ type: 'info', text: `Added "${trackMeta.title}" to Play Queue.` });
        return;
      }

      if (target.kind === 'existing-playlist') {
        const plId = target.playlistId;
        const existing = savedPlaylists.find((p) => p.id === plId);
        if (!existing) throw new Error('Selected playlist no longer exists.');
        if (isDuplicateTrackInList(existing.tracks, trackMeta)) {
          setToastMsg({
            type: 'info',
            text: `"${trackMeta.title}" is already in "${existing.name}".`,
          });
          return;
        }
        const nextTracks = [
          ...existing.tracks,
          { ...trackMeta, order: existing.tracks.length },
        ];
        const totalDuration = nextTracks.reduce((s, tr) => s + (tr.duration || 0), 0);
        const updated: SavedPlaylistRecord = {
          ...existing,
          updatedAt: new Date().toISOString(),
          tracks: nextTracks,
          metadata: {
            ...existing.metadata,
            totalDuration,
            trackCount: nextTracks.length,
          },
        };
        await putSavedPlaylistToDB(updated);
        setSavedPlaylists((prev) => prev.map((p) => (p.id === plId ? updated : p)));
        setToastMsg({ type: 'info', text: `Added "${trackMeta.title}" to "${existing.name}".` });
        return;
      }

      const record = createSavedPlaylistRecord({
        name: target.playlistName,
        tracks: [trackMeta],
        origin: 'app-library',
      });
      await putSavedPlaylistToDB(record);
      setSavedPlaylists((prev) => [record, ...prev]);
      setToastMsg({
        type: 'info',
        text: `Created playlist "${record.name}" with "${trackMeta.title}".`,
      });
    },
    [playTrackAt, savedPlaylists]
  );

  const handleTrimAddResult = useCallback(
    async (payload: TrimmedTrackPayload) => {
      const trackMeta: BeatflarePlaylistTrack = {
        id: `trim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        order: 0,
        title: payload.title,
        artist: payload.artist,
        duration: payload.duration,
        sourceType: 'trimmed',
        sourceRef: payload.file.name,
        fileName: payload.file.name,
        mimeType: payload.file.type || 'audio/wav',
        fileSize: payload.file.size,
        attribution: payload.attribution,
        license: payload.license,
        addedAt: new Date().toISOString(),
      };
      await commitFileAndTrackToTarget({
        file: payload.file,
        trackMeta,
        target: payload.target,
      });
    },
    [commitFileAndTrackToTarget]
  );

  const handleImportDiscoveredTrackToPlaylist = useCallback(
    async (params: {
      file: File;
      source: DiscoveredAudioSource;
      target: { kind: 'queue' } | { kind: 'existing-playlist'; playlistId: string };
    }) => {
      const { file, source, target } = params;
      const [id3Meta, probedDuration] = await Promise.all([
        readTrackMetadata(file).catch(() => null),
        probeAudioDuration(file),
      ]);
      const title =
        id3Meta?.title?.trim() ||
        source.title ||
        cleanSongTitle(file.name);
      const artist =
        id3Meta?.artist?.trim() ||
        source.artist ||
        'Unknown Artist';
      const duration =
        probedDuration > 0 ? Math.round(probedDuration) : source.durationSeconds ?? 0;

      const trackMeta: BeatflarePlaylistTrack = {
        id: `web-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        order: 0,
        title,
        artist,
        duration,
        sourceType: 'authorized-url',
        sourceRef: source.audioUrl || source.sourcePageUrl,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        fileSize: file.size,
        attribution: `Source: ${source.sourcePageUrl}`,
        license: source.licenseName,
        addedAt: new Date().toISOString(),
      };

      await commitFileAndTrackToTarget({
        file,
        trackMeta,
        target,
      });
    },
    [commitFileAndTrackToTarget]
  );

  const handleOpenTrimmerFromQueue = useCallback(
    (file: File) => {
      if (!agreementAccepted) {
        setAgreementModalMode('gate');
        return;
      }
      setTrimmerState({
        open: true,
        file,
        meta: {
          title: cleanSongTitle(file.name),
          attribution: SAMPLE_ATTRIBUTION_MAP[file.name],
        },
      });
    },
    [agreementAccepted]
  );

  const handleSidebarNavigate = useCallback(
    (view: ViewId) => {
      handleNavigate(view);
    },
    [handleNavigate]
  );

  const handleAgreeContentTerms = useCallback(() => {
    const saved = saveAgreementDecision(true);
    setAgreementState(saved);
    setAgreementModalMode('closed');
    setToastMsg({
      type: 'info',
      text: 'Content Usage Agreement accepted. Discovery & authorized import are now enabled.',
    });
  }, []);

  const handleDeclineContentTerms = useCallback(() => {
    const saved = saveAgreementDecision(false);
    setAgreementState(saved);
    setAgreementModalMode('closed');
    setToastMsg({
      type: 'info',
      text: 'External discovery & import remain disabled. Local playback continues normally.',
    });
  }, []);

  const currentTrack = currentIndex >= 0 ? playlist[currentIndex] : undefined;
  const currentTitle = currentTrack ? cleanSongTitle(currentTrack.file.name) : '';

  const handlePlayExplicit = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || playlistRef.current.length === 0) return;
    if (currentIndexRef.current < 0) {
      await playTrackAt(0, true);
      return;
    }
    if (audio.paused) {
      if (!audio.src) {
        await playTrackAt(currentIndexRef.current, true);
        return;
      }
      try {
        ensureAudioGraph();
        await audio.play();
        setIsPlaying(true);
        setStatusPrefix('Now Playing:');
      } catch {
        setErrorMsg('Unable to start playback for this file.');
      }
    }
  }, [ensureAudioGraph, playTrackAt]);

  const handlePauseExplicit = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    setIsPlaying(false);
    setStatusPrefix('Paused:');
  }, []);

  const {
    pipMountNode,
    isPipOpen,
    togglePip,
    closePip,
  } = usePictureInPicture({
    currentTitle,
    statusText: statusPrefix.replace(':', ''),
    artworkUrl,
    hasEmbeddedArt,
    isPlaying,
    autoPip,
    currentTime,
    duration,
    analyserRef,
    activeThemeVars,
    onPlay: () => void handlePlayExplicit(),
    onPause: handlePauseExplicit,
    onPrev: () => {
      if (currentIndexRef.current > 0) void playTrackAt(currentIndexRef.current - 1, true);
    },
    onNext: () => {
      if (currentIndexRef.current < playlistRef.current.length - 1) {
        void playTrackAt(currentIndexRef.current + 1, true);
      }
    },
    onSeek: (t) => {
      if (audioRef.current) {
        audioRef.current.currentTime = t;
        setCurrentTime(t);
      }
    },
    onError: (msg) => setErrorMsg(msg),
  });

  return (
    <div
      className="bf-theme-transition flex h-[100dvh] w-full flex-col overflow-hidden"
      style={{ background: 'var(--bf-shell)', color: 'var(--bf-text)' }}
    >
      {/* Shared hidden audio element + file/folder inputs */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={handleEnded}
        onError={() => {
          if (playlistRef.current.length > 0 && currentIndexRef.current >= 0) {
            const bad = playlistRef.current[currentIndexRef.current];
            setErrorMsg(
              `Could not play "${bad ? cleanSongTitle(bad.file.name) : 'this track'}". It has been removed from your queue.`
            );
            handleRemoveTrack(currentIndexRef.current);
          }
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.ogg,.flac,.m4a,.aac,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept=".mp3,.wav,.ogg,.flac,.m4a,.aac,audio/*"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Main Spotify-style Window Workspace */}
      <div className="flex min-h-0 flex-1 gap-2 p-2 pb-1.5 sm:gap-2.5 sm:p-2.5 sm:pb-2">
        <Sidebar
          activeView={activeView}
          onNavigate={handleSidebarNavigate}
          playlist={playlist}
          currentIndex={currentIndex}
          isPlaying={isPlaying}
          partyMode={partyMode}
          onPlayIndex={(idx) => {
            void playTrackAt(idx, true);
            setActiveView('player');
          }}
          onQuickAdd={() => fileInputRef.current?.click()}
          onLoadSamples={() => void handleLoadSamples()}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
          <TopBar
            activeView={activeView}
            darkMode={darkMode}
            partyMode={partyMode}
            themeLabel={THEMES[selectedTheme].label}
            onToggleDarkMode={handleToggleDarkMode}
            onQuickSearch={() => {
              setActiveView('player');
              setSearchFocusSignal((n) => n + 1);
            }}
            onQuickAdd={() => fileInputRef.current?.click()}
            onOpenThemes={() => {
              setSettingsTab('themes');
              setActiveView('settings');
            }}
          />

          <main className="relative min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              {activeView === 'home' && (
                <motion.div
                  key="view-home"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <HeroSection
                    hasSongs={playlist.length > 0}
                    isPlaying={isPlaying}
                    selectedTheme={selectedTheme}
                    darkMode={darkMode}
                    partyMode={partyMode}
                    onOpenPlayer={() => setActiveView('player')}
                    onLoadSamples={() => void handleLoadSamples()}
                    onPlaySample={(name) => void handlePlaySample(name)}
                    onPickVisualizer={(id) => {
                      handleChangeVisualizer(id);
                      if (!visualizerEnabled) handleToggleVisualizer();
                      setActiveView('player');
                    }}
                    onSelectTheme={handleSelectTheme}
                    onOpenAudioFx={() => {
                      setSettingsTab('audio');
                      setActiveView('settings');
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'player' && (
                <motion.div
                  key="view-player"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <PlayerSection
                    playlist={playlist}
                    currentIndex={currentIndex}
                    isPlaying={isPlaying}
                    artworkUrl={artworkUrl}
                    hasEmbeddedArt={hasEmbeddedArt}
                    visualizerEnabled={visualizerEnabled}
                    isPipOpen={isPipOpen}
                    activeVisualizer={activeVisualizer}
                    analyserRef={analyserRef}
                    searchFocusSignal={searchFocusSignal}
                    scrollActiveSignal={scrollActiveSignal}
                    onChangeVisualizer={handleChangeVisualizer}
                    onToggleVisualizer={handleToggleVisualizer}
                    onTogglePip={() => void togglePip()}
                    onTriggerFileImport={() => fileInputRef.current?.click()}
                    onTriggerFolderImport={() => folderInputRef.current?.click()}
                    onImportFiles={handleImportFiles}
                    onLoadSamples={() => void handleLoadSamples()}
                    onPlayIndex={(idx) => void playTrackAt(idx, true)}
                    onMoveUp={handleMoveUp}
                    onMoveDown={handleMoveDown}
                    onRemoveTrack={handleRemoveTrack}
                    onOpenClearModal={() => setShowClearModal(true)}
                    onOpenArtModal={() => setShowArtModal(true)}
                    onShowAttribution={(fileName) => {
                      const attr = SAMPLE_ATTRIBUTION_MAP[fileName] || 'No attribution found.';
                      setInfoModal({
                        title: `${cleanSongTitle(fileName)} — Attribution`,
                        body: attr,
                      });
                    }}
                    onSaveQueueAsPlaylist={() => setActiveView('playlists')}
                    onTrimTrack={handleOpenTrimmerFromQueue}
                  />
                </motion.div>
              )}

              {activeView === 'playlists' && (
                <motion.div
                  key="view-playlists"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <PlaylistsView
                    playlists={savedPlaylists}
                    activeQueueCount={playlist.length}
                    onSaveCurrentQueue={handleSaveCurrentQueueAsPlaylist}
                    onImportPlaylistFile={handleImportPlaylistFile}
                    onPlayPlaylist={handlePlaySavedPlaylist}
                    onExportPlaylist={handleExportPlaylist}
                    onRenamePlaylist={handleRenamePlaylist}
                    onUpdatePlaylistTracks={handleUpdatePlaylistTracks}
                    onDeletePlaylist={handleDeletePlaylist}
                    onAddCurrentQueueToPlaylist={handleAddCurrentQueueToPlaylist}
                  />
                </motion.div>
              )}

              {activeView === 'discover' && (
                <motion.div
                  key="view-discover"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <DiscoverView
                    agreementAccepted={agreementAccepted}
                    savedPlaylists={savedPlaylists}
                    onRequestAgreement={() => setAgreementModalMode('gate')}
                    onReviewAgreement={() => setAgreementModalMode('review')}
                    onPauseLocalPlayer={handlePauseExplicit}
                    onImportTrackToPlaylist={handleImportDiscoveredTrackToPlaylist}
                    onOpenTrimmerWithFile={(file, meta, defaultTarget) =>
                      setTrimmerState({ open: true, file, meta, defaultTarget })
                    }
                  />
                </motion.div>
              )}

              {activeView === 'settings' && (
                <motion.div
                  key="view-settings"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <SettingsSection
                    activeTab={settingsTab}
                    onChangeTab={setSettingsTab}
                    speed={speed}
                    pitch={pitch}
                    eqGains={eqGains}
                    eqPreset={eqPreset}
                    stereoPan={stereoPan}
                    lowpassF={lowpassF}
                    lowpassQ={lowpassQ}
                    highpassF={highpassF}
                    highpassQ={highpassQ}
                    sampleRate={sampleRate}
                    visualizerEnabled={visualizerEnabled}
                    autoPip={autoPip}
                    darkMode={darkMode}
                    partyMode={partyMode}
                    selectedTheme={selectedTheme}
                    onSpeedChange={handleSpeedChange}
                    onPitchChange={handlePitchChange}
                    onEqBandChange={handleEqBandChange}
                    onEqPresetChange={handleEqPresetChange}
                    onEqReset={() => handleEqPresetChange('Flat')}
                    onStereoPanChange={handleStereoPanChange}
                    onLowpassChange={handleLowpassChange}
                    onHighpassChange={handleHighpassChange}
                    onResetAllAudio={handleResetAllAudio}
                    onToggleVisualizer={handleToggleVisualizer}
                    onToggleAutoPip={handleToggleAutoPip}
                    onToggleDarkMode={handleToggleDarkMode}
                    onTogglePartyMode={handleTogglePartyMode}
                    onSelectTheme={handleSelectTheme}
                    agreementAccepted={agreementAccepted}
                    onReviewAgreement={() => setAgreementModalMode('review')}
                  />
                </motion.div>
              )}

              {activeView === 'about' && (
                <motion.div
                  key="view-about"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <AboutSection onReviewAgreement={() => setAgreementModalMode('review')} />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Persistent Spotify-style Bottom Transport Bar */}
      <PlayerBar
        hasSongs={playlist.length > 0}
        canShuffle={playlist.length >= 2}
        currentIndex={currentIndex}
        playlistLength={playlist.length}
        currentTitle={currentTitle}
        statusPrefix={statusPrefix}
        artworkUrl={artworkUrl}
        hasEmbeddedArt={hasEmbeddedArt}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        repeat={repeat}
        shuffle={shuffle}
        visualizerEnabled={visualizerEnabled}
        isPipOpen={isPipOpen}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => {
          if (currentIndex > 0) void playTrackAt(currentIndex - 1, true);
        }}
        onNext={() => {
          if (currentIndex < playlist.length - 1) void playTrackAt(currentIndex + 1, true);
        }}
        onSeek={(t) => {
          if (audioRef.current) {
            audioRef.current.currentTime = t;
            setCurrentTime(t);
          }
        }}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleRepeat={handleToggleRepeat}
        onToggleShuffle={handleToggleShuffle}
        onToggleVisualizer={handleToggleVisualizer}
        onTogglePip={() => void togglePip()}
        onOpenArtModal={() => setShowArtModal(true)}
        onJumpToActive={() => {
          setActiveView('player');
          setScrollActiveSignal((n) => n + 1);
        }}
        onJumpToSettings={() => {
          setSettingsTab('audio');
          setActiveView('settings');
        }}
      />

      {/* Mobile Bottom Tab Navigation */}
      <MobileBottomNav activeView={activeView} onNavigate={handleSidebarNavigate} />

      {/* Non-blocking status / error toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="bf-panel fixed top-16 left-1/2 z-[95] flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-xs font-extrabold shadow-2xl"
            style={{
              borderColor: toastMsg.type === 'error' ? '#ef4444' : 'var(--bf-accent)',
            }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{
                background: toastMsg.type === 'error' ? '#ef4444' : 'var(--bf-accent)',
              }}
            />
            <span className="truncate">{toastMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AgreementModal
        open={agreementModalMode !== 'closed'}
        reviewOnly={agreementModalMode === 'review'}
        existingState={agreementState}
        onAgree={handleAgreeContentTerms}
        onDecline={handleDeclineContentTerms}
        onClose={() => setAgreementModalMode('closed')}
      />

      <AudioTrimmerModal
        open={trimmerState.open}
        sourceFile={trimmerState.file}
        sourceMeta={trimmerState.meta}
        defaultTarget={trimmerState.defaultTarget}
        savedPlaylists={savedPlaylists}
        onClose={() => setTrimmerState({ open: false, file: null })}
        onAddResult={handleTrimAddResult}
      />
      <AlbumArtModal
        open={showArtModal}
        onClose={() => setShowArtModal(false)}
        imageUrl={artworkUrl}
        songTitle={currentTitle}
        hasEmbeddedArt={hasEmbeddedArt}
      />

      <PartyWarningModal
        open={showPartyWarning}
        onClose={() => setShowPartyWarning(false)}
        onConfirm={handleConfirmPartyMode}
      />

      <ClearPlaylistModal
        open={showClearModal}
        onClose={() => setShowClearModal(false)}
        onConfirm={handleClearPlaylist}
        count={playlist.length}
      />

      <ErrorModal
        open={Boolean(errorMsg)}
        message={errorMsg ?? ''}
        onClose={() => setErrorMsg(null)}
      />

      <InfoModal
        open={Boolean(infoModal)}
        title={infoModal?.title ?? ''}
        body={infoModal?.body ?? ''}
        onClose={() => setInfoModal(null)}
      />

      <LoadingOverlay open={Boolean(loadingMsg)} message={loadingMsg ?? ''} />
      <VersionUpdateModal
        open={showVersionNotice && !isBooting}
        version={APP_VERSION}
        onClose={() => {
          localStorage.setItem(VERSION_NOTICE_STORAGE_KEY, APP_VERSION);
          setShowVersionNotice(false);
        }}
      />

      {/* Document Picture-in-Picture Floating Mini Player Portal */}
      <PipMiniPlayer
        mountNode={pipMountNode}
        hasSongs={playlist.length > 0}
        canShuffle={playlist.length >= 2}
        currentIndex={currentIndex}
        playlistLength={playlist.length}
        currentTitle={currentTitle}
        statusPrefix={statusPrefix}
        artworkUrl={artworkUrl}
        hasEmbeddedArt={hasEmbeddedArt}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        repeat={repeat}
        shuffle={shuffle}
        analyserRef={analyserRef}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={() => {
          if (currentIndex > 0) void playTrackAt(currentIndex - 1, true);
        }}
        onNext={() => {
          if (currentIndex < playlist.length - 1) void playTrackAt(currentIndex + 1, true);
        }}
        onSeek={(t) => {
          if (audioRef.current) {
            audioRef.current.currentTime = t;
            setCurrentTime(t);
          }
        }}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleRepeat={handleToggleRepeat}
        onToggleShuffle={handleToggleShuffle}
        onClose={() => void closePip()}
      />
    </div>
  );
}
