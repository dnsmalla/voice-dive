// The drawing board of the demo: what is on it, and the pen that draws it. It knows nothing of voice.
const NS = "http://www.w3.org/2000/svg";
export const COLOURS = { red: "#ff6b5b", orange: "#f59a3c", yellow: "#f6cf47", green: "#57b184", blue: "#4ba3dc", purple: "#987bd6", pink: "#f397b6", white: "#ffffff" };
const ring = (r, x = 0, y = 0) => `M${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}Z`;
const star = `M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 26 : 62; return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; }).join("L")}Z`;
const waves = (y) => `M0 ${y}${"q25 -20 50 0t50 0".repeat(8)}`;
/** `at`: its own place in the picture; the others take the next free one. `fill`: the closed parts that get the colour. */
export const KINDS = {
  sea: { colour: "blue", at: [0, 0], fill: [`${waves(292)}V480H0Z`], ink: [waves(292), "M70 352q18 -14 36 0t36 0", "M600 372q18 -14 36 0t36 0", "M330 430q18 -14 36 0t36 0"] },
  boat: { colour: "red", at: [410, 238], fill: ["M-84 22H84L58 62H-58Z", "M8 -84V8H70Z", "M-8 -62V8H-52Z"], ink: ["M-84 22H84L58 62H-58Z", "M0 22V-92", "M8 -84V8H70Z", "M-8 -62V8H-52Z"] },
  sun: { colour: "yellow", at: [668, 98], fill: [ring(38)], ink: [ring(38), ...Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a); return `M${(52 * c).toFixed(1)} ${(52 * s).toFixed(1)}L${(70 * c).toFixed(1)} ${(70 * s).toFixed(1)}`; })] },
  cloud: { colour: "white", at: [470, 84], fill: ["M-62 28C-96 28 -92 -14 -58 -12C-54 -46 -4 -50 6 -22C34 -40 68 -16 54 6C80 8 76 28 56 28Z"], ink: ["M-62 28C-96 28 -92 -14 -58 -12C-54 -46 -4 -50 6 -22C34 -40 68 -16 54 6C80 8 76 28 56 28Z"] },
  fish: { colour: "orange", at: [205, 392], fill: ["M-46 0C-22 -40 36 -40 62 0C36 40 -22 40 -46 0Z", "M-42 0L-82 -28V28Z"], ink: ["M-46 0C-22 -40 36 -40 62 0C36 40 -22 40 -46 0Z", "M-42 0L-82 -28V28Z", ring(3, 34, -8), "M8 -22C-2 -8 -2 8 8 22"] },
  house: { colour: "pink", fill: ["M-48 -8H48V58H-48Z", "M-64 -8L0 -62L64 -8Z"], ink: ["M-48 -8V58H48V-8", "M-64 -8L0 -62L64 -8Z", "M-12 58V22H12V58"] },
  tree: { colour: "green", fill: [ring(42, 0, -24)], ink: ["M-7 62V14M7 62V14", ring(42, 0, -24)] },
  star: { colour: "yellow", fill: [star], ink: [star] },
  heart: { colour: "red", fill: ["M0 52C-92 -8 -54 -66 0 -26C54 -66 92 -8 0 52Z"], ink: ["M0 52C-92 -8 -54 -66 0 -26C54 -66 92 -8 0 52Z"] },
  circle: { colour: "blue", fill: [ring(50)], ink: [ring(50)] },
  square: { colour: "purple", fill: ["M-48 -48H48V48H-48Z"], ink: ["M-48 -48H48V48H-48Z"] },
  triangle: { colour: "green", fill: ["M0 -54L60 48H-60Z"], ink: ["M0 -54L60 48H-60Z"] },
};
const PLACES = [[120, 200], [250, 190], [590, 210], [590, 408], [410, 400], [715, 230], [300, 90]];
const SIDES = { left: [130, null], right: [680, null], middle: [400, 240], top: [null, 90], bottom: [null, 395] };
const make = (tag, props = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, v); return el; };
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function icon(kind) {
  const svg = make("svg", { viewBox: kind === "sea" ? "40 250 180 180" : "-96 -96 192 192", "aria-hidden": "true" });
  for (const d of kind === "sea" ? [waves(310), waves(350)] : KINDS[kind].ink) svg.append(make("path", { d }));
  return svg;
}

