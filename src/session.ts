import { captureTabAudio, type TabAudioCapture } from "./capture";
import { createAnalyserPipeline, type AnalyserPipeline, type PipelineOptions } from "./pipeline";

export interface LiveSession {
  capture: TabAudioCapture;
  pipeline: AnalyserPipeline;
  stop(): void;
}

export interface SessionDeps {
  mediaDevices?: Pick<MediaDevices, "getDisplayMedia">;
  createStream?: (tracks: MediaStreamTrack[]) => MediaStream;
  createContext?: () => AudioContext;
  onEnded?: () => void;
  pipeline?: PipelineOptions;
}

/** Captures a tab's audio and wires it into an analyser. Ends when the tab share ends. */
export async function startSession({
  mediaDevices,
  createStream,
  createContext = () => new AudioContext({ latencyHint: "interactive" }),
  onEnded,
  pipeline: options,
}: SessionDeps = {}): Promise<LiveSession> {
  const capture = await captureTabAudio(mediaDevices ?? globalThis.navigator?.mediaDevices, createStream);
  const ctx = createContext();
  if (ctx.state === "suspended") await ctx.resume();
  const pipeline = createAnalyserPipeline(ctx, capture.stream, options);

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    pipeline.dispose();
    capture.stop();
    void ctx.close();
    onEnded?.();
  };
  capture.track.addEventListener("ended", stop);
  return { capture, pipeline, stop };
}
