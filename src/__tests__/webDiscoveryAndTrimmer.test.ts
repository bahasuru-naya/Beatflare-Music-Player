import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  describeLicenseFromUrl,
  downloadDiscoveredAudioFile,
  formatDurationSeconds,
  parseArchiveDuration,
  parseAudioSourcesFromHtml,
  scrapeAudioLinksFromUrl,
  searchWebAudioSources,
  WebDiscoveryError,
  type DiscoveredAudioSource,
} from '../services/webAudioDiscoveryService';
import {
  AudioTrimError,
  encodeAudioBufferToWavBlob,
  extractWaveformPeaks,
  fetchAuthorizedAudioFromUrl,
  isAuthorizedDirectAudioUrl,
  sliceAudioBuffer,
  validateTrimRange,
} from '../utils/audioTrimmer';

function makeMockAudioBuffer(length = 44100, sampleRate = 44100, channels = 2): AudioBuffer {
  const chArrays = Array.from({ length: channels }, (_, ch) => {
    const arr = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      arr[i] = Math.sin((i / sampleRate) * 440 * Math.PI * 2) * (ch === 0 ? 0.5 : 0.3);
    }
    return arr;
  });

  return {
    length,
    sampleRate,
    duration: length / sampleRate,
    numberOfChannels: channels,
    getChannelData: (c: number) => chArrays[c],
    copyFromChannel: vi.fn(),
    copyToChannel: vi.fn(),
  } as unknown as AudioBuffer;
}

