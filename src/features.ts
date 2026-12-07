/** Root-mean-square level of time-domain samples in [-1, 1]. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** Maps an RMS level to 0..1 on a dB scale, with `floorDb` as silence. */
export function levelFromRms(value: number, floorDb = -60): number {
  if (value <= 0) return 0;
  const db = 20 * Math.log10(value);
  return clamp01((db - floorDb) / -floorDb);
}

/**
 * Averages byte frequency data (0..255) into `count` log-spaced bands between
 * `minHz` and `maxHz`, each normalised to 0..1.
 */
export function bandEnergies(
  freq: Uint8Array,
  sampleRate: number,
  count: number,
  minHz = 60,
  maxHz = 8000,
): number[] {
  const nyquist = sampleRate / 2;
  const binHz = nyquist / freq.length;
  const bands: number[] = [];
  const ratio = maxHz / minHz;
  for (let b = 0; b < count; b++) {
    const lo = minHz * ratio ** (b / count);
    const hi = minHz * ratio ** ((b + 1) / count);
    const start = Math.min(freq.length - 1, Math.floor(lo / binHz));
    const end = Math.min(freq.length, Math.max(start + 1, Math.ceil(hi / binHz)));
    let sum = 0;
    for (let i = start; i < end; i++) sum += freq[i];
    bands.push(sum / (end - start) / 255);
  }
  return bands;
}

/** One-pole envelope follower: rises at `attack`, falls at `release` (0..1 per frame). */
export function follow(prev: number, next: number, attack = 0.5, release = 0.08): number {
  const k = next > prev ? attack : release;
  return prev + (next - prev) * k;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
