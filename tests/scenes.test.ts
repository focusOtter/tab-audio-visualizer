import { poseFace } from "../src/face";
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

  it("uses different bands to lift and stretch the upper mouth at the same loudness", () => {
    const mid = Array.from({ length: 48 }, (_, i) => i >= 16 && i < 26 ? 0.6 : 0);
    const upper = Array.from({ length: 48 }, (_, i) => i >= 28 && i < 40 ? 0.6 : 0);
    const lifted = mouthShape({ ...frame(0.5, true), bands: mid });
    const stretched = mouthShape({ ...frame(0.5, true), bands: upper });
    expect(lifted.open).toBe(stretched.open);
    expect(lifted.lift).toBeGreaterThan(stretched.lift);
    expect(lifted.stretch).toBeLessThan(stretched.stretch);
    expect(mouthShape({ ...frame(0, true), bands: upper })).toMatchObject({ lift: 0, stretch: 0 });
  });
});

describe("poseFace", () => {
  const mouth = { open: 0.75, round: 0.5, lift: 0, stretch: 0 };
  const vertex = (pose: Float32Array, i: number) => Array.from(pose.slice(i * 3, i * 3 + 3));

  it("lifts the upper lip, cheek and nose without moving the lower lip, chin or eyes", () => {
    const base = poseFace(mouth, 0.5);
    const lifted = poseFace({ ...mouth, lift: 1 }, 0.5);
    for (const i of [0, 13, 206, 98]) {
      expect(vertex(lifted, i)[1]).toBeGreaterThan(vertex(base, i)[1]);
    }
    for (const i of [14, 152, 33]) expect(vertex(lifted, i)).toEqual(vertex(base, i));
  });

  it("stretches both sets of lip corners outward without pulling the central lip sideways", () => {
    const base = poseFace(mouth, 0);
    const stretched = poseFace({ ...mouth, stretch: 1 }, 0);
    for (const i of [61, 78]) expect(vertex(stretched, i)[0]).toBeLessThan(vertex(base, i)[0]);
    for (const i of [291, 308]) expect(vertex(stretched, i)[0]).toBeGreaterThan(vertex(base, i)[0]);
    expect(vertex(stretched, 13)[0]).toBe(vertex(base, 13)[0]);
  });
});
