"use strict";
// ---------- Configuracion y estado ----------
const ORDER = "aeoirnstulcdmgbpvjhfzqyñx".split(""); // orden de Keybr (espanol, sin acentos)
const ALPHA = ORDER.slice();
const INITIAL_UNLOCKED = 6;
const KEY = "keywords-v1";
const MIN_SAMPLES = 5;

const defaults = () => ({
  settings: { soundSoft: true, soundHit: false, soundErr: false, mute: false, theme: "brown", volume: 0.6, targetWpm: 35, lessonLen: 160, unlockAll: false,
    mode: "classic", uiTheme: "keybr", font: "consolas", whitespace: "bullet", cursorShape: "underline", cursorMove: "smooth", colored: true, goalMin: 30, hands: true },
  unlocked: INITIAL_UNLOCKED,
  profile: { id: "", name: "", e: 0, c: 4, visible: true },
  game: { xp: 0, lessons: 0, chars: 0, secs: 0, perfect: 0, perfectRow: 0, perfectRowBest: 0, bestWpm: 0, bestAcc: 0, bestCombo: 0,
    goalDays: [], streak: 0, bestStreak: 0, lastDay: "", early: 0, night: 0, fastPerfect: 0, maxUnlocked: INITIAL_UNLOCKED, advLessons: 0, advBestWpm: 0, advPerfect: 0, ach: {} },
  stats: {},    // letra -> {ema, n, hit, miss}
  history: [],  // {t, wpm, acc, score, chars}
  daily: {},    // yyyy-mm-dd -> segundos
});
let S = defaults();
try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || "{}")); S.game = Object.assign(defaults().game, S.game || {}); S.profile = Object.assign(defaults().profile, S.profile || {}); const old = S.settings || {}; S.settings = Object.assign(defaults().settings, old); if (old.sound === false && !old.sounds) S.settings.sounds = "none"; } catch (e) {}
const save = () => localStorage.setItem(KEY, JSON.stringify(S));

const targetMs = () => 12000 / S.settings.targetWpm; // 5 chars = 1 palabra
const allOpen = () => S.settings.unlockAll || S.settings.mode === "advanced";
const unlockedKeys = () => (allOpen() ? ORDER : ORDER.slice(0, S.unlocked));
const st = (c) => (S.stats[c] ||= { ema: 0, n: 0, hit: 0, miss: 0 });
const keyWpm = (c) => (st(c).n ? 12000 / st(c).ema : 0);
const mastered = (c) => st(c).n >= MIN_SAMPLES && st(c).ema <= targetMs();

function focusKey() {
  const u = unlockedKeys();
  const weak = u.find((c) => !mastered(c));
  if (weak) return weak;
  return u.reduce((a, b) => (st(b).ema > st(a).ema ? b : a), u[0]);
}

// ---------- Generador de texto ----------
const model = {}; // trigramas de letras sobre todo el vocabulario
for (const w of WORDS) {
  const s = "^^" + w + "$";
  for (let i = 2; i < s.length; i++) {
    for (const ctx of [s.slice(i - 2, i), s[i - 1]]) {
      (model[ctx] ||= {})[s[i]] = ((model[ctx] || {})[s[i]] || 0) + 1;
    }
  }
}
function pick(opts) {
  let tot = 0; for (const k in opts) tot += opts[k];
  let r = Math.random() * tot;
  for (const k in opts) { r -= opts[k]; if (r <= 0) return k; }
}
function pseudoWord(allowed, focus) {
  for (let attempt = 0; attempt < 25; attempt++) {
    let w = "";
    while (w.length < 9) {
      const ctx2 = ("^^" + w).slice(-2), ctx1 = w.slice(-1) || "^";
      let found = null;
      for (const ctx of [ctx2, ctx1]) {
        const o = {};
        for (const k in model[ctx] || {}) if (k === "$" ? w.length >= 3 : allowed.has(k)) o[k] = model[ctx][k];
        if (Object.keys(o).length) { found = o; break; }
      }
      const nx = found ? pick(found) : (w.length >= 3 ? "$" : [...allowed][Math.floor(Math.random() * allowed.size)]);
      if (nx === "$") break;
      w += nx;
    }
    if (w.length >= 3 && (!focus || w.includes(focus) || attempt === 24)) return w;
  }
  return "aaa";
}
function makeLesson() {
  const u = unlockedKeys(), allowed = new Set(u), focus = focusKey();
  const adv = S.settings.mode === "advanced";
  const cands = (adv ? ADV_WORDS : WORDS).filter((w) => [...w].every((c) => allowed.has(c)));
  const weight = (w) => {
    let x = 1;
    if (w.includes(focus)) x += 6;
    for (const c of new Set(w)) { const s = st(c); if (s.n) x += Math.min(3, Math.max(0, s.ema / targetMs() - 0.8)) * 2; }
    return x;
  };
  const pReal = adv ? 1 : Math.min(1, cands.length / 60);
  const ws = cands.map(weight), wsTot = ws.reduce((a, b) => a + b, 0);
  const words = []; let len = 0, last = "";
  while (len < S.settings.lessonLen) {
    let w;
    if (cands.length && Math.random() < pReal) {
      let r = Math.random() * wsTot, i = 0;
      while ((r -= ws[i]) > 0 && i < ws.length - 1) i++;
      w = cands[i];
    } else w = pseudoWord(allowed, focus);
    if (w === last) continue;
    words.push(w); last = w; len += w.length + 1;
  }
  return words.join(" ");
}

