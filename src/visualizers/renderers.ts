import {
  getBeatflareWasm,
  MAX_WASM_BARS,
  MAX_WASM_PARTICLES,
} from '../wasm/beatflareWasm';

export type VisualizerId =
  | 'spectrum'
  | 'radial'
  | 'waves'
  | 'oscilloscope'
  | 'galaxy'
  | 'horizon';

export type VisualizerQuality = 'high' | 'balanced';

export interface VisualizerMeta {
  id: VisualizerId;
  label: string;
  description: string;
  isNew?: boolean;
}

export const VISUALIZERS: VisualizerMeta[] = [
  {
    id: 'spectrum',
    label: 'Spectrum',
    description: 'Harmonic bars & peak caps',
  },
  {
    id: 'radial',
    label: 'Radial Pulse',
    description: 'Bass-reactive circular corona',
  },
  {
    id: 'waves',
    label: 'Wave Rings',
    description: 'Organic contour rings',
  },
  {
    id: 'oscilloscope',
    label: 'Fluid Wave',
    description: 'Dual Bezier waveform',
    isNew: true,
  },
  {
    id: 'galaxy',
    label: 'Starfield',
    description: 'Connected particle field',
    isNew: true,
  },
  {
    id: 'horizon',
    label: 'Mirror Sky',
    description: 'Synth horizon & sparks',
    isNew: true,
  },
];

interface SparkParticle {
  x: number;
  y: number;
  vy: number;
  life: number;
  size: number;
  hue: number;
}

export interface VisualizerState {
  peaks: number[];
  hue: number;
  time: number;
  bassSmooth: number;
  particleCount: number;
  quality: VisualizerQuality;
  sparks: SparkParticle[];
  // Cached gradients / offscreen glow sprite to avoid per-frame allocations
  glowSprite: HTMLCanvasElement | null;
  cachedBg: { w: number; h: number; hueBucket: number; bassBucket: number; grad: CanvasGradient } | null;
  cachedSpecGrad: {
    baseLine: number;
    maxH: number;
    hueBucket: number;
    tertiary: string;
    grad: CanvasGradient;
  } | null;
  cachedHorizonGrad: {
    cy: number;
    maxHalfH: number;
    hueBucket: number;
    grad: CanvasGradient;
  } | null;
}

const DEFAULT_PARTICLE_COUNT = 56;

export function createVisualizerState(): VisualizerState {
  const wasm = getBeatflareWasm();
  const count = Math.min(DEFAULT_PARTICLE_COUNT, MAX_WASM_PARTICLES);
  for (let i = 0; i < count; i++) {
    const base = i * 8;
    wasm.particlesView[base] = Math.random(); // x
    wasm.particlesView[base + 1] = Math.random(); // y
    wasm.particlesView[base + 2] = (Math.random() - 0.5) * 0.0014; // vx
    wasm.particlesView[base + 3] = (Math.random() - 0.5) * 0.0014; // vy
    wasm.particlesView[base + 4] = 1.4 + Math.random() * 2.4; // size
    wasm.particlesView[base + 5] = Math.random() * 140; // hueShift
    wasm.particlesView[base + 6] = 0.4 + Math.random() * 0.6; // alpha
    wasm.particlesView[base + 7] = 0; // pad
  }

  return {
    peaks: new Array(MAX_WASM_BARS).fill(0),
    hue: 190,
    time: 0,
    bassSmooth: 0,
    particleCount: count,
    quality: 'high',
    sparks: [],
    glowSprite: null,
    cachedBg: null,
    cachedSpecGrad: null,
    cachedHorizonGrad: null,
  };
}

export interface ThemeAccentColors {
  primary: string;
  secondary: string;
  tertiary: string;
}

export function readThemeAccents(): ThemeAccentColors {
  const styles = getComputedStyle(document.documentElement);
  return {
    primary: styles.getPropertyValue('--home-c1-color').trim() || '#00b4d8',
    secondary: styles.getPropertyValue('--home-c2-color').trim() || '#48cae4',
    tertiary: styles.getPropertyValue('--home-c3-color').trim() || '#90e0ef',
  };
}

