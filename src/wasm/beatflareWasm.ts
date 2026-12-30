import { logger } from '../utils/logger';

/**
 * Self-contained WebAssembly (MVP 1.0) DSP, particle physics, and Party Mode confetti kernel.
 *
 * Linear memory layout (1 page = 65,536 bytes):
 * - 0     .. 511   : freqData (Uint8Array, max 512 bins)
 * - 512   .. 1023  : timeData (Uint8Array, max 512 samples)
 * - 1024  .. 1535  : spectrumBars output (Float32Array[128])
 * - 1536  .. 2047  : spectrumPeaks state (Float32Array[128])
 * - 2048  .. 4095  : starfield particles (64 * 8 f32 = [x, y, vx, vy, size, hueShift, alpha, energy])
 * - 4096  .. 7167  : packed constellation edges (up to 256 * 3 f32 = [idxA, idxB, alpha])
 * - 7168  .. 7679  : previous beat-flux bins (Float32Array[128])
 * - 8192  .. 12287 : party confetti state (128 * 8 f32 = [x, y, vx, vy, life, size, hue, rot])
 */
export const WASM_FREQ_OFFSET = 0;
export const WASM_TIME_OFFSET = 512;
export const WASM_BARS_OFFSET = 1024;
export const WASM_PEAKS_OFFSET = 1536;
export const WASM_PARTICLES_OFFSET = 2048;
export const WASM_EDGES_OFFSET = 4096;
export const WASM_PREV_BINS_OFFSET = 7168;
export const WASM_CONFETTI_OFFSET = 8192;

export const MAX_WASM_BARS = 128;
export const MAX_WASM_PARTICLES = 64;
export const MAX_WASM_EDGES = 240;
export const MAX_WASM_CONFETTI = 128;

// ---------------------------------------------------------------------------
// Minimal typed WebAssembly binary assembler (MVP spec, zero external tools)
// ---------------------------------------------------------------------------
const VAL = {
  i32: 0x7f,
  f32: 0x7d,
  void: 0x40,
} as const;

function writeUleb(out: number[], value: number): void {
  let v = value >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
}

function writeSleb(out: number[], value: number): void {
  let v = value | 0;
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
}

function writeF32(out: number[], value: number): void {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, value, true);
  const bytes = new Uint8Array(buf);
  out.push(bytes[0], bytes[1], bytes[2], bytes[3]);
}

function writeStr(out: number[], str: string): void {
  writeUleb(out, str.length);
  for (let i = 0; i < str.length; i++) {
    out.push(str.charCodeAt(i));
  }
}

function writeSection(out: number[], id: number, body: number[]): void {
  out.push(id);
  writeUleb(out, body.length);
  for (let i = 0; i < body.length; i++) out.push(body[i]);
}

class CodeEmitter {
  readonly code: number[] = [];

  block(type: number = VAL.void) {
    this.code.push(0x02, type);
  }
  loop(type: number = VAL.void) {
    this.code.push(0x03, type);
  }
  if(type: number = VAL.void) {
    this.code.push(0x04, type);
  }
  else() {
    this.code.push(0x05);
  }
  end() {
    this.code.push(0x0b);
  }
  br(depth: number) {
    this.code.push(0x0c);
    writeUleb(this.code, depth);
  }
  brIf(depth: number) {
    this.code.push(0x0d);
    writeUleb(this.code, depth);
  }
  ret() {
    this.code.push(0x0f);
  }
  localGet(idx: number) {
    this.code.push(0x20);
    writeUleb(this.code, idx);
  }
  localSet(idx: number) {
    this.code.push(0x21);
    writeUleb(this.code, idx);
  }
  localTee(idx: number) {
    this.code.push(0x22);
    writeUleb(this.code, idx);
  }
  i32Load8U(offset = 0) {
    this.code.push(0x2d, 0x00);
    writeUleb(this.code, offset);
  }
  f32Load(offset = 0) {
    this.code.push(0x2a, 0x02);
    writeUleb(this.code, offset);
  }
  f32Store(offset = 0) {
    this.code.push(0x38, 0x02);
    writeUleb(this.code, offset);
  }
  i32Const(val: number) {
    this.code.push(0x41);
    writeSleb(this.code, val);
  }
  f32Const(val: number) {
    this.code.push(0x43);
    writeF32(this.code, val);
  }
  i32LtS() {
    this.code.push(0x48);
  }
  i32GeS() {
    this.code.push(0x4e);
  }
  i32LeS() {
    this.code.push(0x4c);
  }
  i32Add() {
    this.code.push(0x6a);
  }
  i32Sub() {
    this.code.push(0x6b);
  }
  i32Mul() {
    this.code.push(0x6c);
  }
  i32Shl() {
    this.code.push(0x74);
  }
  f32Lt() {
    this.code.push(0x5d);
  }
  f32Gt() {
    this.code.push(0x5e);
  }
  f32Le() {
    this.code.push(0x5f);
  }
  f32Add() {
    this.code.push(0x92);
  }
  f32Sub() {
    this.code.push(0x93);
  }
  f32Mul() {
    this.code.push(0x94);
  }
  f32Div() {
    this.code.push(0x95);
  }
  f32Max() {
    this.code.push(0x97);
  }
  i32TruncF32S() {
    this.code.push(0xa8);
  }
  f32ConvertI32S() {
    this.code.push(0xb2);
  }
  f32ConvertI32U() {
    this.code.push(0xb3);
  }
}

