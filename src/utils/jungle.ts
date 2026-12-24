// TypeScript port of Google's Jungle pitch shifter (originally in js/jungle.js)

const DELAY_TIME = 0.1;
const FADE_TIME = 0.05;
const BUFFER_TIME = 0.1;

function createFadeBuffer(context: AudioContext, activeTime: number, fadeTime: number): AudioBuffer {
  const length1 = Math.floor(activeTime * context.sampleRate);
  const length2 = Math.floor((activeTime - 2 * fadeTime) * context.sampleRate);
  const length = length1 + length2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const p = buffer.getChannelData(0);

  const fadeLength = fadeTime * context.sampleRate;
  const fadeIndex1 = fadeLength;
  const fadeIndex2 = length1 - fadeLength;

  for (let i = 0; i < length1; i++) {
    let value: number;
    if (i < fadeIndex1) {
      value = Math.sqrt(i / fadeLength);
    } else if (i >= fadeIndex2) {
      value = Math.sqrt(Math.max(0, 1 - (i - fadeIndex2) / fadeLength));
    } else {
      value = 1;
    }
    p[i] = value;
  }

  for (let i = length1; i < length; i++) {
    p[i] = 0;
  }

  return buffer;
}

function createDelayTimeBuffer(
  context: AudioContext,
  activeTime: number,
  fadeTime: number,
  shiftUp: boolean
): AudioBuffer {
  const length1 = Math.floor(activeTime * context.sampleRate);
  const length2 = Math.floor((activeTime - 2 * fadeTime) * context.sampleRate);
  const length = length1 + length2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const p = buffer.getChannelData(0);

  for (let i = 0; i < length1; i++) {
    p[i] = shiftUp ? (length1 - i) / length : i / length1;
  }

  for (let i = length1; i < length; i++) {
    p[i] = 0;
  }

  return buffer;
}

const SEMITONE_UP_MAP: Record<number, number> = {
  0: 0,
  1: 0.15,
  2: 0.2396498469723199,
  3: 0.3392416223392665,
  4: 0.5240613184290452,
  5: 0.6938443526464626,
  6: 0.8531707712586548,
  7: 1.0062309336345026,
  8: 1.1572897600301169,
  9: 1.3572897600301168,
  10: 1.5356230933634503,
  11: 1.7056230933634502,
  12: 2,
};

export class Jungle {
  context: AudioContext;
  input: GainNode;
  output: GainNode;
  private mod1Gain: GainNode;
  private mod2Gain: GainNode;
  private mod3Gain: GainNode;
  private mod4Gain: GainNode;
  private modGain1: GainNode;
  private modGain2: GainNode;

  constructor(context: AudioContext) {
    this.context = context;
    this.input = context.createGain();
    this.output = context.createGain();

    const mod1 = context.createBufferSource();
    const mod2 = context.createBufferSource();
    const mod3 = context.createBufferSource();
    const mod4 = context.createBufferSource();

    const shiftDownBuffer = createDelayTimeBuffer(context, BUFFER_TIME, FADE_TIME, false);
    const shiftUpBuffer = createDelayTimeBuffer(context, BUFFER_TIME, FADE_TIME, true);

    mod1.buffer = shiftDownBuffer;
    mod2.buffer = shiftDownBuffer;
    mod3.buffer = shiftUpBuffer;
    mod4.buffer = shiftUpBuffer;
    mod1.loop = true;
    mod2.loop = true;
    mod3.loop = true;
    mod4.loop = true;

    this.mod1Gain = context.createGain();
    this.mod2Gain = context.createGain();
    this.mod3Gain = context.createGain();
    this.mod4Gain = context.createGain();
    this.mod3Gain.gain.value = 0;
    this.mod4Gain.gain.value = 0;

    mod1.connect(this.mod1Gain);
    mod2.connect(this.mod2Gain);
    mod3.connect(this.mod3Gain);
    mod4.connect(this.mod4Gain);

    this.modGain1 = context.createGain();
    this.modGain2 = context.createGain();

    const delay1 = context.createDelay();
    const delay2 = context.createDelay();

    this.mod1Gain.connect(this.modGain1);
    this.mod2Gain.connect(this.modGain2);
    this.mod3Gain.connect(this.modGain1);
    this.mod4Gain.connect(this.modGain2);
    this.modGain1.connect(delay1.delayTime);
    this.modGain2.connect(delay2.delayTime);

    const fade1 = context.createBufferSource();
    const fade2 = context.createBufferSource();
    const fadeBuffer = createFadeBuffer(context, BUFFER_TIME, FADE_TIME);
    fade1.buffer = fadeBuffer;
    fade2.buffer = fadeBuffer;
    fade1.loop = true;
    fade2.loop = true;

    const mix1 = context.createGain();
    const mix2 = context.createGain();
    mix1.gain.value = 0;
    mix2.gain.value = 0;

    fade1.connect(mix1.gain);
    fade2.connect(mix2.gain);

    this.input.connect(delay1);
    this.input.connect(delay2);
    delay1.connect(mix1);
    delay2.connect(mix2);
    mix1.connect(this.output);
    mix2.connect(this.output);

    const t = context.currentTime + 0.05;
    const t2 = t + BUFFER_TIME - FADE_TIME;
    mod1.start(t);
    mod2.start(t2);
    mod3.start(t);
    mod4.start(t2);
    fade1.start(t);
    fade2.start(t2);

    this.setDelay(DELAY_TIME);
  }

  setDelay(delayTime: number) {
    this.modGain1.gain.setTargetAtTime(0.5 * delayTime, 0, 0.01);
    this.modGain2.gain.setTargetAtTime(0.5 * delayTime, 0, 0.01);
  }

  setPitchOffset(mult: number) {
    if (mult > 0) {
      this.mod1Gain.gain.value = 0;
      this.mod2Gain.gain.value = 0;
      this.mod3Gain.gain.value = 1;
      this.mod4Gain.gain.value = 1;
    } else {
      this.mod1Gain.gain.value = 1;
      this.mod2Gain.gain.value = 1;
      this.mod3Gain.gain.value = 0;
      this.mod4Gain.gain.value = 0;
    }
    this.setDelay(DELAY_TIME * Math.abs(mult));
  }

  private mapPitchFromSemitone(semitone: number): number {
    if (semitone < 0) return semitone / 12;
    const intSemi = Math.floor(semitone);
    const frac = semitone - intSemi;
    const low = SEMITONE_UP_MAP[intSemi] ?? 0;
    const high = SEMITONE_UP_MAP[Math.min(12, intSemi + 1)] ?? low;
    return low + (high - low) * frac;
  }

  setPitchTranspose(fine: number, semitones: number) {
    const t = this.mapPitchFromSemitone(Math.max(-12, Math.min(12, semitones))) + fine / 12;
    this.setPitchOffset(t);
  }
}