function getGlowSprite(state: VisualizerState): HTMLCanvasElement | null {
  if (state.glowSprite) return state.glowSprite;
  if (typeof document === 'undefined') return null;
  const sprite = document.createElement('canvas');
  sprite.width = 32;
  sprite.height = 32;
  const sctx = sprite.getContext('2d');
  if (!sctx) return null;
  const g = sctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, 32, 32);
  state.glowSprite = sprite;
  return sprite;
}

function fillIdleWave(freqData: Uint8Array, timeData: Uint8Array, t: number) {
  const fLen = freqData.length;
  for (let i = 0; i < fLen; i++) {
    const wave =
      Math.sin(t * 1.4 + i * 0.17) * 0.5 +
      Math.sin(t * 0.9 - i * 0.09) * 0.3 +
      0.55;
    const falloff = Math.max(0.18, 1 - i / (fLen * 1.15));
    freqData[i] = Math.max(6, Math.min(82, wave * 48 * falloff));
  }
  const tLen = timeData.length;
  for (let i = 0; i < tLen; i++) {
    const v =
      Math.sin(t * 1.8 + i * 0.08) * 14 +
      Math.cos(t * 1.1 + i * 0.03) * 8;
    timeData[i] = Math.max(0, Math.min(255, 128 + v));
  }
}

export function renderVisualizer(
  id: VisualizerId,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  timeData: Uint8Array,
  isPlaying: boolean,
  state: VisualizerState,
  accents: ThemeAccentColors,
  artworkImg: HTMLImageElement | null
) {
  state.time += isPlaying ? 0.028 : 0.014;
  state.hue = (state.hue + (isPlaying ? 0.55 : 0.2)) % 360;

  if (!isPlaying) {
    fillIdleWave(freqData, timeData, state.time);
  }

  const wasm = getBeatflareWasm();
  const freqCount = wasm.writeFreqData(freqData);
  const bars = width < 480 ? 36 : 48;
  const maxBarH = height * 0.6;
  // Single pass in WebAssembly computes smoothed spectrum heights, peaks, and bass average
  const bassNorm = wasm.computeSpectrum(freqCount, bars, maxBarH, 1.85, 10);
  state.bassSmooth += (bassNorm - state.bassSmooth) * 0.18;

  // Cached atmospheric backdrop gradient (rebuilt only on size/hue/bass bucket change)
  const hueBucket = Math.floor(state.hue / 4) * 4;
  const bassBucket = Math.round(state.bassSmooth * 14);
  if (
    !state.cachedBg ||
    state.cachedBg.w !== width ||
    state.cachedBg.h !== height ||
    state.cachedBg.hueBucket !== hueBucket ||
    state.cachedBg.bassBucket !== bassBucket
  ) {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    bg.addColorStop(0, `hsla(${hueBucket}, 58%, ${12 + state.bassSmooth * 12}%, 1)`);
    bg.addColorStop(0.55, '#090b12');
    bg.addColorStop(1, '#040508');
    state.cachedBg = { w: width, h: height, hueBucket, bassBucket, grad: bg };
  }
  ctx.fillStyle = state.cachedBg.grad;
  ctx.fillRect(0, 0, width, height);

  // Fast radial glow bloom on high quality using pre-rendered glow sprite (zero shadowBlur/gradient alloc)
  if (state.quality === 'high' && state.bassSmooth > 0.12) {
    const sprite = getGlowSprite(state);
    if (sprite) {
      const bloomR = Math.max(width, height) * (0.34 + state.bassSmooth * 0.3);
      ctx.save();
      ctx.globalAlpha = Math.min(0.24, state.bassSmooth * 0.25);
      ctx.drawImage(
        sprite,
        width * 0.5 - bloomR,
        height * 0.5 - bloomR,
        bloomR * 2,
        bloomR * 2
      );
      ctx.restore();
    }
  }

  switch (id) {
    case 'spectrum':
      drawSpectrum(ctx, width, height, bars, state, accents);
      break;
    case 'radial':
      drawRadialPulse(ctx, width, height, freqData, state, artworkImg, isPlaying);
      break;
    case 'waves':
      drawWaveRings(ctx, width, height, timeData, state);
      break;
    case 'oscilloscope':
      drawFluidOscilloscope(ctx, width, height, timeData, state);
      break;
    case 'galaxy':
      drawStarfield(ctx, width, height, freqData, state);
      break;
    case 'horizon':
      drawMirrorHorizon(ctx, width, height, freqData, state, isPlaying);
      break;
  }
}

