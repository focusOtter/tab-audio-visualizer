import { FACE_TRIANGLES, FACE_VERTICES } from "./facemesh";

const N = FACE_VERTICES.length / 3;
const MOUTH_Y = -4.27;
const LEFT_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const RIGHT_EYE = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const OUTER_LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const BROWS = [[46, 53, 52, 65, 55], [276, 283, 282, 295, 285]];
/** Outer eye corner, upper-lid point, and the side the wing flicks toward (screen x). */
const WINGS: [number, number, number][] = [[33, 160, -1], [263, 387, 1]];
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
  150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

function centre(ring: number[]) {
  let x = 0, y = 0, z = 0;
  for (const i of ring) { x += FACE_VERTICES[i * 3]; y += FACE_VERTICES[i * 3 + 1]; z += FACE_VERTICES[i * 3 + 2]; }
  return [x / ring.length, y / ring.length, z / ring.length];
}
const EYES = [centre(LEFT_EYE), centre(RIGHT_EYE)];

export type MouthPose = { open: number; round: number; lift: number; stretch: number };

const falloff = (x: number, y: number) => 1 - smooth(0, 1, x * x + y * y);
const MIDFACE = Array.from({ length: N }, (_, i) => {
  const x = FACE_VERTICES[i * 3], y = FACE_VERTICES[i * 3 + 1];
  const ax = Math.abs(x);
  return {
    side: Math.max(-1, Math.min(1, x)),
    lip: falloff(x / 2.4, (y - MOUTH_Y + 0.62) / 1.65) * smooth(-4.52, -4.05, y),
    corner: falloff((ax - 2.4) / 1.5, (y - MOUTH_Y) / 1.35),
    cheek: falloff((ax - (1.95 - 0.37 * (y + 2.4))) / 2.3, (y + 2.55) / 2.25),
    nose: falloff((ax - 0.85) / 1.45, (y + 1.25) / 1.35),
  };
});

type Poly = { idx: number[]; kind: 0 | 1 | 2 };