describe('Internet Audio Discovery & Web Scraping service', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('parses Archive durations, formats durations, and classifies Creative Commons / PD licenses', () => {
    expect(parseArchiveDuration('253.4')).toBeCloseTo(253.4);
    expect(parseArchiveDuration('04:13')).toBe(253);
    expect(parseArchiveDuration('1:02:05')).toBe(3725);
    expect(formatDurationSeconds(253)).toBe('4:13');
    expect(formatDurationSeconds(3725)).toBe('1:02:05');

    expect(
      describeLicenseFromUrl('https://creativecommons.org/licenses/by-sa/4.0/').licenseName
    ).toBe('CC BY-SA 4.0');
    expect(
      describeLicenseFromUrl('https://creativecommons.org/publicdomain/zero/1.0/').licenseName
    ).toBe('CC0 Public Domain');
    expect(describeLicenseFromUrl(undefined).licenseName).toMatch(/Check Source Page/i);
  });

  it('parses HTML web pages for <audio>, <source>, MP3 links, and license declarations', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Indie Releases - Test Page</title>
          <link rel="license" href="https://creativecommons.org/licenses/by/4.0/" />
        </head>
        <body>
          <audio src="/media/intro-loop.mp3" controls></audio>
          <a href="https://cdn.example.org/tracks/sunset-drive.mp3" download>Sunset Drive (Free MP3)</a>
          <a href="/media/intro-loop.mp3">Duplicate Link</a>
        </body>
      </html>
    `;

    const scraped = parseAudioSourcesFromHtml(html, 'https://music.example.org/releases/');
    expect(scraped).toHaveLength(2);
    expect(scraped[0].audioUrl).toBe('https://music.example.org/media/intro-loop.mp3');
    expect(scraped[0].sourcePageUrl).toBe('https://music.example.org/releases/');
    expect(scraped[0].licenseName).toBe('CC BY 4.0');
    expect(scraped[1].title).toBe('Sunset Drive (Free MP3)');
    expect(scraped[1].isMp3).toBe(true);
  });

  it('aggregates Internet Archive, Audius, and isolates provider warnings without failing', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('archive.org/advancedsearch.php')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              response: {
                numFound: 1,
                docs: [
                  {
                    identifier: 'ia-track-1',
                    title: 'Midnight Horizon',
                    creator: 'Open Creator',
                    licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
                  },
                ],
              },
            }),
            { status: 200 }
          )
        );
      }

      if (url.includes('archive.org/metadata/ia-track-1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              files: [
                {
                  name: 'midnight_horizon.mp3',
                  format: 'VBR MP3',
                  size: '3400000',
                  length: '195',
                },
              ],
            }),
            { status: 200 }
          )
        );
      }

      if (url.includes('api.audius.co/v1/tracks/search')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'aud-99',
                  title: 'Neon Pulse',
                  duration: 210,
                  permalink: '/creator/neon-pulse',
                  is_downloadable: true,
                  user: { name: 'CreatorX' },
                },
              ],
            }),
            { status: 200 }
          )
        );
      }

      if (url.includes('commons.wikimedia.org')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'cirrussearch-too-busy-error', info: 'Busy' },
            }),
            { status: 200 }
          )
        );
      }

      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await searchWebAudioSources({ query: 'Midnight', page: 1 });
    expect(res.items.length).toBeGreaterThanOrEqual(2);
    expect(res.items[0].provider).toBe('internet-archive');
    expect(res.items[0].licenseName).toBe('CC BY 4.0');
    expect(res.items[0].isMp3).toBe(true);
    expect(res.items[1].provider).toBe('audius');
    expect(res.items[1].sourcePageUrl).toBe('https://audius.co/creator/neon-pulse');
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0]).toMatch(/Wikimedia Commons/i);
  });

  it('downloads discovered MP3 files and rejects HTML error responses', async () => {
    const source: DiscoveredAudioSource = {
      id: 'ia-1',
      provider: 'internet-archive',
      providerLabel: 'Internet Archive',
      title: 'Test Track',
      artist: 'Artist',
      sourcePageUrl: 'https://archive.org/details/ia-1',
      audioUrl: 'https://archive.org/download/ia-1/test.mp3',
      previewUrl: 'https://archive.org/download/ia-1/test.mp3',
      licenseName: 'CC BY 4.0',
      formatLabel: 'MP3',
      downloadable: true,
      isMp3: true,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(new Uint8Array([0x49, 0x44, 0x33, 0x04]), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        })
      )
    );

    const file = await downloadDiscoveredAudioFile(source);
    expect(file.name.endsWith('.mp3')).toBe(true);
    expect(file.type).toBe('audio/mpeg');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response('<html>Not audio</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })
      )
    );

    await expect(downloadDiscoveredAudioFile(source)).rejects.toBeInstanceOf(
      WebDiscoveryError
    );
  });

  it('emits streaming download progress and aborts cleanly when cancelled', async () => {
    const source: DiscoveredAudioSource = {
      id: 'ia-stream',
      provider: 'internet-archive',
      providerLabel: 'Internet Archive',
      title: 'Stream Track',
      artist: 'Artist',
      sourcePageUrl: 'https://archive.org/details/ia-stream',
      audioUrl: 'https://archive.org/download/ia-stream/stream.mp3',
      previewUrl: 'https://archive.org/download/ia-stream/stream.mp3',
      licenseName: 'CC BY 4.0',
      formatLabel: 'MP3',
      downloadable: true,
      isMp3: true,
    };

    const chunk1 = new Uint8Array(512).fill(1);
    const chunk2 = new Uint8Array(512).fill(2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk1);
        controller.enqueue(chunk2);
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(stream, {
          status: 200,
          headers: {
            'content-type': 'audio/mpeg',
            'content-length': '1024',
          },
        })
      )
    );

    const progressUpdates: number[] = [];
    const file = await downloadDiscoveredAudioFile(source, {
      onProgress: (p) => {
        if (typeof p.percent === 'number') progressUpdates.push(p.percent);
      },
    });
    expect(file.size).toBe(1024);
    expect(progressUpdates[progressUpdates.length - 1]).toBe(100);

    // Pre-aborted signal aborts cleanly with AbortError
    const abortController = new AbortController();
    abortController.abort();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        })
      )
    );
    await expect(
      downloadDiscoveredAudioFile(source, { signal: abortController.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('gives clear guidance when scraping a CORS-blocked webpage without a relay', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')));
    await expect(
      scrapeAudioLinksFromUrl('https://blocked.example.com/music')
    ).rejects.toThrow(/CORS/i);
  });
});

describe('Authorized audio URL import & audio trimming engine', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks YouTube stream extraction URLs and accepts permitted direct audio URLs', () => {
    const yt = isAuthorizedDirectAudioUrl('https://www.youtube.com/watch?v=abc123');
    expect(yt.valid).toBe(false);
    expect(yt.error).toMatch(/not permitted/i);

    const direct = isAuthorizedDirectAudioUrl('https://cdn.example.com/ncs/track.mp3');
    expect(direct.valid).toBe(true);
  });

  it('handles HTTP errors and invalid non-audio responses when importing URLs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        headers: new Headers(),
      })
    );
    await expect(
      fetchAuthorizedAudioFromUrl('https://cdn.example.com/private.mp3')
    ).rejects.toThrow(AudioTrimError);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
        blob: async () => new Blob(['<html></html>'], { type: 'text/html' }),
      })
    );
    await expect(
      fetchAuthorizedAudioFromUrl('https://cdn.example.com/page')
    ).rejects.toThrow(/instead of a supported audio file/i);
  });

  it('validates trim ranges, extracts waveform peaks, slices buffer, and encodes WAV', () => {
    expect(validateTrimRange(-1, 5, 10).valid).toBe(false);
    expect(validateTrimRange(5, 15, 10).valid).toBe(false);
    expect(validateTrimRange(4, 4.1, 10).valid).toBe(false);
    expect(validateTrimRange(1, 5, 10).valid).toBe(true);

    const mockBuf = makeMockAudioBuffer(44100, 44100, 2);
    const peaks = extractWaveformPeaks(mockBuf, 50);
    expect(peaks).toHaveLength(50);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(1);

    const fakeCtx = {
      createBuffer: (ch: number, len: number, sr: number) =>
        makeMockAudioBuffer(len, sr, ch),
    } as unknown as BaseAudioContext;

    const sliced = sliceAudioBuffer(fakeCtx, mockBuf, 0.25, 0.75);
    expect(sliced.length).toBe(Math.round(0.5 * 44100));

    const wav = encodeAudioBufferToWavBlob(sliced);
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + sliced.length * 2 * 2);
  });
});
