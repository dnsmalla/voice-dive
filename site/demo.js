// The demo: the kit's own circle, commands and safety rules, with recorded sound in place of the models, which need a Mac.
import { mountVoice } from "./kit/circle.js";
import { pcmOf } from "./kit/mic.js";
import { FRAME, RATE } from "./kit/segmenter.js";
import { COLOURS, createBoard, icon, KINDS } from "./board.js";
import { canListen, listen, meant, staysHere } from "./own-voice.js";
import { HINT, told, understand } from "./understand.js";

const $ = (id) => document.getElementById(id);
const LINES = {
  Draw: ["Draw the sea.", "Draw a boat.", "Draw a yellow sun.", "Draw a fish."],
  Change: ["Make it pink.", "Make it bigger.", "Move it right.", "Paint the background blue."],
  Write: ["Write hello."],
  Ask: ["What is on the board?"],
  "Press a button": ["Press show grid.", "Press undo.", "Press delete drawing."],
  Clean: ["Clean the board."],
  Answer: ["Yes.", "No.", "Stop."],
};
const TOUR = ["Draw the sea.", "Draw a boat.", "Draw a yellow sun.", "Draw a fish.", "Make it pink.", "Write hello.", "Press delete drawing.", "Clean the board.", "No."];
const clips = await fetch("audio/clips.json").then((r) => r.json()).catch(() => ({}));

// ---- the app: a drawing board with ordinary buttons ----------------------------------------------------------------------
const board = createBoard($("board"), ({ about }) => { for (const b of $("colours").children) b.setAttribute("aria-pressed", String(b.dataset.colour === about?.colour)); });
const button = (label, onclick, props = {}) => { const b = Object.assign(document.createElement("button"), { type: "button", onclick, title: label, ...props }); b.setAttribute("aria-label", label); return b; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
let wish = {}; // what a spoken "draw" adds to the plain press of a button
for (const kind of Object.keys(KINDS)) { const b = button(cap(kind), () => { board.draw(kind, wish); wish = {}; }); b.dataset.kind = kind; b.append(icon(kind)); $("shapes").append(b); }
let which; // the thing a spoken colour is for; a click colours the last one talked about
for (const [name, value] of Object.entries(COLOURS)) { const b = button(cap(name), () => { board.colour(name, which); which = undefined; }); b.dataset.colour = name; b.style.background = value; $("colours").append(b); }
$("undo").onclick = () => board.undo();
$("wipe").onclick = () => board.clean();
$("grid").onclick = () => { const on = $("board").toggleAttribute("data-grid"); $("grid").textContent = on ? "Hide grid" : "Show grid"; };
// A press by voice is shown, so it is seen what was pressed.
$("app").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (e.isTrusted || !b) return;
  b.dataset.pressed = "";
  setTimeout(() => { delete b.dataset.pressed; }, 900);
});
const pressShape = (kind, how) => { wish = how; $("shapes").querySelector(`[data-kind="${kind}"]`).click(); };
const pressColour = (name, what) => { which = what; $("colours").querySelector(`[data-colour="${name}"]`).click(); };

// ---- its spoken commands: understand.js says what is meant, here it is done ------------------------------------------------
const GROW = { 1: 1.35, 2: 1.9, "-1": 0.72, "-2": 0.5 };
const DO = {
  draw: ({ kind, n, ...how }) => { for (let i = 0; i < n; i++) pressShape(kind, how); },
  write: (a) => void board.write(a.text, a),
  colour: (a) => void pressColour(a.colour, a.which), // the colour it has already is no failure
  size: (a) => board.resize(GROW[a.by], a.which),
  move: (a) => { const by = a.little ? 0.4 : 1; return board.move(({ left: -130, right: 130 }[a.way] ?? 0) * by, ({ up: -80, down: 80 }[a.way] ?? 0) * by, a.which); },
  side: (a) => void board.put(a.sides, a.which),
  near: (a) => void board.beside(a.near, a.which),
  paper: (a) => void board.paper(a.colour),
  undo: () => { if (!board.canUndo()) return false; $("undo").click(); },
  grid: ({ on }) => { if (on !== $("board").hasAttribute("data-grid")) $("grid").click(); },
  clean: () => void board.clean(),
  off: () => void session.stop(),
};
let lastActs = null, lastSaid = "I can draw, colour, write, move things and clean the board.";
/** Does it, and answers what came of it: "It is bigger now." is only said when it is. */
function perform({ acts, lines }) {
  const said = new Set(), work = () => { for (const a of acts) said.add(told(a, DO[a.do](a) !== false)); };
  if (acts.some((a) => a.do === "undo")) work(); else board.together(work);
  if (acts.length && acts.every((a) => !["undo", "clean", "off"].includes(a.do))) lastActs = acts;
  return [...said, ...lines].filter(Boolean).join(" ");
}
let hint = ""; // examples are only shown: said aloud, the microphone would hear them as a wish
function command(text) {
  const plan = understand(text, board.things(), board.about());
  hint = "";
  if (!plan || plan.kit) return null;
  if (plan.byHand) return { byHand: plan.byHand };
  if (plan.repeat) return { say: lastSaid };
  if (plan.again) return lastActs ? { run: () => perform({ acts: lastActs, lines: [] }) } : { say: "What shall I draw?" };
  hint = plan.hint ?? "";
  if (!plan.acts.length) return { say: plan.lines.join(" ") };
  return { ask: plan.acts.some((a) => a.do === "clean") ? "The whole board will be wiped. Shall I?" : undefined, run: () => perform(plan) };
}
/** Of the ways the browser may have heard it, the first that makes sense here. */
const likely = (ways) => (session.get().waits ? null : ways.find((w) => { const p = understand(meant(w), board.things(), board.about()); return p && !p.cannot; })) ?? ways[0];
/** Everything else goes to the app's assistant; this page has none. */
function onText(text) {
  hint = HINT;
  return understand(text, board.things(), board.about())?.kit ? "I see no button with that name." : "Sorry, I did not understand that.";
}

