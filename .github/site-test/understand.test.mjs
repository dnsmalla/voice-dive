// The sketchbook's understanding, sentence by sentence. Run: node --test .github/site-test/*.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COLOURS, KINDS } from "../../site/board.js";
import { told, understand } from "../../site/understand.js";

const THINGS = [{ kind: "house", colour: "pink" }, { kind: "boat", colour: "red" }];
/** A plan in short: "draw kind:star n:2 …; “What was said”". */
function short(p) {
  if (!p) return "?";
  if (p.byHand || p.kit || p.again || p.repeat) return p.byHand ? "BY HAND" : p.kit ? "KIT" : p.again ? "AGAIN" : "REPEAT";
  const show = (v) => (Array.isArray(v) ? v.join("+") : v && typeof v === "object" ? `(${Object.entries(v).map(([k, x]) => `${k}:${x}`).join(" ")})` : v);
  const act = ({ do: what, ...how }) => [what, ...Object.entries(how).filter(([k, v]) => v !== undefined && !(Array.isArray(v) && !v.length) && !(k === "n" && v === 1) && !(k === "size" && v === 1) && !(k === "little" && !v)).map(([k, v]) => `${k}:${show(v)}`)].join(" ");
  return [...p.acts.map(act), ...p.lines.map((l) => `“${l}”`)].join("; ");
}
const table = readFileSync(new URL("sentences.txt", import.meta.url), "utf8").trim().split("\n").filter((l) => !l.startsWith("#")).map((l) => l.split(" => "));

test("every sentence means what it should", () => {
  const wrong = table.map(([said, want]) => [said, want, short(understand(said, THINGS))]).filter(([, want, got]) => want !== got);
  assert.deepEqual(wrong, []);
});
test("on an empty board", () => {
  for (const [said, want] of [["make it pink", "“Draw something first.”"], ["make pink", "“Draw something first.”"], ["bigger", "“Draw something first.”"], ["move the boat left", "“Draw something first.”"], ["draw another", "“What shall I draw?”"], ["draw a house and make it pink", "draw kind:house; colour colour:pink which:()"], ["what is on the board", "“The board is empty.”"], ["what colour is it", "“The board is empty.”"], ["how many boats are there", "“That is not on the board.”"]]) assert.equal(short(understand(said, [])), want, said);
});
test("words on the board can be named", () => {
  const things = [...THINGS, { kind: "text", text: "Hello", colour: null }];
  for (const said of ["make the text blue", "make hello blue", "make the word blue"]) assert.equal(short(understand(said, things)), "colour colour:blue which:(kind:text)", said);
});

/** The same "random" sentences each time. */
let seed = 7;
const pick = (list) => list[(seed = (seed * 1103515245 + 12345) % 2147483648) % list.length];
const WORDS = [...Object.keys(KINDS), ...Object.keys(KINDS).map((k) => `${k}s`), ...Object.keys(COLOURS), ..."draw make paint put move write change turn delete remove clean undo press show want the a an it them all everything and then , not don't no two three 5 big bigger small tiny little much left right up down top middle corner on in under next to with background grid text one another again please can you what where how is elephant purple-ish … ' 🙂 I".split(" ")];
const RANDOM = Array.from({ length: 30000 }, () => Array.from({ length: 1 + (pick([0, 1, 2, 3, 4, 5, 6, 7, 8])) }, () => pick(WORDS)).join(" "));

test("no sentence breaks it, and the safety rules hold in all of them", () => {
  for (const said of RANDOM) for (const things of [[], THINGS]) {
    const p = understand(said, things);
    if (!p || p.byHand || p.kit || p.again || p.repeat) continue;
    assert.ok(p.acts.length || p.lines.length, `an answer: ${said}`);
    for (const a of p.acts) {
      assert.equal(typeof told(a), "string", said);
      if (a.do === "draw") assert.ok(KINDS[a.kind] && a.n >= 1 && a.n <= 6 && a.size > 0 && (a.colour === undefined || COLOURS[a.colour]), said);
      if (a.do === "colour") assert.ok(COLOURS[a.colour], said);
    }
    if (/^(?:delete|remove) (?!.*(?:grid|background|write|and|then|,))/.test(said)) assert.deepEqual(p.acts, [], `must be done by hand: ${said}`);
    if (/^don't /.test(said) && !/write/.test(said)) assert.deepEqual(p.acts, [], said);
  }
});
test("every answer has its recording", () => {
  const clips = JSON.parse(readFileSync(new URL("../../site/audio/clips.json", import.meta.url)));
  const code = readFileSync(new URL("../../site/demo.js", import.meta.url), "utf8");
  const page = [...code.slice(code.indexOf("// ---- its spoken commands"), code.indexOf("// ---- in place of")).matchAll(/"([A-Z][^"]*[.?])"/g)].map((m) => m[1]);
  assert.ok(page.includes("Sorry, I did not understand that."));
  const said = new Set(page);
  const boards = [[], THINGS, ...Object.keys(KINDS).map((kind) => [{ kind, colour: "blue" }]), ...Array.from({ length: 10 }, (_, n) => Array.from({ length: n + 1 }, () => ({ kind: "star", colour: "red" }))), ...Object.keys(COLOURS).map((colour) => [{ kind: "star", colour }]), [{ kind: "text", text: "Hello", colour: null }]];
  const asks = [...table.map(([t]) => t), "how many stars are there", "what is on the board", "what colour is the star", "what colour is the text", ...Object.keys(KINDS).flatMap((k) => [`draw a ${k}`, `draw two ${k}s`]), ...Object.keys(COLOURS).flatMap((c) => [`make it ${c}`, `${c} background`])];
  const add = (p) => { for (const l of [...p?.lines ?? [], ...(p?.acts ?? []).flatMap((a) => [told(a), told(a, false)])]) said.add(l); };
  for (const b of boards) for (const t of asks) add(understand(t, b));
  for (const t of RANDOM.slice(0, 5000)) add(understand(t, THINGS));
  const missing = [...new Set([...said].flatMap((l) => l.match(/[^.?!]+[.?!…]*/g) ?? []).map((s) => s.trim()))].filter((s) => s && !clips[`app:${s}`]);
  if (process.env.LIST) console.log(JSON.stringify(missing));
  assert.deepEqual(missing, []);
});
