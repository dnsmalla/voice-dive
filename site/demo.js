// The demo: the kit's own circle, commands and safety rules, with recorded sound in place of the models, which need a Mac.
import { mountVoice } from "./kit/circle.js";
import { pcmOf } from "./kit/mic.js";
import { FRAME, RATE } from "./kit/segmenter.js";

const $ = (id) => document.getElementById(id);
const LINES = ["Add milk.", "What is on the list?", "Press sort.", "Yes.", "Clear the list.", "No.", "Press delete everything.", "Type blue shoes into the search box.", "Stop.", "Voice off."];
const clips = await fetch("audio/clips.json").then((r) => r.json()).catch(() => ({}));

// ---- the list --------------------------------------------------------------------------------------------------------
let items = ["bread", "apples"];
function show() {
  const li = (text, empty) => { const el = document.createElement("li"); el.textContent = text; if (empty) el.dataset.empty = ""; return el; };
  $("tasks").replaceChildren(...(items.length ? items.map((t) => li(t)) : [li("Nothing on the list", true)]));
}
$("sort").onclick = () => { items.sort(); show(); };
$("wipe").onclick = () => { items = []; show(); };
show();

// ---- what was said ----------------------------------------------------------------------------------------------------
const log = [];
function note(who, text) {
  log.push([who, text]);
  $("talk").replaceChildren(...log.slice(-4).flatMap(([w, t]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = w; dd.textContent = t;
    if (w === "You") dt.dataset.you = "";
    return [dt, dd];
  }));
}

// ---- in place of the microphone and the models ------------------------------------------------------------------------
let feed = null;
let words = [];
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const frame = (level) => Float32Array.from({ length: FRAME }, () => (Math.random() - 0.5) * 2 * level);
const mic = async (on) => { feed = on.onFrame; for (let i = 0; i < 30; i++) feed(frame(0.0005)); return () => { feed = null; }; };

async function sound(clip) {
  const data = await (await fetch(`audio/${clip}.m4a`)).arrayBuffer();
  return (await new OfflineAudioContext(1, 1, 24_000).decodeAudioData(data)).getChannelData(0);
}
const client = {
  status: async () => ({ state: "ready" }),
  install: async () => ({ state: "ready" }),
  hear: async () => { await nap(450); return words.shift() ?? ""; },
  async *speak(text) {
    note("App", text);
    // A line without a recording is left to the computer's own voice.
    const parts = text.split(/(?<=[.?!]) /).map((s) => clips[`app:${s}`]);
    if (parts.includes(undefined)) throw new Error("no recording");
    for (const p of parts) yield pcmOf(await sound(p));
  },
};

const app = mountVoice({
  button: $("voice"), client, mic, key: "voice-dive-demo",
  command(text) {
    const said = text.toLowerCase().replace(/[.,!?]/g, "").trim();
    const add = /^add (.+)$/.exec(said)?.[1];
    if (add && items.includes(add)) return { say: `${add[0].toUpperCase()}${add.slice(1)} is already on the list.` };
    if (add) return { say: `Added ${add}.`, run() { items.push(add); show(); } };
    if (said === "clear the list") return { ask: "The whole list will be emptied. Shall I?", say: "The list is empty.", run() { items = []; show(); } };
    return null;
  },
  onText(text) {
    if (!/\blist\b/i.test(text)) return "In your app, your assistant answers this.";
    return items.length ? `On the list: ${items.join(", ")}.` : "The list is empty.";
  },
});

// ---- saying a line ----------------------------------------------------------------------------------------------------
let busy = false;
async function say(text) {
  if (busy) return;
  busy = true;
  try {
    if (app.session.get().phase === "off") { await app.toggle(); await until(() => app.session.get().phase === "listening", 8000); }
    if (app.session.get().muted) await app.session.mute(false);
    if (!feed) return;
    note("You", `“${text}”`);
    words = [text];
    const clip = clips[`you:${text}`];
    const voice = clip && new Audio(`audio/${clip}.m4a`);
    let over = !voice;
    if (voice) { voice.onended = voice.onerror = () => { over = true; }; voice.play().catch(() => { over = true; }); }
    // Loud frames for as long as the voice talks, then the silence that ends an utterance.
    for (const from = performance.now(); !over || performance.now() - from < 700;) { feed?.(frame(0.25)); await nap((FRAME / RATE) * 1000); }
    for (let i = 0; i < 30; i++) feed?.(frame(0.0005));
  } finally { busy = false; }
}
async function until(ok, ms) { for (const end = Date.now() + ms; !ok() && Date.now() < end;) await nap(50); }

for (const line of LINES) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `“${line.replace(/\.$/, "")}”`;
  b.onclick = async () => { if (busy) return; b.dataset.now = ""; await say(line); delete b.dataset.now; };
  $("lines").append(b);
}
$("own").onsubmit = (e) => {
  e.preventDefault();
  const text = $("own-text").value.trim();
  if (text && !busy) { $("own-text").value = ""; void say(/[.?!]$/.test(text) ? text : `${text}.`); }
};

// ---- the surface of the water: it moves more while somebody talks -------------------------------------------------------
const water = $("water");
const LEVEL = { hearing: 1, speaking: 0.8 };
let height = 0.35;
function surface(t) {
  height += ((LEVEL[app.session.get().phase] ?? 0.35) - height) * 0.05;
  const { offsetWidth: w, offsetHeight: h } = water;
  const y0 = h * 0.45, amp = Math.min(34, w / 26) * height * 1.6;
  let d = `M0 ${h}`;
  for (let x = 0; x <= w + 12; x += 12) {
    const y = y0 + amp * (Math.sin(x / 74 + t / 900) * 0.6 + Math.sin(x / 31 - t / 640) * 0.28 + Math.sin(x / 13 + t / 410) * 0.12 * height);
    d += `L${x} ${y.toFixed(1)}`;
  }
  water.style.clipPath = `path("${d}L${w + 12} ${h}Z")`;
}
const still = matchMedia("(prefers-reduced-motion: reduce)");
let seen = true;
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(water);
(function loop(t) { if (seen && !still.matches) surface(t); requestAnimationFrame(loop); })(0);
surface(0);
addEventListener("resize", () => surface(performance.now()));
window.demo = app;
