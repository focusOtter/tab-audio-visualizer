import type { AudioFrame } from "./pipeline";
import { clamp01, follow, levelFromRms, rms } from "./features";

export const BLUE = "#2ee6ff";
export const PURPLE = "#a855f7";
const INK = "#e6e9ff";
const MUTED = "#7d80a8";
const BG = "#05040f";
const HOT = "#e8fbff";
const MONO = '"Spline Sans Mono", ui-monospace, monospace';

export type SceneName = "face" | "plasma" | "ferro" | "contour" | "reactor" | "terrain" | "particles";
export const SCENES: SceneName[] = ["face", "plasma", "ferro", "contour", "reactor", "terrain", "particles"];

export interface Scene {
  /** `offset` (0..1) slides the centrepiece right to clear the intro card. */
  draw(g: CanvasRenderingContext2D, w: number, h: number, f: AudioFrame, t: number, offset?: number): void;
}

export const hudState = { label: "Devin", live: false };

const B = [46, 230, 255];
const P = [168, 85, 247];
/** Neon colour from electric blue (k=0) to purple (k=1). */
const neon = (a: number, k = 0) => {
  const m = Math.min(1, Math.max(0, k));
  const c = B.map((v, i) => Math.round(v + (P[i] - v) * m));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, a).toFixed(3)})`;
};
const ink = (a: number) => `rgba(150, 170, 255, ${a.toFixed(3)})`;

/** Gentle breathing motion before any tab is shared. */
export function idleFrame(t: number, bandCount = 48): AudioFrame {
  const level = 0.06 + 0.03 * Math.sin(t * 1.6);
  return {
    level,
    bands: Array.from({ length: bandCount }, (_, i) => 0.04 + 0.03 * Math.sin(t * 2 + i * 0.5)),
    waveform: new Float32Array(0),
  };
}

/** Speech-like stand-in signal for previews: syllable bursts with formant peaks. */
export function synthFrame(t: number, bandCount = 48, waveLen = 1024): AudioFrame {
  const syllable = Math.max(0, Math.sin(t * 7.3) * 0.6 + Math.sin(t * 3.1 + 1) * 0.5);
  const phrase = Math.sin(t * 0.9) > -0.6 ? 1 : 0.15;
  const level = Math.min(1, 0.25 + syllable * 0.7 * phrase);
  const bands = Array.from({ length: bandCount }, (_, i) => {
    const x = i / bandCount;
    const f1 = Math.exp(-(((x - 0.22 - 0.04 * Math.sin(t * 5)) / 0.07) ** 2));
    const f2 = 0.7 * Math.exp(-(((x - 0.45 - 0.06 * Math.sin(t * 4.2)) / 0.09) ** 2));
    const f3 = 0.4 * Math.exp(-(((x - 0.68) / 0.08) ** 2));
    const n = 0.12 * (0.5 + 0.5 * Math.sin(i * 12.9898 + t * 31));
    return Math.min(1, (f1 + f2 + f3 + n) * level * 1.1);
  });
  const waveform = new Float32Array(waveLen);
  for (let i = 0; i < waveLen; i++) {
    const p = (i / waveLen) * Math.PI * 2;
    waveform[i] =
      level * 0.6 * (Math.sin(p * 6 + t * 40) * 0.6 + Math.sin(p * 17 + t * 23) * 0.3 + Math.sin(p * 41 + t * 9) * 0.1);
  }
  return { level, bands, waveform };
}

function backdrop(g: CanvasRenderingContext2D, w: number, h: number, u: number) {
  g.fillStyle = BG;
  g.fillRect(0, 0, w, h);
  const step = u * 4;
  g.strokeStyle = ink(0.035);
  g.lineWidth = 1;
  g.beginPath();
  for (let x = (w / 2) % step; x < w; x += step) { g.moveTo(x, 0); g.lineTo(x, h); }
  for (let y = (h / 2) % step; y < h; y += step) { g.moveTo(0, y); g.lineTo(w, y); }
  g.stroke();
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(40, 10, 80, 0.18)");
  v.addColorStop(1, "rgba(0, 0, 0, 0.8)");
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

function bracket(g: CanvasRenderingContext2D, x: number, y: number, sx: number, sy: number, len: number) {
  g.beginPath();
  g.moveTo(x, y + sy * len);
  g.lineTo(x, y);
  g.lineTo(x + sx * len, y);
  g.stroke();
}

/** Corner brackets, readouts, level meter and mini spectrum shared by every scene. */
function hud(g: CanvasRenderingContext2D, w: number, h: number, f: AudioFrame, t: number, u: number, name: string) {
  const m = u * 3;
  // CRT scanlines over everything.
  g.fillStyle = "rgba(0, 0, 0, 0.22)";
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);

  g.strokeStyle = neon(0.7);
  g.lineWidth = Math.max(1, u * 0.18);
  const L = u * 3;
  bracket(g, m, m, 1, 1, L);
  bracket(g, w - m, m, -1, 1, L);
  bracket(g, m, h - m, 1, -1, L);
  bracket(g, w - m, h - m, -1, -1, L);

  g.textBaseline = "top";
  g.font = `500 ${u * 1.05}px ${MONO}`;
  g.textAlign = "left";
  const title = `${hudState.label.toUpperCase()} // VOICE LINK`;
  const jitter = Math.sin(t * 13) > 0.97 ? u * 0.35 : u * 0.08;
  g.fillStyle = neon(0.8, 1);
  g.fillText(title, m + u * 1.4 + jitter, m + u * 1.2);
  g.fillStyle = BLUE;
  g.fillText(title, m + u * 1.4, m + u * 1.2);
  g.fillStyle = MUTED;
  g.fillText(`SCENE ${name.toUpperCase()}`, m + u * 1.4, m + u * 2.8);

  g.textAlign = "right";
  g.fillStyle = hudState.live ? BLUE : INK;
  g.fillText(hudState.live ? "● LIVE · TAB AUDIO" : "STANDBY", w - m - u * 1.4, m + u * 1.2);
  g.fillStyle = MUTED;
  g.fillText("MIC OFFLINE", w - m - u * 1.4, m + u * 2.8);

  // Level readout + segmented meter, bottom left.
  const db = f.level > 0 ? -60 + f.level * 60 : -60;
  g.textAlign = "left";
  g.textBaseline = "bottom";
  g.fillStyle = MUTED;
  g.fillText("LEVEL", m + u * 1.4, h - m - u * 3.4);
  g.font = `500 ${u * 2.2}px ${MONO}`;
  g.fillStyle = INK;
  g.fillText(`${db.toFixed(1).padStart(5, " ")} dB`, m + u * 1.4, h - m - u * 1.1);
  const segs = 24;
  const sw = u * 0.55;
  for (let i = 0; i < segs; i++) {
    const on = i / segs < f.level;
    g.fillStyle = on ? neon(0.95, i / segs) : ink(0.08);
    g.fillRect(m + u * 13 + i * (sw + u * 0.25), h - m - u * 3.2, sw, u * 1.9);
  }

  // Mini spectrum + clock, bottom right.
  const bw = u * 0.42;
  const n = 32;
  const right = w - m - u * 1.4;
  for (let i = 0; i < n; i++) {
    const v = f.bands[Math.floor((i / n) * f.bands.length)] ?? 0;
    const bh = Math.max(u * 0.15, v * u * 3.2);
    g.fillStyle = neon(0.4 + v * 0.6, i / n);
    g.fillRect(right - (n - i) * (bw + u * 0.18), h - m - u * 1.1 - bh, bw, bh);
  }
  g.font = `500 ${u * 1.05}px ${MONO}`;
  g.textAlign = "right";
  g.fillStyle = MUTED;
  const secs = Math.floor(t);
  const clock = `T+${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
  g.fillText(clock, right, h - m - u * 4.6);
}

type Core = (g: CanvasRenderingContext2D, cx: number, cy: number, R: number, u: number, f: AudioFrame, t: number) => void;

function reactor(name: SceneName = "reactor", core?: Core): Scene {
  let spin = 0;
  return {
    draw(g, w, h, f, t, offset = 0) {
      const u = Math.min(w, h) / 60;
      backdrop(g, w, h, u);
      const cx = w / 2 + offset * w * 0.2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.3;
      spin += 0.004 + f.level * 0.03;

      // Crosshair.
      g.strokeStyle = ink(0.08);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx - R * 1.9, cy); g.lineTo(cx - R * 1.45, cy);
      g.moveTo(cx + R * 1.45, cy); g.lineTo(cx + R * 1.9, cy);
      g.moveTo(cx, cy - R * 1.6); g.lineTo(cx, cy - R * 1.45);
      g.moveTo(cx, cy + R * 1.45); g.lineTo(cx, cy + R * 1.6);
      g.stroke();

      // Glow.
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.6);
      glow.addColorStop(0, neon(0.22 + f.level * 0.3, 1));
      glow.addColorStop(0.5, neon(0.06, 0.6));
      glow.addColorStop(1, neon(0, 1));
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);

      // Outer degree ring with ticks.
      const rt = R * 1.38;
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * Math.PI * 2 - spin * 0.2;
        const major = i % 15 === 0;
        const len = major ? u * 1.2 : u * 0.45;
        g.strokeStyle = major ? neon(0.9) : ink(0.25);
        g.lineWidth = major ? u * 0.18 : u * 0.08;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * rt, cy + Math.sin(a) * rt);
        g.lineTo(cx + Math.cos(a) * (rt + len), cy + Math.sin(a) * (rt + len));
        g.stroke();
        if (major) {
          g.font = `500 ${u * 0.8}px ${MONO}`;
          g.fillStyle = MUTED;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(String(i * 2).padStart(3, "0"), cx + Math.cos(a) * (rt + u * 2.4), cy + Math.sin(a) * (rt + u * 2.4));
        }
      }

      // Segmented arcs, counter-rotating.
      const arcs: [number, number, number, number][] = [
        [R * 1.22, 6, u * 0.5, spin],
        [R * 1.1, 3, u * 0.22, -spin * 1.6],
        [R * 1.02, 24, u * 0.35, spin * 0.6],
      ];
      for (const [ai, [r, count, width, rot]] of arcs.entries()) {
        g.lineWidth = width;
        for (let i = 0; i < count; i++) {
          const a0 = rot + (i / count) * Math.PI * 2;
          const span = ((Math.PI * 2) / count) * (count > 10 ? 0.55 : 0.7);
          const v = f.bands[(i * 7) % f.bands.length] ?? 0;
          g.strokeStyle = count > 10 ? neon(0.3 + v * 0.7, 0.2 + v) : neon(0.75, ai * 0.5);
          g.beginPath();
          g.arc(cx, cy, r, a0, a0 + span);
          g.stroke();
        }
      }

      // Radial spectrum, mirrored.
      const n = name === "ferro" ? 0 : f.bands.length;
      const r0 = R * 0.62;
      g.lineCap = "round";
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < n * 2; i++) {
        const b = i < n ? i : n * 2 - 1 - i;
        const v = f.bands[b] ?? 0;
        const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        const len = u * 0.6 + v * R * 0.32;
        g.strokeStyle = neon(0.5 + v * 0.5, b / n);
        g.lineWidth = u * 0.42;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
        g.stroke();
      }
      g.lineCap = "butt";
      g.globalCompositeOperation = "source-over";

      if (core) {
        core(g, cx, cy, R, u, f, t);
        hud(g, w, h, f, t, u, name);
        return;
      }

      // Core with oscilloscope ring.
      const coreR = R * (0.42 + f.level * 0.1);
      const cg = g.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.3, coreR * 0.1, cx, cy, coreR);
      cg.addColorStop(0, HOT);
      cg.addColorStop(0.45, BLUE);
      cg.addColorStop(1, "#5b21b6");
      g.fillStyle = cg;
      g.beginPath();
      g.arc(cx, cy, coreR, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = BG;
      g.lineWidth = u * 0.25;
      g.beginPath();
      const wf = f.waveform;
      for (let i = 0; i <= 128; i++) {
        const s = wf[Math.floor((i / 128) * (wf.length - 1))] ?? 0;
        const a = (i / 128) * Math.PI * 2;
        const r = coreR * 0.62 + s * coreR * 0.4;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();

      hud(g, w, h, f, t, u, "reactor");
    },
  };
}

function terrain(): Scene {
  const rows: number[][] = [];
  const depth = 56;
  let acc = 0;
  return {
    draw(g, w, h, f, t) {
      const u = Math.min(w, h) / 60;
      g.fillStyle = BG;
      g.fillRect(0, 0, w, h);
      acc += 1;
      if (acc >= 2 || rows.length === 0) {
        acc = 0;
        rows.unshift([...f.bands]);
        if (rows.length > depth) rows.pop();
      }
      const horizon = h * 0.36;

      // Horizon sun.
      const sunR = h * (0.14 + f.level * 0.04);
      const sg = g.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, sunR * 3);
      sg.addColorStop(0, neon(0.4 + f.level * 0.3, 1));
      sg.addColorStop(0.3, neon(0.1, 0.7));
      sg.addColorStop(1, neon(0, 1));
      g.fillStyle = sg;
      g.fillRect(0, 0, w, h);
      g.save();
      g.beginPath();
      g.rect(0, 0, w, horizon);
      g.clip();
      const sunFill = g.createLinearGradient(0, horizon - sunR, 0, horizon);
      sunFill.addColorStop(0, BLUE);
      sunFill.addColorStop(1, PURPLE);
      g.fillStyle = sunFill;
      g.beginPath();
      g.arc(w / 2, horizon, sunR, Math.PI, 0);
      g.fill();
      g.beginPath();
      g.arc(w / 2, horizon, sunR * 1.01, Math.PI, 0);
      g.clip();
      g.fillStyle = BG;
      for (let i = 0; i < 7; i++) {
        const y = horizon - sunR * (0.08 + i * 0.13);
        g.fillRect(0, y, w, sunR * 0.03 * (7 - i) * 0.5);
      }
      g.restore();

      // Rows back to front, each occluding what's behind.
      const cols = 96;
      for (let r = rows.length - 1; r >= 0; r--) {
        const z = 1 + r * 0.22;
        const y0 = horizon + (h * 0.5) / z;
        const spread = (w * 1.5) / z;
        const amp = (h * 0.26) / z;
        const row = rows[r];
        const pts: [number, number][] = [];
        for (let c = 0; c <= cols; c++) {
          const x = c / cols;
          const centered = Math.abs(x - 0.5) * 2;
          const bi = Math.min(row.length - 1, Math.floor(centered * row.length));
          const v = row[bi] ?? 0;
          const fall = 1 - centered * 0.35;
          pts.push([w / 2 + (x - 0.5) * spread, y0 - v * amp * fall]);
        }
        g.fillStyle = BG;
        g.beginPath();
        g.moveTo(pts[0][0], h);
        for (const [x, y] of pts) g.lineTo(x, y);
        g.lineTo(pts[pts.length - 1][0], h);
        g.closePath();
        g.fill();
        const a = Math.max(0.06, 1 - r / depth);
        g.strokeStyle = r === 0 ? BLUE : neon(a * 0.9, r / (depth * 0.6));
        g.lineWidth = r === 0 ? u * 0.3 : Math.max(1, u * 0.16 * a);
        g.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
        g.stroke();
      }

      // Floor scanlines under the front row.
      g.strokeStyle = neon(0.18, 1);
      g.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        const k = ((i + (t * 0.8) % 1) / 9) ** 2;
        const y = horizon + h * 0.5 + k * h * 0.14;
        if (y > h) continue;
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      hud(g, w, h, f, t, u, "terrain");
    },
  };
}

function particles(): Scene {
  const N = 2400;
  const pts = Array.from({ length: N }, (_, i) => {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const phi = i * Math.PI * (3 - Math.sqrt(5));
    return { x: Math.cos(phi) * r, y, z: Math.sin(phi) * r, band: Math.abs(y) };
  });
  let rot = 0;
  return {
    draw(g, w, h, f, t, offset = 0) {
      const u = Math.min(w, h) / 60;
      backdrop(g, w, h, u);
      const cx = w / 2 + offset * w * 0.2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.3;
      rot += 0.003 + f.level * 0.012;
      const tilt = 0.35 + Math.sin(t * 0.2) * 0.1;
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.7);
      glow.addColorStop(0, neon(0.16 + f.level * 0.25, 1));
      glow.addColorStop(1, neon(0, 1));
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);

      // Orbit rings.
      g.lineWidth = u * 0.12;
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = neon(0.35 - k * 0.07, k * 0.5);
        g.beginPath();
        g.ellipse(cx, cy, R * (1.45 + k * 0.18), R * (0.32 + k * 0.05), -0.25 + k * 0.12 + rot * (k % 2 ? -0.6 : 0.4), 0, Math.PI * 2);
        g.stroke();
      }

      const cosR = Math.cos(rot), sinR = Math.sin(rot), cosT = Math.cos(tilt), sinT = Math.sin(tilt);
      const n = f.bands.length;
      const proj = pts.map((p) => {
        const v = f.bands[Math.min(n - 1, Math.floor(p.band * n))] ?? 0;
        const wobble = 1 + v * 0.42 + Math.sin(p.x * 6 + t * 2) * 0.015;
        let x = p.x * cosR - p.z * sinR;
        let z = p.x * sinR + p.z * cosR;
        const y = p.y * cosT - z * sinT;
        z = p.y * sinT + z * cosT;
        x *= wobble;
        const persp = 2.6 / (2.6 + z);
        return { sx: cx + x * R * persp, sy: cy + y * wobble * R * persp, z, v };
      });
      proj.sort((a, b) => b.z - a.z);
      g.globalCompositeOperation = "lighter";
      for (const p of proj) {
        const front = (1 - p.z) / 2;
        const s = u * (0.12 + front * 0.32 + p.v * 0.25);
        g.fillStyle = p.v > 0.55 && front > 0.5 ? HOT : neon(0.15 + front * 0.7, 1 - front + p.v * 0.3);
        g.fillRect(p.sx - s / 2, p.sy - s / 2, s, s);
      }
      g.globalCompositeOperation = "source-over";

      // Target reticle.
      g.strokeStyle = neon(0.85);
      g.lineWidth = u * 0.15;
      const rr = R * 1.15;
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2) + Math.PI / 4;
        g.beginPath();
        g.arc(cx, cy, rr, a - 0.18, a + 0.18);
        g.stroke();
      }
      hud(g, w, h, f, t, u, "particles");
    },
  };
}

/** Band energy for an angle, mirrored so the shape is symmetric left/right. */
function bandAt(f: AudioFrame, a: number) {
  const n = f.bands.length;
  if (!n) return 0;
  const x = Math.abs(((a / (Math.PI * 2)) % 1 + 1) % 1 - 0.5) * 2;
  return f.bands[Math.min(n - 1, Math.floor(x * n))] ?? 0;
}

/** Smooth, slowly morphing closed shape whose edge bulges with the voice. */
function blobPath(
  g: CanvasRenderingContext2D, cx: number, cy: number, r: number,
  f: AudioFrame, t: number, seed: number, amt: number, steps = 200,
) {
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const n =
      0.13 * Math.sin(2 * a + t * 0.9 + seed) +
      0.09 * Math.sin(3 * a - t * 1.3 + seed * 1.7) +
      0.06 * Math.sin(5 * a + t * 1.9 + seed * 2.3) +
      0.035 * Math.sin(9 * a - t * 2.6 + seed * 3.1);
    const d = r * (1 + amt * (n * (0.6 + f.level) + bandAt(f, a + seed) * 0.32));
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

/** Liquid plasma: layered translucent blobs, blue outside to purple inside. */
const plasmaCore: Core = (g, cx, cy, R, u, f, t) => {
  const base = R * (0.5 + f.level * 0.12);
  g.globalCompositeOperation = "lighter";
  const layers = 6;
  for (let k = 0; k < layers; k++) {
    const q = k / (layers - 1);
    const r = base * (1.05 - q * 0.55);
    const grad = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.3);
    grad.addColorStop(0, neon(0.5, 1 - q));
    grad.addColorStop(1, neon(0.05, q));
    g.fillStyle = grad;
    blobPath(g, cx, cy, r, f, t * (1 + q * 0.4), k * 1.9, 1.1 - q * 0.3);
    g.fill();
    g.strokeStyle = neon(0.65 - q * 0.3, q);
    g.lineWidth = u * (0.22 - q * 0.1);
    g.stroke();
  }
  const hot = g.createRadialGradient(cx, cy, 0, cx, cy, base * 0.45);
  hot.addColorStop(0, `rgba(232, 251, 255, ${(0.35 + f.level * 0.5).toFixed(3)})`);
  hot.addColorStop(1, "rgba(232, 251, 255, 0)");
  g.fillStyle = hot;
  g.fillRect(cx - base, cy - base, base * 2, base * 2);
  g.globalCompositeOperation = "source-over";
};

/** Ferrofluid: a dark glossy body that throws spikes on loud bands. */
const ferroCore: Core = (g, cx, cy, R, u, f, t) => {
  const base = R * (0.5 + f.level * 0.06);
  const spikes = 28;
  const rot = t * 0.15;
  const steps = 560;
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wob = 0.06 * Math.sin(3 * a + t * 1.1) + 0.04 * Math.sin(5 * a - t * 1.7);
    const v = bandAt(f, a);
    const spike = Math.pow(Math.max(0, Math.cos(spikes * (a + rot))), 10) * (0.15 + v * 1.6) * R * 0.5;
    const d = base * (1 + wob) + spike;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  const body = g.createRadialGradient(cx - base * 0.35, cy - base * 0.4, base * 0.05, cx, cy, base * 1.3);
  body.addColorStop(0, "#3b2a7a");
  body.addColorStop(0.45, "#120d33");
  body.addColorStop(1, "#05040f");
  g.save();
  g.shadowColor = BLUE;
  g.shadowBlur = u * (2 + f.level * 4);
  g.fillStyle = body;
  g.fill();
  g.restore();
  const rim = g.createLinearGradient(cx - base, cy - base, cx + base, cy + base);
  rim.addColorStop(0, BLUE);
  rim.addColorStop(1, PURPLE);
  g.strokeStyle = rim;
  g.lineWidth = u * 0.3;
  g.stroke();
  g.strokeStyle = "rgba(232, 251, 255, 0.55)";
  g.lineWidth = u * 0.35;
  g.lineCap = "round";
  g.beginPath();
  g.arc(cx - base * 0.1, cy - base * 0.1, base * 0.72, Math.PI * 1.08, Math.PI * 1.38);
  g.stroke();
  g.lineCap = "butt";
};

/** Holographic contour stack: dozens of morphing outlines, like a topo map of the voice. */
const contourCore: Core = (g, cx, cy, R, u, f, t) => {
  const base = R * (0.62 + f.level * 0.1);
  const n = 34;
  g.globalCompositeOperation = "lighter";
  for (let k = 0; k < n; k++) {
    const q = k / (n - 1);
    g.strokeStyle = neon(0.15 + (1 - q) * 0.6, q);
    g.lineWidth = k === 0 ? u * 0.3 : u * 0.1;
    blobPath(g, cx, cy, base * (1 - q * 0.92), f, t - q * 1.2, q * 2.5, 1.2 - q * 0.4, 160);
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
};

/**
 * Mouth pose for one audio frame. `open` follows the raw loudness of this frame (not the
 * smoothed level), so the jaw moves with each syllable; `round` is how bass-heavy the voice
 * is right now: "oo"/"oh" vowels round the lips, "ee"/"s" sounds widen them.
 */
export function mouthShape(f: AudioFrame): { open: number; round: number } {
  const loud = f.waveform.length ? levelFromRms(rms(f.waveform), -50) : f.level;
  const n = f.bands.length;
  const mean = (a: number, b: number) => {
    const s = f.bands.slice(Math.floor(a * n), Math.max(Math.floor(a * n) + 1, Math.floor(b * n)));
    return s.length ? s.reduce((x, y) => x + y, 0) / s.length : 0;
  };
  const low = mean(0, 0.3);
  const high = mean(0.4, 0.85);
  return { open: clamp01((loud - 0.12) * 1.5), round: low + high > 0.02 ? clamp01(low / (low + high)) : 0.5 };
}

/** Cybernetic woman in contour lines who mouths the words as they arrive. */
function face(): Scene {
  const base = reactor("face", contourHalo);
  let open = 0;
  let round = 0.5;
  return {
    draw(g, w, h, f, t, offset = 0) {
      base.draw(g, w, h, f, t, offset);
      const u = Math.min(w, h) / 60;
      const cx = w / 2 + offset * w * 0.2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.3;
      const m = mouthShape(f);
      open = follow(open, m.open, 0.75, 0.4);
      round = follow(round, m.round, 0.3, 0.3);
      drawFace(g, cx, cy, R * 1.18, u, f, t, open, round);
    },
  };
}

/** Faint outer contour rings behind the head. */
const contourHalo: Core = (g, cx, cy, R, u, f, t) => {
  g.globalCompositeOperation = "lighter";
  for (let k = 0; k < 10; k++) {
    const q = k / 9;
    g.strokeStyle = neon(0.05 + (1 - q) * 0.16, q);
    g.lineWidth = u * 0.08;
    blobPath(g, cx, cy, R * (1.25 - q * 0.3) * (1 + f.level * 0.06), f, t - q, q * 2.5, 0.9, 140);
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
};

/** Slim feminine head outline: narrow chin, soft cheekbones, jaw that drops as she talks. */
function headPath(
  g: CanvasRenderingContext2D, cx: number, cy: number, s: number, R: number,
  f: AudioFrame, t: number, seed: number, jaw: number, steps = 200,
) {
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const sin = Math.sin(a);
    const wob = 0.012 * Math.sin(3 * a + t * 1.1 + seed) + 0.01 * Math.sin(5 * a - t * 1.6 + seed) + bandAt(f, a) * 0.03;
    const lower = Math.max(0, sin);
    const chin = 1 - 0.36 * lower ** 2.2;
    const cheek = 1 + 0.05 * Math.exp(-(((sin - 0.15) / 0.22) ** 2));
    const x = cx + Math.cos(a) * R * 0.5 * s * chin * cheek * (1 + wob);
    let y = cy + sin * R * (sin > 0 ? 0.86 : 0.78) * s * (1 + wob);
    if (sin > 0.3) y += jaw * R * 0.06 * (sin - 0.3) / 0.7;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

function line(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

function node(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 3);
  glow.addColorStop(0, `rgba(232, 251, 255, ${Math.min(1, a).toFixed(3)})`);
  glow.addColorStop(0.35, neon(a * 0.6));
  glow.addColorStop(1, neon(0));
  g.fillStyle = glow;
  g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
}

/** A cybernetic woman's face in neon contour lines that mouths the voice. */
function drawFace(
  g: CanvasRenderingContext2D, cx: number, cy: number, R: number, u: number,
  f: AudioFrame, t: number, open: number, round: number,
) {
  const by = cy - R * 0.02;
  const lvl = f.level;

  // Neck and collar ring.
  g.globalCompositeOperation = "lighter";
  g.lineWidth = u * 0.12;
  for (const side of [-1, 1]) {
    g.strokeStyle = neon(0.5, 0.6);
    line(g, [[cx + side * R * 0.17, by + R * 0.72], [cx + side * R * 0.19, by + R * 1.08], [cx + side * R * 0.42, by + R * 1.22]]);
    g.strokeStyle = neon(0.3, 0.9);
    line(g, [[cx + side * R * 0.1, by + R * 0.8], [cx + side * R * 0.12, by + R * 1.04]]);
  }
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = neon(0.45 - k * 0.12, 0.5 + k * 0.2);
    g.beginPath();
    g.ellipse(cx, by + R * 1.06 + k * u * 0.5, R * (0.24 + k * 0.03), R * 0.05, 0, 0, Math.PI);
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";

  // Dark mask so the halo doesn't show through the face.
  headPath(g, cx, by, 1.02, R, f, t, 0, open);
  g.fillStyle = "rgba(5, 4, 15, 0.86)";
  g.fill();

  g.globalCompositeOperation = "lighter";
  for (let k = 0; k < 10; k++) {
    const q = k / 9;
    g.strokeStyle = neon(0.1 + (1 - q) * 0.6, q * 0.9);
    g.lineWidth = k === 0 ? u * 0.28 : u * 0.08;
    headPath(g, cx, by + q * R * 0.03, 1 - q * 0.08, R, f, t - q * 0.8, q * 2, open * (1 - q * 0.4));
    g.stroke();
  }

  // Sleek helmet crest: swept panel lines over the crown.
  for (let k = 0; k < 6; k++) {
    const q = k / 5;
    g.strokeStyle = neon(0.65 - q * 0.4, 0.4 + q * 0.6);
    g.lineWidth = u * (k === 0 ? 0.24 : 0.1);
    g.beginPath();
    g.ellipse(cx, by - R * 0.06, R * (0.56 + q * 0.07), R * (0.86 + q * 0.06), 0, Math.PI * (1.02 + q * 0.03), Math.PI * (1.98 - q * 0.03));
    g.stroke();
  }

  // Temple modules where the ears would be, with a rotating status arc.
  for (const side of [-1, 1]) {
    const mx = cx + side * R * 0.53;
    const my = by - R * 0.05;
    g.strokeStyle = neon(0.8, 0.5);
    g.lineWidth = u * 0.18;
    g.beginPath(); g.arc(mx, my, R * 0.07, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = HOT;
    g.lineWidth = u * 0.2;
    g.beginPath(); g.arc(mx, my, R * 0.1, t * 2 * side, t * 2 * side + 0.6 + lvl * 2.5); g.stroke();
    node(g, mx, my, R * 0.015, 0.5 + lvl * 0.6);
    // Circuit seam running from the module down the cheek.
    g.strokeStyle = neon(0.45, 0.7);
    g.lineWidth = u * 0.08;
    const sx = mx - side * R * 0.07;
    line(g, [[sx, my + R * 0.03], [sx - side * R * 0.05, my + R * 0.2], [sx - side * R * 0.05, my + R * 0.34], [sx - side * R * 0.11, my + R * 0.44]]);
    node(g, sx - side * R * 0.05, my + R * 0.2, R * 0.008, 0.5 + lvl * 0.5);
    node(g, sx - side * R * 0.11, my + R * 0.44, R * 0.008, 0.4 + lvl * 0.5);
  }

  // Forehead LED pulses with the voice.
  node(g, cx, by - R * 0.38, R * (0.012 + lvl * 0.01), 0.5 + lvl * 0.7);

  // Eyes: almond shapes with a flicked lash line, a glowing iris, blinking every few seconds.
  const cyc = (t + 0.7) % 4.3;
  const blink = cyc < 0.16 ? Math.abs(Math.cos((cyc / 0.16) * Math.PI)) : 1;
  const ey = by - R * 0.12;
  const look = Math.sin(t * 0.6) * R * 0.01;
  for (const side of [-1, 1]) {
    const ex = cx + side * R * 0.2;
    const ew = R * 0.1;
    const eh = R * 0.045 * blink;
    const inner = ex - side * ew;
    const outer = ex + side * ew;
    // Brow.
    g.strokeStyle = neon(0.55, 0.5);
    g.lineWidth = u * 0.12;
    g.beginPath();
    g.moveTo(inner, ey - R * 0.08);
    g.quadraticCurveTo(ex, ey - R * 0.13 - lvl * R * 0.01, outer + side * R * 0.02, ey - R * 0.07);
    g.stroke();
    // Almond outline, nested twice.
    for (let k = 0; k < 3; k++) {
      const gr = k * u * 0.35;
      g.strokeStyle = neon(0.85 - k * 0.25, 0.1 + k * 0.4);
      g.lineWidth = u * (k === 0 ? 0.2 : 0.08);
      g.beginPath();
      g.moveTo(inner - side * gr, ey);
      g.quadraticCurveTo(ex, ey - eh * 2 - gr, outer + side * gr, ey - R * 0.012);
      g.quadraticCurveTo(ex, ey + eh * 1.6 + gr, inner - side * gr, ey);
      g.stroke();
    }
    // Lash flick at the outer corner.
    g.strokeStyle = neon(0.9, 0.3);
    g.lineWidth = u * 0.16;
    line(g, [[outer, ey - R * 0.012], [outer + side * R * 0.045, ey - R * 0.04]]);
    if (blink > 0.4) {
      g.strokeStyle = neon(0.9, 0);
      g.lineWidth = u * 0.12;
      g.beginPath(); g.arc(ex + look, ey - R * 0.004, R * 0.028 * blink, 0, Math.PI * 2); g.stroke();
      node(g, ex + look, ey - R * 0.004, R * (0.012 + lvl * 0.006), 0.7 + lvl * 0.4);
    }
    // Cheekbone highlight.
    g.strokeStyle = neon(0.35, 0.8);
    g.lineWidth = u * 0.08;
    g.beginPath();
    g.arc(cx + side * R * 0.18, by + R * 0.12, R * 0.17, side > 0 ? -0.2 : Math.PI - 0.7, side > 0 ? 0.7 : Math.PI + 0.2);
    g.stroke();
  }

  // Nose: a fine bridge line and a small tip.
  g.strokeStyle = neon(0.4, 0.4);
  g.lineWidth = u * 0.08;
  line(g, [[cx - R * 0.01, by - R * 0.04], [cx - R * 0.02, by + R * 0.16]]);
  g.beginPath();
  g.arc(cx, by + R * 0.18, R * 0.035, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();

  // Mouth: full lips with a cupid's bow; height follows loudness, width narrows for round vowels.
  const my = by + R * 0.37 + open * R * 0.04;
  const mw = R * 0.24 * (1.15 - round * 0.4);
  const mh = R * 0.008 + open * R * 0.1 * (0.8 + round * 0.4);
  const lip = R * 0.035;
  const curve = (dir: -1 | 1, gap: number, thick: number, s: number) => {
    const env = Math.pow(Math.sin(Math.PI * s), 0.7);
    const bow = dir < 0 ? -lip * 0.5 * Math.exp(-(((s - 0.5) / 0.08) ** 2)) : 0;
    return my + dir * (gap * env + thick * env) - bow * env;
  };
  const lipShape = (dir: -1 | 1, grow: number) => {
    const hw = mw / 2 + grow;
    const steps = 48;
    const gap = dir < 0 ? mh * 0.4 : mh * 0.6;
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const x = cx - hw + s * hw * 2;
      const y = curve(dir, gap, lip * (dir < 0 ? 1 : 1.25) + grow * 0.5, s);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const s = i / steps;
      g.lineTo(cx - hw + s * hw * 2, my + dir * gap * Math.pow(Math.sin(Math.PI * s), 0.7));
    }
    g.closePath();
  };
  // Mouth opening glow.
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const s = i / 48;
    const x = cx - mw / 2 + s * mw;
    const y = my - mh * 0.4 * Math.pow(Math.sin(Math.PI * s), 0.7);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  for (let i = 48; i >= 0; i--) {
    const s = i / 48;
    g.lineTo(cx - mw / 2 + s * mw, my + mh * 0.6 * Math.pow(Math.sin(Math.PI * s), 0.7));
  }
  g.closePath();
  const inner = g.createRadialGradient(cx, my, 0, cx, my, mw * 0.55);
  inner.addColorStop(0, neon(0.2 + open * 0.6, 0));
  inner.addColorStop(1, neon(0.03, 1));
  g.fillStyle = inner;
  g.fill();
  for (const dir of [-1, 1] as const) {
    lipShape(dir, 0);
    const fill = g.createLinearGradient(cx - mw / 2, my, cx + mw / 2, my);
    fill.addColorStop(0, neon(0.2, 1));
    fill.addColorStop(0.5, neon(0.38 + open * 0.2, 0.7));
    fill.addColorStop(1, neon(0.2, 1));
    g.fillStyle = fill;
    g.fill();
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = k === 0 && open > 0.8 ? HOT : neon(0.85 - k * 0.25, 0.5 + k * 0.25);
      g.lineWidth = u * (k === 0 ? 0.18 : 0.08);
      lipShape(dir, k * u * 0.4);
      g.stroke();
    }
  }
  g.globalCompositeOperation = "source-over";
}

export function createScene(name: SceneName): Scene {
  if (name === "face") return face();
  if (name === "plasma") return reactor("plasma", plasmaCore);
  if (name === "ferro") return reactor("ferro", ferroCore);
  if (name === "contour") return reactor("contour", contourCore);
  if (name === "terrain") return terrain();
  if (name === "particles") return particles();
  return reactor();
}
