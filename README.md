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
  - **Desktop**: Full-viewport (`100dvh`) shell with left navigation & live queue sidebar, top quick-action bar, viewport-fitted views (`Home`, `Now Playing`, `Settings`, `About`), and persistent bottom transport bar
  - **Mobile**: Safe-area-aware bottom navigation tabs, compact mobile transport/seek/volume bar, and responsive 10-band EQ and visualizer stage
- **Picture-in-Picture (PiP) Floating Mini Player**:
  - Uses the **Document Picture-in-Picture API** on supported browsers to pop out an interactive mini player (album art, live mini spectrum visualizer, seek bar, play/pause/prev/next, shuffle, repeat, and volume) that stays synced with your active theme
  - **Auto Mini Player on Tab Switch**: Automatically pops out Picture-in-Picture when you switch to another browser tab while a song is playing (via Media Session `enterpictureinpicture` & visibility lifecycle, toggleable in **Settings → Themes & Vibe**) and returns cleanly when you come back
  - Automatic **Canvas-to-Video Picture-in-Picture fallback** + **Media Session API** metadata & lockscreen/OS transport integration
- **Instant Zero-Flash Preloader**: Inline HTML/CSS boot preloader renders on frame 0 before JavaScript executes and transitions smoothly into the ready app once IndexedDB hydration completes
- **Queue & Playback Controls**:
  - Play, pause, skip, shuffle, repeat, seek bar, marquee title, album art zoom modal, drag-and-drop import, folder import, search/filter, reorder up/down, remove/clear with confirmation, and IndexedDB persistence (`FileStorageDB`)
  - Supports `.mp3`, `.wav`, `.ogg`, `.flac`, `.m4a`, and `.aac`, plus bundled offline NCS sample tracks with attribution modals
- **6 Live HiDPI Audio Visualizers** (battery-aware, pauses when tab is hidden, plus fullscreen expand):
  1. **Spectrum** — smooth rounded harmonic bars with peak-hold caps and reflection
  2. **Radial Pulse** — bass-reactive circular corona with spinning center artwork
  3. **Wave Rings** — 5 layered organic time-domain contour rings
  4. **Fluid Wave** — dual silky Bezier oscilloscope with glowing aura
  5. **Starfield** — beat-driven connected particle constellation
  6. **Mirror Sky** — symmetrical synth horizon with bass-triggered sparks
- **Audio Studio FX**: Playback speed (`0.3x`–`1.7x`), real-time Jungle pitch shifting (`-12` to `+12` semitones), **10-band graphic EQ** with live aligned SVG curve and presets (`Flat`, `Bass boost`, `Treble boost`, `Laptop`, `Portable speakers`, `TV`, `Custom`), Stereo balance, Low-Pass & High-Pass filters
- **10 Color Themes + Dark Mode + Party Mode**: Ocean, Rustwood, Sunset Glow, Forest Green, Lavender Dreams, Neon Lights, Royal Gold, Pastel Paradise, Midnight Mystery, Retro Vibes, plus photosensitivity-warned Party Mode with beat-reactive colors and confetti

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Seek -5s / +5s |
| `Shift + ←` / `→` | Previous / Next track |
| `M` | Mute / Unmute |
| `Esc` | Exit fullscreen visualizer |

##  Running Locally

```bash
npm install
npm run dev
```

Build and preview for production:

```bash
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