function encodeFuncBody(locals: Array<[number, number]>, build: (e: CodeEmitter) => void): number[] {
  const e = new CodeEmitter();
  build(e);
  e.end();

  const body: number[] = [];
  writeUleb(body, locals.length);
  for (const [count, type] of locals) {
    writeUleb(body, count);
    body.push(type);
  }
  for (let i = 0; i < e.code.length; i++) body.push(e.code[i]);
  return body;
}

export function buildBeatflareWasmBinary(): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

  // Type section: 4 signatures
  // 0: (i32, i32, f32, f32, i32) -> f32         [computeSpectrum]
  // 1: (i32, f32, f32, f32, f32, i32) -> i32    [stepParticles]
  // 2: (i32) -> f32                             [computeBeatFlux]
  // 3: (i32, f32, f32, f32, f32) -> i32         [stepConfetti]
  const typeSec: number[] = [];
  writeUleb(typeSec, 4);
  typeSec.push(0x60, 5, VAL.i32, VAL.i32, VAL.f32, VAL.f32, VAL.i32, 1, VAL.f32);
  typeSec.push(0x60, 6, VAL.i32, VAL.f32, VAL.f32, VAL.f32, VAL.f32, VAL.i32, 1, VAL.i32);
  typeSec.push(0x60, 1, VAL.i32, 1, VAL.f32);
  typeSec.push(0x60, 5, VAL.i32, VAL.f32, VAL.f32, VAL.f32, VAL.f32, 1, VAL.i32);
  writeSection(bytes, 1, typeSec);

  // Import section: env.mem (initial 1 page)
  const importSec: number[] = [];
  writeUleb(importSec, 1);
  writeStr(importSec, 'env');
  writeStr(importSec, 'mem');
  importSec.push(0x02, 0x00, 0x01); // memory, min=1 page
  writeSection(bytes, 2, importSec);

  // Function section: map functions -> types 0,1,2,3
  const funcSec: number[] = [4, 0, 1, 2, 3];
  writeSection(bytes, 3, funcSec);

  // Export section
  const exports: Array<[string, number]> = [
    ['computeSpectrum', 0],
    ['stepParticles', 1],
    ['computeBeatFlux', 2],
    ['stepConfetti', 3],
  ];
  const exportSec: number[] = [];
  writeUleb(exportSec, exports.length);
  for (const [name, idx] of exports) {
    writeStr(exportSec, name);
    exportSec.push(0x00);
    writeUleb(exportSec, idx);
  }
  writeSection(bytes, 7, exportSec);

  // -------------------------------------------------------------------------
  // Func 0: computeSpectrum(freqCount, barCount, maxH, decay, bassBins) -> bassNorm
  // Params: 0=freqCount, 1=barCount, 2=maxH, 3=decay, 4=bassBins
  // Locals: 5..8=i32 (i, bCount, binIdx, nextIdx), 9..13=f32 (bassSum, val, barH, peakAddr/unused->use i32, binSpan)
  // Let's keep all i32 locals grouped, then f32 locals grouped cleanly:
  // i32 locals: 5=i, 6=bCount, 7=binIdx, 8=nextIdx, 9=outAddr
  // f32 locals: 10=bassSum, 11=val, 12=barH, 13=binSpan, 14=oldPeak
  // -------------------------------------------------------------------------
  const fn0 = encodeFuncBody(
    [
      [5, VAL.i32],
      [5, VAL.f32],
    ],
    (e) => {
      // if freqCount <= 0 || barCount <= 0 return 0
      e.localGet(0);
      e.i32Const(1);
      e.i32LtS();
      e.if();
      e.f32Const(0);
      e.ret();
      e.end();

      // bCount = min(bassBins, freqCount)
      e.localGet(4);
      e.localGet(0);
      e.i32LtS();
      e.if(VAL.i32);
      e.localGet(4);
      e.else();
      e.localGet(0);
      e.end();
      e.localSet(6);

      // Sum bass bins 0..bCount
      e.f32Const(0);
      e.localSet(10);
      e.i32Const(0);
      e.localSet(5);
      e.block();
      e.loop();
      e.localGet(5);
      e.localGet(6);
      e.i32GeS();
      e.brIf(1);

      e.localGet(10);
      e.localGet(5);
      e.i32Load8U(WASM_FREQ_OFFSET);
      e.f32ConvertI32U();
      e.f32Add();
      e.localSet(10);

      e.localGet(5);
      e.i32Const(1);
      e.i32Add();
      e.localSet(5);
      e.br(0);
      e.end();
      e.end();

      // binSpan = (freqCount * 0.78) / barCount
      e.localGet(0);
      e.f32ConvertI32S();
      e.f32Const(0.78);
      e.f32Mul();
      e.localGet(1);
      e.f32ConvertI32S();
      e.f32Div();
      e.localSet(13);

      // Loop bars 0..barCount
      e.i32Const(0);
      e.localSet(5);
      e.block();
      e.loop();
      e.localGet(5);
      e.localGet(1);
      e.i32GeS();
      e.brIf(1);

      // binIdx = trunc(i * binSpan)
      e.localGet(5);
      e.f32ConvertI32S();
      e.localGet(13);
      e.f32Mul();
      e.i32TruncF32S();
      e.localTee(7);
      e.localGet(0);
      e.i32Const(1);
      e.i32Sub();
      e.i32GeS();
      e.if();
      e.localGet(0);
      e.i32Const(1);
      e.i32Sub();
      e.localSet(7);
      e.end();

      // nextIdx = min(binIdx + 1, freqCount - 1)
      e.localGet(7);
      e.i32Const(1);
      e.i32Add();
      e.localTee(8);
      e.localGet(0);
      e.i32GeS();
      e.if();
      e.localGet(7);
      e.localSet(8);
      e.end();

      // val = ((freq[binIdx] + freq[nextIdx]) * 0.5) / 255.0
      e.localGet(7);
      e.i32Load8U(WASM_FREQ_OFFSET);
      e.f32ConvertI32U();
      e.localGet(8);
      e.i32Load8U(WASM_FREQ_OFFSET);
      e.f32ConvertI32U();
      e.f32Add();
      e.f32Const(0.5 / 255.0);
      e.f32Mul();
      // smooth contrast curve: val * (0.78 + 0.22 * val)
      e.localTee(11);
      e.f32Const(0.22);
      e.f32Mul();
      e.f32Const(0.78);
      e.f32Add();
      e.localGet(11);
      e.f32Mul();
      e.localGet(2);
      e.f32Mul();
      e.f32Const(5.0);
      e.f32Max();
      e.localSet(12); // barH

      // outAddr = i * 4
      e.localGet(5);
      e.i32Const(2);
      e.i32Shl();
      e.localTee(9);
      e.localGet(12);
      e.f32Store(WASM_BARS_OFFSET);

      // peak[i] = max(barH, peak[i] - decay)
      e.localGet(9);
      e.localGet(9);
      e.f32Load(WASM_PEAKS_OFFSET);
      e.localGet(3);
      e.f32Sub();
      e.localGet(12);
      e.f32Max();
      e.f32Store(WASM_PEAKS_OFFSET);

      e.localGet(5);
      e.i32Const(1);
      e.i32Add();
      e.localSet(5);
      e.br(0);
      e.end();
      e.end();

      // return bassSum / (bCount * 255.0)
      e.localGet(10);
      e.localGet(6);
      e.f32ConvertI32S();
      e.f32Const(255.0);
      e.f32Mul();
      e.f32Div();
    }
  );

  // -------------------------------------------------------------------------
  // Func 1: stepParticles(count, speedBoost, width, height, maxDistSq, maxEdges) -> edgeCount
  // Params: 0=count, 1=speedBoost, 2=width, 3=height, 4=maxDistSq, 5=maxEdges
  // i32 locals: 6=i, 7=j, 8=addrI, 9=addrJ, 10=edgeCount, 11=edgeAddr
  // f32 locals: 12=x, 13=y, 14=dx, 15=dy, 16=distSq
  // -------------------------------------------------------------------------
  const fn1 = encodeFuncBody(
    [
      [6, VAL.i32],
      [5, VAL.f32],
    ],
    (e) => {
      // Phase 1: integrate particle positions & wrap
      e.i32Const(0);
      e.localSet(6);
      e.block();
      e.loop();
      e.localGet(6);
      e.localGet(0);
      e.i32GeS();
      e.brIf(1);

      e.localGet(6);
      e.i32Const(5);
      e.i32Shl();
      e.i32Const(WASM_PARTICLES_OFFSET);
      e.i32Add();
      e.localSet(8);

      // x = p.x + p.vx * speedBoost
      e.localGet(8);
      e.f32Load(0);
      e.localGet(8);
      e.f32Load(8);
      e.localGet(1);
      e.f32Mul();
      e.f32Add();
      e.localTee(12);
      e.f32Const(-0.04);
      e.f32Lt();
      e.if();
      e.f32Const(1.04);
      e.localSet(12);
      e.else();
      e.localGet(12);
      e.f32Const(1.04);
      e.f32Gt();
      e.if();
      e.f32Const(-0.04);
      e.localSet(12);
      e.end();
      e.end();
      e.localGet(8);
      e.localGet(12);
      e.f32Store(0);

      // y = p.y + p.vy * speedBoost
      e.localGet(8);
      e.f32Load(4);
      e.localGet(8);
      e.f32Load(12);
      e.localGet(1);
      e.f32Mul();
      e.f32Add();
      e.localTee(13);
      e.f32Const(-0.04);
      e.f32Lt();
      e.if();
      e.f32Const(1.04);
      e.localSet(13);
      e.else();
      e.localGet(13);
      e.f32Const(1.04);
      e.f32Gt();
      e.if();
      e.f32Const(-0.04);
      e.localSet(13);
      e.end();
      e.end();
      e.localGet(8);
      e.localGet(13);
      e.f32Store(4);

      e.localGet(6);
      e.i32Const(1);
      e.i32Add();
      e.localSet(6);
      e.br(0);
      e.end();
      e.end();

      // Phase 2: O(N^2) spatial distance culling -> EDGES_OFFSET
      e.i32Const(0);
      e.localSet(10); // edgeCount = 0
      e.i32Const(0);
      e.localSet(6); // i = 0

      e.block();
      e.loop();
      e.localGet(6);
      e.localGet(0);
      e.i32GeS();
      e.brIf(1);
      e.localGet(10);
      e.localGet(5);
      e.i32GeS();
      e.brIf(1);

      e.localGet(6);
      e.i32Const(5);
      e.i32Shl();
      e.i32Const(WASM_PARTICLES_OFFSET);
      e.i32Add();
      e.localTee(8);
      e.f32Load(0);
      e.localGet(2);
      e.f32Mul();
      e.localSet(12); // x_px

      e.localGet(8);
      e.f32Load(4);
      e.localGet(3);
      e.f32Mul();
      e.localSet(13); // y_px

      e.localGet(6);
      e.i32Const(1);
      e.i32Add();
      e.localSet(7); // j = i + 1

      e.block();
      e.loop();
      e.localGet(7);
      e.localGet(0);
      e.i32GeS();
      e.brIf(1);
      e.localGet(10);
      e.localGet(5);
      e.i32GeS();
      e.brIf(1);

      e.localGet(7);
      e.i32Const(5);
      e.i32Shl();
      e.i32Const(WASM_PARTICLES_OFFSET);
      e.i32Add();
      e.localSet(9);

      // dx = x_px - p[j].x * width
      e.localGet(12);
      e.localGet(9);
      e.f32Load(0);
      e.localGet(2);
      e.f32Mul();
      e.f32Sub();
      e.localSet(14);

      // dy = y_px - p[j].y * height
      e.localGet(13);
      e.localGet(9);
      e.f32Load(4);
      e.localGet(3);
      e.f32Mul();
      e.f32Sub();
      e.localSet(15);

      // distSq = dx*dx + dy*dy
      e.localGet(14);
      e.localGet(14);
      e.f32Mul();
      e.localGet(15);
      e.localGet(15);
      e.f32Mul();
      e.f32Add();
      e.localTee(16);
      e.localGet(4);
      e.f32Lt();
      e.if();
      // edgeAddr = EDGES_OFFSET + edgeCount * 12
      e.localGet(10);
      e.i32Const(12);
      e.i32Mul();
      e.i32Const(WASM_EDGES_OFFSET);
      e.i32Add();
      e.localTee(11);
      e.localGet(6);
      e.f32ConvertI32S();
      e.f32Store(0);

      e.localGet(11);
      e.localGet(7);
      e.f32ConvertI32S();
      e.f32Store(4);

      // alpha = 1.0 - distSq / maxDistSq
      e.localGet(11);
      e.f32Const(1.0);
      e.localGet(16);
      e.localGet(4);
      e.f32Div();
      e.f32Sub();
      e.f32Store(8);

      e.localGet(10);
      e.i32Const(1);
      e.i32Add();
      e.localSet(10);
      e.end();

      e.localGet(7);
      e.i32Const(1);
      e.i32Add();
      e.localSet(7);
      e.br(0);
      e.end();
      e.end();

      e.localGet(6);
      e.i32Const(1);
      e.i32Add();
      e.localSet(6);
      e.br(0);
      e.end();
      e.end();

      e.localGet(10);
    }
  );

  // -------------------------------------------------------------------------
  // Func 2: computeBeatFlux(binCount) -> weighted energy + positive spectral flux [0..~2]
  // Params: 0=binCount
  // i32 locals: 1=i, 2=addr
  // f32 locals: 3=energySum, 4=fluxSum, 5=cur, 6=diff
  // -------------------------------------------------------------------------
  const fn2 = encodeFuncBody(
    [
      [2, VAL.i32],
      [4, VAL.f32],
    ],
    (e) => {
      e.localGet(0);
      e.i32Const(1);
      e.i32LtS();
      e.if();
      e.f32Const(0);
      e.ret();
      e.end();

      e.f32Const(0);
      e.localSet(3);
      e.f32Const(0);
      e.localSet(4);
      e.i32Const(0);
      e.localSet(1);

      e.block();
      e.loop();
      e.localGet(1);
      e.localGet(0);
      e.i32GeS();
      e.brIf(1);

      e.localGet(1);
      e.i32Load8U(WASM_FREQ_OFFSET);
      e.f32ConvertI32U();
      e.f32Const(1.0 / 255.0);
      e.f32Mul();
      e.localSet(5); // cur

      e.localGet(1);
      e.i32Const(2);
      e.i32Shl();
      e.localTee(2);
      e.f32Load(WASM_PREV_BINS_OFFSET);
      e.localSet(6); // prev

      // store cur into prevBins
      e.localGet(2);
      e.localGet(5);
      e.f32Store(WASM_PREV_BINS_OFFSET);

      // energySum += cur
      e.localGet(3);
      e.localGet(5);
      e.f32Add();
      e.localSet(3);

      // fluxSum += max(0, cur - prev)
      e.localGet(4);
      e.localGet(5);
      e.localGet(6);
      e.f32Sub();
      e.f32Const(0);
      e.f32Max();
      e.f32Add();
      e.localSet(4);

      e.localGet(1);
      e.i32Const(1);
      e.i32Add();
      e.localSet(1);
      e.br(0);
      e.end();
      e.end();

      // (energySum * 0.6 + fluxSum * 1.4) / binCount
      e.localGet(3);
      e.f32Const(0.6);
      e.f32Mul();
      e.localGet(4);
      e.f32Const(1.4);
      e.f32Mul();
      e.f32Add();
      e.localGet(0);
      e.f32ConvertI32S();
      e.f32Div();
    }
  );

  // -------------------------------------------------------------------------
  // Func 3: stepConfetti(count, dt, width, height, gravity) -> activeCount
  // Params: 0=count, 1=dt, 2=width, 3=height, 4=gravity
  // i32 locals: 5=i, 6=addrI, 7=addrLast
  // f32 locals: 8=x, 9=y, 10=vx, 11=vy, 12=life
  // -------------------------------------------------------------------------
  const fn3 = encodeFuncBody(
    [
      [3, VAL.i32],
      [5, VAL.f32],
    ],
    (e) => {
      e.i32Const(0);
      e.localSet(5);

      e.block();
      e.loop();
      e.localGet(5);
      e.localGet(0);
      e.i32GeS();
      e.brIf(1);

      e.localGet(5);
      e.i32Const(5);
      e.i32Shl();
      e.i32Const(WASM_CONFETTI_OFFSET);
      e.i32Add();
      e.localSet(6);

      // life -= dt * 0.6
      e.localGet(6);
      e.f32Load(16);
      e.localGet(1);
      e.f32Const(0.6);
      e.f32Mul();
      e.f32Sub();
      e.localTee(12);

      // Check dead: life <= 0
      e.f32Const(0);
      e.f32Le();
      e.if();
      // Swap with last
      e.localGet(0);
      e.i32Const(1);
      e.i32Sub();
      e.localSet(0);

      e.localGet(5);
      e.localGet(0);
      e.i32LtS();
      e.if();
      e.localGet(0);
      e.i32Const(5);
      e.i32Shl();
      e.i32Const(WASM_CONFETTI_OFFSET);
      e.i32Add();
      e.localSet(7);

      // Copy 8 floats (32 bytes)
      for (let off = 0; off < 32; off += 4) {
        e.localGet(6);
        e.localGet(7);
        e.f32Load(off);
        e.f32Store(off);
      }
      e.end();
      e.else();
      // Alive: integrate physics
      e.localGet(6);
      e.f32Load(12);
      e.localGet(4);
      e.localGet(1);
      e.f32Mul();
      e.f32Add();
      e.localSet(11); // vy += gravity * dt

      e.localGet(6);
      e.f32Load(8);
      e.f32Const(0.992);
      e.f32Mul();
      e.localSet(10); // vx *= 0.992

      e.localGet(6);
      e.f32Load(0);
      e.localGet(10);
      e.localGet(1);
      e.f32Mul();
      e.f32Add();
      e.localSet(8); // x

      e.localGet(6);
      e.f32Load(4);
      e.localGet(11);
      e.localGet(1);
      e.f32Mul();
      e.f32Add();
      e.localSet(9); // y

      // y > height + 30 || x < -40 || x > width + 40 -> expire on next step
      e.localGet(9);
      e.localGet(3);
      e.f32Const(30);
      e.f32Add();
      e.f32Gt();
      e.if();
      e.f32Const(0);
      e.localSet(12);
      e.end();

      e.localGet(6);
      e.localGet(8);
      e.f32Store(0);
      e.localGet(6);
      e.localGet(9);
      e.f32Store(4);
      e.localGet(6);
      e.localGet(10);
      e.f32Store(8);
      e.localGet(6);
      e.localGet(11);
      e.f32Store(12);
      e.localGet(6);
      e.localGet(12);
      e.f32Store(16);

      // rot += dt * 4.5
      e.localGet(6);
      e.localGet(6);
      e.f32Load(28);
      e.localGet(1);
      e.f32Const(4.5);
      e.f32Mul();
      e.f32Add();
      e.f32Store(28);

      e.localGet(5);
      e.i32Const(1);
      e.i32Add();
      e.localSet(5);
      e.end();

      e.br(0);
      e.end();
      e.end();

      e.localGet(0);
    }
  );

  // Code section
  const codeSec: number[] = [];
  const bodies = [fn0, fn1, fn2, fn3];
  writeUleb(codeSec, bodies.length);
  for (const body of bodies) {
    writeUleb(codeSec, body.length);
    for (let i = 0; i < body.length; i++) codeSec.push(body[i]);
  }
  writeSection(bytes, 10, codeSec);

  const out = new Uint8Array(new ArrayBuffer(bytes.length));
  out.set(bytes);
  return out;
}