// ---------- Sonido (sintetizado, varios temas) ----------
let actx = null, noiseBuf = null;
function audioInit() {
  if (actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.06, actx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function noise(t, freq, q, vol, dur, type = "bandpass") {
  const src = actx.createBufferSource(); src.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(actx.destination); src.start(t); src.stop(t + dur + 0.01);
}
function thump(t, f0, f1, vol, dur, type = "sine") {
  const o = actx.createOscillator(), g = actx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(Math.max(vol, 0.0002), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.01);
}
const THEMES = {
  brown: { name: "Switch brown (tactil)",
    down: (t, v, r) => { noise(t, 2800 * r, 1.1, v * 0.7, 0.03); noise(t + 0.011, 4500 * r, 2, v * 0.35, 0.015, "highpass"); thump(t, 190 * r, 90, v * 0.55, 0.06); },
    space: (t, v, r) => { noise(t, 1800 * r, 1, v * 0.7, 0.04); thump(t, 130 * r, 65, v * 0.8, 0.09); },
    up: (t, v, r) => noise(t, 3600 * r, 1.5, v * 0.2, 0.015) },
  blue: { name: "Switch blue (clic-clac)",
    down: (t, v, r) => { noise(t, 3600 * r, 2, v * 0.8, 0.02); noise(t + 0.016, 2200 * r, 1.2, v * 0.55, 0.025); thump(t, 230 * r, 120, v * 0.35, 0.04); },
    space: (t, v, r) => { noise(t, 2000 * r, 1, v * 0.7, 0.04); noise(t + 0.02, 3000 * r, 1.5, v * 0.5, 0.03); thump(t, 130 * r, 65, v * 0.8, 0.09); },
    up: (t, v, r) => noise(t, 4200 * r, 2, v * 0.3, 0.012) },
  typewriter: { name: "Maquina de escribir",
    down: (t, v, r) => { noise(t, 1400 * r, 0.7, v * 0.9, 0.045); thump(t, 260 * r, 110, v * 0.6, 0.05); thump(t + 0.004, 2100 * r, 1900, v * 0.12, 0.05, "triangle"); },
    space: (t, v, r) => { noise(t, 1100 * r, 0.7, v * 0.9, 0.06); thump(t, 100 * r, 50, v * 0.9, 0.12); thump(t + 0.03, 1200, 1100, v * 0.15, 0.08, "triangle"); },
    up: (t, v, r) => noise(t, 2500 * r, 1, v * 0.25, 0.02) },
  soft: { name: "Suave",
    down: (t, v, r) => { thump(t, 320 * r, 180, v * 0.5, 0.045); noise(t, 1200 * r, 0.7, v * 0.15, 0.02); },
    space: (t, v, r) => thump(t, 220 * r, 120, v * 0.6, 0.07),
    up: (t, v, r) => noise(t, 2000 * r, 1, v * 0.06, 0.012) },
};
function sound(kind, force) {
  const c = S.settings;
  if (!force) {
    if (c.mute) return;
    if (kind === "err") { if (!c.soundErr) return; }
    else if (kind === "soft") { if (!c.soundSoft) return; }
    else if (kind === "chime") { /* solo respeta silenciar */ }
    else if (!c.soundHit) return;
  }
  audioInit(); if (actx.state === "suspended") actx.resume();
  const t = actx.currentTime, v = c.volume, r = 0.93 + Math.random() * 0.14;
  if (kind === "err") { thump(t, 110, 70, v * 0.6, 0.1); noise(t, 900, 1, v * 0.3, 0.05); return; }
  if (kind === "chime") { thump(t, 660, 660, v * 0.22, 0.18, "triangle"); thump(t + 0.09, 880, 880, v * 0.22, 0.22, "triangle"); thump(t + 0.18, 1320, 1320, v * 0.18, 0.32, "triangle"); return; }
  (THEMES[c.theme] || THEMES.brown)[kind === "soft" ? "up" : kind](t, v, r);
}

// ---------- Teclado virtual (ISO 102, distribucion espanola) ----------
const ROWS = [
  [["º",1],["1",1],["2",1],["3",1],["4",1],["5",1],["6",1],["7",1],["8",1],["9",1],["0",1],["'",1],["¡",1],["Retroceso",2]],
  [["Tab",1.5],..."qwertyuiop".split("").map((c)=>[c,1]),["´",1],["+",1],["Enter",1.5]],
  [["Mayus",1.75],..."asdfghjkl".split("").map((c)=>[c,1]),["ñ",1],["´",1],["ç",1]],
  [["Shift",1.25],["<",1],..."zxcvbnm".split("").map((c)=>[c,1]),[",",1],[".",1],["-",1],["Shift",2.25]],
  [["Ctrl",1.5],["Alt",1.5],[" ",7],["Alt",1.5],["Ctrl",1.5]],
];
const U = 44, GAP = 4;
// zonas de dedo estandar (colores como Keybr)
const ZONE_HUE = { pL: 120, rL: 62, mL: 36, iL: 172, iR: 338, mR: 36, rR: 62, pR: 120, th: 0 };
const ZONE_OF = {};
[["pL", "º1qaz<"], ["rL", "2wsx"], ["mL", "3edc"], ["iL", "45rtfgvb"], ["iR", "67yuhjnm"],
 ["mR", "8ik,"], ["rR", "9ol."], ["pR", "0'¡pñ-´+ç"], ["th", " "]]
  .forEach(([z, ks]) => [...ks].forEach((c) => (ZONE_OF[c] = z)));
const zoneColor = (label) => `hsl(${ZONE_HUE[ZONE_OF[label] || "pL"]},${ZONE_OF[label] === "th" ? 30 : 28}%,var(--zl))`;
const keyEls = {};   // caracter -> elemento del teclado principal
const allEls = {};   // caracter -> elemento de "todas las teclas"
const $ = (id) => document.getElementById(id);

function buildKeyboard(el, register) {
  el.innerHTML = "";
  for (const row of ROWS) {
    const r = document.createElement("div"); r.className = "kr";
    for (const [label, w] of row) {
      const k = document.createElement("div"); k.className = "k";
      k.style.width = w * U + (w - 1) * GAP + "px";
      k.dataset.l = label;
      if (label.length === 1) { k.textContent = label === " " ? "" : label; if (register && !keyEls[label]) keyEls[label] = k; }
      else { k.classList.add("m"); k.textContent = label; }
      if (label === "f" || label === "j") k.classList.add("home");
      r.appendChild(k);
    }
    el.appendChild(r);
  }
}
function paintKeyboard(el, locks) {
  const colored = S.settings.colored, u = unlockedKeys();
  el.querySelectorAll(".k").forEach((k) => {
    const l = k.dataset.l;
    k.style.background = colored ? zoneColor(l) : (l === " " ? "hsl(0,28%,var(--zl))" : "var(--key)");
    k.classList.toggle("locked", locks && ALPHA.includes(l) && !u.includes(l));
  });
}
// color de dominio de cada tecla (fila "Todas las teclas")
function heatColor(c) {
  if (!unlockedKeys().includes(c)) return "var(--lock)";
  const s = st(c);
  if (!s.n) return "var(--key)";
  const ratio = Math.max(0.4, Math.min(1.3, targetMs() / s.ema));
  const hue = ratio < 0.7 ? 338 + (ratio - 0.4) / 0.3 * 37 : 15 + (ratio - 0.7) / 0.6 * 110;
  return `hsl(${hue % 360},40%,var(--zl))`;
}
function paintAllKeys() {
  const u = unlockedKeys(), f = focusKey();
  for (const c of ALPHA) {
    allEls[c].style.background = heatColor(c);
    allEls[c].classList.toggle("focus", u.includes(c) && c === f && !S.settings.unlockAll);
  }
  paintKeyboard($("keyboard"), true);
}

// ---------- Vista de texto con cursor ----------
const FONTS = {
  consolas: 'Consolas, "Cascadia Mono", monospace',
  cascadia: '"Cascadia Code", "Cascadia Mono", Consolas, monospace',
  lucida: '"Lucida Console", monospace',
  courier: '"Courier New", monospace',
  sistema: "ui-monospace, monospace",
};
const WS = { bullet: "·", bar: "|", none: " " };
class TextView {
  constructor(box) { this.box = box; this.chars = []; this.lastTop = null;
    this.caret = document.createElement("div"); this.caret.className = "caret"; }
  render(txt) {
    this.box.innerHTML = ""; this.chars = []; this.lastTop = null;
    const frag = document.createDocumentFragment(), words = txt.split(" ");
    words.forEach((w, wi) => {
      const ws = document.createElement("span"); ws.className = "w";
      for (const ch of w) { const s = document.createElement("span"); s.className = "c"; s.textContent = ch; ws.appendChild(s); this.chars.push(s); }
      if (wi < words.length - 1) { const sp = document.createElement("span"); sp.className = "c sp"; sp.textContent = WS[S.settings.whitespace] || WS.bullet; ws.appendChild(sp); this.chars.push(sp); }
      frag.appendChild(ws);
    });
    this.box.appendChild(frag); this.box.appendChild(this.caret);
  }
  place(i, bad) {
    const c = this.chars[i]; if (!c) return;
    const cs = this.caret.style, top = c.offsetTop;
    const jump = this.lastTop !== null && top !== this.lastTop;
    if (jump) cs.transition = "none";
    cs.width = c.offsetWidth + "px"; cs.height = c.offsetHeight + "px";
    cs.transform = `translate(${c.offsetLeft}px,${top}px)`;
    if (jump) { void this.caret.offsetWidth; cs.transition = ""; }
    this.lastTop = top; this.caret.classList.toggle("bad", !!bad);
  }
}
const tv = new TextView($("text"));
const pv = new TextView($("pv-text"));
const PV_TEXT = "come mas manzanas y naranjas";
function refreshPreview() { pv.render(PV_TEXT); pv.place(PV_TEXT.length - 1); buildKeyboard($("pv-kb"), false); paintKeyboard($("pv-kb"), false); }
function applyAppearance() {
  const s = S.settings, b = document.body;
  b.dataset.shape = s.cursorShape; b.dataset.move = s.cursorMove;
  document.documentElement.dataset.theme = s.uiTheme || "keybr";
  const adv = s.mode === "advanced", nTxt = (adv ? ADV_WORDS : WORDS).length.toLocaleString() + " palabras" + (adv ? ", todas las teclas, sin palabras inventadas" : "");
  $("mode-info").textContent = nTxt; $("adv-count").textContent = ADV_WORDS.length.toLocaleString();
  document.querySelectorAll(".tcard").forEach((c) => c.classList.toggle("sel", c.dataset.t === (s.uiTheme || "keybr")));
  document.documentElement.style.setProperty("--font", FONTS[s.font] || FONTS.consolas);
  if (!$("view-practice").hidden || !$("view-settings").hidden) { tv.place(pos, lesson && lesson.errHere); if (!$("view-settings").hidden) refreshPreview(); }
  paintAllKeys();
}

// ---------- Leccion ----------
let text = "", pos = 0, lesson = null, nextEl = null, dirty = false;

let lessonText = "";
function currentKeyInfo() {
  const f = focusKey(), el = $("current-key"); el.innerHTML = "";
  const box = document.createElement("span"); box.className = "kbox"; box.textContent = f.toUpperCase();
  const msg = document.createElement("span"), x = st(f);
  msg.textContent = !x.n || x.n < MIN_SAMPLES ? " Sin calibrar, necesito mas muestras."
    : " " + keyWpm(f).toFixed(1) + " wpm (objetivo " + S.settings.targetWpm + " wpm). Desbloqueadas: " + unlockedKeys().length + "/" + ORDER.length;
  el.append(box, msg);
}
function renderStreak() {
  let n = 0;
  for (let i = S.history.length - 1; i >= 0 && S.history[i].acc >= 95; i--) n++;
  $("acc-streak").textContent = n >= 2 ? "Racha: " + n + " lecciones seguidas con precision de 95% o mas." : "Sin rachas de precision.";
}
function newLesson(keep) {
  text = keep && lessonText ? lessonText : makeLesson(); lessonText = text; pos = 0;
  lesson = { start: 0, last: 0, hits: 0, miss: 0, errHere: false };
  tv.render(text);
  currentKeyInfo(); renderStreak();
  paintAllKeys(); renderDaily(); markNext(); dirty = false;
  tv.place(0, false);
}
function markNext() {
  if (nextEl) nextEl.classList.remove("next");
  nextEl = keyEls[text[pos]] || null;
  if (nextEl) nextEl.classList.add("next");
}
const keyName = (k) => (k === " " ? "ESPACIO" : k.toUpperCase());
function showPressed(k, ok) { const p = $("pressed"); p.textContent = keyName(k); p.className = ok ? "ok" : "bad"; }

function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || $("view-practice").hidden) return;
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (!active) { if (e.key === "Enter") { e.preventDefault(); setActive(true); } return; }
  if (e.key === "Escape") { newLesson(); return; }
  if (e.key.length !== 1) return;
  e.preventDefault();
  const ch = e.key.toLowerCase(), kel = keyEls[ch];
  if (kel) kel.classList.add("down");
  if (e.repeat) return;
  const now = performance.now();
  if (!lesson.start) lesson.start = lesson.last = now;
  const exp = text[pos], cur = tv.chars[pos];
  if (ch === exp) {
    sound(ch === " " ? "space" : "down"); showPressed(ch, true);
    if (window.Game) Game.onKey(true);
    lesson.hits++;
    if (exp !== " ") {
      const dt = Math.min(3000, now - lesson.last), s = st(exp);
      if (pos > 0) { s.ema = s.n ? s.ema * 0.8 + dt * 0.2 : dt; s.n++; }
      s.hit++;
    }
    lesson.last = now;
    cur.classList.add(lesson.errHere ? "bad" : "ok");
    lesson.errHere = false; pos++;
    if (kel) kel.classList.remove("wrong");
    if (pos >= text.length) { finishLesson(now); return; }
    tv.place(pos, false); markNext();
  } else {
    // error: no avanza; la letra queda en rojo hasta que se acierte (y despues tambien)
    sound("err"); showPressed(ch, false);
    if (window.Game) Game.onKey(false);
    lesson.miss++; lesson.errHere = true;
    if (exp !== " ") st(exp).miss++;
    if (kel) kel.classList.add("wrong");
  }
}
document.addEventListener("keydown", onKey);
document.addEventListener("keyup", (e) => {
  if (e.key.length !== 1) return;
  const kel = keyEls[e.key.toLowerCase()];
  if (kel) kel.classList.remove("down", "wrong");
});
// sonidito suave en CUALQUIER tecla (por defecto es el unico sonido)
document.addEventListener("keydown", (e) => {
  if (e.repeat || $("view-practice").hidden || !active) return;
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  sound("soft");
});

