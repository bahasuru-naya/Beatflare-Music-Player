# Beatflare Music Player (Updated - 2.0.0)

<img src="./public/images/art.png" width="120" />

## Live Demo

Experience Beatflare Music Player here:

[**Launch Beatflare Music Player →**](https://bahasuru-naya.github.io/Beatflare-Music-Player/)

A modern, sleek, and open-source music player built by [Bahasuru Nayanakantha](https://www.linkedin.com/in/bahasuru-nayanakantha/) — redesigned with **React 19 + TypeScript + Vite + Tailwind CSS + Framer Motion** in a responsive, Spotify-inspired workspace while preserving the original Beatflare theme palettes and full Web Audio API DSP suite.

<img width="1535" height="700" alt="image" src="https://github.com/user-attachments/assets/c4383304-bbc1-4798-9ce4-9ff4cccf710f" />
<br><br>
<img width="1533" height="696" alt="image" src="https://github.com/user-attachments/assets/6c873933-2710-4c9d-9370-d54c9c04c145" />
<br><br>
<img width="1535" height="695" alt="image" src="https://github.com/user-attachments/assets/38052196-71e7-4c4d-bdf3-381ca31bb662" />
<br><br>
<img width="1535" height="697" alt="image" src="https://github.com/user-attachments/assets/99d00fdc-17c2-452b-8f0e-861a05f8b568" />
<br><br>

## Features

- **Spotify-Inspired Responsive Workspace**:
  - **Desktop**: Full-viewport (`100dvh`) shell with left navigation & live queue sidebar, top quick-action bar, viewport-fitted views (`Home`, `Now Playing`, `Saved Playlists`, `Discover & Import`, `Settings`, `About`), and persistent bottom transport bar
  - **Mobile**: Safe-area-aware bottom navigation tabs, compact mobile transport/seek/volume bar with Picture-in-Picture quick toggle, and responsive 10-band EQ and visualizer stage
- **Picture-in-Picture (PiP) Floating Mini Player**:
  - Uses the **Document Picture-in-Picture API** on supported browsers to pop out an interactive mini player (album art, live mini spectrum visualizer, seek bar, play/pause/prev/next, shuffle, repeat, and volume) that stays synced with your active theme
  - **Auto Mini Player on Tab Switch**: Automatically pops out Picture-in-Picture when you switch to another browser tab while a song is playing (via Media Session `enterpictureinpicture` & visibility lifecycle, toggleable in **Settings → Themes & Vibe**) and returns cleanly when you come back
  - Automatic **Canvas-to-Video Picture-in-Picture fallback** + **Media Session API** metadata & lockscreen/OS transport integration
- **Instant Zero-Flash Preloader**: Inline HTML/CSS boot preloader renders on frame 0 before JavaScript executes and transitions smoothly into the ready app once IndexedDB hydration completes
- **Queue & Playback Controls**:
  - Play, pause, skip, shuffle, repeat, seek bar, marquee title, album art zoom modal, drag-and-drop import, folder import, search/filter, reorder up/down, remove/clear with confirmation, and IndexedDB persistence (`FileStorageDB`)
  - Supports `.mp3`, `.wav`, `.ogg`, `.flac`, `.m4a`, and `.aac`, plus bundled offline NCS sample tracks with attribution modals
- **Local Playlist Management (`.beatflarelist`) & Saved Playlists**:
  - Save active queues into the persistent **App Library** (`BeatflarePlaylistsDB`) with artwork, track count, total duration, and track metadata
  - Export and import portable, schema-validated **`.beatflarelist`** (version `1` JSON) playlist files using the OS File Picker (or safe download fallback) with automatic duplicate-filename protection
  - Clear distinction between **App Library** playlists and externally exported `.beatflarelist` files; play, inline rename, reorder/remove tracks, merge active queue, and delete with confirmation
- **Internet Audio Discovery, Web Page Scraper, Streaming Download & Audio Trimmer**:
  - Multi-source **Internet Audio Search** across Internet Archive, Audius, and Wikimedia Commons without requiring API keys — displaying all matching results with clickable **Visit Source** links, detected **License** badges, and isolated inline `<audio>` preview (separate from the main local player)
  - Built-in **Web Page Scraper** (`DOMParser`) to scan webpage URLs for downloadable audio links (`<audio>`, `<source>`, `.mp3`, `.wav`, `.ogg`, `.flac`, `.m4a`, `.aac`) and `<link rel="license">` declarations, with optional user-configured CORS relay support
  - **Live Download Progress & Cancellation**: Shows real-time bytes transferred, progress percentage, and a **Cancel Download** button using `AbortController`
  - **Post-Download Trim Studio & Playlist Integration**: Downloaded MP3s or imported device/sample/direct-URL tracks automatically open in the **Interactive Waveform Audio Trimmer** (touch & mouse drag handles, real-time Web Audio segment preview, PCM `.wav` or unchanged `.mp3` export to a chosen folder/file) ready to save directly into your Play Queue, an existing Saved Playlist, or a new playlist
- **Two-Layer Copyright Agreement & Legal Consent** (`1.1.0`):
  - One-time gate **Content Usage and Copyright Agreement** (`1.1.0`, reviewable anytime in **Settings** or **About**; declining keeps local playback & Saved Playlists fully active while disabling external discovery/import)
  - Per-track **Verify Legal Status & Consent** dialog before every download, playlist import, or trim of external audio, keeping legal/license verification explicitly in the user's hands
- **6 Live WebAssembly-Accelerated Visualizers** (adaptive DPR & frame-rate scaling, zero-`shadowBlur` glow sprites, pauses when tab is hidden, plus fullscreen expand):
  1. **Spectrum** — smooth rounded harmonic bars with peak-hold caps and reflection
  2. **Radial Pulse** — bass-reactive circular corona with spinning center artwork
  3. **Wave Rings** — 5 layered organic time-domain contour rings
  4. **Fluid Wave** — dual silky Bezier oscilloscope with glowing aura
  5. **Starfield** — beat-driven connected particle constellation
  6. **Mirror Sky** — symmetrical synth horizon with bass-triggered sparks
- **Audio Studio FX**: Playback speed (`0.3x`–`1.7x`), real-time Jungle pitch shifting (`-12` to `+12` semitones), **10-band graphic EQ** with live aligned SVG curve and presets (`Flat`, `Bass boost`, `Treble boost`, `Laptop`, `Portable speakers`, `TV`, `Custom`), Stereo balance, Low-Pass & High-Pass filters
- **10 Color Themes + Dark Mode + WebAssembly Party Mode (Experimental)**: Ocean, Rustwood, Sunset Glow, Forest Green, Lavender Dreams, Neon Lights, Royal Gold, Pastel Paradise, Midnight Mystery, Retro Vibes, plus photosensitivity-warned **Party Mode *(Experimental)*** powered by a WebAssembly spectral-flux beat detector and WASM confetti physics without triggering main-thread React re-renders
- **Stability & Centralized Logging**: Root React `ErrorBoundary`, global promise rejection/error handlers, automatic redaction of credentials/tokens in logs, and accessible non-blocking toast notifications

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Seek -5s / +5s |
| `Shift + ←` / `→` | Previous / Next track |
| `M` | Mute / Unmute |
| `Esc` | Exit fullscreen visualizer |

## Running Locally

```bash
npm install
npm run dev
```

### Optional CORS Relay for Web Page Scraping

Standard browser security (CORS) only lets Beatflare fetch HTML directly from websites that send permissive CORS headers (`Internet Archive`, `Audius`, and `Wikimedia Commons` search endpoints work out of the box without any key).

To scan arbitrary webpages in the **Web Page Scraper** tab:
1. Run or host your own CORS proxy/relay (e.g. a Cloudflare Worker returning HTML with `Access-Control-Allow-Origin: *`).
2. Enter your relay template inside **Discover & Import → Web Page Scraper → CORS Relay** (using `{url}` as the encoded URL placeholder, or a query prefix like `https://your-worker.example/?url=`).
3. Leave the field empty for direct browser requests to CORS-enabled websites (no credentials or API keys are ever required or logged).

Run automated tests and production build:

```bash
npm test
npm run build
npm run preview
```

## Sample Music Attribution

1. **Elektronomia - Energy [NCS Release]** — http://ncs.io/energy | http://youtu.be/fzNMd3Tu1Zw
2. **Elektronomia - Limitless [NCS Release]** — http://ncs.io/Limitless | http://youtu.be/cNcy3J4x62M
3. **LFZ - Popsicle [NCS Release]** — http://ncs.io/Popsicle | http://youtu.be/K8DUjObr_tU

## Old version
The original vanilla HTML/CSS/JS version (1.0.0) is preserved inside [`legacy/`](./legacy).

## License

Licensed under GNU General Public License v3.0. See [LICENSE](./LICENSE).