// ---- in place of the microphone and the models ------------------------------------------------------------------------
let feed = null, busy = false, tour = null;
let words = [];
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const frame = (level) => Float32Array.from({ length: FRAME }, () => (Math.random() - 0.5) * 2 * level);
const push = (n, level) => { for (let i = 0; i < n; i++) feed?.(frame(level)); };
/** Whose voice: the recorded one, or the visitor's own. */
let own = false, local = false;
async function mic(to) {
  let close = () => {};
  if (own) {
    // The kit finds talking by loudness, so what the browser hears is given to it as loud and quiet sound.
    close = await listen({
      language: session.get().language, local, lost: (text) => { why = text; to.onLost(); },
      echo,
      starts: () => push(14, 0.25),
      heard: (ways) => {
        if (busy) return;
        const text = ways.length ? meant(likely(ways)) : "";
        if (text) note("you", `“${text}”`);
        words.push(text);
        push(14, 0.25); push(30, 0.0005);
        if (session.get().phase !== "understanding") words.pop(); // it was not taken, so the next one must not get its words
      },
    });
  }
  feed = to.onFrame;
  push(30, 0.0005);
  return () => { feed = null; close(); };
}
/** The app's last words, back through the microphone; the browser needs a moment to write them down. */
function echo(text) {
  if (session.get().phase !== "speaking" && Date.now() - spokeAt > 2000) return false;
  const bare = (t) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, " ").replace(/\s+/g, " ").trim()} `, line = bare(spoken), all = bare(text).trim().split(" ");
  return line.includes(bare(text)) || (all.length > 2 && all.filter((w) => line.includes(` ${w} `)).length / all.length > 0.7);
}
let idle, spoken = "", spokeAt = 0, before = "off", why = null;
async function sound(clip) {
  const data = await (await fetch(`audio/${clip}.m4a`)).arrayBuffer();
  return (await new OfflineAudioContext(1, 1, 24_000).decodeAudioData(data)).getChannelData(0);
}
const client = {
  status: async () => ({ state: "ready" }),
  install: async () => ({ state: "ready" }),
  hear: async () => { await nap(350); return words.shift() ?? ""; },
  async *speak(text) {
    spoken = text;
    // The recorded voice needs no "I'm listening": it would sound as if the page heard the visitor.
    if (!own && text === "I'm listening.") { yield pcmOf(new Float32Array(240)); return; }
    note("app", own && text === "I'm listening." ? "I'm listening. Say “draw a boat”." : text + hint);
    hint = "";
    if (text !== "I'm listening.") lastSaid = text;
    // A line without a recording is left to the computer's own voice.
    const parts = (text.match(/[^.?!]+[.?!…]*/g) ?? [text]).map((s) => s.trim()).map((s) => clips[`app:${s}`]);
    if (parts.includes(undefined)) throw new Error("no recording");
    for (const p of parts) yield pcmOf(await sound(p));
  },
};
function note(who, text) { $(`${who}-said`).textContent = text; if (who === "you") $("app-said").textContent = ""; }

// The circle starts low, beside the subtitles, so that its panel does not cover the drawing.
const KEY = "voice-dive-demo";
try { if (!localStorage.getItem(`${KEY}.place`)) localStorage.setItem(`${KEY}.place`, '{"x":1,"y":0.94}'); localStorage.removeItem(`${KEY}.language`); } catch { /* it starts in the middle */ }
const app = mountVoice({ button: document.createElement("button"), client, mic, key: KEY, command, onText });
const session = app.session;
session.subscribe((s) => {
  if (s.language !== "en") { session.setLanguage("en"); return; } // the sketchbook knows English only
  $("lines").toggleAttribute("data-waits", s.waits !== null);
  if (before === "speaking" && s.phase !== before) spokeAt = Date.now();
  before = s.phase;
  const mine = own && s.phase !== "off";
  // With the recorded voice no microphone is open, so the red circle does not stay.
  clearTimeout(idle);
  if (!own && !tour && s.phase === "listening" && !s.waits) idle = setTimeout(() => { if (!busy) session.stop(); }, 5000);
  $("voice").textContent = mine ? "Stop listening" : "Use my voice";
  $("voice").setAttribute("aria-pressed", String(mine));
  if (s.error) $("app-said").textContent = why ?? s.error;
});
/** Starts voice with the recorded voice or the visitor's own; true once it is on. */
async function start(mine) {
  if (session.get().phase !== "off") { if (own === mine) return true; session.stop(); }
  own = mine;
  why = null;
  await app.toggle();
  await until(() => session.get().phase !== "starting" && (session.get().phase !== "off" || session.get().error), 20_000);
  return session.get().phase !== "off";
}
$("voice").onclick = async () => {
  if (tour) endTour();
  if (own && session.get().phase !== "off") { session.stop(); return; }
  if (!canListen) { note("you", ""); $("app-said").textContent = "This browser cannot turn speech into words. Try Chrome or Safari, or pick a sentence."; return; }
  local = await staysHere();
  if ($("ask-mic").open) return;
  $("where").textContent = local ? "Your browser turns what you say into words on this computer." : "Your browser turns what you say into words. It may send the sound to its maker for that: Chrome sends it to Google.";
  $("ask-mic").showModal();
};
$("ask-mic").onclose = () => { if ($("ask-mic").returnValue === "yes") { $("ask-mic").returnValue = ""; note("you", ""); void start(true); } };

// ---- saying a line ----------------------------------------------------------------------------------------------------
async function until(ok, ms) { for (const end = Date.now() + ms; !ok() && Date.now() < end;) await nap(50); return ok(); }
/** Listening for a moment: the last answer was heard to its end. */
async function calm(more = () => true) { for (let n = 0; n < 7 && more();) { n = session.get().phase === "listening" ? n + 1 : 0; await nap(60); } }
async function say(text) {
  if (busy) return;
  busy = true;
  try {
    if (session.get().phase === "off") { if (!await start(false)) return; await calm(() => session.get().phase !== "off"); }
    if (session.get().muted) await session.mute(false);
    if (!feed) return;
    note("you", `“${text.replace(/\.$/, "")}”`);
    words = [text];
    const clip = !own && clips[`you:${text}`], voice = clip && new Audio(`audio/${clip}.m4a`);
    let over = !voice;
    if (voice) { voice.onended = voice.onerror = () => { over = true; }; voice.play().catch(() => { over = true; }); }
    // Loud frames for as long as the voice talks, then the silence that ends an utterance.
    for (const from = performance.now(), end = from + 8000; (!over && performance.now() < end) || performance.now() - from < 700;) { feed?.(frame(0.25)); await nap((FRAME / RATE) * 1000); }
    for (let i = 0; i < 30; i++) feed?.(frame(0.0005));
  } finally { busy = false; }
}

function endTour() { tour = null; $("play").textContent = "Play the demo"; }
$("play").onclick = async () => {
  if (tour) { endTour(); session.stop(); return; }
  const mine = tour = {};
  if (own) session.stop();
  $("play").textContent = "Stop the demo";
  if (board.things().length) board.clean();
  for (const line of TOUR) {
    await say(line);
    await nap(500);
    await calm(() => tour === mine && session.get().phase !== "off");
    if (tour !== mine) return;
    if (session.get().phase === "off") break;
    await nap(350);
  }
  endTour();
};
for (const [group, lines] of Object.entries(LINES)) {
  const box = document.createElement("div"), name = document.createElement("h3");
  name.textContent = group; box.dataset.group = group; box.append(name);
  for (const line of lines) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = `“${line.replace(/\.$/, "")}”`;
    b.onclick = async () => { if (busy) return; if (tour) endTour(); b.dataset.now = ""; await say(line); delete b.dataset.now; };
    box.append(b);
  }
  $("lines").append(box);
}
$("own").onsubmit = (e) => {
  e.preventDefault();
  const text = $("own-text").value.trim();
  if (!text || busy) return;
  if (tour) endTour();
  $("own-text").value = "";
  void say(/[.?!]$/.test(text) ? text : `${text}.`);
};

// ---- the surface of the water: it moves more while somebody talks -------------------------------------------------------
const water = $("water");
const LEVEL = { hearing: 1, speaking: 0.8 };
let height = 0.35;
function surface(t) {
  height += ((LEVEL[session.get().phase] ?? 0.35) - height) * 0.05;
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
window.board = board;
