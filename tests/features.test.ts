import { bandEnergies, clamp01, follow, levelFromRms, rms } from "../src/features";

describe("rms", () => {
  it("is 0 for silence and empty input", () => {
    expect(rms(new Float32Array(128))).toBe(0);
    expect(rms(new Float32Array(0))).toBe(0);
  });
  it("is 1/sqrt(2) for a full-scale sine", () => {
    const s = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 100 * i) / 48000));
    expect(rms(s)).toBeCloseTo(Math.SQRT1_2, 3);
  });
});

describe("levelFromRms", () => {
  it("maps the dB range to 0..1", () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(1)).toBe(1);
    expect(levelFromRms(0.001)).toBeCloseTo(0, 5);
    expect(levelFromRms(10 ** (-30 / 20))).toBeCloseTo(0.5, 5);
  });
});

describe("bandEnergies", () => {
  it("returns the requested number of normalised bands", () => {
    const freq = new Uint8Array(1024).fill(255);
    const bands = bandEnergies(freq, 48000, 16);
    expect(bands).toHaveLength(16);
    expect(bands.every((b) => b === 1)).toBe(true);
  });
  it("puts a low tone in the low bands", () => {
    const freq = new Uint8Array(1024);
    const binHz = 24000 / 1024;
    freq[Math.round(150 / binHz)] = 255;
    const bands = bandEnergies(freq, 48000, 8);
    expect(bands[1]).toBeGreaterThan(0);
    expect(bands.slice(3).every((b) => b === 0)).toBe(true);
  });
});

describe("follow", () => {
  it("attacks faster than it releases", () => {
    const up = follow(0, 1) - 0;
    const down = 1 - follow(1, 0);
    expect(up).toBeGreaterThan(down);
  });
});

describe("clamp01", () => {
  it("clamps", () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(0.4)).toBe(0.4);
  });
});