function finishLesson(now) {
  const secs = (now - lesson.start) / 1000, n = text.length;
  const wpm = (n / 5) / (secs / 60), acc = (lesson.hits / (lesson.hits + lesson.miss)) * 100;
  const score = Math.round(wpm * (acc / 100) * n / 10);
  const prev = S.history[S.history.length - 1];
  S.history.push({ t: Date.now(), wpm, acc, score, chars: n });
  if (S.history.length > 500) S.history.shift();
  const day = new Date().toISOString().slice(0, 10);
  S.daily[day] = (S.daily[day] || 0) + secs;
  let msg = "";
  if (!allOpen() && S.unlocked < ORDER.length && ORDER.slice(0, S.unlocked).every(mastered)) { S.unlocked++; msg = ORDER[S.unlocked - 1]; }
  if (window.Game) Game.onLesson({ wpm, acc, score, chars: n, secs, miss: lesson.miss, unlocked: msg, mode: S.settings.mode });
  save();
  $("m-speed").textContent = wpm.toFixed(1); $("m-acc").textContent = acc.toFixed(2); $("m-score").textContent = score.toLocaleString();
  delta("d-speed", prev && wpm - prev.wpm, "wpm"); delta("d-acc", prev && acc - prev.acc, "%"); delta("d-score", prev && score - prev.score, "");
  newLesson();
  if (msg) $("current-key").textContent = `Nueva tecla desbloqueada: ${msg.toUpperCase()}`;
}
function delta(id, d, unit) {
  const el = $(id);
  if (d === null || d === undefined) { el.textContent = ""; return; }
  el.className = d >= 0 ? "up" : "down";
  el.textContent = `(${d >= 0 ? "↑+" : "↓"}${Math.abs(d).toFixed(unit ? 1 : 0)}${unit})`;
}
function renderDaily() {
  const goal = S.settings.goalMin, mins = (S.daily[new Date().toISOString().slice(0, 10)] || 0) / 60;
  const pct = Math.round((mins / goal) * 100);
  $("goal-txt").textContent = `${pct}%/${goal} minutos`;
  $("goal-bar").style.width = Math.min(100, pct) + "%";
}
function renderLast() {
  const h = S.history[S.history.length - 1]; if (!h) return;
  const p = S.history[S.history.length - 2];
  $("m-speed").textContent = h.wpm.toFixed(1); $("m-acc").textContent = h.acc.toFixed(2); $("m-score").textContent = h.score.toLocaleString();
  delta("d-speed", p && h.wpm - p.wpm, "wpm"); delta("d-acc", p && h.acc - p.acc, "%"); delta("d-score", p && h.score - p.score, ""); renderStreak();
}