function drawRoundedBarFast(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (w < 4 || Math.abs(h) < 4) {
    ctx.fillRect(x, y, w, h);
    return;
  }
  const radius = Math.min(r, w * 0.5, Math.abs(h) * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: number,
  state: VisualizerState,
  accents: ThemeAccentColors
) {
  const wasm = getBeatflareWasm();
  const padX = Math.max(16, width * 0.05);
  const usableW = width - padX * 2;
  const step = usableW / bars;
  const barW = Math.max(3, step * 0.68);
  const baseLine = height * 0.77;
  const maxBarH = height * 0.6;

  // Baseline hairline
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(padX, baseLine, usableW, 1.5);

  const hueBucket = Math.floor(state.hue / 4) * 4;
  const tertiary = accents.tertiary || '#ffffff';

  if (
    !state.cachedSpecGrad ||
    state.cachedSpecGrad.baseLine !== baseLine ||
    state.cachedSpecGrad.maxH !== maxBarH ||
    state.cachedSpecGrad.hueBucket !== hueBucket ||
    state.cachedSpecGrad.tertiary !== tertiary
  ) {
    const grad = ctx.createLinearGradient(0, baseLine, 0, baseLine - maxBarH);
    grad.addColorStop(0, `hsla(${hueBucket}, 88%, 50%, 0.94)`);
    grad.addColorStop(0.55, `hsla(${(hueBucket + 42) % 360}, 95%, 60%, 0.96)`);
    grad.addColorStop(1, tertiary);
    state.cachedSpecGrad = {
      baseLine,
      maxH: maxBarH,
      hueBucket,
      tertiary,
      grad,
    };
  }

  // Pass 1: Main spectrum bars using single shared vertical gradient (0 per-bar gradient allocs)
  ctx.fillStyle = state.cachedSpecGrad.grad;
  for (let i = 0; i < bars; i++) {
    const barH = wasm.barsView[i];
    const x = padX + i * step + (step - barW) * 0.5;
    drawRoundedBarFast(ctx, x, baseLine - barH, barW, barH, barW * 0.45);
  }

  // Pass 2: Peak caps batched into one color style
  ctx.fillStyle = `hsla(${(hueBucket + 55) % 360}, 100%, 84%, 0.95)`;
  for (let i = 0; i < bars; i++) {
    const x = padX + i * step + (step - barW) * 0.5;
    const peakH = wasm.peaksView[i];
    ctx.fillRect(x, baseLine - peakH - 5, barW, 3);
  }

  // Pass 3: Soft floor reflections (skip on balanced mode if very dense)
  ctx.fillStyle = `hsla(${(hueBucket + 18) % 360}, 90%, 60%, 0.16)`;
  const maxReflSpace = Math.max(0, height - baseLine - 8);
  if (maxReflSpace > 4) {
    for (let i = 0; i < bars; i++) {
      const barH = wasm.barsView[i];
      const x = padX + i * step + (step - barW) * 0.5;
      const reflH = Math.min(maxReflSpace, barH * 0.3);
      ctx.fillRect(x, baseLine + 3, barW, reflH);
    }
  }
}

function drawRadialPulse(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  state: VisualizerState,
  artworkImg: HTMLImageElement | null,
  isPlaying: boolean
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);
  const baseRadius = minDim * (0.21 + state.bassSmooth * 0.045);
  const numSpokes = state.quality === 'high' ? 72 : 56;
  const maxExt = minDim * 0.24;

  // Outer dashed orbit ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.time * 0.18);
  ctx.strokeStyle = `hsla(${(state.hue + 40) % 360}, 85%, 70%, 0.22)`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, baseRadius + maxExt * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Radial frequency spokes without expensive shadowBlur
  const lineW = Math.max(2.2, minDim * 0.0085);
  const halfSpokes = numSpokes * 0.5;
  const fLen = freqData.length;
  const rotOffset = -Math.PI * 0.5 + state.time * 0.12;
  ctx.lineCap = 'round';

  for (let i = 0; i < numSpokes; i++) {
    const mirrorIdx = i < halfSpokes ? i : numSpokes - 1 - i;
    const binIdx = Math.min(fLen - 1, Math.floor((mirrorIdx / halfSpokes) * fLen * 0.7));
    const val = freqData[binIdx] / 255;
    const ext = Math.max(4, val * (0.76 + 0.24 * val) * maxExt);
    const angle = (i / numSpokes) * Math.PI * 2 + rotOffset;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const x1 = cx + cos * (baseRadius + 5);
    const y1 = cy + sin * (baseRadius + 5);
    const x2 = cx + cos * (baseRadius + 5 + ext);
    const y2 = cy + sin * (baseRadius + 5 + ext);

    const spokeHue = (state.hue + (i / numSpokes) * 180) % 360;

    if (state.quality === 'high' && val > 0.45) {
      ctx.strokeStyle = `hsla(${spokeHue}, 100%, 62%, 0.24)`;
      ctx.lineWidth = lineW * 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.strokeStyle = `hsla(${spokeHue}, 98%, ${58 + val * 22}%, 0.94)`;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Inner luminous ring (dual stroke replaces shadowBlur)
  ctx.strokeStyle = `hsla(${state.hue}, 100%, 72%, 0.28)`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `hsla(${state.hue}, 100%, 76%, 0.85)`;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Center disc with spinning album artwork if loaded
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(8, baseRadius - 5), 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (artworkImg && artworkImg.complete && artworkImg.naturalWidth > 0) {
    ctx.translate(cx, cy);
    ctx.rotate(isPlaying ? state.time * 0.35 : 0);
    const d = (baseRadius - 5) * 2;
    ctx.drawImage(artworkImg, -d / 2, -d / 2, d, d);
  } else {
    ctx.fillStyle = `hsla(${state.hue}, 88%, 50%, 0.92)`;
    ctx.fillRect(cx - baseRadius, cy - baseRadius, baseRadius * 2, baseRadius * 2);
  }
  ctx.restore();
}

function drawWaveRings(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeData: Uint8Array,
  state: VisualizerState
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxRadius = Math.min(cx, cy) * 0.74;
  const numCircles = 5;
  const radiusStep = maxRadius / numCircles;
  const sampleCount = Math.min(state.quality === 'high' ? 112 : 84, timeData.length);
  const totalVerts = sampleCount * 2;
  const sliceAngle = (Math.PI * 2) / totalVerts;

  for (let c = 0; c < numCircles; c++) {
    const baseR = radiusStep * (c + 0.95);
    const angleOffset =
      ((Math.PI * 2) / numCircles) * c + state.time * (c % 2 === 0 ? 0.25 : -0.2);
    const ringHue = (state.hue + c * 52) % 360;

    ctx.beginPath();
    for (let i = 0; i < totalVerts; i++) {
      const idx = i < sampleCount ? i : totalVerts - 1 - i;
      const amp = timeData[idx] / 128.0 - 1.0;
      const r = Math.max(8, baseR + amp * baseR * 0.55);
      const angle = angleOffset + sliceAngle * i - Math.PI * 0.5;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    if (state.quality === 'high') {
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = `hsla(${ringHue}, 100%, 62%, 0.16)`;
      ctx.stroke();
    }

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = `hsla(${ringHue}, 95%, ${64 + c * 3}%, ${0.9 - c * 0.08})`;
    ctx.stroke();
  }
}

function drawFluidOscilloscope(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeData: Uint8Array,
  state: VisualizerState
) {
  const cy = height * 0.5;
  const layers = [
    { amp: 0.44, offset: 0, alpha: 0.95, lw: 3, hueDelta: 0, fill: true },
    { amp: 0.3, offset: 6, alpha: 0.65, lw: 2.2, hueDelta: 55, fill: false },
    { amp: -0.26, offset: 12, alpha: 0.45, lw: 1.8, hueDelta: 120, fill: false },
  ];

  // Center guide line
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(width, cy);
  ctx.stroke();

  const points = Math.min(state.quality === 'high' ? 112 : 84, timeData.length);
  const stepX = width / (points - 1);

  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const hue = (state.hue + layer.hueDelta) % 360;
    ctx.beginPath();

    let prevX = 0;
    let prevY = cy;

    for (let i = 0; i < points; i++) {
      const idx = (i + layer.offset) % points;
      const v = (timeData[idx] - 128) / 128;
      const env = Math.sin((i / (points - 1)) * Math.PI);
      const x = i * stepX;
      const y = cy + v * height * layer.amp * (0.25 + 0.75 * env);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
      }
      prevX = x;
      prevY = y;
    }

    ctx.lineTo(width, cy);

    // Soft additive aura without slow shadowBlur
    if (state.quality === 'high') {
      ctx.strokeStyle = `hsla(${hue}, 100%, 62%, ${layer.alpha * 0.22})`;
      ctx.lineWidth = layer.lw * 3.1;
      ctx.stroke();
    }

    ctx.strokeStyle = `hsla(${hue}, 96%, 64%, ${layer.alpha})`;
    ctx.lineWidth = layer.lw;
    ctx.stroke();

    if (layer.fill) {
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue}, 90%, 54%, 0.14)`;
      ctx.fill();
    }
  }
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  state: VisualizerState
) {
  const wasm = getBeatflareWasm();
  const count = state.quality === 'high' ? state.particleCount : Math.min(38, state.particleCount);
  const speedBoost = 1 + state.bassSmooth * 4.2;
  const maxDist = Math.min(width, height) * 0.22;
  const maxDistSq = maxDist * maxDist;

  // Step positions & compute spatial distance culling inside WebAssembly linear memory!
  const edgeCount = wasm.stepParticles(count, speedBoost, width, height, maxDistSq, 200);

  const cx = width * 0.5;
  const cy = height * 0.5;
  const coreR = Math.min(width, height) * (0.1 + state.bassSmooth * 0.14);
  const sprite = getGlowSprite(state);
  if (sprite) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.65, 0.28 + state.bassSmooth * 0.35);
    ctx.drawImage(sprite, cx - coreR * 1.8, cy - coreR * 1.8, coreR * 3.6, coreR * 3.6);
    ctx.restore();
  }

  // Batch constellation edges into 3 opacity buckets (reduces ~200 stroke() calls down to <= 3)
  const edges = wasm.edgesView;
  const particles = wasm.particlesView;
  const bassAlphaBoost = 0.24 + state.bassSmooth * 0.34;
  ctx.lineWidth = 1;

  for (let bucket = 0; bucket < 3; bucket++) {
    const minT = bucket * 0.334;
    const maxT = (bucket + 1) * 0.334 + 0.01;
    const bucketAlpha = Math.min(0.75, (minT + 0.17) * bassAlphaBoost);
    ctx.strokeStyle = `hsla(${(state.hue + bucket * 28) % 360}, 92%, 72%, ${bucketAlpha})`;
    ctx.beginPath();

    for (let e = 0; e < edgeCount; e++) {
      const off = e * 3;
      const t = edges[off + 2];
      if (t >= minT && t < maxT) {
        const iBase = (edges[off] | 0) * 8;
        const jBase = (edges[off + 1] | 0) * 8;
        ctx.moveTo(particles[iBase] * width, particles[iBase + 1] * height);
        ctx.lineTo(particles[jBase] * width, particles[jBase + 1] * height);
      }
    }
    ctx.stroke();
  }

  // Draw glowing star orbs without shadowBlur (sprite halo + sharp dot)
  const fMod = Math.min(64, freqData.length);
  for (let i = 0; i < count; i++) {
    const base = i * 8;
    const x = particles[base] * width;
    const y = particles[base + 1] * height;
    const baseSize = particles[base + 4];
    const hueShift = particles[base + 5];
    const energy = freqData[i % fMod] / 255;
    const radius = baseSize + energy * 4.2;
    const orbHue = (state.hue + hueShift) % 360;

    if (sprite && energy > 0.28) {
      const glowD = radius * 3.8;
      ctx.globalAlpha = 0.25 + energy * 0.35;
      ctx.drawImage(sprite, x - glowD * 0.5, y - glowD * 0.5, glowD, glowD);
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = `hsla(${orbHue}, 100%, ${66 + energy * 24}%, 0.94)`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMirrorHorizon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  state: VisualizerState,
  isPlaying: boolean
) {
  const cy = height * 0.54;
  const bars = width < 480 ? 32 : 40;
  const padX = Math.max(18, width * 0.06);
  const usableW = width - padX * 2;
  const step = usableW / bars;
  const barW = Math.max(3, step * 0.62);
  const maxHalfH = height * 0.36;

  // Horizon beam
  ctx.fillStyle = `hsla(${state.hue}, 100%, 74%, ${0.42 + state.bassSmooth * 0.38})`;
  ctx.fillRect(padX, cy - 1, usableW, 2);

  // Spawn sparks on bass peaks (capped to 40)
  if (isPlaying && state.bassSmooth > 0.42 && state.sparks.length < 40) {
    state.sparks.push({
      x: padX + Math.random() * usableW,
      y: cy + (Math.random() - 0.5) * 24,
      vy: (Math.random() > 0.5 ? -1 : 1) * (0.8 + Math.random() * 2.2),
      life: 1,
      size: 1.5 + Math.random() * 2.2,
      hue: (state.hue + Math.random() * 110) % 360,
    });
  }

  const hueBucket = Math.floor(state.hue / 4) * 4;
  if (
    !state.cachedHorizonGrad ||
    state.cachedHorizonGrad.cy !== cy ||
    state.cachedHorizonGrad.maxHalfH !== maxHalfH ||
    state.cachedHorizonGrad.hueBucket !== hueBucket
  ) {
    const grad = ctx.createLinearGradient(0, cy - maxHalfH, 0, cy + maxHalfH);
    grad.addColorStop(0, `hsla(${(hueBucket + 65) % 360}, 100%, 76%, 0.96)`);
    grad.addColorStop(0.5, `hsla(${hueBucket}, 96%, 56%, 0.96)`);
    grad.addColorStop(1, `hsla(${(hueBucket + 115) % 360}, 100%, 62%, 0.82)`);
    state.cachedHorizonGrad = { cy, maxHalfH, hueBucket, grad };
  }

  ctx.fillStyle = state.cachedHorizonGrad.grad;
  const fLen = freqData.length;
  for (let i = 0; i < bars; i++) {
    const distFromCenter = Math.abs(i - (bars - 1) * 0.5) / ((bars - 1) * 0.5);
    const binIdx = Math.min(fLen - 1, Math.floor(distFromCenter * fLen * 0.68));
    const val = freqData[binIdx] / 255;
    const h = Math.max(4, val * (0.8 + 0.2 * val) * maxHalfH);
    const x = padX + i * step + (step - barW) * 0.5;
    drawRoundedBarFast(ctx, x, cy - h, barW, h * 2, barW * 0.45);
  }

  // O(1) swap-remove spark update & draw
  let idx = state.sparks.length - 1;
  while (idx >= 0) {
    const s = state.sparks[idx];
    s.y += s.vy;
    s.life -= 0.02;
    if (s.life <= 0) {
      const last = state.sparks.length - 1;
      if (idx < last) state.sparks[idx] = state.sparks[last];
      state.sparks.pop();
    } else {
      ctx.fillStyle = `hsla(${s.hue}, 100%, 78%, ${s.life})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
      ctx.fill();
    }
    idx--;
  }
}