interface WasmExports {
  computeSpectrum(
    freqCount: number,
    barCount: number,
    maxH: number,
    decay: number,
    bassBins: number
  ): number;
  stepParticles(
    count: number,
    speedBoost: number,
    width: number,
    height: number,
    maxDistSq: number,
    maxEdges: number
  ): number;
  computeBeatFlux(binCount: number): number;
  stepConfetti(
    count: number,
    dt: number,
    width: number,
    height: number,
    gravity: number
  ): number;
}

export class BeatflareWasmEngine {
  readonly isWasmBacked: boolean;
  readonly memory: WebAssembly.Memory | null;
  readonly buffer: ArrayBuffer;
  readonly freqView: Uint8Array;
  readonly timeView: Uint8Array;
  readonly barsView: Float32Array;
  readonly peaksView: Float32Array;
  readonly particlesView: Float32Array;
  readonly edgesView: Float32Array;
  readonly prevBinsView: Float32Array;
  readonly confettiView: Float32Array;

  private readonly exports: WasmExports | null;

  private constructor(
    memory: WebAssembly.Memory | null,
    exports: WasmExports | null
  ) {
    this.isWasmBacked = Boolean(exports);
    this.memory = memory;
    this.exports = exports;
    this.buffer = memory ? memory.buffer : new ArrayBuffer(65536);
    this.freqView = new Uint8Array(this.buffer, WASM_FREQ_OFFSET, 512);
    this.timeView = new Uint8Array(this.buffer, WASM_TIME_OFFSET, 512);
    this.barsView = new Float32Array(this.buffer, WASM_BARS_OFFSET, MAX_WASM_BARS);
    this.peaksView = new Float32Array(this.buffer, WASM_PEAKS_OFFSET, MAX_WASM_BARS);
    this.particlesView = new Float32Array(
      this.buffer,
      WASM_PARTICLES_OFFSET,
      MAX_WASM_PARTICLES * 8
    );
    this.edgesView = new Float32Array(this.buffer, WASM_EDGES_OFFSET, MAX_WASM_EDGES * 3);
    this.prevBinsView = new Float32Array(this.buffer, WASM_PREV_BINS_OFFSET, 128);
    this.confettiView = new Float32Array(
      this.buffer,
      WASM_CONFETTI_OFFSET,
      MAX_WASM_CONFETTI * 8
    );
  }

