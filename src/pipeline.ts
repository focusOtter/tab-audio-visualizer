import { bandEnergies, follow, levelFromRms, rms } from "./features";

export interface AudioFrame {
  /** Smoothed loudness, 0..1. */
  level: number;
  /** Smoothed log-spaced band energies, 0..1. */
  bands: number[];
  /** Raw time-domain samples for waveform drawing. */
  waveform: Float32Array;
}

export interface PipelineOptions {
  fftSize?: number;
  smoothing?: number;
  bandCount?: number;
}

export interface AnalyserPipeline {
  analyser: AnalyserNode;
  read(): AudioFrame;
  dispose(): void;
}

type AudioGraph = Pick<AudioContext, "createMediaStreamSource" | "createAnalyser" | "sampleRate">;

/**
 * Tab stream -> MediaStreamAudioSourceNode -> AnalyserNode. The analyser is never
 * connected to the context's destination: the tab already plays through the
 * speakers, so routing it here too would double the audio.
 */
export function createAnalyserPipeline(
  ctx: AudioGraph,
  stream: MediaStream,
  { fftSize = 2048, smoothing = 0.75, bandCount = 48 }: PipelineOptions = {},
): AnalyserPipeline {
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = fftSize;
  analyser.smoothingTimeConstant = smoothing;
  analyser.minDecibels = -90;
  analyser.maxDecibels = -20;
  source.connect(analyser);

  const waveform = new Float32Array(analyser.fftSize);
  const freq = new Uint8Array(analyser.frequencyBinCount);
  let level = 0;
  let bands = new Array<number>(bandCount).fill(0);

  return {
    analyser,
    read() {
      analyser.getFloatTimeDomainData(waveform);
      analyser.getByteFrequencyData(freq);
      level = follow(level, levelFromRms(rms(waveform)));
      const next = bandEnergies(freq, ctx.sampleRate, bandCount);
      bands = bands.map((b, i) => follow(b, next[i], 0.6, 0.12));
      return { level, bands, waveform };
    },
    dispose() {
      source.disconnect();
      analyser.disconnect();
    },
  };
}