// ---------- Perfil ----------
function svgBars(el, vals, max, line, fmt) {
  const W = 900, H = 260, pad = 30, bw = (W - pad * 2) / vals.length;
  let s = `<svg viewBox="0 0 ${W} ${H}">`;
  vals.forEach(([lbl, v], i) => {
    const h = Math.max(0, (v / max) * (H - pad * 2)), x = pad + i * bw;
    s += `<rect x="${x + 3}" y="${H - pad - h}" width="${bw - 6}" height="${h}" style="fill:${v ? "var(--good)" : "var(--panel2)"}"/>`;
    s += `<text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle">${lbl}</text>`;
    if (v) s += `<text x="${x + bw / 2}" y="${H - pad - h - 4}" text-anchor="middle">${fmt(v)}</text>`;
  });
  if (line) { const y = H - pad - (line / max) * (H - pad * 2); s += `<line x1="${pad}" x2="${W - pad}" y1="${y}" y2="${y}" style="stroke:var(--gold)" stroke-dasharray="4"/>`; }
  el.innerHTML = s + "</svg>";
}
function renderProfile() {
  svgBars($("chart-keys"), ALPHA.map((c) => [c, keyWpm(c)]), Math.max(60, ...ALPHA.map(keyWpm)), S.settings.targetWpm, (v) => v.toFixed(0));
  svgBars($("chart-acc"), ALPHA.map((c) => { const s = st(c), t = s.hit + s.miss; return [c, t ? (s.hit / t) * 100 : 0]; }), 100, 0, (v) => v.toFixed(0));
  const h = S.history.slice(-60), el = $("chart-hist");
  if (!h.length) { el.innerHTML = `<svg viewBox="0 0 900 80"><text x="20" y="45">Aun no hay lecciones.</text></svg>`; return; }
  const W = 900, H = 240, pad = 34, mx = Math.max(60, ...h.map((x) => x.wpm));
  const pts = (f, m) => h.map((x, i) => `${pad + (i / Math.max(1, h.length - 1)) * (W - pad * 2)},${H - pad - (f(x) / m) * (H - pad * 2)}`).join(" ");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
    <polyline fill="none" style="stroke:var(--acc)" stroke-width="2" points="${pts((x) => x.wpm, mx)}"/>
    <polyline fill="none" style="stroke:var(--gold)" stroke-width="2" points="${pts((x) => x.acc, 100)}"/>
    <text x="${pad}" y="14">azul = wpm (max ${mx.toFixed(0)}) · amarillo = precision %</text></svg>`;
}

// ---------- Vistas y Ajustes ----------
function showView(v) {
  for (const n of ["practice", "profile", "settings", "logros"]) $("view-" + n).hidden = v !== n;
  document.querySelectorAll("nav a[data-view]").forEach((a) => a.classList.toggle("active", a.dataset.view === v));
  if (v === "profile") renderProfile();
  if (v === "logros" && window.Game) Game.renderView();
  if (v === "settings") { syncSettingsUI(); refreshPreview(); }
  if (v === "practice") { if (dirty) newLesson(); else tv.place(pos, lesson.errHere); }
}
const route = () => showView({ "#profile": "profile", "#settings": "settings", "#logros": "logros" }[location.hash] || "practice");
window.addEventListener("hashchange", route);
window.addEventListener("resize", () => tv.place(pos, lesson && lesson.errHere));

function syncSettingsUI() {
  document.querySelectorAll("[data-s]").forEach((el) => {
    const v = S.settings[el.dataset.s];
    if (el.type === "radio") el.checked = String(v) === el.value;
    else if (el.type === "checkbox") el.checked = !!v;
    else el.value = v;
  });
  $("goal-val").textContent = S.settings.goalMin + " minutos";
  $("vol-val").textContent = Math.round(S.settings.volume * 100) + "%";
}
const UI_THEMES = [
  ["keybr", "Oscuro clasico", ["#303030", "#4a4a4a", "#6cb2ff", "#7ddc7d"]],
  ["vscode", "VS Code Dark+", ["#1e1e1e", "#333333", "#3794ff", "#4ec9b0"]],
  ["monokai", "Monokai", ["#272822", "#3e3d32", "#66d9ef", "#a6e22e"]],
  ["dracula", "Dracula", ["#282a36", "#44475a", "#bd93f9", "#50fa7b"]],
  ["nord", "Nord", ["#2e3440", "#434c5e", "#88c0d0", "#a3be8c"]],
  ["solarized", "Solarized Dark", ["#002b36", "#0d4756", "#268bd2", "#859900"]],
  ["onedark", "One Dark", ["#282c34", "#3a3f4b", "#61afef", "#98c379"]],
  ["gruvbox", "Gruvbox", ["#282828", "#3c3836", "#83a598", "#b8bb26"]],
  ["claro", "Claro (GitHub)", ["#ffffff", "#eaeef2", "#0969da", "#1a7f37"]],
  ["solarizedlight", "Solarized Light", ["#fdf6e3", "#e3dcc6", "#268bd2", "#859900"]],
];
function buildThemeGrid() {
  const g = $("theme-grid"); g.innerHTML = "";
  for (const [id, name, cols] of UI_THEMES) {
    const b = document.createElement("button"); b.className = "tcard"; b.dataset.t = id; b.type = "button";
    const sw = document.createElement("div"); sw.className = "tsw";
    for (const c of cols) { const i = document.createElement("i"); i.style.background = c; sw.appendChild(i); }
    const n = document.createElement("b"); n.textContent = name;
    b.append(sw, n);
    b.onclick = () => { S.settings.uiTheme = id; save(); applyAppearance(); b.blur(); };
    g.appendChild(b);
  }
}
function bindSettings() {
  buildThemeGrid();
  const sel = $("s-theme"); sel.innerHTML = "";
  for (const k in THEMES) sel.add(new Option(THEMES[k].name, k));
  document.querySelectorAll("[data-s]").forEach((el) => {
    el.addEventListener("input", () => {
      const k = el.dataset.s;
      if (el.type === "radio" && !el.checked) return;
      S.settings[k] = el.type === "checkbox" ? el.checked : el.type === "number" || el.type === "range" ? +el.value : el.value;
      if (el.type === "number" && !S.settings[k]) S.settings[k] = defaults().settings[k];
      save();
      if (["unlockAll", "targetWpm", "lessonLen", "whitespace", "mode"].includes(k)) dirty = true;
      if (k === "goalMin") renderDaily();
      if (k === "volume" || k === "theme") sound("soft", true);
      syncSettingsUI(); applyAppearance(); refreshPreview(); syncSoundBtn(); if (k === "hands") buildHands();
      if (k === "mode") { if (el.tagName === "SELECT") el.blur(); if (window.Game) Game.resetCombo(); if (window.Online) Online.update(); if (!$("view-practice").hidden) newLesson(); }
    });
  });
  $("s-play").onclick = () => { sound("soft", true); setTimeout(() => sound("down", true), 300); };
  $("s-reset").onclick = () => { if (confirm("Borrar todo el progreso?")) { const keep = S.settings, kp = S.profile; S = defaults(); S.settings = keep; S.profile = kp; save(); renderLast(); newLesson(); if (window.Game) { Game.resetCombo(); Game.refresh(); } location.hash = "#practice"; } };
}
function syncSoundBtn() { $("btn-sound").classList.toggle("off", S.settings.mute); }
$("btn-sound").onclick = () => { S.settings.mute = !S.settings.mute; save(); syncSoundBtn(); $("btn-sound").blur(); };
$("btn-skip").onclick = () => { newLesson(); $("btn-skip").blur(); };
$("btn-settings").onclick = () => { location.hash = "#settings"; };

buildKeyboard($("keyboard"), true);
for (const c of ORDER) { const s = document.createElement("span"); s.textContent = c; $("allkeys").appendChild(s); allEls[c] = s; }

// ---------- Manos guia (solo se ven en pausa, como Keybr) ----------
const HOMES = { pL: "a", rL: "s", mL: "d", iL: "f", iR: "j", mR: "k", rR: "l", pR: "ñ" };
const FLEN = { pL: 70, rL: 84, mL: 94, iL: 88, iR: 88, mR: 94, rR: 84, pR: 70 };
const kctr = (el) => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 });
function buildHands() {
  const kb = $("keyboard"), old = $("hands"); if (old) old.remove();
  if (!S.settings.hands || kb.offsetWidth === 0) return;
  const h = document.createElement("div"); h.id = "hands"; kb.appendChild(h);
  const mk = (cls, l, t, w, hh) => { const d = document.createElement("div"); d.className = cls; Object.assign(d.style, { left: l + "px", top: t + "px", width: w + "px", height: hh + "px" }); h.appendChild(d); };
  const p = {};
  for (const z in HOMES) p[z] = kctr(keyEls[HOMES[z]]);
  mk("palm", p.pL.x - 24, p.pL.y + 30, p.iL.x - p.pL.x + 48, 120);
  mk("palm", p.iR.x - 24, p.iR.y + 30, p.pR.x - p.iR.x + 48, 120);
  for (const z in HOMES) mk("finger", p[z].x - 13, p[z].y - 12, 26, FLEN[z]);
  const sp = kctr(keyEls[" "]), tl = kctr(keyEls["v"]), tr = kctr(keyEls["n"]);
  mk("finger thumb", tl.x - 24, sp.y - 8, 48, 28);
  mk("finger thumb", tr.x - 24, sp.y - 8, 48, 28);
}

// ---------- Activacion (como Keybr: clic o Enter) ----------
let active = true;
function setActive(a) {
  active = a; $("text-wrap").classList.toggle("inactive", !a);
  document.body.classList.toggle("paused", !a);
  if (!a) buildHands();
}
window.addEventListener("blur", () => setActive(false));
document.addEventListener("visibilitychange", () => { if (document.hidden) setActive(false); });
$("overlay").addEventListener("click", () => setActive(true));

// ---------- Iconos superiores ----------
$("btn-undo").onclick = () => { newLesson(true); $("btn-undo").blur(); };
$("btn-help").onclick = () => $("help").toggleAttribute("hidden");
$("btn-full").onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); $("btn-full").blur(); };

bindSettings(); syncSoundBtn(); renderLast(); applyAppearance(); newLesson(); route();
setActive(document.hasFocus());