  static createSync(): BeatflareWasmEngine {
    try {
      if (typeof WebAssembly !== 'undefined') {
        const memory = new WebAssembly.Memory({ initial: 1, maximum: 1 });
        const wasmBytes = buildBeatflareWasmBinary();
        if (WebAssembly.validate(wasmBytes)) {
          const mod = new WebAssembly.Module(wasmBytes.buffer);
          const inst = new WebAssembly.Instance(mod, { env: { mem: memory } });
          return new BeatflareWasmEngine(
            memory,
            inst.exports as unknown as WasmExports
          );
        }
      }
    } catch (err) {
      logger.warn('WasmEngine', 'Falling back to typed-array DSP kernels', err);
    }
    return new BeatflareWasmEngine(null, null);
  }

  writeFreqData(src: Uint8Array): number {
    const count = Math.min(src.length, 512);
    this.freqView.set(count === src.length ? src : src.subarray(0, count), 0);
    return count;
  }

  computeSpectrum(
    freqCount: number,
    barCount: number,
    maxH: number,
    decay: number,
    bassBins = 10
  ): number {
    const clampedBars = Math.max(1, Math.min(MAX_WASM_BARS, barCount));
    if (this.exports) {
      return this.exports.computeSpectrum(
        freqCount,
        clampedBars,
        maxH,
        decay,
        bassBins
      );
    }

    // Pure typed-array fallback
    if (freqCount <= 0) return 0;
    const bCount = Math.min(bassBins, freqCount);
    let bassSum = 0;
    for (let i = 0; i < bCount; i++) bassSum += this.freqView[i];

    const binSpan = (freqCount * 0.78) / clampedBars;
    for (let i = 0; i < clampedBars; i++) {
      const binIdx = Math.min(freqCount - 1, Math.floor(i * binSpan));
      const nextIdx = Math.min(freqCount - 1, binIdx + 1);
      const val = ((this.freqView[binIdx] + this.freqView[nextIdx]) * 0.5) / 255;
      const barH = Math.max(5, val * (0.78 + 0.22 * val) * maxH);
      this.barsView[i] = barH;
      this.peaksView[i] = Math.max(barH, this.peaksView[i] - decay);
    }
    return bassSum / (bCount * 255);
  }