export function createBoard(svg, onChange = () => {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const layer = make("g"), pen = make("circle", { r: 9, class: "pen" }), wash = make("path", { class: "wash", d: `M0 0H900${"q46 30 0 60t0 60".repeat(4)}H0Z` });
  svg.append(layer, pen, wash);
  let now = { things: [], paper: null }, before = [], ids = 0;
  /** Everything drawn takes its turn, so two quick sentences do not fight for the pen. */
  let turn = Promise.resolve();
  const drawn = new Map();

  function place(t) {
    const g = drawn.get(t.id);
    g.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.size})`;
    g.style.setProperty("--fill", COLOURS[t.colour] ?? "#06232c");
  }
  function build(t) {
    const g = make("g", { class: `thing ${t.kind}` });
    if (t.kind === "text") { const el = make("text"); el.textContent = t.text; g.append(el); }
    else {
      const fill = make("g", { class: "fill" }), ink = make("g", { class: "ink" });
      fill.append(...KINDS[t.kind].fill.map((d) => make("path", { d }))); ink.append(...KINDS[t.kind].ink.map((d) => make("path", { d })));
      g.append(fill, ink);
    }
    drawn.set(t.id, g);
    if (t.kind === "sea") layer.prepend(g); else layer.append(g); // a boat floats on it, whichever came first
    return g;
  }
  function set(next, remember = true) {
    if (remember) before = [...before.slice(-30), now];
    now = next;
    for (const [id, g] of drawn) if (!now.things.some((t) => t.id === id)) { g.remove(); drawn.delete(id); }
    for (const t of now.things) { if (!drawn.has(t.id)) build(t); place(t); }
    svg.style.setProperty("--paper", now.paper ? COLOURS[now.paper] : "#ffffff");
    svg.setAttribute("aria-label", now.things.length ? `Drawing board with ${now.things.map((t) => (t.kind === "text" ? `the word ${t.text}` : `a ${t.colour} ${t.kind}`)).join(", ")}` : "Empty drawing board");
    onChange(now);
  }

  const at = (t, x, y) => { pen.setAttribute("cx", t.x + x * t.size); pen.setAttribute("cy", t.y + y * t.size); };
  async function trace(t, g) {
    if (still.matches) return;
    g.dataset.drawing = "";
    const steps = [];
    if (t.kind === "text") {
      const el = g.firstChild;
      el.textContent = "";
      for (let i = 1; i <= t.text.length; i++) steps.push(async () => { el.textContent = t.text.slice(0, i); at(t, el.getComputedTextLength() + 8, -8); await nap(65); });
    } else for (const p of g.querySelectorAll(".ink path")) {
      const long = p.getTotalLength();
      p.style.strokeDasharray = `${long} ${long + 9}`; p.style.strokeDashoffset = long;
      steps.push(async () => {
        const time = Math.min(620, Math.max(90, long * 1.6));
        for (let from = performance.now(), part = 0; part < 1 && g.isConnected;) {
          await new Promise(requestAnimationFrame);
          part = Math.min(1, (performance.now() - from) / time);
          const done = long * (1 - (1 - part) ** 2), spot = p.getPointAtLength(done);
          p.style.strokeDashoffset = long - done; at(t, spot.x, spot.y);
        }
        p.style.strokeDasharray = p.style.strokeDashoffset = "";
      });
    }
    svg.dataset.pen = "";
    for (const step of steps) if (g.isConnected) await step();
    delete svg.dataset.pen; delete g.dataset.drawing;
  }
  function add(t) {
    const thing = { id: ++ids, size: 1, ...t };
    set({ ...now, things: [...now.things, thing] });
    const g = drawn.get(thing.id);
    if (!still.matches) g.dataset.waiting = "";
    turn = turn.then(() => { delete g.dataset.waiting; return trace(thing, g); });
    return thing;
  }
  /** The last thing, or the last of a kind. */
  const find = (kind) => now.things.findLast((t) => !kind || t.kind === kind);
  function change(kind, how) {
    const t = find(kind);
    if (!t) return false;
    set({ ...now, things: now.things.map((o) => (o === t ? { ...t, ...how(t) } : o)) });
    return true;
  }

  set(now, false);
  return {
    things: () => now.things,
    draw(kind, { colour, size = 1, side } = {}) {
      const same = now.things.filter((t) => t.kind === kind).length;
      const loose = now.things.filter((t) => t.kind !== "text" && !KINDS[t.kind].at).length;
      let [x, y] = KINDS[kind].at ? KINDS[kind].at : PLACES[loose % PLACES.length];
      if (KINDS[kind].at && kind !== "sea") { x -= (same % 4) * 130; if (x < 80) x += 560; }
      if (side && kind !== "sea") { x = SIDES[side][0] ?? x; y = SIDES[side][1] ?? y; }
      return add({ kind, colour: colour ?? KINDS[kind].colour, x, y, size });
    },
    write(text) { const rows = now.things.filter((t) => t.kind === "text").length; return add({ kind: "text", text: text.slice(0, 22), colour: null, x: 44, y: 88 + (rows % 5) * 62 }); },
    colour: (colour, kind) => change(kind, () => ({ colour })),
    resize: (by, kind) => change(kind, (t) => ({ size: t.kind === "sea" ? 1 : Math.min(2.2, Math.max(0.45, t.size * by)) })),
    move: (dx, dy, kind) => change(kind, (t) => ({ x: Math.min(740, Math.max(40, t.x + dx)), y: Math.min(440, Math.max(50, t.y + dy)) })),
    paper: (colour) => set({ ...now, paper: colour }),
    undo() { const last = before.pop(); if (last) set(last, false); return !!last; },
    /** A wave washes the board. */
    clean() {
      turn = turn.then(async () => {
        const over = still.matches ? null : wash.animate([{ transform: "translateX(-980px)" }, { transform: "translateX(-60px)", offset: 0.5 }, { transform: "translateX(860px)" }], { duration: 1300, easing: "ease-in-out" });
        if (over) await nap(650);
        set({ things: [], paper: null });
        await over?.finished.catch(() => undefined);
      });
    },
  };
}
