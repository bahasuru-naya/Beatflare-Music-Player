import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AgreementModal } from '../components/AgreementModal';
import { PlaylistsView } from '../components/PlaylistsView';
import { DiscoverView } from '../components/DiscoverView';
import { AudioTrimmerModal } from '../components/AudioTrimmerModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { createSavedPlaylistRecord } from '../utils/playlistStore';
import * as audioTrimmer from '../utils/audioTrimmer';

describe('UI Components Integration & Accessibility', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders AgreementModal with all 9 clauses and Agree/Decline actions', () => {
    const onAgree = vi.fn();
    const onDecline = vi.fn();

    render(
      <AgreementModal
        open={true}
        onAgree={onAgree}
        onDecline={onDecline}
        onClose={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Beatflare Music Player – Content Usage and Copyright Agreement/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/9\. Nothing in this agreement excludes/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /I Agree/i }));
    expect(onAgree).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Decline/i }));
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('disables DiscoverView cleanly when agreement is not accepted', () => {
    const onRequestAgreement = vi.fn();
    render(
      <DiscoverView
        agreementAccepted={false}
        savedPlaylists={[]}
        onRequestAgreement={onRequestAgreement}
        onReviewAgreement={vi.fn()}
        onPauseLocalPlayer={vi.fn()}
        onImportTrackToPlaylist={vi.fn().mockResolvedValue(undefined)}
        onOpenTrimmerWithFile={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Web Discovery & External Import Disabled/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Review & Accept Agreement/i }));
    expect(onRequestAgreement).toHaveBeenCalledTimes(1);
  });

  it('executes internet audio search, shows source link & license, and requires per-track legal consent before import', async () => {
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
                    identifier: 'ia-limitless-99',
                    title: 'Limitless Open Mix',
                    creator: 'Open Studio',
                    licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
                  },
                ],
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('archive.org/metadata/ia-limitless-99')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              files: [
                {
                  name: 'limitless_open_mix.mp3',
                  format: 'VBR MP3',
                  length: '245',
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('api.audius.co')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      }
      if (url.includes('commons.wikimedia.org')) {
        return Promise.resolve(
          new Response(JSON.stringify({ query: { search: [] } }), { status: 200 })
        );
      }
      if (url.includes('limitless_open_mix.mp3')) {
        return Promise.resolve(
          new Response(new Uint8Array([0x49, 0x44, 0x33, 0x04]), {
            status: 200,
            headers: { 'content-type': 'audio/mpeg' },
          })
        );
      }

      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    vi.stubGlobal('fetch', fetchMock);
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const onPauseLocalPlayer = vi.fn();
    const onImportTrackToPlaylist = vi.fn().mockResolvedValue(undefined);

    render(
      <DiscoverView
        agreementAccepted={true}
        savedPlaylists={[]}
        onRequestAgreement={vi.fn()}
        onReviewAgreement={vi.fn()}
        onPauseLocalPlayer={onPauseLocalPlayer}
        onImportTrackToPlaylist={onImportTrackToPlaylist}
        onOpenTrimmerWithFile={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText(/Search internet audio sources/i);
    fireEvent.change(searchInput, { target: { value: 'Limitless' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search Web$/i }));

    await waitFor(() => {
      expect(screen.getByText('Limitless Open Mix')).toBeInTheDocument();
    });

    // Source link & license visible
    const visitLink = screen.getByRole('link', { name: /Visit Source/i }) as HTMLAnchorElement;
    expect(visitLink.href).toContain('archive.org/details/ia-limitless-99');
    expect(screen.getByText('CC BY 4.0')).toBeInTheDocument();

    // Isolated Preview pauses main local player
    fireEvent.click(screen.getByRole('button', { name: /^Preview$/i }));
    await waitFor(() => {
      expect(onPauseLocalPlayer).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalled();
    });

    // Clicking Add to Playlist opens legal verification & consent modal first
    fireEvent.click(screen.getByRole('button', { name: /Add to Playlist/i }));
    expect(screen.getByText(/Verify Legal Status & Consent/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Confirm & Import/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(onImportTrackToPlaylist).toHaveBeenCalledTimes(1);
      expect(onImportTrackToPlaylist.mock.calls[0][0].source.id).toBe('ia-ia-limitless-99');
    });
  });

  it('shows live download progress with cancel support and opens downloaded MP3 in trimmer for playlist save', async () => {
    const savedPl = createSavedPlaylistRecord({
      name: 'Gym Mix',
      origin: 'app-library',
      tracks: [],
    });

    let resolveStreamFinish!: () => void;
    const holdDownloadFetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('archive.org/advancedsearch.php')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              response: {
                numFound: 1,
                docs: [
                  {
                    identifier: 'ia-gym-1',
                    title: 'Cardio Sprint',
                    creator: 'Open Gym',
                    licenseurl: 'https://creativecommons.org/licenses/by/4.0/',
                  },
                ],
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('archive.org/metadata/ia-gym-1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              files: [{ name: 'cardio_sprint.mp3', format: 'VBR MP3', length: '180' }],
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('api.audius.co')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      }
      if (url.includes('commons.wikimedia.org')) {
        return Promise.resolve(new Response(JSON.stringify({ query: { search: [] } }), { status: 200 }));
      }
      if (url.includes('cardio_sprint.mp3')) {
        return new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Download cancelled', 'AbortError'));
          });
          resolveStreamFinish = () => {
            resolve(
              new Response(new Uint8Array([0x49, 0x44, 0x33, 0x04]), {
                status: 200,
                headers: { 'content-type': 'audio/mpeg', 'content-length': '4' },
              })
            );
          };
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    vi.stubGlobal('fetch', holdDownloadFetchMock);
    const onOpenTrimmerWithFile = vi.fn();

    render(
      <DiscoverView
        agreementAccepted={true}
        savedPlaylists={[savedPl]}
        onRequestAgreement={vi.fn()}
        onReviewAgreement={vi.fn()}
        onPauseLocalPlayer={vi.fn()}
        onImportTrackToPlaylist={vi.fn().mockResolvedValue(undefined)}
        onOpenTrimmerWithFile={onOpenTrimmerWithFile}
      />
    );

    fireEvent.change(screen.getByLabelText(/Search internet audio sources/i), {
      target: { value: 'Cardio' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Search Web$/i }));

    await waitFor(() => {
      expect(screen.getByText('Cardio Sprint')).toBeInTheDocument();
    });

    // Start Download MP3 -> Cancel mid-flight
    fireEvent.click(screen.getByRole('button', { name: /Download MP3/i }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Download MP3/i }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Active audio download progress/i })).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel download/i }));
    await waitFor(() => {
      expect(screen.getByText(/Download cancelled\./i)).toBeInTheDocument();
    });
    expect(onOpenTrimmerWithFile).not.toHaveBeenCalled();

    // Start Download MP3 -> select Saved Playlist -> complete download -> opens Trimmer with playlist target
    fireEvent.click(screen.getByRole('button', { name: /Download MP3/i }));
    fireEvent.change(screen.getByLabelText(/Destination Playlist/i), {
      target: { value: savedPl.id },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Download MP3/i }));

    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    resolveStreamFinish();

    await waitFor(() => {
      expect(onOpenTrimmerWithFile).toHaveBeenCalledTimes(1);
    });
    const [downloadedFile, meta, defaultTarget] = onOpenTrimmerWithFile.mock.calls[0];
    expect(downloadedFile.name).toBe('Cardio Sprint.mp3');
    expect(meta.title).toBe('Cardio Sprint');
    expect(defaultTarget).toEqual({ kind: 'existing', playlistId: savedPl.id });
  });

  it('renders Saved Playlists with origin distinction, rename, editor, export, and delete confirmation', async () => {
    const samplePl = createSavedPlaylistRecord({
      name: 'Morning Focus',
      description: 'Ambient tracks',
      origin: 'app-library',
      tracks: [
        {
          id: 't1',
          order: 0,
          title: 'Energy',
          duration: 180,
          sourceType: 'sample',
          sourceRef: 'Elektronomia-Energy-Sample-Music.mp3',
          fileName: 'Elektronomia-Energy-Sample-Music.mp3',
          addedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    });

    const onPlay = vi.fn().mockResolvedValue(undefined);
    const onExport = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onRename = vi.fn().mockResolvedValue(undefined);
    const onUpdateTracks = vi.fn().mockResolvedValue(undefined);

    render(
      <PlaylistsView
        playlists={[samplePl]}
        activeQueueCount={1}
        onSaveCurrentQueue={vi.fn().mockResolvedValue(undefined)}
        onImportPlaylistFile={vi.fn().mockResolvedValue(undefined)}
        onPlayPlaylist={onPlay}
        onExportPlaylist={onExport}
        onRenamePlaylist={onRename}
        onUpdatePlaylistTracks={onUpdateTracks}
        onDeletePlaylist={onDelete}
        onAddCurrentQueueToPlaylist={vi.fn().mockResolvedValue(0)}
      />
    );

    expect(screen.getByText('Morning Focus')).toBeInTheDocument();
    expect(screen.getByText('App Library')).toBeInTheDocument();
    expect(screen.getByText('3:00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Play$/i }));
    expect(onPlay).toHaveBeenCalledWith(samplePl.id);

    // Rename
    fireEvent.click(screen.getByRole('button', { name: /Rename Morning Focus/i }));
    fireEvent.change(screen.getByLabelText(/Playlist name/i), {
      target: { value: 'Deep Focus' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(onRename).toHaveBeenCalledWith(samplePl.id, 'Deep Focus', 'Ambient tracks');

    // Edit tracks drawer
    fireEvent.click(screen.getByRole('button', { name: /Edit Morning Focus/i }));
    expect(screen.getByText(/Editing: Morning Focus/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Remove Energy/i }));
    expect(onUpdateTracks).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Export Morning Focus/i }));
    expect(onExport).toHaveBeenCalledWith(samplePl);

    // Delete requires confirmation
    fireEvent.click(screen.getByRole('button', { name: /Delete Morning Focus/i }));
    expect(screen.getByText(/Delete Playlist\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/i }));
    expect(onDelete).toHaveBeenCalledWith(samplePl.id);
  });

  it('opens AudioTrimmerModal cleanly without duration error on fractional durations', async () => {
    const mockBuf = {
      length: Math.round(183.427 * 44100),
      sampleRate: 44100,
      duration: 183.427,
      numberOfChannels: 2,
      getChannelData: () => new Float32Array(Math.round(183.427 * 44100)),
    } as unknown as AudioBuffer;
    vi.spyOn(audioTrimmer, 'decodeAudioFile').mockResolvedValueOnce(mockBuf);

    const file = new File([new Uint8Array([1, 2, 3])], 'fractional.mp3', { type: 'audio/mpeg' });
    render(
      <AudioTrimmerModal
        open={true}
        sourceFile={file}
        savedPlaylists={[]}
        onClose={vi.fn()}
        onAddResult={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Trim start handle/i)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/End time cannot exceed the original audio duration/i)
    ).not.toBeInTheDocument();
  });

  it('handles AudioTrimmerModal unsupported codec error gracefully', async () => {
    vi.spyOn(audioTrimmer, 'decodeAudioFile').mockRejectedValueOnce(
      new audioTrimmer.AudioTrimError('Unable to decode this audio file.')
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'broken.ogg', { type: 'audio/ogg' });
    render(
      <AudioTrimmerModal
        open={true}
        sourceFile={file}
        savedPlaylists={[]}
        onClose={vi.fn()}
        onAddResult={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Cannot Decode Audio/i)).toBeInTheDocument();
      expect(screen.getByText(/Unable to decode this audio file/i)).toBeInTheDocument();
    });
  });

  it('catches unexpected render errors in ErrorBoundary without crashing', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('Simulated crash');
    };

    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Simulated crash/i)).toBeInTheDocument();
    spy.mockRestore();
  });
});
