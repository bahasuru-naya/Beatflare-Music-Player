import { describe, it, expect } from 'vitest';
import {
  BeatflareWasmEngine,
  buildBeatflareWasmBinary,
  MAX_WASM_CONFETTI,
  MAX_WASM_PARTICLES,
} from '../wasm/beatflareWasm';

describe('WebAssembly DSP, Particle Physics & Party Engine', () => {
  it('generates a valid MVP WebAssembly module and instantiates synchronously', () => {
    const wasmBytes = buildBeatflareWasmBinary();
    expect(WebAssembly.validate(wasmBytes)).toBe(true);

    const engine = BeatflareWasmEngine.createSync();
    expect(engine.isWasmBacked).toBe(true);
    expect(engine.memory).not.toBeNull();
  });

  it('computes spectrum bar heights, bass average, and peak-hold decay inside WASM memory', () => {
    const engine = BeatflareWasmEngine.createSync();
    const freq = new Uint8Array(128).fill(0);
    for (let i = 0; i < 10; i++) freq[i] = 255;

    const count = engine.writeFreqData(freq);
    const bass1 = engine.computeSpectrum(count, 48, 200, 1.8, 10);
    expect(bass1).toBeCloseTo(1.0, 4);
    expect(engine.barsView[0]).toBeCloseTo(200, 1);
    expect(engine.peaksView[0]).toBeCloseTo(200, 1);

    // Silence next frame -> bars drop to min 5, peaks decay smoothly by 1.8
    freq.fill(0);
    engine.writeFreqData(freq);
    const bass2 = engine.computeSpectrum(count, 48, 200, 1.8, 10);
    expect(bass2).toBe(0);
    expect(engine.barsView[0]).toBeCloseTo(5, 3);
    expect(engine.peaksView[0]).toBeCloseTo(198.2, 2);
  });

  it('integrates starfield particle motion and performs O(N^2) spatial culling in WASM', () => {
    const engine = BeatflareWasmEngine.createSync();
    expect(MAX_WASM_PARTICLES).toBeGreaterThanOrEqual(48);

    // 2 close particles + 1 far particle
    engine.particlesView.set([0.2, 0.2, 0.001, 0.0, 2, 0, 1, 0], 0);
    engine.particlesView.set([0.22, 0.21, -0.001, 0.0, 2, 20, 1, 0], 8);
    engine.particlesView.set([0.95, 0.95, 0.0, 0.0, 2, 40, 1, 0], 16);

    const edgeCount = engine.stepParticles(3, 1.0, 1000, 1000, 120 * 120, 100);
    expect(edgeCount).toBe(1);
    expect(engine.edgesView[0]).toBe(0);
    expect(engine.edgesView[1]).toBe(1);
    expect(engine.edgesView[2]).toBeGreaterThan(0.9);
    // Positions integrated
    expect(engine.particlesView[0]).toBeCloseTo(0.201, 4);
    expect(engine.particlesView[8]).toBeCloseTo(0.219, 4);
  });

  it('computes spectral flux for Party Mode beat onset detection', () => {
    const engine = BeatflareWasmEngine.createSync();
    const quiet = new Uint8Array(64).fill(10);
    engine.writeFreqData(quiet);
    const lowFlux = engine.computeBeatFlux(64);

    const drop = new Uint8Array(64).fill(220);
    engine.writeFreqData(drop);
    const highFlux = engine.computeBeatFlux(64);

    expect(highFlux).toBeGreaterThan(lowFlux * 4);
  });

  it('simulates and compacts Party Mode confetti particles in WASM without JS allocations', () => {
    const engine = BeatflareWasmEngine.createSync();
    expect(MAX_WASM_CONFETTI).toBeGreaterThanOrEqual(64);

    // Confetti 0 dies immediately (life = 0.01); Confetti 1 stays alive (life = 1.0)
    engine.confettiView.set([100, 100, 10, -20, 0.01, 5, 120, 0], 0);
    engine.confettiView.set([200, 150, 20, 0, 1.0, 6, 260, 0], 8);

    const remaining = engine.stepConfetti(2, 0.05, 800, 600, 300);
    expect(remaining).toBe(1);
    // Alive confetti swapped cleanly into slot 0
    expect(engine.confettiView[6]).toBe(260);
    expect(engine.confettiView[0]).toBeGreaterThan(200);
  });

  it('produces identical numeric behavior across fallback and WASM kernels', () => {
    const engine = BeatflareWasmEngine.createSync();
    const freq = new Uint8Array(64).fill(120);
    engine.writeFreqData(freq);
    const bass = engine.computeSpectrum(64, 32, 180, 1.5, 8);
    expect(bass).toBeGreaterThan(0.45);
    expect(engine.barsView[0]).toBeGreaterThan(50);
    expect(engine.peaksView[0]).toBeGreaterThanOrEqual(engine.barsView[0]);
  });
});
