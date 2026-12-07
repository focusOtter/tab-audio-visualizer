import { createScene, idleFrame, mouthShape, SCENES, synthFrame } from "../src/scenes";

function fakeContext() {
  const calls: string[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key: string) {
      if (key in target) return target[key];
      if (key.startsWith("create")) return () => gradient;
      return (..._args: unknown[]) => { calls.push(key); };
    },
    set(target, key: string, value) { target[key] = value; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("synthFrame", () => {
  it("stays in range across a few seconds", () => {
    for (let t = 0; t < 5; t += 0.13) {
      const f = synthFrame(t);
      expect(f.level).toBeGreaterThanOrEqual(0);
      expect(f.level).toBeLessThanOrEqual(1);
      expect(f.bands).toHaveLength(48);
      for (const b of f.bands) expect(b).toBeGreaterThanOrEqual(0);
      for (const b of f.bands) expect(b).toBeLessThanOrEqual(1);
    }
  });
});

describe.each(SCENES)("%s scene", (name) => {
  it("draws idle and loud frames without throwing", () => {
    const scene = createScene(name);
    const { ctx, calls } = fakeContext();
    for (let i = 0; i < 6; i++) scene.draw(ctx, 1920, 1080, i % 2 ? synthFrame(i) : idleFrame(i), i / 60);
    expect(calls).toContain("fillRect");
    expect(calls).toContain("stroke");
  });
});

describe("mouthShape", () => {
  const frame = (amp: number, lowHeavy: boolean) => ({
    level: amp,
    bands: Array.from({ length: 48 }, (_, i) => ((i < 14) === lowHeavy ? 0.8 : 0.1) * Math.min(1, amp * 2)),
    waveform: Float32Array.from({ length: 1024 }, (_, i) => amp * Math.sin(i / 8)),
  });

  it("stays closed in silence and opens on loud syllables", () => {
    expect(mouthShape(frame(0, true)).open).toBe(0);
    expect(mouthShape(frame(0.5, true)).open).toBeGreaterThan(0.6);
  });

  it("rounds the lips for bass-heavy vowels and widens them for bright ones", () => {
    expect(mouthShape(frame(0.5, true)).round).toBeGreaterThan(0.7);
    expect(mouthShape(frame(0.5, false)).round).toBeLessThan(0.3);
  });
});
