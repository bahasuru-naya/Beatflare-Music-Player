import { useEffect, useRef } from 'react';
import { getBeatflareWasm, MAX_WASM_CONFETTI } from '../wasm/beatflareWasm';
import { THEME_KEYS, type ThemeKey } from '../data/themes';

interface PartyOverlayProps {
  active: boolean;
  isPlaying: boolean;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  selectedTheme: ThemeKey;
  onBeatThemeChange: (nextThemeKey: ThemeKey) => void;
}

/**
 * Hardware-composited, WebAssembly-accelerated Party Mode overlay.
 * Performs beat-flux onset detection and confetti physics inside WASM linear memory
 * without triggering React component re-renders or DOM thrashing.
 */
export function PartyOverlay({
  active,
  isPlaying,
  analyserRef,
  selectedTheme,
  onBeatThemeChange,
}: PartyOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beatCbRef = useRef(onBeatThemeChange);
  beatCbRef.current = onBeatThemeChange;

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const wasm = getBeatflareWasm();
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let confettiCount = 0;
    let needsClear = false;
    let lastTime = performance.now();
    let lastThemeSwap = 0;
    let lastConfettiBurst = 0;
    let adaptiveEnergy = 0.16;
    let themeIdx = Math.max(0, THEME_KEYS.indexOf(selectedTheme));
    const freq = new Uint8Array(128);

    const resize = () => {
      // Keep Party overlay at 1x DPR for ultra-fast mobile/desktop fill-rate
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const spawnBurst = (side: 'left' | 'right', count: number, hueBase: number) => {
      const originX = side === 'left' ? 0 : width;
      const originY = height * 0.7;
      for (let k = 0; k < count && confettiCount < MAX_WASM_CONFETTI; k++) {
        const base = confettiCount * 8;
        const angle =
          side === 'left'
            ? -Math.PI * 0.34 + (Math.random() - 0.5) * 0.55
            : -Math.PI * 0.66 + (Math.random() - 0.5) * 0.55;
        const speed = 340 + Math.random() * 340;
        wasm.confettiView[base] = originX;
        wasm.confettiView[base + 1] = originY;
        wasm.confettiView[base + 2] = Math.cos(angle) * speed;
        wasm.confettiView[base + 3] = Math.sin(angle) * speed;
        wasm.confettiView[base + 4] = 0.9 + Math.random() * 0.6; // life
        wasm.confettiView[base + 5] = 4.5 + Math.random() * 4.5; // size
        wasm.confettiView[base + 6] = (hueBase + Math.random() * 140) % 360; // hue
        wasm.confettiView[base + 7] = Math.random() * Math.PI * 2; // rot
        confettiCount++;
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const isCompact = width <= 640;

      if (isPlaying) {
        const analyser = analyserRef.current;
        if (analyser) analyser.getByteFrequencyData(freq);

        wasm.writeFreqData(freq);
        const fluxScore = wasm.computeBeatFlux(64);
        adaptiveEnergy += (fluxScore - adaptiveEnergy) * 0.08;
        const isBeat = fluxScore > adaptiveEnergy * 1.24 && fluxScore > 0.14;

        // Swap theme colors smoothly without spamming React state
        const themeCooldown = isCompact ? 620 : 380;
        if ((isBeat && now - lastThemeSwap > themeCooldown * 0.72) || now - lastThemeSwap > themeCooldown) {
          themeIdx = (themeIdx + 1) % THEME_KEYS.length;
          beatCbRef.current(THEME_KEYS[themeIdx]);
          lastThemeSwap = now;
        }

        // Spawn WASM confetti bursts on beats (desktop + capable screens)
        const burstCooldown = isCompact ? 760 : 480;
        if (!reducedMotion && (isBeat || now - lastConfettiBurst > burstCooldown * 1.4)) {
          if (now - lastConfettiBurst > burstCooldown) {
            const perSide = isCompact ? 4 : 7;
            const hueBase = (now * 0.09) % 360;
            spawnBurst('left', perSide, hueBase);
            spawnBurst('right', perSide, (hueBase + 160) % 360);
            lastConfettiBurst = now;
          }
        }
      }

      if (confettiCount > 0 || needsClear) {
        ctx.clearRect(0, 0, width, height);
        needsClear = false;
      }

      // Step & draw active WASM confetti in-place
      if (confettiCount > 0) {
        confettiCount = wasm.stepConfetti(confettiCount, dt, width, height, 460);
        const view = wasm.confettiView;
        for (let i = 0; i < confettiCount; i++) {
          const base = i * 8;
          const x = view[base];
          const y = view[base + 1];
          const life = view[base + 4];
          const size = view[base + 5];
          const hue = view[base + 6];
          const rot = view[base + 7];

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.globalAlpha = Math.min(1, life * 1.15);
          ctx.fillStyle = `hsl(${hue}, 96%, 62%)`;
          ctx.fillRect(-size * 0.5, -size * 0.3, size, size * 0.6);
          ctx.restore();
        }
        needsClear = true;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active, isPlaying, analyserRef, selectedTheme]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[72]"
      style={{ willChange: 'transform', transform: 'translateZ(0)' }}
    />
  );
}
