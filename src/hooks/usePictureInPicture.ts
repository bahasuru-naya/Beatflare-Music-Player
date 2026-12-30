import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThemeVariables } from '../data/themes';

export type PipMode = 'none' | 'document' | 'video';

interface UsePictureInPictureOptions {
  currentTitle: string;
  statusText: string;
  artworkUrl: string;
  hasEmbeddedArt: boolean;
  isPlaying: boolean;
  autoPip: boolean;
  currentTime: number;
  duration: number;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  activeThemeVars: ThemeVariables;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onError: (msg: string) => void;
}

interface DocumentPictureInPicture {
  requestWindow(options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
    preferInitialWindowPlacement?: boolean;
  }): Promise<Window>;
  window?: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPicture;
  }
}

export function usePictureInPicture({
  currentTitle,
  statusText,
  artworkUrl,
  hasEmbeddedArt,
  isPlaying,
  autoPip,
  currentTime,
  duration,
  analyserRef,
  activeThemeVars,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onSeek,
  onError,
}: UsePictureInPictureOptions) {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipMountNode, setPipMountNode] = useState<HTMLElement | null>(null);
  const [pipMode, setPipMode] = useState<PipMode>('none');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const artImgRef = useRef<HTMLImageElement | null>(null);
  const pipModeRef = useRef<PipMode>('none');
  const autoOpenedRef = useRef(false);
  const openingRef = useRef(false);

  pipModeRef.current = pipMode;

  // Latest state refs for Video PiP canvas renderer
  const latestRef = useRef({
    currentTitle,
    statusText,
    hasEmbeddedArt,
    isPlaying,
    currentTime,
    duration,
    activeThemeVars,
  });
  latestRef.current = {
    currentTitle,
    statusText,
    hasEmbeddedArt,
    isPlaying,
    currentTime,
    duration,
    activeThemeVars,
  };

  // Preload artwork image for Video PiP canvas fallback
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = artworkUrl;
    artImgRef.current = img;
  }, [artworkUrl]);

  // Global MediaSession API metadata + action handlers (powers OS controls & Video PiP controls)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    ms.metadata = new MediaMetadata({
      title: currentTitle || 'Beatflare Music Player',
      artist: statusText || 'Beatflare Studio',
      album: 'Beatflare Queue',
      artwork: [
        {
          src: artworkUrl,
          sizes: '512x512',
          type: artworkUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png',
        },
      ],
    });
  }, [currentTitle, statusText, artworkUrl]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if ('setPositionState' in ms && duration > 0 && Number.isFinite(currentTime)) {
      try {
        ms.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.min(currentTime, duration),
        });
      } catch {
        // ignore invalid position state
      }
    }
  }, [currentTime, duration]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // unsupported action in this browser
      }
    };

    safeSet('play', onPlay);
    safeSet('pause', onPause);
    safeSet('previoustrack', onPrev);
    safeSet('nexttrack', onNext);
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        onSeek(details.seekTime);
      }
    });
    safeSet('seekbackward', (details) => {
      onSeek(Math.max(0, latestRef.current.currentTime - (details.seekOffset || 10)));
    });
    safeSet('seekforward', (details) => {
      const maxD = latestRef.current.duration || latestRef.current.currentTime + 10;
      onSeek(Math.min(maxD, latestRef.current.currentTime + (details.seekOffset || 10)));
    });

    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('previoustrack', null);
      safeSet('nexttrack', null);
      safeSet('seekto', null);
      safeSet('seekbackward', null);
      safeSet('seekforward', null);
    };
  }, [onPlay, onPause, onPrev, onNext, onSeek]);

  const syncThemeVars = useCallback(
    (vars: ThemeVariables) => {
      if (!pipWindow || pipWindow.closed) return;
      const root = pipWindow.document.documentElement;
      (Object.keys(vars) as Array<keyof ThemeVariables>).forEach((key) => {
        const val = vars[key];
        if (val) root.style.setProperty(key, val);
      });
    },
    [pipWindow]
  );

  // Keep Document PiP CSS variables synced live with theme / dark / party mode
  useEffect(() => {
    syncThemeVars(activeThemeVars);
  }, [syncThemeVars, activeThemeVars]);

  const stopVideoPipResources = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.remove();
      videoRef.current = null;
    }
    canvasRef.current = null;
  }, []);

  const closePip = useCallback(async () => {
    autoOpenedRef.current = false;
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
    setPipMountNode(null);

    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // ignore
      }
    }
    stopVideoPipResources();
    setPipMode('none');
  }, [pipWindow, stopVideoPipResources]);

  // Video PiP canvas draw loop
  useEffect(() => {
    if (pipMode !== 'video') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;
    const freqData = new Uint8Array(64);

    const draw = (now: number) => {
      if (now - lastDraw < 50) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;

      const {
        currentTitle: title,
        statusText: status,
        hasEmbeddedArt: hasArt,
        isPlaying: playing,
        currentTime: time,
        duration: dur,
        activeThemeVars: vars,
      } = latestRef.current;

      const w = canvas.width;
      const h = canvas.height;
      const accent = vars['--bf-accent'] || '#1db954';
      const bg1 = vars['--bf-bar'] || '#0b0e17';
      const bg2 = vars['--home-c1-color'] || '#1b2238';

      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, bg2);
      bgGrad.addColorStop(0.6, bg1);
      bgGrad.addColorStop(1, '#05070c');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Artwork box
      const artSize = 180;
      const artX = (w - artSize) / 2;
      const artY = 34;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(artX, artY, artSize, artSize, 22);
      ctx.clip();
      ctx.fillStyle = '#0f1320';
      ctx.fillRect(artX, artY, artSize, artSize);

      const img = artImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        if (hasArt) {
          ctx.drawImage(img, artX, artY, artSize, artSize);
        } else {
          ctx.drawImage(img, artX + 34, artY + 34, artSize - 68, artSize - 68);
        }
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(artX, artY, artSize, artSize, 22);
      ctx.stroke();

      // Mini spectrum bars
      const analyser = analyserRef.current;
      if (analyser && playing) {
        analyser.getByteFrequencyData(freqData);
      } else {
        for (let i = 0; i < 24; i++) {
          freqData[i] = 18 + Math.sin(now * 0.003 + i * 0.45) * 10;
        }
      }
      const bars = 24;
      const barSpan = 260;
      const bxStart = (w - barSpan) / 2;
      const bStep = barSpan / bars;
      for (let i = 0; i < bars; i++) {
        const val = (freqData[i] || 0) / 255;
        const bh = Math.max(4, val * 40);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.roundRect(bxStart + i * bStep + 1, 272 - bh, bStep - 3, bh, 3);
        ctx.fill();
      }

      // Track text
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px "Rethink Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      const displayTitle = (title || 'Beatflare Player').slice(0, 28);
      ctx.fillText(displayTitle, w / 2, 310);

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '600 13px "Rethink Sans", system-ui, sans-serif';
      ctx.fillText(status || (playing ? 'Now Playing' : 'Paused'), w / 2, 334);

      // Progress track
      const pX = 36;
      const pW = w - 72;
      const pY = 360;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.roundRect(pX, pY, pW, 6, 3);
      ctx.fill();

      const pct = dur > 0 ? Math.min(1, time / dur) : 0;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(pX, pY, Math.max(6, pW * pct), 6, 3);
      ctx.fill();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [pipMode, analyserRef]);

  const openPip = useCallback(
    async (options?: { silent?: boolean; fromAutoSwitch?: boolean }) => {
      const silent = options?.silent ?? false;
      const fromAutoSwitch = options?.fromAutoSwitch ?? false;

      if (pipModeRef.current !== 'none' || openingRef.current) {
        return;
      }
      openingRef.current = true;

      try {
        // 1. Try modern Spotify-style Document Picture-in-Picture API
        if (window.documentPictureInPicture) {
          try {
            const win = await window.documentPictureInPicture.requestWindow({
              width: 340,
              height: 440,
            });

            // Copy styles into PiP window
            [...document.styleSheets].forEach((styleSheet) => {
              try {
                const cssRules = [...styleSheet.cssRules].map((r) => r.cssText).join('');
                const style = win.document.createElement('style');
                style.textContent = cssRules;
                win.document.head.appendChild(style);
              } catch {
                if (styleSheet.href) {
                  const link = win.document.createElement('link');
                  link.rel = 'stylesheet';
                  link.href = styleSheet.href;
                  win.document.head.appendChild(link);
                }
              }
            });

            // Copy current CSS variables
            const root = win.document.documentElement;
            (Object.keys(activeThemeVars) as Array<keyof ThemeVariables>).forEach((key) => {
              const val = activeThemeVars[key];
              if (val) root.style.setProperty(key, val);
            });

            win.document.title = 'Beatflare Mini Player';
            win.document.body.style.margin = '0';
            win.document.body.style.height = '100vh';
            win.document.body.style.overflow = 'hidden';
            win.document.body.style.background = 'var(--bf-shell)';
            win.document.body.style.color = 'var(--bf-text)';

            const mount = win.document.createElement('div');
            mount.style.height = '100%';
            mount.style.width = '100%';
            win.document.body.appendChild(mount);

            win.addEventListener(
              'pagehide',
              () => {
                autoOpenedRef.current = false;
                setPipWindow(null);
                setPipMountNode(null);
                setPipMode('none');
              },
              { once: true }
            );

            autoOpenedRef.current = fromAutoSwitch;
            setPipWindow(win);
            setPipMountNode(mount);
            setPipMode('document');
            return;
          } catch (err) {
            if (!silent) {
              console.warn('Document PiP unavailable, trying Video PiP fallback:', err);
            }
          }
        }

        // 2. Fallback: Canvas-to-Video Picture-in-Picture
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        canvasRef.current = canvas;

        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.style.position = 'fixed';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0';
        video.style.pointerEvents = 'none';
        document.body.appendChild(video);
        videoRef.current = video;

        if (
          typeof video.requestPictureInPicture === 'function' &&
          document.pictureInPictureEnabled
        ) {
          try {
            const stream = canvas.captureStream(15);
            streamRef.current = stream;
            video.srcObject = stream;
            await video.play();

            video.addEventListener(
              'leavepictureinpicture',
              () => {
                autoOpenedRef.current = false;
                stopVideoPipResources();
                setPipMode('none');
              },
              { once: true }
            );

            await video.requestPictureInPicture();
            autoOpenedRef.current = fromAutoSwitch;
            setPipMode('video');
            return;
          } catch (err) {
            if (!silent) {
              console.error('Video PiP failed:', err);
            }
            stopVideoPipResources();
            setPipMode('none');
          }
        } else {
          stopVideoPipResources();
        }

        if (!silent) {
          onError(
            'Picture-in-Picture is not supported in this browser. Try Chrome, Edge, or Safari desktop to pop out the Beatflare mini player.'
          );
        }
      } finally {
        openingRef.current = false;
      }
    },
    [activeThemeVars, stopVideoPipResources, onError]
  );

  const togglePip = useCallback(async () => {
    if (pipModeRef.current !== 'none') {
      await closePip();
    } else {
      await openPip({ silent: false, fromAutoSwitch: false });
    }
  }, [closePip, openPip]);

  // Spotify-style Auto Picture-in-Picture when switching tabs while playing
  useEffect(() => {
    if (!autoPip) return;

    // 1. Official MediaSession Auto-PiP action handler (Chrome/Edge 120+)
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler(
          'enterpictureinpicture' as MediaSessionAction,
          () => {
            if (latestRef.current.isPlaying && pipModeRef.current === 'none') {
              void openPip({ silent: true, fromAutoSwitch: true });
            }
          }
        );
      } catch {
        // enterpictureinpicture not supported in this browser
      }
    }

    // 2. Visibility fallback when user leaves or returns to the tab
    let delayTimer: number | undefined;
    const onVisibilityChange = () => {
      if (delayTimer !== undefined) {
        window.clearTimeout(delayTimer);
        delayTimer = undefined;
      }

      if (document.hidden) {
        if (latestRef.current.isPlaying && pipModeRef.current === 'none') {
          delayTimer = window.setTimeout(() => {
            if (document.hidden && latestRef.current.isPlaying && pipModeRef.current === 'none') {
              void openPip({ silent: true, fromAutoSwitch: true });
            }
          }, 80);
        }
      } else if (autoOpenedRef.current && pipModeRef.current !== 'none') {
        void closePip();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (delayTimer !== undefined) window.clearTimeout(delayTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler(
            'enterpictureinpicture' as MediaSessionAction,
            null
          );
        } catch {
          // ignore
        }
      }
    };
  }, [autoPip, openPip, closePip]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) pipWindow.close();
      stopVideoPipResources();
    };
  }, [pipWindow, stopVideoPipResources]);

  const isPipSupported =
    typeof window !== 'undefined' &&
    Boolean(window.documentPictureInPicture || document.pictureInPictureEnabled);

  return {
    pipMode,
    pipMountNode,
    isPipOpen: pipMode !== 'none',
    isPipSupported,
    togglePip,
    closePip,
    syncThemeVars,
  };
}
