export type CaptureErrorCode = "unsupported" | "cancelled" | "not-a-tab" | "no-audio";

export class CaptureError extends Error {
  constructor(
    readonly code: CaptureErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CaptureError";
  }
}

/**
 * Options for Chrome's tab picker. Only a browser tab with "Also share tab audio"
 * is accepted, and the captured tab keeps playing through the speakers.
 */
export const DISPLAY_MEDIA_OPTIONS = {
  video: { displaySurface: "browser", frameRate: 1 },
  audio: {
    suppressLocalAudioPlayback: false,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
  preferCurrentTab: false,
  selfBrowserSurface: "exclude",
  systemAudio: "exclude",
  surfaceSwitching: "include",
  monitorTypeSurfaces: "exclude",
} as const;

export interface TabAudioCapture {
  /** Audio-only stream of the shared tab. */
  stream: MediaStream;
  track: MediaStreamTrack;
  label: string;
  stop(): void;
}

type DisplayMediaSource = Pick<MediaDevices, "getDisplayMedia">;

interface FocusController {
  setFocusBehavior(behavior: "no-focus-change" | "focus-captured-surface"): void;
}

function createFocusController(): FocusController | undefined {
  const Ctor = (globalThis as { CaptureController?: new () => FocusController }).CaptureController;
  return Ctor ? new Ctor() : undefined;
}

export async function captureTabAudio(
  mediaDevices: DisplayMediaSource | undefined = globalThis.navigator?.mediaDevices,
  createStream: (tracks: MediaStreamTrack[]) => MediaStream = (tracks) => new MediaStream(tracks),
  controller: FocusController | undefined = createFocusController(),
): Promise<TabAudioCapture> {
  if (!mediaDevices?.getDisplayMedia) {
    throw new CaptureError("unsupported", "This browser can't capture tab audio. Use desktop Chrome.");
  }

  let shared: MediaStream;
  try {
    shared = await mediaDevices.getDisplayMedia({
      ...DISPLAY_MEDIA_OPTIONS,
      ...(controller ? { controller } : {}),
    } as unknown as DisplayMediaStreamOptions);
  } catch (err) {
    throw new CaptureError("cancelled", `Tab sharing was cancelled (${(err as Error).name ?? "error"}).`);
  }
  // Keep the visualizer in front instead of jumping to the shared tab.
  try {
    controller?.setFocusBehavior("no-focus-change");
  } catch {
    // Too late or unsupported: Chrome just focuses the shared tab.
  }

  const stopAll = () => shared.getTracks().forEach((t) => t.stop());
  const [video] = shared.getVideoTracks();
  const surface = (video?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface;

  if (surface && surface !== "browser") {
    stopAll();
    throw new CaptureError("not-a-tab", "Pick a Chrome tab, not a window or screen.");
  }

  const [track] = shared.getAudioTracks();
  if (!track) {
    stopAll();
    throw new CaptureError("no-audio", 'No audio came through. Pick the tab again and turn on "Also share tab audio".');
  }

  // Chrome requires video in the request; drop it so only the tab's audio is kept.
  shared.getVideoTracks().forEach((t) => t.stop());

  return {
    stream: createStream([track]),
    track,
    label: video?.label || track.label || "Shared tab",
    stop: stopAll,
  };
}
