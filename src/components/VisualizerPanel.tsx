import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Maximize2, Minimize2, Sparkles, Waves } from 'lucide-react';
import {
  VISUALIZERS,
  createVisualizerState,
  readThemeAccents,
  renderVisualizer,
  type VisualizerId,
} from '../visualizers/renderers';

interface VisualizerPanelProps {
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  isPlaying: boolean;
  artworkUrl: string;
  activeVisualizer: VisualizerId;
  onChangeVisualizer: (id: VisualizerId) => void;
  trackTitle: string;
}

export function VisualizerPanel({
  analyserRef,
  isPlaying,
  artworkUrl,
  activeVisualizer,
  onChangeVisualizer,
  trackTitle,
}: VisualizerPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(createVisualizerState());
  const artworkImgRef = useRef<HTMLImageElement | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const activeMeta = VISUALIZERS.find((v) => v.id === activeVisualizer) ?? VISUALIZERS[0];

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = artworkUrl;
    artworkImgRef.current = img;
  }, [artworkUrl]);

  useEffect(() => {
    if (!isExpanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExpanded]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let freqData = new Uint8Array(128);
    let timeData = new Uint8Array(128);
    let lastAccentRead = 0;
    let lastDraw = 0;
    let lastFrameStart = 0;
    let slowFrames = 0;
    let fastFrames = 0;
    let sizeW = 400;
    let sizeH = 400;
    let accents = readThemeAccents();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const maxDpr = rect.width < 640 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      sizeW = w;
      sizeH = h;
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    resize();

    const draw = (now: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      // Save battery & CPU when paused by rendering idle animation at ~24fps
      if (!isPlaying && now - lastDraw < 42) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      if (lastFrameStart > 0 && isPlaying) {
        const dtMs = now - lastFrameStart;
        if (dtMs > 24 && dtMs < 200) {
          slowFrames++;
          fastFrames = 0;
          if (slowFrames >= 8 && stateRef.current.quality !== 'balanced') {
            stateRef.current.quality = 'balanced';
          }
        } else if (dtMs < 18) {
          fastFrames++;
          slowFrames = 0;
          if (fastFrames >= 30 && stateRef.current.quality !== 'high') {
            stateRef.current.quality = 'high';
          }
        }
      }
      lastFrameStart = now;
      lastDraw = now;

      if (now - lastAccentRead > 500) {
        accents = readThemeAccents();
        lastAccentRead = now;
      }

      const analyser = analyserRef.current;
      if (analyser && isPlaying) {
        if (freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(analyser.frequencyBinCount);
          timeData = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
      }

      renderVisualizer(
        activeVisualizer,
        ctx,
        sizeW,
        sizeH,
        freqData,
        timeData,
        isPlaying,
        stateRef.current,
        accents,
        artworkImgRef.current
      );

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeVisualizer, isPlaying, analyserRef, isExpanded]);

  return (
    <>
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsExpanded(false)}
            className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      <div
        className={`bf-panel bf-theme-transition flex min-w-0 flex-col overflow-hidden rounded-2xl ${
          isExpanded
            ? 'fixed inset-2 z-[90] h-auto shadow-2xl sm:inset-4 md:inset-8'
            : 'h-full min-h-[260px] sm:min-h-[340px]'
        }`}
      >
        {/* Top Switcher Bar */}
        <div
          className="flex items-center justify-between gap-2 border-b px-3 py-2.5"
          style={{ borderColor: 'var(--bf-border)' }}
        >
          <div className="bf-scroll flex min-w-0 flex-1 flex-wrap items-center gap-1">
            {VISUALIZERS.map((viz) => {
              const isActive = viz.id === activeVisualizer;
              return (
                <button
                  key={viz.id}
                  type="button"
                  onClick={() => onChangeVisualizer(viz.id)}
                  className="relative shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold transition-colors"
                  style={{
                    color: isActive ? 'var(--bf-accent-text)' : 'var(--bf-text)',
                  }}
                >
                  {isActive && (
                    <motion.span
                      layoutId="visualizer-tab-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-full shadow-sm"
                      style={{ background: 'var(--bf-accent)' }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {viz.label}
                    {viz.isNew && !isActive && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: 'var(--bf-accent)' }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? 'Exit fullscreen (Esc)' : 'Expand visualizer'}
            className="bf-subcard flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
          >
            {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        {/* Live Canvas Stage */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#06070c]">
          <canvas ref={canvasRef} className="block h-full w-full" />

          {/* Clean floating metadata pill */}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-xs text-white backdrop-blur-md">
              {isPlaying ? (
                <Sparkles size={13} className="shrink-0 text-cyan-300" />
              ) : (
                <Waves size={13} className="shrink-0 text-white/65" />
              )}
              <span className="font-bold whitespace-nowrap">{activeMeta.label}</span>
              <span className="hidden truncate text-white/70 xl:inline">
                {activeMeta.description}
              </span>
            </div>

            {trackTitle && (
              <div className="max-w-[44%] truncate rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md">
                {trackTitle}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
