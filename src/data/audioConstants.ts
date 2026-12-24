export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_BAND_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

export type EqPresetName =
  | 'Flat'
  | 'Treble boost'
  | 'Bass boost'
  | 'Laptop'
  | 'Portable speakers'
  | 'TV'
  | 'Custom';

export const EQ_PRESETS: Record<EqPresetName, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Treble boost': [-4, -3, -2, -1, 0, 1, 2, 3, 4, 6],
  'Bass boost': [6, 5, 4, 3, 2, 0, -1, -2, -3, -4],
  Laptop: [-3, -3, -2, -1, 0, 1, 2, 3, 3, 4],
  'Portable speakers': [3, 3, 2, 1, 0, -1, -2, -3, -3, -4],
  TV: [0, 0, 1, 1, 2, 3, 2, 1, 0, -1],
  Custom: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

export const EQ_PRESET_NAMES: EqPresetName[] = [
  'Flat',
  'Bass boost',
  'Treble boost',
  'Laptop',
  'Portable speakers',
  'TV',
];

export const QUAL_MUL = 30;
export const SUPPORTED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'] as const;

export interface SampleTrack {
  fileName: string;
  displayName: string;
  artist: string;
  url: string;
  attribution: string;
}

export const SAMPLE_TRACKS: SampleTrack[] = [
  {
    fileName: 'Elektronomia-Energy-Sample-Music.mp3',
    displayName: 'Energy',
    artist: 'Elektronomia',
    url: `${import.meta.env.BASE_URL}sample-music/Elektronomia-Energy-Sample-Music.mp3`,
    attribution:
      'Song: Elektronomia - Energy [NCS Release]\nMusic provided by NoCopyrightSounds\nFree Download/Stream: http://ncs.io/energy\nWatch: http://youtu.be/fzNMd3Tu1Zw',
  },
  {
    fileName: 'Elektronomia-Limitless-Sample-Music.mp3',
    displayName: 'Limitless',
    artist: 'Elektronomia',
    url: `${import.meta.env.BASE_URL}sample-music/Elektronomia-Limitless-Sample-Music.mp3`,
    attribution:
      'Song: Elektronomia - Limitless [NCS Release]\nMusic provided by NoCopyrightSounds\nFree Download/Stream: http://ncs.io/Limitless\nWatch: http://youtu.be/cNcy3J4x62M',
  },
  {
    fileName: 'LFZ-Popsicle-Sample-Music.mp3',
    displayName: 'Popsicle',
    artist: 'LFZ',
    url: `${import.meta.env.BASE_URL}sample-music/LFZ-Popsicle-Sample-Music.mp3`,
    attribution:
      'Song: LFZ - Popsicle [NCS Release]\nMusic provided by NoCopyrightSounds\nFree Download/Stream: http://ncs.io/Popsicle\nWatch: http://youtu.be/K8DUjObr_tU',
  },
];

export const SAMPLE_ATTRIBUTION_MAP: Record<string, string> = Object.fromEntries(
  SAMPLE_TRACKS.map((t) => [t.fileName, t.attribution])
);
