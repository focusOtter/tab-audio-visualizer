import "./style.css";
import { CaptureError } from "./capture";
import { createScene, hudState, idleFrame, SCENES, synthFrame, type Scene, type SceneName } from "./scenes";
import { startSession, type LiveSession } from "./session";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $<HTMLElement>("stage");
const canvas = $<HTMLCanvasElement>("canvas");
const startBtn = $<HTMLButtonElement>("start");
const stopBtn = $<HTMLButtonElement>("stop");
const modeBtn = $<HTMLButtonElement>("mode");
const hideBtn = $<HTMLButtonElement>("hide");
const fsBtn = $<HTMLButtonElement>("fullscreen");
const statusEl = $<HTMLElement>("status");
const errorEl = $<HTMLElement>("error");
const dot = $<HTMLElement>("dot");

const params = new URLSearchParams(location.search);
hudState.label = params.get("label") || "Devin";
$<HTMLElement>("title").textContent = hudState.label;
const preview = params.has("preview");
let mode: SceneName = SCENES.includes(params.get("scene") as SceneName) ? (params.get("scene") as SceneName) : "plasma";
let scene: Scene = createScene(mode);
if (params.has("chromeless")) stage.classList.add("chromeless");
let session: LiveSession | null = null;
const g = canvas.getContext("2d")!;

function setMode(next: SceneName) {
  if (next !== mode) scene = createScene(next);
  mode = next;
  modeBtn.textContent = mode[0].toUpperCase() + mode.slice(1);
}
const nextMode = () => SCENES[(SCENES.indexOf(mode) + 1) % SCENES.length];
setMode(mode);

function setLive(live: boolean) {
  stage.classList.toggle("live", live);
  hudState.live = live;
  dot.classList.toggle("live", live);
  stopBtn.hidden = !live;
  statusEl.textContent = live ? "live · tab audio" : "waiting for a tab";
}

async function start() {
  errorEl.textContent = "";
  try {
    session = await startSession({ onEnded: () => { session = null; setLive(false); } });
    setLive(true);
  } catch (err) {
    errorEl.textContent = err instanceof CaptureError ? err.message : `Couldn't start: ${(err as Error).message}`;
  }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { width, height } = stage.getBoundingClientRect();
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
}
new ResizeObserver(resize).observe(stage);

let offset = 1;
function frame(ms: number) {
  const t = ms / 1000;
  const data = session ? session.pipeline.read() : preview ? synthFrame(t) : idleFrame(t);
  const introVisible = !session && !stage.classList.contains("chromeless");
  offset += ((introVisible ? 1 : 0) - offset) * 0.06;
  scene.draw(g, canvas.width, canvas.height, data, t, offset);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const toggleChrome = () => stage.classList.toggle("chromeless");
const toggleFullscreen = () =>
  document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen();

startBtn.addEventListener("click", start);
stopBtn.addEventListener("click", () => session?.stop());
modeBtn.addEventListener("click", () => setMode(nextMode()));
hideBtn.addEventListener("click", toggleChrome);
fsBtn.addEventListener("click", toggleFullscreen);
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "h") toggleChrome();
  else if (key === "f") void toggleFullscreen();
  else if (key === "m") setMode(nextMode());
  else if (key === " " && !session && !(e.target instanceof HTMLButtonElement)) void start();
  else if (key === "escape" && session) session.stop();
});
