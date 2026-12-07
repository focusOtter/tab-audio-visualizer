import { startSession } from "../src/session";
import { audioOnly, FakeAudioContext, fakeMediaDevices, tabShare } from "./fakes";

async function start() {
  const share = tabShare();
  const md = fakeMediaDevices(share.stream);
  const ctx = new FakeAudioContext();
  const onEnded = vi.fn();
  const session = await startSession({
    mediaDevices: md,
    createStream: audioOnly,
    createContext: () => ctx as unknown as AudioContext,
    onEnded,
  });
  return { share, md, ctx, onEnded, session };
}

describe("startSession", () => {
  it("captures the tab, resumes audio and feeds the analyser, without the mic", async () => {
    const { md, ctx, session } = await start();
    expect(md.getUserMedia).not.toHaveBeenCalled();
    expect(ctx.resume).toHaveBeenCalled();
    expect(ctx.streams).toEqual([session.capture.stream]);
    expect(ctx.analyser.connections).toEqual([]);
  });

  it("tears down when the user stops sharing the tab", async () => {
    const { share, ctx, onEnded } = await start();
    share.audio!.end();
    expect(ctx.source.disconnect).toHaveBeenCalled();
    expect(ctx.close).toHaveBeenCalled();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("stop() is idempotent", async () => {
    const { session, ctx, onEnded } = await start();
    session.stop();
    session.stop();
    expect(ctx.close).toHaveBeenCalledTimes(1);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
});
