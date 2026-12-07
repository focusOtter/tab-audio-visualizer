import { vi } from "vitest";

export class FakeTrack extends EventTarget {
  stopped = false;
  constructor(
    readonly kind: "audio" | "video",
    readonly label = `${kind} track`,
    private settings: Record<string, unknown> = {},
  ) {
    super();
  }
  getSettings() {
    return this.settings;
  }
  stop() {
    this.stopped = true;
  }
  end() {
    this.stop();
    this.dispatchEvent(new Event("ended"));
  }
}

export class FakeStream {
  constructor(readonly tracks: FakeTrack[]) {}
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video");
  }
}

export function tabShare({ surface = "browser", audio = true } = {}) {
  const video = new FakeTrack("video", "Devin — voice", { displaySurface: surface });
  const tracks = [video];
  const audioTrack = audio ? new FakeTrack("audio", "Tab audio") : undefined;
  if (audioTrack) tracks.push(audioTrack);
  return { stream: new FakeStream(tracks), video, audio: audioTrack };
}

export function fakeMediaDevices(stream: FakeStream | Error) {
  return {
    getDisplayMedia: vi.fn(async () => {
      if (stream instanceof Error) throw stream;
      return stream as unknown as MediaStream;
    }),
    getUserMedia: vi.fn(async () => {
      throw new Error("getUserMedia must never be called");
    }),
  };
}

class FakeNode {
  readonly connections: unknown[] = [];
  connect = vi.fn((node: unknown) => {
    this.connections.push(node);
    return node;
  });
  disconnect = vi.fn();
}

export class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  smoothingTimeConstant = 0.8;
  minDecibels = -100;
  maxDecibels = -30;
  samples: (i: number) => number = () => 0;
  freqValue = 0;
  get frequencyBinCount() {
    return this.fftSize / 2;
  }
  getFloatTimeDomainData(out: Float32Array) {
    for (let i = 0; i < out.length; i++) out[i] = this.samples(i);
  }
  getByteFrequencyData(out: Uint8Array) {
    out.fill(this.freqValue);
  }
}

export class FakeAudioContext {
  sampleRate = 48000;
  state: AudioContextState = "suspended";
  destination = { kind: "destination" };
  source = new FakeNode();
  analyser = new FakeAnalyser();
  streams: unknown[] = [];
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
  createMediaStreamSource = vi.fn((stream: unknown) => {
    this.streams.push(stream);
    return this.source as unknown as MediaStreamAudioSourceNode;
  });
  createAnalyser = vi.fn(() => this.analyser as unknown as AnalyserNode);
}

export const audioOnly = (tracks: MediaStreamTrack[]) => new FakeStream(tracks as unknown as FakeTrack[]) as unknown as MediaStream;