  stepParticles(
    count: number,
    speedBoost: number,
    width: number,
    height: number,
    maxDistSq: number,
    maxEdges = MAX_WASM_EDGES
  ): number {
    const clampedCount = Math.max(0, Math.min(MAX_WASM_PARTICLES, count));
    const clampedEdges = Math.max(0, Math.min(MAX_WASM_EDGES, maxEdges));
    if (this.exports) {
      return this.exports.stepParticles(
        clampedCount,
        speedBoost,
        width,
        height,
        maxDistSq,
        clampedEdges
      );
    }

    for (let i = 0; i < clampedCount; i++) {
      const base = i * 8;
      let x = this.particlesView[base] + this.particlesView[base + 2] * speedBoost;
      if (x < -0.04) x = 1.04;
      else if (x > 1.04) x = -0.04;
      this.particlesView[base] = x;

      let y = this.particlesView[base + 1] + this.particlesView[base + 3] * speedBoost;
      if (y < -0.04) y = 1.04;
      else if (y > 1.04) y = -0.04;
      this.particlesView[base + 1] = y;
    }

    let edgeCount = 0;
    for (let i = 0; i < clampedCount && edgeCount < clampedEdges; i++) {
      const xi = this.particlesView[i * 8] * width;
      const yi = this.particlesView[i * 8 + 1] * height;
      for (let j = i + 1; j < clampedCount && edgeCount < clampedEdges; j++) {
        const dx = xi - this.particlesView[j * 8] * width;
        const dy = yi - this.particlesView[j * 8 + 1] * height;
        const distSq = dx * dx + dy * dy;
        if (distSq < maxDistSq) {
          const out = edgeCount * 3;
          this.edgesView[out] = i;
          this.edgesView[out + 1] = j;
          this.edgesView[out + 2] = 1 - distSq / maxDistSq;
          edgeCount++;
        }
      }
    }
    return edgeCount;
  }

