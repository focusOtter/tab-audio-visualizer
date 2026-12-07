import { createScene, idleFrame, SCENES, synthFrame } from "../src/scenes";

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
