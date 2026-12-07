import { createAnalyserPipeline } from "../src/pipeline";
import { audioOnly, FakeAudioContext, FakeTrack } from "./fakes";

const stream = () => audioOnly([new FakeTrack("audio") as unknown as MediaStreamTrack]);

describe("createAnalyserPipeline", () => {
  it("routes the tab stream into an analyser only, never to the speakers", () => {
    const ctx = new FakeAudioContext();
    const s = stream();
    createAnalyserPipeline(ctx as unknown as AudioContext, s);

    expect(ctx.createMediaStreamSource).toHaveBeenCalledWith(s);
    expect(ctx.source.connections).toEqual([ctx.analyser]);
    expect(ctx.analyser.connections).toEqual([]);
    expect(ctx.source.connections).not.toContain(ctx.destination);
  });

  it("applies the analyser settings", () => {
    const ctx = new FakeAudioContext();
    createAnalyserPipeline(ctx as unknown as AudioContext, stream(), { fftSize: 1024, smoothing: 0.5 });
    expect(ctx.analyser.fftSize).toBe(1024);
    expect(ctx.analyser.smoothingTimeConstant).toBe(0.5);
  });

  it("reads silence as zero level", () => {
    const ctx = new FakeAudioContext();
    const p = createAnalyserPipeline(ctx as unknown as AudioContext, stream(), { bandCount: 8 });
    const f = p.read();
    expect(f.level).toBe(0);
    expect(f.bands).toHaveLength(8);
    expect(f.bands.every((b) => b === 0)).toBe(true);
  });

  it("rises with speech-level audio and decays after it stops", () => {
    const ctx = new FakeAudioContext();
    const p = createAnalyserPipeline(ctx as unknown as AudioContext, stream(), { bandCount: 8 });
    ctx.analyser.samples = (i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000);
    ctx.analyser.freqValue = 200;

    let loud = 0;
    for (let i = 0; i < 20; i++) loud = p.read().level;
    expect(loud).toBeGreaterThan(0.6);
    expect(p.read().bands[0]).toBeGreaterThan(0.5);

    ctx.analyser.samples = () => 0;
    ctx.analyser.freqValue = 0;
    const next = p.read().level;
    expect(next).toBeLessThan(loud);
    expect(next).toBeGreaterThan(0);
  });

  it("dispose() disconnects the graph", () => {
    const ctx = new FakeAudioContext();
    const p = createAnalyserPipeline(ctx as unknown as AudioContext, stream());
    p.dispose();
    expect(ctx.source.disconnect).toHaveBeenCalled();
    expect(ctx.analyser.disconnect).toHaveBeenCalled();
  });
});