  computeBeatFlux(binCount: number): number {
    const clamped = Math.max(0, Math.min(128, binCount));
    if (this.exports) {
      return this.exports.computeBeatFlux(clamped);
    }
    if (clamped <= 0) return 0;
    let energySum = 0;
    let fluxSum = 0;
    for (let i = 0; i < clamped; i++) {
      const cur = this.freqView[i] / 255;
      const prev = this.prevBinsView[i];
      this.prevBinsView[i] = cur;
      energySum += cur;
      if (cur > prev) fluxSum += cur - prev;
    }
    return (energySum * 0.6 + fluxSum * 1.4) / clamped;
  }

  stepConfetti(
    count: number,
    dt: number,
    width: number,
    height: number,
    gravity = 380
  ): number {
    const clamped = Math.max(0, Math.min(MAX_WASM_CONFETTI, count));
    if (this.exports) {
      return this.exports.stepConfetti(clamped, dt, width, height, gravity);
    }
    let active = clamped;
    let i = 0;
    while (i < active) {
      const base = i * 8;
      let life = this.confettiView[base + 4] - dt * 0.6;
      if (life <= 0) {
        active--;
        if (i < active) {
          const last = active * 8;
          for (let k = 0; k < 8; k++) {
            this.confettiView[base + k] = this.confettiView[last + k];
          }
        }
      } else {
        const vy = this.confettiView[base + 3] + gravity * dt;
        const vx = this.confettiView[base + 2] * 0.992;
        const x = this.confettiView[base] + vx * dt;
        const y = this.confettiView[base + 1] + vy * dt;
        if (y > height + 30) life = 0;
        this.confettiView[base] = x;
        this.confettiView[base + 1] = y;
        this.confettiView[base + 2] = vx;
        this.confettiView[base + 3] = vy;
        this.confettiView[base + 4] = life;
        this.confettiView[base + 7] += dt * 4.5;
        i++;
      }
    }
    return active;
  }
}

let sharedEngine: BeatflareWasmEngine | null = null;

export function getBeatflareWasm(): BeatflareWasmEngine {
  if (!sharedEngine) {
    sharedEngine = BeatflareWasmEngine.createSync();
  }
  return sharedEngine;
}
