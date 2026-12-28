// The visitor's own voice: the browser turns it into words, because the kit's models need a Mac and cannot run in a page.
const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
export const canListen = !!Recognition;
/** True when this browser does it on the computer itself, so the sound goes nowhere. */
export const staysHere = () => Promise.resolve(Recognition?.available?.({ langs: ["en-US"], processLocally: true })).then((s) => s === "available", () => false);
const TROUBLE = {
  "not-allowed": "The browser did not allow the microphone. Allow it for this page, then try again.",
  "service-not-allowed": "This browser does not allow speech recognition here. Pick a sentence instead.",
  "audio-capture": "No microphone was found.",
  network: "The browser's speech recognition could not be reached.",
};

/** This long without a new word, the browser is told to finish the utterance: by itself it may take very long. */
const ENOUGH_MS = 1600;
/** And this long it has for that; then what it wrote so far counts. */
const FINISH_MS = 1500;
/** People pause: a sentence that is complete waits a moment for its "please", one that is not waits longer for its end. */
const MORE_MS = 500, REST_MS = 2000;
const AT_ONCE = /^(?:yes|no|yeah|nope|stop|be quiet)$/i;
const UNFINISHED = /(?:^|\s)(?:draw|sketch|paint|make|write|spell|move|turn|change|clean|clear|press|add|put|a|an|the|it|to|and|me|my|on|in|big|small|please|can|could|would|you|i|want|like|red|orange|yellow|green|blue|purple|pink|white)$/i;
const COMPLETE = /^(?:(?:please|can you|could you) )*(?:(?:make|paint|colou?r|turn|change) .*(?:red|orange|yellow|green|blue|purple|pink|white)|undo it|clean it|(?:can|could) you hear me|.{3,} please)$/i;
/** Said alone, these ask for nothing. */
const NOTHING = /^(?:(?:please|um+|uh+|er|hmm+|so|and|well|the|a|now)\s*)+$/i;

/**
 * Listens until the returned function is called. `heard(text)`: a whole utterance; `starts()`: somebody began to talk;
 * `lost(message)`: it cannot go on. `echo(text)`: true when these words are the app's own, back through the microphone.
 */
export function listen({ language, local, heard, starts, lost, echo }) {
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    let open = true, up = false, begun = false, restarts = 0, used = 0, words = "", kept = "", timer;
    rec.lang = language === "ja" ? "ja-JP" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    if (local) rec.processLocally = true;
    const close = () => { open = false; clearTimeout(timer); rec.onresult = rec.onend = rec.onerror = null; rec.abort(); };
    const fail = (text) => { const was = up; close(); if (was) lost(text); else reject(new Error(text)); };
    rec.onstart = () => { if (!up) { up = true; resolve(close); } };
    const done = () => { if (begun) heard(words); begun = false; words = kept = ""; };
    const half = (text) => UNFINISHED.test(text) && !COMPLETE.test(text);
    rec.onresult = (e) => {
      restarts = 0;
      clearTimeout(timer);
      // One utterance can come in several pieces.
      const pieces = [...e.results].slice(used), text = [kept, ...pieces.map((p) => p[0].transcript)].join(" ").replace(/\s+/g, " ").trim(), mine = text !== "" && !echo(text);
      if (mine && !begun) { begun = true; starts(); }
      words = mine && !NOTHING.test(text) ? text : "";
      if (pieces.every((p) => p.isFinal)) {
        const all = e.results.length;
        timer = setTimeout(() => { used = all; done(); }, AT_ONCE.test(text) || !mine ? 0 : half(text) ? REST_MS : MORE_MS);
        return;
      }
      timer = setTimeout(() => { timer = setTimeout(() => { done(); rec.abort(); }, FINISH_MS); rec.stop(); }, ENOUGH_MS);
    };
    rec.onerror = (e) => { if (TROUBLE[e.error]) fail(TROUBLE[e.error]); }; // the others ("no-speech") only end this round
    // A browser ends it after a silence; it goes on for as long as voice is on.
    rec.onend = () => {
      if (!open) return;
      clearTimeout(timer);
      // Ended in the middle of a sentence: its first half is kept for the rest.
      if (begun && half(words)) { kept = words; timer = setTimeout(done, REST_MS); } else done();
      used = 0;
      if (++restarts > 20) { fail("The browser stopped listening. Turn voice on again."); return; }
      setTimeout(() => { if (open) try { rec.start(); } catch { /* it is still running */ } }, 100);
    };
    try { rec.start(); } catch (e) { fail(e.message); }
  });
}

/** Words the browser writes differently from what was meant here. */
const MEANT = [[/^(?:drawer|drew|draft|drop|throw|door|jaw|draws|drawing) (an?|the|me|some)\b/i, "draw $1"], [/^draw (?:about|a (?:both|bought|vote|bot|bolt|boot|boats|port))\b/i, "draw a boat"], [/^draw a(n?) (.*)(?:hard|hart|hurt)$/i, "draw a$1 $2heart"], [/^draw a (.*)(?:start|stars)$/i, "draw a $1star"], [/^draw a (.*)(?:fist|phish|fishes)$/i, "draw a $1fish"], [/^draw a (.*)(?:three|trees)$/i, "draw a $1tree"], [/^right (?!now)/i, "write "], [/^(draw(?: the| a)?) (?:see|c|she)$/i, "$1 sea"], [/\bson\b/i, "sun"], [/\b(make|turn|paint)( it)? read$/i, "$1$2 red"], [/\b(make|turn|paint)( it)? (?:ping|think|pin|pinks|ink)$/i, "$1$2 pink"], [/\bblew\b/i, "blue"], [/\bbored\b/i, "board"]];
export const meant = (text) => MEANT.reduce((t, [a, b]) => t.replace(a, b), text);
