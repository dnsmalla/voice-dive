// The demo: the kit's own circle, commands and safety rules, with recorded sound in place of the models, which need a Mac.
import { mountVoice } from "./kit/circle.js";
import { pcmOf } from "./kit/mic.js";
import { FRAME, RATE } from "./kit/segmenter.js";
import { COLOURS, createBoard, icon, KINDS } from "./board.js";
import { canListen, listen, meant, staysHere } from "./own-voice.js";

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
const board = createBoard($("board"), ({ things }) => { const last = things.at(-1)?.colour; for (const b of $("colours").children) b.setAttribute("aria-pressed", String(b.dataset.colour === last)); });
const button = (label, onclick, props = {}) => { const b = Object.assign(document.createElement("button"), { type: "button", onclick, title: label, ...props }); b.setAttribute("aria-label", label); return b; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
let wish = {}; // what a spoken "draw" adds to the plain press of a button
for (const kind of Object.keys(KINDS)) { const b = button(cap(kind), () => { board.draw(kind, wish); wish = {}; }); b.dataset.kind = kind; b.append(icon(kind)); $("shapes").append(b); }
let which; // the thing a spoken colour is for; a click colours the last one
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
const pressColour = (name, kind) => { which = kind; $("colours").querySelector(`[data-colour="${name}"]`).click(); };

// ---- its spoken commands: exact words, no model ---------------------------------------------------------------------------
const C = Object.keys(COLOURS).join("|"), K = Object.keys(KINDS).join("|"), IT = `(?:it|that|the (${K}))`;
const on = (kind, say, run) => (board.things().some((t) => !kind || t.kind === kind) ? { say, run } : { say: "Draw something first." });
const tint = (kind, c) => on(kind, `Now it is ${c}.`, () => pressColour(c, kind));
const resize = (kind, way) => on(kind, `It is ${way} now.`, () => board.resize(way === "bigger" ? 1.35 : 0.72, kind));
const move = (kind, way) => on(kind, "Moved.", () => board.move({ left: -130, right: 130 }[way] ?? 0, { up: -80, down: 80 }[way] ?? 0, kind));
const RULES = [
  [`(?:draw|sketch|paint|add|make|put)(?: me)? (?:an? |the |another )?(?:(big|small) )?(?:(${C}) )?(${K})(?: (?:on|at|in) the (left|right|middle|top|bottom))?`, ([size, colour, kind, side]) => ({ say: `Here is the ${kind}.`, run: () => pressShape(kind, { colour, side, size: size === "big" ? 1.5 : size === "small" ? 0.65 : 1 }) })],
  [`(?:paint|make|colou?r|turn|change) the (?:background|paper|board|sky)(?: colou?r)?(?: to)? (${C})`, ([c]) => ({ say: `The background is ${c}.`, run: () => board.paper(c) })],
  [`(?:make|paint|colou?r|turn|change) ${IT}(?: colou?r)?(?: to| in)? (${C})`, ([kind, c]) => tint(kind, c)],
  [`(?:make )?(?:${IT} )?(bigger|smaller)`, ([kind, way]) => resize(kind, way)],
  [`move ${IT} (?:to the )?(left|right|up|down)`, ([kind, way]) => move(kind, way)],
  ["(?:draw|sketch|paint)(?: me)? (?:something|anything|a picture)(?: else| nice)?", () => { const kind = Object.keys(KINDS).find((k) => !board.things().some((t) => t.kind === k)) ?? "star"; return { say: `Here is the ${kind}.`, run: () => pressShape(kind, {}) }; }],
  ["(?:delete|remove|erase)(?: .+)?", () => ({ byHand: "Delete drawing" })],
  ["undo(?: .+)?|go back|take (?:it|that) back", () => ({ say: "Undone.", run: () => $("undo").click() })],
  ["(?:show|hide)(?: me)? (?:the |a )?grid", () => ({ say: "Done.", run: () => $("grid").click() })],
  ["(?:clean|clear|wipe)(?: up| off)?(?: (?:it|this|all|everything|(?:the |this )?(?:whole )?(?:board|paper|page|drawing|picture)))?|start (?:over|again)", () => ({ ask: "The whole board will be wiped. Shall I?", say: "All clean.", run: () => board.clean() })],
].map(([words, act]) => [new RegExp(`^${words}$`), act]);
/** How people ask, around what they ask for. */
const POLITE = /^(?:(?:hey|hi|hello|ok|okay|now|so|and|then|please|let's|(?:can|could|will|would) you|i want you to|i would like you to|i'd like you to)[, ]+)+|[, ]+(?:please|for me|now|thanks|thank you)$/gi;
const SAME = { ship: "boat", sailboat: "boat", ocean: "sea", water: "sea", waves: "sea", home: "house", ball: "circle", box: "square", violet: "purple", magenta: "pink", navy: "blue", larger: "bigger", higher: "up", lower: "down" };
const simple = (text) => text.toLowerCase().replace(new RegExp(`\\b(?:${Object.keys(SAME).join("|")})\\b`, "g"), (w) => SAME[w]);
const bare = (text) => text.replace(/[.,!?]+$/g, "").trim().replace(POLITE, "").replace(POLITE, "");
function one(plain) {
  const write = /^(?:write|spell) (?:the words? |down )?(.+)$/i.exec(plain);
  if (write) return { say: "Written.", run: () => void board.write(cap(write[1])) };
  const low = simple(plain);
  for (const [words, act] of RULES) { const hit = words.exec(low); if (hit) return act(hit.slice(1)); }
  return null;
}
function command(text) {
  const plain = bare(text);
  const whole = one(plain);
  if (whole || /^(?:write|spell|press|type) /i.test(plain)) return whole;
  // "Draw a house and a tree": one after the other, when every part is something to do at once.
  const parts = plain.split(/,? and (?:then )?|, /i), all = parts.map((t, i) => one(t) ?? (i > 0 && /^draw /i.test(plain) ? one(`draw ${t}`) : null));
  if (parts.length > 1 && all.every((x) => x?.run && !x.ask)) return { say: all.map((x) => x.say).join(" "), run: () => { for (const x of all) x.run(); } };
  return null;
}
const THANKS = /\b(?:thank you|thanks|great|nice|good job|well done|cool|wow|beautiful)\b/;
/** No exact sentence, but it names a colour, a size, a direction or a thing: "make pink", "a bit bigger", "the house in blue". */
function loosely(text) {
  const t = simple(bare(text)), all = (words) => [...t.matchAll(new RegExp(`\\b(${words})\\b`, "g"))].map((m) => m[1]);
  if (/\b(?:not|never|no|why|where|when|who|which)\b|n't\b|^(?:what|how) (?!about)|^(?:is|are|was|does|did|do) /.test(t)) return null;
  const kind = all(K)[0], colour = all(C).at(-1), size = /\b(?:big|bigger|large|huge)\b/.test(t) ? "bigger" : /\b(?:small|smaller|tiny|little(?! (?:bit|to|more|further|left|right|up|down)\b|$))\b/.test(t) ? "smaller" : null;
  const way = (/\b(?:move|go|shift|push|slide|put)\b.*\b(left|right|up|down)\b/.exec(t) ?? /^(?:(?:to|the|a|little|bit|more|further) )*(left|right|up|down)$/.exec(t))?.[1];
  if (!colour && /\b(?:black|brown|gr[ae]y|gold|silver|beige|turquoise)\b/.test(t)) return { say: "I do not have that colour." };
  if (colour && /\b(?:background|paper|board|sky)\b/.test(t)) return { say: `The background is ${colour}.`, run: () => board.paper(colour) };
  const draws = /\b(?:draw|sketch|add|another|want|need|give|show)\b/.test(t), there = board.things().some((x) => x.kind === kind);
  if (kind && (draws || !there || !(colour || size || way))) return THANKS.test(t) && !draws ? null : { say: `Here is the ${kind}.`, run: () => pressShape(kind, { colour, size: { bigger: 1.5, smaller: 0.65 }[size] ?? 1 }) };
  if (new RegExp(`^(?:draw|sketch) (?!(?:it |that |in )*(?:${C})$)`).test(t)) return null; // a thing it does not know
  const what = kind ?? (/\b(?:text|words?|writing|letters)\b/.test(t) ? "text" : undefined);
  const acts = [colour && tint(what, colour), size && resize(what, size), way && move(what, way)].filter(Boolean);
  if (!acts.length || !acts[0].run) return acts[0] ?? null;
  return { say: acts.map((a) => a.say).join(" "), run: () => { for (const a of acts) a.run(); } };
}
/** Everything else goes to the app's assistant. This one is small: it knows the board and how to be polite. */
let hint = "";
function onText(text) {
  const t = text.toLowerCase(), things = board.things(), last = things.at(-1);
  hint = " Try “draw a house”, “make it blue” or “write good morning”.";
  if (/\b(?:hear me|listening|are you there|hearing me|does (?:it|this) work)\b/.test(t)) return "Yes, I can hear you. What shall I draw?";
  if (/\b(?:what can (?:you|i)|help|how does|how do|what do i|who are you|what are you|what is this)\b/.test(t)) return "I can draw, colour, write, move things and clean the board.";
  if (/\b(?:what|how many|describe|see)\b/.test(t) && /\b(?:board|picture|drawing|there|see|draw|drawn)\b/.test(t)) {
    hint = "";
    if (!last) return "The board is empty.";
    return `${things.length === 1 ? "There is one thing" : `There are ${things.length} things`} on the board. The last one is ${last.kind === "text" ? "your text" : `the ${last.kind}`}.`;
  }
  const guess = loosely(text);
  if (guess) { hint = guess.run ? "" : guess.say.includes("colour") ? ` I have ${Object.keys(COLOURS).join(", ")}.` : hint; guess.run?.(); return guess.say; }
  if (THANKS.test(t)) { hint = ""; return "You are welcome."; }
  if (/^(?:please )?(?:draw|sketch|paint)\b/.test(t)) return "I cannot draw that yet.";
  if (/^(?:hello|hi|hey|good (?:morning|afternoon|evening))\b/.test(t)) return "Hello. What shall I draw?";
  return "I heard you, but I only know about drawing. What shall I draw?";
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
      heard: (text) => { if (busy) return; if (text) { note("you", `“${meant(text)}”`); words.push(meant(text)); } push(14, 0.25); push(30, 0.0005); },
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
    // A line without a recording is left to the computer's own voice.
    const parts = text.split(/(?<=[.?!]) /).map((s) => clips[`app:${s}`]);
    if (parts.includes(undefined)) throw new Error("no recording");
    for (const p of parts) yield pcmOf(await sound(p));
  },
};
function note(who, text) { $(`${who}-said`).textContent = text; if (who === "you") $("app-said").textContent = ""; }

// The circle starts low, beside the subtitles, so that its panel does not cover the drawing.
const KEY = "voice-dive-demo";
try { if (!localStorage.getItem(`${KEY}.place`)) localStorage.setItem(`${KEY}.place`, '{"x":1,"y":0.94}'); } catch { /* it starts in the middle */ }
const app = mountVoice({ button: document.createElement("button"), client, mic, key: KEY, command, onText });
const session = app.session;
session.subscribe((s) => { $("lines").toggleAttribute("data-waits", s.waits !== null); 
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
    for (const from = performance.now(); !over || performance.now() - from < 700;) { feed?.(frame(0.25)); await nap((FRAME / RATE) * 1000); }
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
