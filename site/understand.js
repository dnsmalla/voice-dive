// What a sentence asks of the board. Words in, a plan out: no page and no sound, so every sentence can be tested
// (.github/site-test). It answers { acts, lines, hint }, or { byHand }, or { kit } for what the voice kit does itself, or null.
import { COLOURS, KINDS } from "./board.js";

const K = Object.keys(KINDS).join("|"), C = Object.keys(COLOURS).join("|");
const ALSO = {
  boat: "ship ships sailboat sailboats", sea: "seas ocean oceans water waves wave", sun: "sunshine", fish: "fishes", house: "home", houses: "homes", circle: "ball", circles: "balls", square: "box", squares: "boxes",
  purple: "violet", pink: "magenta", blue: "navy", colour: "color", colours: "colors", colour_: "coloured colored", grey: "gray", middle: "centre center", text: "word words writing letters",
};
const SAME = new Map(Object.entries(ALSO).flatMap(([to, from]) => from.split(" ").map((w) => [w, to.replace("_", "")])));
const COUNT = { a: 1, an: 1, one: 1, another: 1, two: 2, couple: 2, three: 3, few: 3, some: 3, four: 4, several: 4, five: 5, six: 6, seven: 6, eight: 6, nine: 6, ten: 6, dozen: 6, many: 6, lots: 6, hundred: 6 };
const NUMBER = `\\d+|${Object.keys(COUNT).join("|")}`;
const UP = "big|bigger|large|larger|huge|giant|enormous|twice|grow|enlarge", DOWN = "small|smaller|tiny|shrink|half|little";
const NO_COLOUR = /\b(?:black|brown|grey|gold|golden|silver|beige|turquoise|rainbow|darker|lighter|colourful)\b/;
/** Words that may follow "the": any other one is a thing the board does not know. */
const KNOWN = new Set(`text one ones thing things last first colour colours size shape shapes picture drawing whole same other middle left right top bottom corner side edge background paper board page grid sky way favourite`.split(" "));
const LEAD = /^(?:(?:hey|hi|hello|okay|ok|alright|all right|now|so|and|then|but|please|let's|let us|(?:can|could|will|would) you|(?:i|we) (?:want|need|would like)(?: you)? to|i'd like(?: you)? to|you (?:can|could|should)|go ahead and|try to|try|how about|what about|what if (?:you|we)|why don't you|why not|there (?:should|must|could) be|let there be|(?:yes|yeah|yep|great|good|nice|cool|perfect|thanks|thank you)(?=,| (?:now|and|then|draw|make|write|paint|put|move|can|could|please|an?|the)\b))(?:[, ]+|$))+/i;
const TAIL = /(?:[, ]+(?:please|for me|now|thanks|thank you|then|instead|okay|ok|too|as well|also|if you can|(?:can|could|will|would) you))+$/i;
const PRAISE = /\b(?:thank you|thanks|great|nice|good|well done|cool|wow|beautiful|perfect|lovely|pretty|awesome|cute|funny|bravo|i (?:like|love) (?:it|that|this))\b/;

/** The same few words for the many that mean them. */
function simple(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[‘’`]/g, "'").replace(/[^\p{L}\p{N}',]+/gu, " ")
    .replace(/[a-z]+/g, (w) => SAME.get(w) ?? w)
    .replace(/\b(?:um+|uh+|er|hmm+|oh|well|actually|maybe|perhaps|just|really|very|kind of|sort of)\b,?/g, " ")
    .replace(/\s+/g, " ").replace(/\b([a-z']+)(?: \1\b)+/g, "$1").replace(/ ,/g, ",").replace(/^[, ]+|[, ]+$/g, "");
}
const bare = (t) => t.replace(LEAD, "").replace(TAIL, "").trim();
const has = (words, t) => new RegExp(`\\b(?:${words})\\b`).test(t);
const last = (words, t) => [...t.matchAll(new RegExp(`\\b(${words})\\b`, "g"))].at(-1)?.[1];
const kindsIn = (t) => [...t.matchAll(new RegExp(`\\b(${K})(s?)\\b`, "g"))].map((m) => ({ kind: m[1], many: m[2] === "s" }));

const say = (line, hint) => ({ acts: [], lines: [line], hint });
const COLOUR_HINT = ` I have ${Object.keys(COLOURS).join(", ")}.`, THING_HINT = ` I know ${Object.keys(KINDS).join(", ")}.`;
export const HINT = " Try “draw a house”, “make it blue” or “write good morning”.";
const CANNOT = "I cannot draw that yet.", MISSING = "That is not on the board.", FIRST = "Draw something first.", NOTHING = "All right. I change nothing.";

/** 1 = bigger, -1 = smaller, twice that for "much". */
function sizeOf(t) {
  const s = t.replace(/\blittle(?= (?:bit|to|more|further|left|right|up|down|less|too|bigger|smaller)\b|$)/g, "");
  const way = has(UP, s) ? 1 : has(DOWN, s) ? -1 : 0;
  const turned = /\b(?:too|less|not (?:so|that|as|too))\b/.test(t) && !/\benough\b/.test(t);
  return way * (turned ? -1 : 1) * (/\b(?:much|huge|giant|enormous|tiny|twice|half|lot)\b/.test(t) ? 2 : 1);
}
function sidesOf(t) {
  const all = [...t.matchAll(/\b(left|right|top|bottom|middle)\b/g)].map((m) => m[1]);
  return all.length === 0 && /\bcorner\b/.test(t) ? ["top", "right"] : all;
}
const NEAR = { "next to": "beside", beside: "beside", near: "beside", "close to": "beside", "closer to": "beside", under: "under", below: "under", beneath: "under", above: "above", over: "above", "on top of": "above", on: "above", inside: null, in: null, with: null, behind: null, "in front of": null };
/** "a house next to the boat": what is drawn or moved, and where that is. */
function related(t) {
  const m = new RegExp(`^(.*?) (${Object.keys(NEAR).sort((a, b) => b.length - a.length).join("|")}) (?:the |an? |my )?(?:(?:${C}|${UP}|${DOWN}) )*(${K})\\b(.*)$`).exec(t);
  if (!m || !(kindsIn(m[1]).length || /\b(?:it|this|that|text)\b/.test(m[1]))) return { t };
  return { t: m[1] + m[4], near: NEAR[m[2]] && m[3] !== "sea" ? { kind: m[3], way: NEAR[m[2]] } : undefined };
}

/** One part of a sentence. `now` goes along: what is on the board by then, and what the part before was about. */
function part(whole, now, more) {
  let { t, near } = related(whole);
  // "with a blue door": the door is no part of what it can draw, so its colour is not the house's.
  if (kindsIn(t).length) t = t.replace(/ with (?:an? |the |some )?(.+)$/, (all, w) => (w.split(" ").every((x) => has(`${C}|${UP}|${DOWN}|colour|an?`, x)) ? all : ""));
  if (/^(?:press|click|tap|hit|select|choose|open) /.test(t) && !new RegExp(`^(?:select|choose) (?:the )?(?:colour )?(?:${C})(?: colour)?$`).test(t)) return { kit: true };
  const filled = new RegExp(`^(?:fill|cover) .*\\bwith (.*\\b(?:${K})s)$`).exec(whole)?.[1];
  if (filled) return part(`draw six ${filled}`, now, more);
  if (/^(?:undo|revert|(?:take|put|bring) (?:it|that|this) back|go back|step back)\b/.test(t)) return { acts: [{ do: "undo" }] };
  if (/\bgrid\b/.test(t)) return { acts: [{ do: "grid", on: !/\b(?:hide|off|remove|delete|without|no)\b/.test(t) }] };
  if (/^(?:clean|clear|wipe|empty|reset|(?:start|begin) (?:over|again|new|fresh|from))\b/.test(t) || /^(?:start |make |give me |open )?(?:an? |the )?(?:new|empty|fresh|clean|next) (?:page|drawing|picture|board|paper|one)$/.test(t)) return { acts: [{ do: "clean" }] };
  if (/^(?:remove|delete|clear) the (?:background|paper)(?: colour)?$/.test(t)) return { acts: [{ do: "paper", colour: null }] };
  if (/\b(?:delete|remove|erase|get rid|throw|take .*\baway|rub out|bin)\b/.test(t)) return { byHand: true };
  if (/\b(?:save|print|download|share|export|send|copy|duplicate|redo|flip|rotate|spin|turn (?:it )?(?:around|over|upside down)|zoom|animate|sing|dance|play)\b/.test(t)) return say("I cannot do that here.", HINT);

  const colours = [...t.replace(new RegExp(`\\bfrom (?:${C}) to\\b`), "to").matchAll(new RegExp(`\\b(${C})\\b`, "g"))].map((m) => m[1]);
  const other = !colours.length && NO_COLOUR.test(t);
  if (/\b(?:background|paper|sky|board|page)\b/.test(t)) {
    if (colours.length) return { acts: [{ do: "paper", colour: colours.at(-1) }] };
    if (other) return say("I do not have that colour.", COLOUR_HINT);
    if (/\b(?:background|paper|colour)\b/.test(t)) return say("Which colour?", COLOUR_HINT);
  }
  const kinds = kindsIn(t), size = sizeOf(t);
  const draws = /\b(?:draw|sketch|add|create)\b/.test(t), makes = /\b(?:make|paint|put|place|give|show|have|want|need|like|love|get|see|bring)\b/.test(t), alters = /\b(?:change|turn|colour|fill|move|push|shift|slide|drag|go|should|must|set)\b/.test(t);
  // "a red star", "two stars", "stars": something new. "the star": the one that is there.
  const attr = `(?:(?:${C}|${UP}|${DOWN}|new|other|more|nice|of|colour) )*`;
  const fresh = new RegExp(`(?:^|\\s)(?:${NUMBER}|more) ${attr}(?:${K})s?\\b`).test(t) || (kinds.some((k) => k.many) && !/\b(?:the|all|these|those|my|every)\b/.test(t));
  const there = kinds.some((k) => now.have.has(k.kind));
  const strange = [...t.matchAll(/\b(?:the|my|your) ((?:[a-z']+ ?)+)/g)].some((m) => { const w = m[1].split(" ").find((x) => x && !has(`${C}|${UP}|${DOWN}`, x)); return w && !KNOWN.has(w) && !kindsIn(w).length; });
  const alone = new RegExp(`^(?:the |my )?${attr}(?:${K})s?(?: (?:in |to |on |at |the |colour )*(?:${C}|${UP}|${DOWN}|left|right|top|bottom|middle|corner))*$`).test(t);
  const changing = Boolean(colours.length || size || other);
  const list = new RegExp(`^(?:(?:${NUMBER}|the|${C}|${UP}|${DOWN}|${K})s? ?)+$`).test(t);
  const pairs = new RegExp(`^(?:(?:the )?(?:${K})s? (?:${C}) ?){2,}$`).test(t); // "boat blue house green"
  if (pairs) return { acts: t.match(new RegExp(`(?:${K})s? (?:${C})`, "g")).flatMap((p) => part(p, now, false)?.acts ?? []) };
  if (kinds.length > 1 && !near && (draws || list)) { // "a house a tree a boat"
    if (!now.held) now.verb = "draw";
    const got = (t.match(new RegExp(`.*?\\b(?:${K})s?\\b(?: (?:on|at|in) the \\w+)?`, "g")) ?? []).map((p) => part(p.trim(), now, false));
    return { acts: got.flatMap((g) => g?.acts ?? []), lines: got.flatMap((g) => g?.lines ?? []), hint: got.find((g) => g?.hint)?.hint };
  }
  const again = /\b(?:another|one more|again)\b|\ban? (?:[a-z]+ )?one\b/.test(t);

  const written = !kinds.length && now.things.some((x) => x.text && has(x.text.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, "."), t));
  let isNew = false;
  if (draws && !kinds.length && sidesOf(t).length && /^(?:draw|add) (?:it|that|this)\b/.test(t)) isNew = false;
  else if (draws) isNew = !(there && !fresh && /\b(?:bigger|smaller|larger)\b/.test(t)) && !new RegExp(`^(?:draw|sketch) (?:it |that |this |in |the |colour |a bit |much )*(?:${C}|bigger|smaller|larger)$`).test(t);
  else if (kinds.length && !alters) isNew = (fresh && (makes || new RegExp(`^(?:${NUMBER}|more|${C}|${UP}|${DOWN}|${K})`).test(t))) || (now.verb === "draw" && !makes) || ((makes || alone) && !there && !now.held && !(changing && !alone && /\b(?:the|all)\b/.test(t) && !/\b(?:put|place|give|show)\b/.test(t))) || (alone && !changing && !(there && sidesOf(t).length) && !/^(?:the|my) /.test(t) && !now.held);
  else if (again && !alters && !strange) isNew = true;
  else if (now.verb === "draw" && !kinds.length && !changing && /^(?:an?|some|two|three|the) /.test(t)) isNew = true; // "a star and a moon"
  if (isNew) {
    now.verb = "draw";
    let list = kinds;
    if (!list.length) {
      if (/\b(?:something|anything|whatever|what you|surprise|random)\b|\ba picture$/.test(t)) list = [{ kind: Object.keys(KINDS).find((k) => !now.have.has(k)) ?? "star" }];
      else if (again || /^(?:draw|add) (?:it|that|more|one)$/.test(t)) { if (!now.last) return say("What shall I draw?", THING_HINT); list = [{ kind: now.last }]; }
      else if (/^(?:draw|sketch|add|create)(?: (?:an?|the|me|it|some))*$/.test(t)) return say("What shall I draw?", THING_HINT);
      else return { ...say(CANNOT, THING_HINT), cannot: true };
    }
    if (other) return say("I do not have that colour.", COLOUR_HINT);
    const said = new RegExp(`\\b(${NUMBER}|more)\\b (?:of )?${attr}(?:${K})s?\\b`).exec(t)?.[1], sides = sidesOf(t);
    const acts = [];
    for (const { kind, many } of list.slice(0, 1)) {
      const n = kind === "sea" ? 1 : Math.min(6, Math.max(1, /\b(?:everywhere|all over)\b/.test(t) ? 6 : Number(said) || (COUNT[said] > 1 ? COUNT[said] : many ? 3 : 1)));
      acts.push({ do: "draw", kind, n, colour: colours.at(-1), size: { 2: 2, 1: 1.5, 0: 1, "-1": 0.65, "-2": 0.45 }[size], sides, near: near && now.have.has(near.kind) ? near : undefined });
      now.have.add(kind); now.last = kind;
    }
    return { acts };
  }

  // Everything else changes what is there.
  const moves = /\b(?:move|push|shift|slide|drag|go|put|bring|place|take)\b/.test(t) || new RegExp(`^(?:the |my )?(?:${K})s? (?:to the )?(?:a (?:little|bit) )?(?:left|right|up|down|higher|lower)$`).test(t);
  const steps = /^(?:(?:to|the|a|little|bit|more|further|left|right|up|down|it|over|again|higher|lower) ?)+$/.test(t);
  const far = /\b(?:on|at|in) the\b|\b(?:top|bottom|middle|corner|side|edge|all the way)\b/.test(t), sides = moves || steps || far ? sidesOf(t) : [];
  const way = moves || steps ? /\b(left|right|up|down|higher|lower)\b/.exec(t)?.[1] : undefined;
  if (strange && !written) return (changing && (makes || draws)) || moves || alters ? say(now.have.size ? MISSING : FIRST, HINT) : null;

  const which = {};
  if (written || /\btext\b/.test(t)) which.kind = "text"; else if (kinds.length) { which.kind = kinds[0].kind; if (kinds[0].many) which.all = true; }
  if (/\b(?:all|everything|them|both|every|these|those)\b/.test(t)) which.all = true;
  if (/\bfirst\b/.test(t)) which.first = true;
  // "the red one should be blue": red says which.
  const named = new RegExp(`\\bthe (${C}) (?:one|ones|thing|${K})`).exec(t)?.[1];
  if (named && now.things.some((x) => x.colour === named && (!which.kind || x.kind === which.kind)) && (colours.length > 1 || size || way || sides.length)) { which.was = named; colours.splice(colours.indexOf(named), 1); }
  const targets = [...(now.held ?? []), which];
  now.held = null;

  const act = [];
  for (const w of targets) {
    if (colours.length) act.push({ do: "colour", colour: colours.at(-1), which: w });
    if (size) act.push({ do: "size", by: size, which: w });
    if (near && moves) act.push({ do: "near", near, which: w });
    else if (sides.length && far) act.push({ do: "side", sides, which: w });
    else if (way) act.push({ do: "move", way: { higher: "up", lower: "down" }[way] ?? way, little: /\b(?:little|bit)\b/.test(t), which: w });
  }
  if (other) return say("I do not have that colour.", COLOUR_HINT);
  const about = which.kind || which.all || /\b(?:it|this|that|colour|one|thing)\b/.test(t);
  if (!act.length) {
    if (more && which.kind && (makes || alters || alone)) { now.held = targets; return { acts: [] }; }
    if (/^the \w+$/.test(t) && now.have.has(which.kind)) return say("What shall I do with it?", HINT);
    if (moves && (about || /^(?:move|push|shift|slide|drag)$/.test(t))) return say("Where to?", " Try “move it left” or “put it in the middle”.");
    if (/\b(?:paint|colour|change)\b/.test(t) && (about || /^\w+$/.test(t))) return say("Which colour?", COLOUR_HINT);
    return null;
  }
  // A colour in a long story is no request.
  if (!about && !makes && !alters && !steps && !draws && t.split(" ").length > 6) return null;
  if (!now.have.size) return say(FIRST, HINT);
  if (targets.some((w) => w.kind && !now.have.has(w.kind))) return say(MISSING, HINT);
  now.verb = "change";
  return { acts: act };
}

/** What people say to a thing that listens, and what they ask it. */
function talk(t, things, about) {
  const kind = /\btext\b/.test(t) ? "text" : kindsIn(t)[0]?.kind, of = things.filter((x) => !kind || x.kind === kind), n = of.length;
  if (/\b(?:hear me|you hear|(?:are you|you are|you're|is it|anyone|anybody) (?:listening|there|hearing)|hearing me|are you (?:on|awake|ready|working)|does (?:it|this) work|is (?:it|this) working|testing|^test|can you (?:talk|speak|listen|understand)|mic(?:rophone)? test)\b/.test(t)) return say("Yes, I can hear you. What shall I draw?", HINT);
  if (/^(?:(?:hello|hi|hey|good (?:morning|afternoon|evening|day)|there|sketchbook|everyone)[, ]*)+$/.test(t)) return say("Hello. What shall I draw?", HINT);
  if (/^(?:(?:okay|ok|alright|all right|yes|yeah|yep|sure|no|nope|never mind|nevermind|cancel|wait|hold on|one moment|fine|got it|please|i see|right then|thanks but no|(?:do )?nothing|that's (?:all|it)|(?:i'm |we're )?(?:done|finished)|thanks(?=, that))[, ]*)+$/.test(t)) return say("All right.");
  if (/^(?:bye|bye bye|good ?bye|good night|see you(?: later)?|(?:turn|switch)(?: it| yourself)? off|stop (?:it|now|everything|listening)(?: now)?)$/.test(t)) return { acts: [{ do: "off" }], lines: [] };
  if (/\bhow are you\b/.test(t)) return say("I am fine, thank you. What shall I draw?", HINT);
  if (/\b(?:your name|who are you|what are you|who made you)\b/.test(t)) return say("I am a sketchbook that listens. What shall I draw?", HINT);
  if (/^(?:what|which|how many|tell me|do you|show me)\b.*\bcolours\b/.test(t)) return say("These are my colours.", COLOUR_HINT);
  if (/^(?:what|which)\b.*\b(?:can|could|do|should|shall)\b.*\b(?:draw|shapes|know)\b/.test(t)) return say("I can draw these things.", THING_HINT);
  if (/^help\b|\b(?:what (?:else )?can (?:you|i)|how does (?:it|this)|how do(?:es)? (?:i|you|it)|what do i|what should i|what is this|what's this|what to (?:do|say)|instructions|options|commands)\b/.test(t)) return say("I can draw, colour, write, move things and clean the board.", HINT);
  if (/\b(?:don't like|do not like|hate|wrong|ugly|mistake|not what i|oops|whoops)\b/.test(t) && !has(C, t)) return say("I can take it back for you.", " Say “undo”.");
  if (/^how many\b/.test(t) && kind) return say(n === 0 ? MISSING : n === 1 ? "There is one." : n > 8 ? "There are many." : `There are ${n}.`);
  if (/^(?:what did you say|pardon|excuse me|sorry|(?:say|repeat) (?:it|that)(?: again)?|repeat)$/.test(t)) return { repeat: true };
  if (/^(?:what|which) colour\b/.test(t) || (has(C, t) && /^(?:is|are) /.test(t))) {
    const it = kind ? of.at(-1) : about ?? of.at(-1);
    return say(!it ? (things.length ? MISSING : "The board is empty.") : it.colour ? `It is ${it.colour}.` : "It has the colour of ink.");
  }
  if (/^(?:is|are|do you see|can you see|see|where|have you|did you)\b/.test(t) && kind) return say(n ? "Yes, it is on the board." : MISSING);
  if (/^(?:what|how many|describe|tell me|read|can you see|do you see|is there)\b/.test(t) && /\b(?:board|picture|drawing|page|paper|there|see|drawn|drew|things|have|draw|it)\b/.test(t) && !/\b(?:time|weather|story|joke|think)\b/.test(t)) {
    if (!n) return say("The board is empty.", HINT);
    const top = things.at(-1);
    return { acts: [], lines: [things.length === 1 ? "There is one thing on the board." : things.length > 8 ? "There are many things on the board." : `There are ${things.length} things on the board.`, `The last one is ${top.kind === "text" ? "your text" : `the ${top.kind}`}.`] };
  }
  return null;
}

/** "Write good morning in red and make it bigger": the words as they were said, then what follows them. */
function writing(text) {
  const m = /^(?:(.*?)(?:,? (?:and|then)(?: then)? |, ))?(?:please )?(?:write|spell|type)\b\s*(.*)$/i.exec(text.trim().replace(/[.!?,\s]+$/, "").replace(LEAD, "").replace(TAIL, ""));
  if (!m || (m[1] && !/\b(?:draw|make|paint|colou?r|move|put|add|clean|clear|write|undo)\b/i.test(m[1])) || /^type .+ (?:in|into) (?:the|my) /i.test(text)) return null;
  let words = m[2], rest = "", colour, sides = [];
  const next = /^(.*?),? (?:and|then)(?: then)? ((?:make|paint|colou?r|draw|move|turn|change|put|add|write|clean|undo)\b.*)$/i.exec(words);
  if (next) [, words, rest] = next;
  const aside = () => { words = words.replace(/ (?:on|at|in) the (top|bottom|middle|left|right)$/i, (_, s) => { sides = [s.toLowerCase()]; return ""; }); };
  aside();
  words = words.replace(new RegExp(` (?:in|with) (${C})(?: colou?r| letters)?$`, "i"), (_, c) => { colour = c.toLowerCase(); return ""; })
    .replace(/ (?:on|in) (?:the |my )?(?:board|paper|page|picture|drawing)$/i, "");
  aside();
  words = words
    .replace(/^(?:down|me|(?:the |a )?(?:words?|text|sentence))(?: |$)/i, "").replace(/^["“”']+|["“”']+$/g, "").trim();
  return { before: m[1], words: /^(?:|something|anything|it|this|that|my name|a|an|the)$/i.test(words) ? "" : words, rest, colour, sides };
}

/** `things`: what is on the board, the oldest first; `about`: the one last talked about. */
export function understand(text, things = [], about = undefined) {
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text)) return say("I only understand English on this page.", HINT);
  const now = { things, have: new Set(things.map((t) => t.kind)), last: things.findLast((t) => t.kind !== "text")?.kind, verb: null, held: null };
  const plan = { acts: [], lines: [], hint: "" };
  const add = (p) => { if (!p) return false; plan.acts.push(...p.acts ?? []); plan.lines.push(...p.lines ?? []); plan.hint ||= p.hint ?? ""; plan.byHand ||= p.byHand; plan.kit ||= p.kit; plan.cannot ||= p.cannot; return true; };
  const all = (s) => {
    // "big and pink" is one wish; other "and"s join two.
    const joined = s.replace(new RegExp(`\\b(${UP}|${DOWN}) and (?=(?:${C})\\b)|\\b(${C}) and (?=(?:${UP}|${DOWN})\\b)`, "g"), "$1$2 ");
    const parts = joined.split(/,? (?:and|then|also|plus|but)(?: (?:then|also))? |, /).map(bare).filter(Boolean);
    return parts.map((p, i) => {
      // "a red and a blue star": the first one is a star too.
      const lent = new RegExp(`^(?:(?:draw|sketch|add|make|paint) )?(?:me )?(?:an? |the )?(?:${C})$`).test(p) && !/ (?:it|the) /.test(p) && new RegExp(`^(?:an? )?(?:${C}) (${K})`).exec(parts[i + 1] ?? "")?.[1];
      return add(part(lent ? `${p} ${lent}` : p, now, i < parts.length - 1));
    }).some(Boolean);
  };

  const w = writing(text);
  if (w) {
    if (w.before) all(simple(w.before));
    if (w.words) { plan.acts.push({ do: "write", text: w.words[0].toUpperCase() + w.words.slice(1), colour: w.colour, sides: w.sides }); now.have.add("text"); } else add(say("What shall I write?", " Try “write good morning”."));
    if (w.rest) { const r = understand(w.rest, [...things, { kind: "text" }]); if (r) add(r); }
    return finish(plan);
  }

  let t = simple(text);
  const small = talk(t, things, about);
  if (small) return small;
  if (/^(?:do (?:it|that) |and |once |one more time|more$)?(?:again|more|one more time)$/.test(t)) return { again: true };
  // "No, blue", "not pink, blue", "I said pink": what comes after is meant.
  for (let m; (m = /^(?:no|nope|wrong|sorry|not (?!so\b|that\b|as\b|too\b|big|small|enough)(?:the |an? )?\w+|i (?:said|meant)|it's|it is|that is|that's)(?:,| (?!more\b))\s*(.+)$/.exec(t));) t = m[1];
  t = t.replace(/^i (?:don't|do not) (?:want|like|mean) .+? (?=(?:i (?:want|need|meant|like)|but|make|draw)\b)/, "").replace(/,? (?:(?:and |but )?not|instead of|rather than) (?:an? |the )?(?!so\b|too\b)[a-z]+$/, "");
  t = bare(t);
  if (/^(?:what|which|who|when|where|why|how|is|are|was|were|does|did|do you|am i|have you|has|tell me|imagine|remember)\b/.test(t)) return null;
  if (/\b(?:don't|do not|not|never|didn't|doesn't|isn't|no more|stop)\b/.test(t.replace(/\bnot (?:so|that|as|too|big|small)\b/g, ""))) return has(`${C}|${K}|draw|drawing|make|move|write|clean|change|paint|do|it`, t) || /^(?:don't|stop)$/.test(t) ? say(NOTHING) : null;
  if (/^(?:draw|add|make|write) (?:no|zero|0|nothing)\b/.test(t)) return say(NOTHING);
  if (PRAISE.test(t) && !has(`${C}|${UP}|${DOWN}|draw|make|paint|put|move|change|write|add`, t)) return say("You are welcome.");
  if (/^(?:surprise me|anything|something|whatever|(?:it is )?(?:your|you) (?:choice|choose))/.test(t)) t = "draw something";
  if (new RegExp(`^(?:draw|add|make) (?:to|too) (?:${C} )?(?:${K})s\\b`).test(t)) t = t.replace(/ (?:to|too) /, " two ");
  return all(t) ? finish(plan) : null;
}
function finish(plan) {
  if (plan.byHand) return { byHand: "Delete drawing" };
  if (plan.kit) return { kit: true };
  // Half of it is done: the reply says so.
  if (plan.acts.length && plan.cannot) plan.lines = plan.lines.map((l) => (l === CANNOT ? "The other thing I cannot draw yet." : l));
  return plan.acts.length || plan.lines.length ? plan : null;
}

const plural = (kind) => (kind === "fish" ? "fish" : `${kind}s`);
/** What is said about something done; `ok` false: the board could not. */
export function told(act, ok = true) {
  if (!ok) return act.do === "undo" ? "There is nothing to take back." : "That is as far as it goes.";
  switch (act.do) {
    case "draw": return act.n > 1 ? `Here are the ${plural(act.kind)}.` : `Here is the ${act.kind}.`;
    case "write": return "Written.";
    case "colour": return `Now it is ${act.colour}.`;
    case "size": return `It is ${act.by > 0 ? "bigger" : "smaller"} now.`;
    case "paper": return act.colour ? `The background is ${act.colour}.` : "Done.";
    case "undo": return "Undone.";
    case "clean": return "All clean.";
    case "grid": return "Done.";
    case "off": return "";
    default: return "Moved.";
  }
}
