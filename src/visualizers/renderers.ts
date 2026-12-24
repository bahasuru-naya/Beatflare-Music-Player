export type VisualizerId =
  | 'spectrum'
  | 'radial'
  | 'waves'
  | 'oscilloscope'
  | 'galaxy'
  | 'horizon';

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

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  hueShift: number;
  alpha: number;
}

export interface VisualizerState {
  peaks: number[];
  hue: number;
  time: number;
  bassSmooth: number;
  particles: Particle[];
  sparks: Array<{ x: number; y: number; vy: number; life: number; size: number; hue: number }>;
}

export function createVisualizerState(): VisualizerState {
  const particles: Particle[] = Array.from({ length: 68 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.0014,
    vy: (Math.random() - 0.5) * 0.0014,
    size: 1.4 + Math.random() * 2.6,
    hueShift: Math.random() * 140,
    alpha: 0.35 + Math.random() * 0.65,
  }));

  return {
    peaks: new Array(64).fill(0),
    hue: 190,
    time: 0,
    bassSmooth: 0,
    particles,
    sparks: [],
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

function fillIdleWave(freqData: Uint8Array, timeData: Uint8Array, t: number) {
  for (let i = 0; i < freqData.length; i++) {
    const wave =
      Math.sin(t * 1.4 + i * 0.17) * 0.5 +
      Math.sin(t * 0.9 - i * 0.09) * 0.3 +
      0.55;
    const falloff = Math.max(0.18, 1 - i / (freqData.length * 1.15));
    freqData[i] = Math.max(6, Math.min(82, wave * 48 * falloff));
  }
  for (let i = 0; i < timeData.length; i++) {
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

  // Average bass energy (bins 0..10)
  let bassSum = 0;
  const bassCount = Math.min(10, freqData.length);
  for (let i = 0; i < bassCount; i++) bassSum += freqData[i];
  const bassNorm = bassSum / (bassCount * 255);
  state.bassSmooth += (bassNorm - state.bassSmooth) * 0.18;

  // Deep atmospheric canvas backdrop
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.05,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  bg.addColorStop(0, `hsla(${state.hue}, 55%, ${12 + state.bassSmooth * 10}%, 1)`);
  bg.addColorStop(0.55, '#090b12');
  bg.addColorStop(1, '#040508');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient vignette bloom driven by bass
  if (state.bassSmooth > 0.08) {
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * (0.28 + state.bassSmooth * 0.32)
    );
    glow.addColorStop(0, `hsla(${(state.hue + 25) % 360}, 95%, 62%, ${state.bassSmooth * 0.22})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  switch (id) {
    case 'spectrum':
      drawSpectrum(ctx, width, height, freqData, state, accents);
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

function drawRoundedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  state: VisualizerState,
  accents: ThemeAccentColors
) {
  const bars = 48;
  const padX = Math.max(16, width * 0.05);
  const usableW = width - padX * 2;
  const step = usableW / bars;
  const barW = Math.max(3, step * 0.68);
  const baseLine = height * 0.77;
  const maxBarH = height * 0.6;

  // Baseline subtle line
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(padX, baseLine, usableW, 1.5);

  const binScale = Math.floor(freqData.length * 0.78) / bars;

  for (let i = 0; i < bars; i++) {
    const binIdx = Math.min(freqData.length - 1, Math.floor(i * binScale));
    const binIdxNext = Math.min(freqData.length - 1, binIdx + 1);
    const val = (freqData[binIdx] + freqData[binIdxNext]) * 0.5;
    const norm = Math.pow(val / 255, 1.08);
    const barH = Math.max(5, norm * maxBarH);
    const x = padX + i * step + (step - barW) * 0.5;

    // Peak hold physics
    if (barH > (state.peaks[i] ?? 0)) {
      state.peaks[i] = barH;
    } else {
      state.peaks[i] = Math.max(barH, (state.peaks[i] ?? 0) - 1.6);
    }

    const barHue = (state.hue + (i / bars) * 140) % 360;
    const grad = ctx.createLinearGradient(0, baseLine, 0, baseLine - barH);
    grad.addColorStop(0, `hsla(${barHue}, 88%, 50%, 0.92)`);
    grad.addColorStop(0.55, `hsla(${(barHue + 35) % 360}, 95%, 60%, 0.96)`);
    grad.addColorStop(1, accents.tertiary || '#ffffff');

    ctx.fillStyle = grad;
    ctx.shadowColor = `hsla(${barHue}, 100%, 60%, 0.45)`;
    ctx.shadowBlur = norm > 0.4 ? 10 : 0;
    drawRoundedBar(ctx, x, baseLine - barH, barW, barH, barW * 0.5);

    // Peak cap
    ctx.shadowBlur = 0;
    ctx.fillStyle = `hsla(${(barHue + 45) % 360}, 100%, 82%, 0.95)`;
    drawRoundedBar(ctx, x, baseLine - state.peaks[i] - 5, barW, 3.2, 2);

    // Reflection underneath
    const reflH = Math.min(height - baseLine - 8, barH * 0.34);
    const rGrad = ctx.createLinearGradient(0, baseLine + 3, 0, baseLine + 3 + reflH);
    rGrad.addColorStop(0, `hsla(${barHue}, 90%, 60%, 0.28)`);
    rGrad.addColorStop(1, `hsla(${barHue}, 90%, 60%, 0)`);
    ctx.fillStyle = rGrad;
    drawRoundedBar(ctx, x, baseLine + 3, barW, reflH, barW * 0.4);
  }
  ctx.shadowBlur = 0;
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
  const numSpokes = 72;
  const maxExt = minDim * 0.24;

  // Outer dashed orbit ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.time * 0.18);
  ctx.strokeStyle = `hsla(${(state.hue + 40) % 360}, 85%, 70%, 0.2)`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, baseRadius + maxExt * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Radial frequency spokes (mirrored symmetrically)
  for (let i = 0; i < numSpokes; i++) {
    const mirrorIdx = i < numSpokes / 2 ? i : numSpokes - 1 - i;
    const binIdx = Math.min(
      freqData.length - 1,
      Math.floor((mirrorIdx / (numSpokes / 2)) * freqData.length * 0.7)
    );
    const val = freqData[binIdx] / 255;
    const ext = Math.max(4, Math.pow(val, 1.15) * maxExt);
    const angle = (i / numSpokes) * Math.PI * 2 - Math.PI / 2 + state.time * 0.12;

    const x1 = cx + Math.cos(angle) * (baseRadius + 5);
    const y1 = cy + Math.sin(angle) * (baseRadius + 5);
    const x2 = cx + Math.cos(angle) * (baseRadius + 5 + ext);
    const y2 = cy + Math.sin(angle) * (baseRadius + 5 + ext);

    const spokeHue = (state.hue + (i / numSpokes) * 180) % 360;
    ctx.strokeStyle = `hsla(${spokeHue}, 98%, ${58 + val * 22}%, 0.92)`;
    ctx.lineWidth = Math.max(2.2, minDim * 0.0085);
    ctx.lineCap = 'round';
    ctx.shadowColor = `hsla(${spokeHue}, 100%, 60%, ${val > 0.35 ? 0.55 : 0})`;
    ctx.shadowBlur = val > 0.35 ? 8 : 0;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Inner luminous ring
  ctx.strokeStyle = `hsla(${state.hue}, 100%, 72%, 0.75)`;
  ctx.lineWidth = 3;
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
    const cg = ctx.createLinearGradient(cx - baseRadius, cy - baseRadius, cx + baseRadius, cy + baseRadius);
    cg.addColorStop(0, `hsla(${state.hue}, 90%, 55%, 0.9)`);
    cg.addColorStop(1, `hsla(${(state.hue + 90) % 360}, 90%, 40%, 0.9)`);
    ctx.fillStyle = cg;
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
  const sampleCount = Math.min(128, timeData.length);
  const sliceAngle = (Math.PI * 2) / (sampleCount * 2);

  for (let c = 0; c < numCircles; c++) {
    const baseR = radiusStep * (c + 0.95);
    const angleOffset = ((Math.PI * 2) / numCircles) * c + state.time * (c % 2 === 0 ? 0.25 : -0.2);
    const ringHue = (state.hue + c * 52) % 360;

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = `hsla(${ringHue}, 95%, ${64 + c * 3}%, ${0.88 - c * 0.08})`;
    ctx.shadowColor = `hsla(${ringHue}, 100%, 60%, 0.5)`;
    ctx.shadowBlur = 10;
    ctx.beginPath();

    for (let i = 0; i < sampleCount * 2; i++) {
      const idx = i < sampleCount ? i : sampleCount * 2 - 1 - i;
      const amp = timeData[idx] / 128.0 - 1.0;
      const r = Math.max(8, baseR + amp * baseR * 0.55);
      const angle = angleOffset + sliceAngle * i - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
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

  const points = Math.min(128, timeData.length);
  const stepX = width / (points - 1);

  layers.forEach((layer) => {
    const hue = (state.hue + layer.hueDelta) % 360;
    ctx.beginPath();

    let prevX = 0;
    let prevY = cy;

    for (let i = 0; i < points; i++) {
      const idx = (i + layer.offset) % points;
      const v = (timeData[idx] - 128) / 128;
      // Window envelope for smooth edges
      const env = Math.sin((i / (points - 1)) * Math.PI);
      const x = i * stepX;
      const y = cy + v * height * layer.amp * (0.25 + 0.75 * env);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        const midX = (prevX + x) * 0.5;
        const midY = (prevY + y) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      }
      prevX = x;
      prevY = y;
    }

    ctx.lineTo(width, cy);
    ctx.strokeStyle = `hsla(${hue}, 96%, 64%, ${layer.alpha})`;
    ctx.lineWidth = layer.lw;
    ctx.shadowColor = `hsla(${hue}, 100%, 60%, 0.6)`;
    ctx.shadowBlur = 14;
    ctx.stroke();

    if (layer.fill) {
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, cy - height * 0.3, 0, height);
      grad.addColorStop(0, `hsla(${hue}, 90%, 58%, 0.24)`);
      grad.addColorStop(0.55, `hsla(${(hue + 50) % 360}, 90%, 45%, 0.08)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.shadowBlur = 0;
      ctx.fillStyle = grad;
      ctx.fill();
    }
  });
  ctx.shadowBlur = 0;
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array,
  state: VisualizerState
) {
  const speedBoost = 1 + state.bassSmooth * 4.2;
  const maxDist = Math.min(width, height) * 0.22;
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Center pulse core
  const coreR = Math.min(width, height) * (0.09 + state.bassSmooth * 0.14);
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 1.9);
  cg.addColorStop(0, `hsla(${state.hue}, 100%, 75%, ${0.42 + state.bassSmooth * 0.35})`);
  cg.addColorStop(0.45, `hsla(${(state.hue + 45) % 360}, 95%, 55%, 0.18)`);
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 1.9, 0, Math.PI * 2);
  ctx.fill();

  const positions: Array<{ x: number; y: number; hue: number; size: number; energy: number }> = [];

  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    const bin = freqData[i % Math.min(64, freqData.length)] / 255;

    p.x += p.vx * speedBoost;
    p.y += p.vy * speedBoost;

    if (p.x < -0.05) p.x = 1.05;
    if (p.x > 1.05) p.x = -0.05;
    if (p.y < -0.05) p.y = 1.05;
    if (p.y > 1.05) p.y = -0.05;

    positions.push({
      x: p.x * width,
      y: p.y * height,
      hue: (state.hue + p.hueShift) % 360,
      size: p.size + bin * 4.5,
      energy: bin,
    });
  }

  // Constellation links
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const dx = positions[i].x - positions[j].x;
      const dy = positions[i].y - positions[j].y;
      const dist = Math.hypot(dx, dy);
      if (dist < maxDist) {
        const a = (1 - dist / maxDist) * (0.28 + state.bassSmooth * 0.35);
        ctx.strokeStyle = `hsla(${positions[i].hue}, 90%, 70%, ${a})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(positions[i].x, positions[i].y);
        ctx.lineTo(positions[j].x, positions[j].y);
        ctx.stroke();
      }
    }
  }

  // Glowing orbs
  for (const pos of positions) {
    ctx.fillStyle = `hsla(${pos.hue}, 100%, ${65 + pos.energy * 25}%, 0.92)`;
    ctx.shadowColor = `hsla(${pos.hue}, 100%, 60%, 0.7)`;
    ctx.shadowBlur = pos.energy > 0.3 ? 12 : 4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, pos.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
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
  const bars = 40;
  const padX = Math.max(18, width * 0.06);
  const usableW = width - padX * 2;
  const step = usableW / bars;
  const barW = Math.max(3, step * 0.62);
  const maxHalfH = height * 0.36;

  // Horizon beam
  const beam = ctx.createLinearGradient(padX, cy, width - padX, cy);
  beam.addColorStop(0, 'rgba(255,255,255,0)');
  beam.addColorStop(0.5, `hsla(${state.hue}, 100%, 72%, ${0.5 + state.bassSmooth * 0.4})`);
  beam.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(padX, cy - 1, usableW, 2);

  // Spawn sparks on bass peaks
  if (isPlaying && state.bassSmooth > 0.42 && state.sparks.length < 48) {
    state.sparks.push({
      x: padX + Math.random() * usableW,
      y: cy + (Math.random() - 0.5) * 24,
      vy: (Math.random() > 0.5 ? -1 : 1) * (0.8 + Math.random() * 2.2),
      life: 1,
      size: 1.5 + Math.random() * 2.2,
      hue: (state.hue + Math.random() * 110) % 360,
    });
  }

  for (let i = 0; i < bars; i++) {
    // Symmetric center-out indexing so bass sits in the middle
    const distFromCenter = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
    const binIdx = Math.min(freqData.length - 1, Math.floor(distFromCenter * freqData.length * 0.68));
    const val = freqData[binIdx] / 255;
    const h = Math.max(4, Math.pow(val, 1.05) * maxHalfH);
    const x = padX + i * step + (step - barW) * 0.5;
    const hue = (state.hue + distFromCenter * 125) % 360;

    const grad = ctx.createLinearGradient(0, cy - h, 0, cy + h);
    grad.addColorStop(0, `hsla(${(hue + 50) % 360}, 100%, 75%, 0.96)`);
    grad.addColorStop(0.5, `hsla(${hue}, 96%, 56%, 0.95)`);
    grad.addColorStop(1, `hsla(${(hue + 100) % 360}, 100%, 62%, 0.78)`);

    ctx.fillStyle = grad;
    ctx.shadowColor = `hsla(${hue}, 100%, 60%, 0.45)`;
    ctx.shadowBlur = val > 0.35 ? 10 : 0;
    drawRoundedBar(ctx, x, cy - h, barW, h * 2, barW * 0.5);
  }
  ctx.shadowBlur = 0;

  // Update & draw sparks
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i];
    s.y += s.vy;
    s.life -= 0.018;
    if (s.life <= 0) {
      state.sparks.splice(i, 1);
      continue;
    }
    ctx.fillStyle = `hsla(${s.hue}, 100%, 78%, ${s.life})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
    ctx.fill();
  }
}
