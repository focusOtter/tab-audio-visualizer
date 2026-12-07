# Tab Audio Visualizer

A full-screen, cyberpunk visualizer that moves to the **Devin voice agent** (or any other Chrome tab) while you screen share. It hears **only the tab you pick**: it never opens your microphone.

![Face scene](docs/scenes/face.png)

**Tags:** `web-audio` `getDisplayMedia` `tab-capture` `canvas` `audio-visualizer` `screen-share` `devin` `vite` `typescript`

## Use it

1. Open the Devin voice agent (devin.ai, voice mode) in one Chrome tab.
2. Open the visualizer in another tab and click **Share the Devin tab**.
3. In Chrome's picker, choose the **Chrome tab** with Devin and leave **Also share tab audio** on.
4. Screen-share the visualizer tab. Devin's voice still plays through your speakers as normal.

| Key | Action |
| --- | --- |
| `M` | Next scene |
| `H` | Hide or show the UI |
| `F` | Fullscreen |
| `Esc` | Stop sharing |

URL options: `?scene=face|plasma|ferro|contour|reactor|terrain|particles`, `?label=Devin` (the HUD name), `?chromeless` (start with the UI hidden), `?preview` (animate with a built-in speech-like signal, no capture).

## Scenes

**Face (default):** a cybernetic woman's head: MediaPipe's open-source canonical face mesh wrapped onto a wireframe cranium with ear modules and a neck, drawn as a lit neon wireframe that slowly turns. Her jaw drops to a dark mouth with the loudness of each audio frame and her lips round for bass-heavy vowels, so she mouths the words as they arrive with no added latency. The spectrum bars sit on the outer ring. The face mesh in `src/facemesh.ts` is © The MediaPipe Authors, Apache License 2.0.

| Plasma | Ferro | Contour |
| --- | --- | --- |
| ![Plasma](docs/scenes/plasma.png) | ![Ferro](docs/scenes/ferro.png) | ![Contour](docs/scenes/contour.png) |
| **Reactor** | **Terrain** | **Particles** |
| ![Reactor](docs/scenes/reactor.png) | ![Terrain](docs/scenes/terrain.png) | ![Particles](docs/scenes/particles.png) |

## How it works

![Architecture](docs/architecture.png)

- **Tab only, never the mic.** Capture uses `navigator.mediaDevices.getDisplayMedia()` with `displaySurface: "browser"`, `systemAudio: "exclude"`, `monitorTypeSurfaces: "exclude"` and `selfBrowserSurface: "exclude"`. `getUserMedia()` is never called, and the tests fail if it is. A share without a tab audio track is rejected with a clear message.
- **Playback still reaches your speakers.** `suppressLocalAudioPlayback: false` keeps Chrome playing the tab normally while it is captured.
- **No doubled audio.** The stream feeds `MediaStreamAudioSourceNode → AnalyserNode`, and the analyser is never connected to `AudioContext.destination`, so nothing plays a second time.
- **Stays in front.** A `CaptureController` with `no-focus-change` keeps Chrome from jumping to the shared tab.
- **Signal to motion.** Each frame reads time-domain and frequency data, computes RMS level in dB, splits the spectrum into 48 log-spaced bands (60 Hz to 8 kHz) and smooths them with fast attack and slow release, so the shape snaps to syllables and settles between words.
- **Clean stop.** Stopping, or clicking Chrome's "Stop sharing", stops the tracks, disconnects the graph and closes the `AudioContext`.

Code: `src/capture.ts` (tab capture), `src/pipeline.ts` (Web Audio graph), `src/features.ts` (level, bands, smoothing), `src/session.ts` (lifecycle), `src/scenes.ts` (canvas scenes), `src/main.ts` (UI).

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: capture, pipeline, features, session, scenes
npm run build      # typecheck + production build to dist/
```

Requires desktop Chrome or Edge for tab audio capture. Safari and Firefox do not share tab audio.

## Deploy

Static Vite site on Vercel: framework preset **Vite**, build `npm run build`, output `dist`. No environment variables or secrets.

## Ideas

- A native or WebGPU build of the visual with [Rune](https://github.com/anomalyco/rune), once it leaves pre-release.

## License

MIT
