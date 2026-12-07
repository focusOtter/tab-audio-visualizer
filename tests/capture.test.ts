import { captureTabAudio, CaptureError, DISPLAY_MEDIA_OPTIONS } from "../src/capture";
import { audioOnly, fakeMediaDevices, tabShare } from "./fakes";

describe("DISPLAY_MEDIA_OPTIONS", () => {
  it("asks for a Chrome tab with its audio and keeps local playback on", () => {
    expect(DISPLAY_MEDIA_OPTIONS.video.displaySurface).toBe("browser");
    expect(DISPLAY_MEDIA_OPTIONS.audio.suppressLocalAudioPlayback).toBe(false);
    expect(DISPLAY_MEDIA_OPTIONS.systemAudio).toBe("exclude");
    expect(DISPLAY_MEDIA_OPTIONS.selfBrowserSurface).toBe("exclude");
    expect(DISPLAY_MEDIA_OPTIONS.monitorTypeSurfaces).toBe("exclude");
  });

  it("turns off voice processing so the agent's audio is analysed untouched", () => {
    expect(DISPLAY_MEDIA_OPTIONS.audio).toMatchObject({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
  });
});

describe("captureTabAudio", () => {
  it("returns an audio-only stream of the shared tab and drops the video", async () => {
    const share = tabShare();
    const md = fakeMediaDevices(share.stream);
    const capture = await captureTabAudio(md, audioOnly);

    expect(md.getDisplayMedia).toHaveBeenCalledWith(DISPLAY_MEDIA_OPTIONS);
    expect(capture.track).toBe(share.audio);
    expect(capture.stream.getTracks()).toEqual([share.audio]);
    expect(share.video.stopped).toBe(true);
    expect(share.audio!.stopped).toBe(false);
    expect(capture.label).toBe("Devin — voice");
  });

  it("keeps the visualizer focused instead of jumping to the shared tab", async () => {
    const md = fakeMediaDevices(tabShare().stream);
    const controller = { setFocusBehavior: vi.fn() };
    await captureTabAudio(md, audioOnly, controller);
    expect(md.getDisplayMedia).toHaveBeenCalledWith({ ...DISPLAY_MEDIA_OPTIONS, controller });
    expect(controller.setFocusBehavior).toHaveBeenCalledWith("no-focus-change");
  });

  it("never asks for the microphone", async () => {
    const md = fakeMediaDevices(tabShare().stream);
    await captureTabAudio(md, audioOnly);
    expect(md.getUserMedia).not.toHaveBeenCalled();
  });

  it("rejects a share without tab audio and releases it", async () => {
    const share = tabShare({ audio: false });
    await expect(captureTabAudio(fakeMediaDevices(share.stream), audioOnly)).rejects.toMatchObject({
      code: "no-audio",
    });
    expect(share.video.stopped).toBe(true);
  });

  it.each(["window", "monitor"])("rejects a %s share so only one tab is heard", async (surface) => {
    const share = tabShare({ surface });
    await expect(captureTabAudio(fakeMediaDevices(share.stream), audioOnly)).rejects.toMatchObject({
      code: "not-a-tab",
    });
    expect(share.audio!.stopped).toBe(true);
    expect(share.video.stopped).toBe(true);
  });

  it("reports a cancelled picker", async () => {
    const denied = Object.assign(new Error("denied"), { name: "NotAllowedError" });
    const err = await captureTabAudio(fakeMediaDevices(denied), audioOnly).catch((e) => e);
    expect(err).toBeInstanceOf(CaptureError);
    expect(err.code).toBe("cancelled");
  });

  it("reports browsers without getDisplayMedia", async () => {
    await expect(captureTabAudio(undefined, audioOnly)).rejects.toMatchObject({ code: "unsupported" });
  });

  it("stop() ends every track of the share", async () => {
    const share = tabShare();
    const capture = await captureTabAudio(fakeMediaDevices(share.stream), audioOnly);
    capture.stop();
    expect(share.audio!.stopped).toBe(true);
  });
});