function insideOval(x: number, y: number) {
  let inside = false;
  for (let a = 0, b = FACE_OVAL.length - 1; a < FACE_OVAL.length; b = a++) {
    const xa = FACE_VERTICES[FACE_OVAL[a] * 3], ya = FACE_VERTICES[FACE_OVAL[a] * 3 + 1];
    const xb = FACE_VERTICES[FACE_OVAL[b] * 3], yb = FACE_VERTICES[FACE_OVAL[b] * 3 + 1];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

/** Cranium, ear modules and neck around the face mask, in the mesh's units. */
function buildHead() {
  const pts: number[] = [];
  const polys: Poly[] = [];
  const add = (x: number, y: number, z: number) => (pts.push(x, y, z), N + pts.length / 3 - 1);
  const outward = (idx: number[], ox: number, oy: number, oz: number) => {
    const p = (i: number) => [pts[(i - N) * 3], pts[(i - N) * 3 + 1], pts[(i - N) * 3 + 2]];
    const [a, b, c] = idx.map(p);
    const n = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    return n[0] * (a[0] - ox) + n[1] * (a[1] - oy) + n[2] * (a[2] - oz) > 0 ? idx : idx.slice().reverse();
  };
  // Cranium: an ellipsoid whose front, where the face mask sits, is cut away.
  const [cx, cy, cz, rx, ry, rz] = [0, 1.0, -1.6, 8.3, 10.4, 8.8];
  const LAT = 14, LON = 28;
  const grid: number[][] = [];
  for (let i = 0; i <= LAT; i++) {
    const th = (i / LAT) * Math.PI * 0.8;
    grid.push([]);
    for (let j = 0; j < LON; j++) {
      const ph = (j / LON) * Math.PI * 2;
      grid[i].push(add(cx + rx * Math.sin(th) * Math.sin(ph), cy + ry * Math.cos(th), cz + rz * Math.sin(th) * Math.cos(ph)));
    }
  }
  for (let i = 0; i < LAT; i++)
    for (let j = 0; j < LON; j++) {
      const idx = [grid[i][j], grid[i + 1][j], grid[i + 1][(j + 1) % LON], grid[i][(j + 1) % LON]];
      const v = idx.map((k) => [pts[(k - N) * 3], pts[(k - N) * 3 + 1], pts[(k - N) * 3 + 2]]);
      const mx = v.reduce((s, q) => s + q[0], 0) / 4, my = v.reduce((s, q) => s + q[1], 0) / 4;
      const mz = v.reduce((s, q) => s + q[2], 0) / 4;
      if (my < -5.6) continue;
      if (mz > cz + 1.2 && insideOval(mx * 0.97, my)) continue;
      polys.push({ idx: outward(idx, cx, cy, cz), kind: 1 });
    }
  // Ear modules: discs on each side of the head.
  for (const side of [-1, 1]) {
    const ring: number[] = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      ring.push(add(side * 8.5, -0.4 + Math.sin(a) * 2.4, -1.6 + Math.cos(a) * 1.7));
    }
    polys.push({ idx: outward(ring, 0, -0.4, -1.6), kind: 2 });
  }
  // Neck.
  const NECK = 18, rows = [-5.2, -7.4, -9.6, -11.8, -14];
  const neck = rows.map((y, r) =>
    Array.from({ length: NECK }, (_, j) => {
      const ph = (j / NECK) * Math.PI * 2;
      const w = 3.9 + r * 0.25;
      return add(w * Math.sin(ph), y, -1.8 + 3.5 * Math.cos(ph));
    }),
  );
  for (let r = 0; r < rows.length - 1; r++)
    for (let j = 0; j < NECK; j++)
      polys.push({
        idx: outward([neck[r][j], neck[r + 1][j], neck[r + 1][(j + 1) % NECK], neck[r][(j + 1) % NECK]], 0, rows[r], -1.8),
        kind: 1,
      });
  return { pts: Float32Array.from(pts), polys };
}

const HEAD = buildHead();
const TOTAL = N + HEAD.pts.length / 3;
const POLYS: Poly[] = [];
for (let k = 0; k < FACE_TRIANGLES.length; k += 3)
  POLYS.push({ idx: [FACE_TRIANGLES[k], FACE_TRIANGLES[k + 1], FACE_TRIANGLES[k + 2]], kind: 0 });
POLYS.push(...HEAD.polys);

/**
 * Pose the face mesh: `open` (0..1) drops the jaw and lower lip, `round` (0..1) purses the
 * lips for "oo" and widens them for "ee". `lift` raises the upper lip into the cheeks and
 * nose, `stretch` pulls the corners outward, and `blink` closes the upper eyelids.
 */
export function poseFace({ open, round, lift, stretch }: MouthPose, blink: number, out = new Float32Array(N * 3)) {
  for (let i = 0; i < N; i++) {
    let x = FACE_VERTICES[i * 3];
    let y = FACE_VERTICES[i * 3 + 1];
    let z = FACE_VERTICES[i * 3 + 2];
    // Slimmer, more feminine jawline.
    x *= 1 - 0.08 * smooth(-2, -9, y);
    // Lips purse or widen around the mouth.
    const near = Math.exp(-((x / 3.2) ** 2 + ((y - MOUTH_Y) / 1.4) ** 2));
    x *= 1 + (0.45 - round) * 0.32 * near;
    z += round * 0.35 * near;
    // Jaw: everything below the lip line drops, pinned toward the ears.
    const jaw = smooth(MOUTH_Y + 0.08, MOUTH_Y - 0.3, y) * (1 - smooth(2.2, 7, Math.abs(x)));
    y -= (open * 1.5 - 0.42) * jaw;
    z -= open * 0.35 * jaw;
    // Eyelids.
    for (const [ex, ey] of EYES) {
      const d = Math.hypot(x - ex, (y - ey) * 1.6);
      if (y > ey && d < 1.9) y -= (y - ey) * blink * 0.92 * (1 - smooth(1.2, 1.9, d));
    }
    const { side, lip, corner, cheek, nose } = MIDFACE[i];
    x += side * (stretch * (0.46 * corner + 0.12 * cheek) + lift * 0.14 * nose);
    y += lift * (0.66 * lip + 0.26 * cheek + 0.11 * nose) + stretch * (0.19 * corner + 0.13 * cheek);
    z += lift * (0.16 * lip + 0.19 * cheek + 0.14 * nose) - stretch * 0.12 * corner;
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

const posed = new Float32Array(TOTAL * 3);
posed.set(HEAD.pts, N * 3);
const sx = new Float32Array(TOTAL);
const sy = new Float32Array(TOTAL);
const sz = new Float32Array(TOTAL);
const order: number[] = [];

const B = [46, 230, 255];
const P = [168, 85, 247];
const mix = (k: number, a: number) => {
  const m = Math.min(1, Math.max(0, k));
  return `rgba(${B.map((v, i) => Math.round(v + (P[i] - v) * m)).join(", ")}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

function ring(g: CanvasRenderingContext2D, idx: number[]) {
  g.beginPath();
  idx.forEach((i, k) => (k ? g.lineTo(sx[i], sy[i]) : g.moveTo(sx[i], sy[i])));
  g.closePath();
}

/** Draws the posed head as a lit, neon-wired cyborg centred on (cx, cy); `size` is the face height in px. */
export function drawFaceMesh(
  g: CanvasRenderingContext2D, cx: number, cy: number, size: number, u: number,
  t: number, level: number, mouth: MouthPose, blink: number,
) {
  poseFace(mouth, blink, posed.subarray(0, N * 3));
  const yaw = Math.sin(t * 0.33) * 0.42;
  const pitch = Math.sin(t * 0.21) * 0.06 - 0.04;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const scale = size / 21;
  const D = 45;
  for (let i = 0; i < TOTAL; i++) {
    const x0 = posed[i * 3], y0 = posed[i * 3 + 1] + 0.6, z0 = posed[i * 3 + 2] + 1.4;
    const x = x0 * cyw + z0 * syw;
    let z = -x0 * syw + z0 * cyw;
    const y = y0 * cp - z * sp;
    z = y0 * sp + z * cp;
    const persp = D / (D - z);
    sx[i] = cx + x * scale * persp;
    sy[i] = cy - y * scale * persp;
    sz[i] = z;
  }

  // Painter's sort: far polygons first; back faces culled.
  order.length = 0;
  const depth = (k: number) => POLYS[k].idx.reduce((sum, i) => sum + sz[i], 0) / POLYS[k].idx.length;
  const zs: number[] = [];
  for (let k = 0; k < POLYS.length; k++) {
    const [a, b, c] = POLYS[k].idx;
    const cross = (sx[b] - sx[a]) * (sy[a] - sy[c]) - (sy[a] - sy[b]) * (sx[c] - sx[a]);
    if (cross > 0) { order.push(k); zs[k] = depth(k); }
  }
  order.sort((p, q) => zs[p] - zs[q]);

  const scan = ((t * 0.45) % 1.4) - 0.2;
  const top = cy - size * 0.75;
  g.lineJoin = "round";
  for (const k of order) {
    const { idx, kind } = POLYS[k];
    const [a, b, c] = idx;
    // Light from the upper left, in model space after posing.
    const ax = posed[a * 3], ay = posed[a * 3 + 1], az = posed[a * 3 + 2];
    const ux = posed[b * 3] - ax, uy = posed[b * 3 + 1] - ay, uz = posed[b * 3 + 2] - az;
    const vx = posed[c * 3] - ax, vy = posed[c * 3 + 1] - ay, vz = posed[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const lit = Math.max(0, nx * -0.35 + ny * 0.45 + nz * 0.82);
    const rim = Math.pow(1 - Math.abs(nz), 3);
    let my = 0, ymodel = 0;
    for (const i of idx) { my += sy[i]; ymodel += posed[i * 3 + 1]; }
    my /= idx.length; ymodel /= idx.length;
    const band = Math.exp(-((((my - top) / (size * 1.5) - scan) / 0.035) ** 2));
    const fade = smooth(-14.5, -8, ymodel);
    ring(g, idx);
    g.globalAlpha = fade;
    const sh = (kind === 0 ? 10 : 7) + lit * (kind === 0 ? 34 : 26);
    g.fillStyle = kind === 2 ? "#0b0a26" : `rgb(${Math.round(sh * 0.55)}, ${Math.round(sh * 0.6)}, ${Math.round(sh * 1.35 + 8)})`;
    g.fill();
    if (kind === 2) {
      g.strokeStyle = mix(0.05, 0.85 + level * 0.15);
      g.lineWidth = u * 0.16;
    } else {
      const hue = kind === 0 ? 0.15 + rim * 0.85 : 0.55 + rim * 0.45;
      g.strokeStyle = mix(hue, (kind === 0 ? 0.12 : 0.3) + lit * 0.22 + rim * 0.5 + band * 0.6 + level * 0.12);
      g.lineWidth = u * (kind === 0 ? 0.06 : 0.08);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  // Eyes and mouth cavity are drawn over the mesh.
  for (const eye of [LEFT_EYE, RIGHT_EYE]) {
    ring(g, eye);
    g.fillStyle = "#03020a";
    g.fill();
    let ex = 0, ey = 0;
    for (const i of eye) { ex += sx[i]; ey += sy[i]; }
    ex /= eye.length; ey /= eye.length;
    const r = scale * 0.55 * Math.max(0.15, 1 - blink);
    const iris = g.createRadialGradient(ex, ey, 0, ex, ey, r * 2.2);
    iris.addColorStop(0, "rgba(232, 251, 255, 0.95)");
    iris.addColorStop(0.25, mix(0, 0.9));
    iris.addColorStop(0.6, mix(0.6, 0.35 + level * 0.3));
    iris.addColorStop(1, mix(1, 0));
    g.fillStyle = iris;
    g.save();
    ring(g, eye);
    g.clip();
    g.fillRect(ex - r * 3, ey - r * 3, r * 6, r * 6);
    g.restore();
  }
  ring(g, INNER_LIPS);
  g.fillStyle = "#020108";
  g.fill();

  // Bright seams: face outline and lips.
  g.globalCompositeOperation = "lighter";
  g.strokeStyle = mix(0.1, 0.35);
  g.lineWidth = u * 0.1;
  ring(g, FACE_OVAL);
  g.stroke();
  g.strokeStyle = mix(0.85, 0.45 + level * 0.3);
  g.lineWidth = u * 0.1;
  ring(g, OUTER_LIPS);
  g.stroke();
  g.strokeStyle = mix(0.6, 0.35 + mouth.open * 0.4);
  g.lineWidth = u * 0.07;
  ring(g, INNER_LIPS);
  g.stroke();
  g.strokeStyle = mix(0.8, 0.55);
  g.lineWidth = u * 0.12;
  for (const brow of BROWS) {
    g.beginPath();
    brow.forEach((i, k) => (k ? g.lineTo(sx[i], sy[i]) : g.moveTo(sx[i], sy[i])));
    g.stroke();
  }
  // Eyeliner wings.
  g.strokeStyle = mix(0.2, 0.9);
  g.lineWidth = u * 0.14;
  for (const [corner, upper, dir] of WINGS) {
    g.beginPath();
    g.moveTo(sx[upper], sy[upper]);
    g.lineTo(sx[corner], sy[corner]);
    g.lineTo(sx[corner] + dir * scale * 0.9, sy[corner] - scale * 0.45);
    g.stroke();
  }
  for (let i = 0; i < N; i += 4) {
    if (sz[i] < 3.2) continue;
    g.fillStyle = `rgba(232, 251, 255, ${(0.25 + level * 0.4).toFixed(3)})`;
    g.fillRect(sx[i] - u * 0.05, sy[i] - u * 0.05, u * 0.1, u * 0.1);
  }
  g.globalCompositeOperation = "source-over";
}
