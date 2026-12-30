"use strict";
// Perfil (nombre + avatar) y jugadores en linea ACTIVOS (Supabase Realtime Presence).
// Todo dato que llega de otros jugadores es NO CONFIABLE: se valida y se pinta solo con textContent.
(function () {
  const AV = ["🦊", "🐼", "🐯", "🦁", "🐸", "🐙", "🦉", "🐧", "🐺", "🦄", "🐲", "🤖", "👾", "🚀", "🎧", "🔥", "⚡", "🌵", "🍕", "🍩", "🎮", "🧠", "👻", "🐱"];
  const COL = ["#e06c75", "#e5c07b", "#98c379", "#56b6c2", "#61afef", "#c678dd", "#d19a66", "#8892a0"];
  const ACTIVE_MS = 60000;   // activo = escribio en el ultimo minuto y la pestana esta visible
  const MAX_SHOWN = 30;
  const P = () => S.profile;
  const cleanName = (s) => String(s || "").replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
  const idx = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || 0));

  let lastAct = 0, wasActive = false, ch = null, sb = null, conn = "local", lastSent = "", pushT = 0, lastState = {};

  const isActive = () => !document.hidden && Date.now() - lastAct < ACTIVE_MS;
  function avatar(e, c) {
    const s = document.createElement("span"); s.className = "av";
    s.style.background = COL[idx(c, COL.length)]; s.textContent = AV[idx(e, AV.length)]; return s;
  }
  function lastWpm() { const h = S.history[S.history.length - 1]; return h ? h.wpm : 0; }
  function payload() {
    return { n: cleanName(P().name) || "Jugador", e: idx(P().e, AV.length), c: idx(P().c, COL.length),
      l: window.Game && Game.level ? Game.level() : 1, m: S.settings.mode === "advanced" ? "A" : "C",
      w: Math.round(lastWpm()), s: isActive() ? "a" : "i" };
  }
  function setStatus(t) { $("on-status").textContent = t; }

  // ---------- Panel lateral ----------
  function row(n, e, c, sub, me) {
    const d = document.createElement("div"); d.className = "orow" + (me ? " me" : "");
    const box = document.createElement("div");
    const b = document.createElement("b"); b.textContent = n + (me ? " (tu)" : "");
    const sm = document.createElement("small"); sm.textContent = sub;
    box.append(b, sm); d.append(avatar(e, c), box); return d;
  }
  function render(state) {
    lastState = state || {};
    const list = $("on-list"); list.innerHTML = "";
    const others = []; let idle = 0;
    for (const k in lastState) {
      if (k === P().id) continue;
      const m = (lastState[k] || [])[lastState[k].length - 1];
      if (!m || typeof m !== "object") continue;
      if (m.s !== "a") { idle++; continue; }   // solo se listan los activos
      others.push({ n: cleanName(m.n) || "Jugador", e: idx(m.e, AV.length), c: idx(m.c, COL.length), l: num(m.l, 1, 999),
        m: m.m === "A" ? "Avanzado" : "Clasico", w: num(m.w, 0, 400) });
    }
    others.sort((a, b) => b.w - a.w);
    const meActive = P().visible && isActive();
    if (P().visible) list.appendChild(row(cleanName(P().name) || "Jugador", P().e, P().c,
      "Nv " + payload().l + " · " + (meActive ? "activo" : "inactivo"), true));
    others.slice(0, MAX_SHOWN).forEach((o) => list.appendChild(row(o.n, o.e, o.c, "Nv " + o.l + " · " + o.w + " wpm · " + o.m, false)));
    $("on-n").textContent = others.length + (meActive ? 1 : 0);
    if (conn === "online") setStatus("Conectado · " + others.length + " activos" + (idle ? ", " + idle + " conectados sin escribir" : "") + (meActive ? "" : ". Escribe para aparecer como activo."));
    if (!others.length && conn === "online") { const e = document.createElement("small"); e.className = "oempty"; e.textContent = idle ? "Hay gente conectada, pero nadie esta escribiendo ahora." : "Nadie mas conectado ahora."; list.appendChild(e); }
  }
  function refreshMe() {
    const el = $("me-av"); el.innerHTML = ""; el.appendChild(avatar(P().e, P().c));
    $("me-name").textContent = cleanName(P().name) || "Jugador";
    render(lastState);
  }

  // ---------- Conexion en tiempo real ----------
  function push(force) {
    clearTimeout(pushT);
    pushT = setTimeout(async () => {
      if (!ch || conn !== "online") { render(lastState); return; }
      try {
        if (!P().visible) { await ch.untrack(); lastSent = ""; return; }
        const p = payload(), j = JSON.stringify(p);
        if (force || j !== lastSent) { lastSent = j; await ch.track(p); }
      } catch (e) { /* se reintenta en el siguiente ciclo */ }
    }, force ? 0 : 700);
  }
  function connect() {
    const cfg = window.KW_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
      setStatus("Sin conexion a la red de jugadores (falta configurar el servidor).");
      render({}); return;
    }
    try {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { realtime: { params: { eventsPerSecond: 5 } } });
      ch = sb.channel("lobby", { config: { presence: { key: P().id } } });
      ch.on("presence", { event: "sync" }, () => render(ch.presenceState()));
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") { conn = "online"; setStatus("Conectado"); push(true); }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { conn = "error"; setStatus("No se pudo conectar. Reintentando..."); }
        else if (status === "CLOSED") { conn = "closed"; setStatus("Desconectado"); }
      });
    } catch (e) { setStatus("Error de conexion."); render({}); }
  }
  window.addEventListener("pagehide", () => { try { if (ch) ch.untrack(); if (sb) sb.removeAllChannels(); } catch (e) {} });

  // ---------- Actividad ----------
  document.addEventListener("keydown", (e) => {
    if (e.repeat || $("view-practice").hidden || !active || !$("pmodal").hidden) return;
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    lastAct = Date.now();
    if (!wasActive) { wasActive = true; render(lastState); push(true); }
  });
  setInterval(() => {
    const a = isActive();
    if (a !== wasActive) { wasActive = a; render(lastState); push(true); }
  }, 5000);
  document.addEventListener("visibilitychange", () => { wasActive = isActive(); render(lastState); push(true); });

  // ---------- Editor de perfil ----------
  let draft = null, modalOpen = false;
  function paintDraft() {
    document.querySelectorAll("#p-avs .av").forEach((a, i) => a.classList.toggle("sel", i === draft.e));
    document.querySelectorAll("#p-cols .cdot").forEach((a, i) => a.classList.toggle("sel", i === draft.c));
    document.querySelectorAll("#p-avs .av").forEach((a) => (a.style.background = COL[draft.c]));
    const pv = $("p-prev"); pv.innerHTML = ""; pv.appendChild(row(cleanName($("p-name").value) || "Jugador", draft.e, draft.c, "Asi te veran los demas", false));
  }
  function buildEditor() {
    const avs = $("p-avs"), cols = $("p-cols");
    AV.forEach((emo, i) => { const a = document.createElement("button"); a.type = "button"; a.className = "av pick"; a.textContent = emo; a.onclick = () => { draft.e = i; paintDraft(); }; avs.appendChild(a); });
    COL.forEach((c, i) => { const d = document.createElement("button"); d.type = "button"; d.className = "cdot"; d.style.background = c; d.onclick = () => { draft.c = i; paintDraft(); }; cols.appendChild(d); });
    $("p-name").addEventListener("input", paintDraft);
    $("p-cancel").onclick = closeProfile;
    $("p-save").onclick = saveProfile;
    $("me").onclick = () => openProfile(false);
  }
  function openProfile(first) {
    draft = { e: idx(P().e, AV.length), c: idx(P().c, COL.length) };
    $("p-title").textContent = first ? "Bienvenido: elige tu nombre y avatar" : "Tu perfil";
    $("p-name").value = P().name || ""; $("p-vis").checked = !!P().visible;
    $("pmodal").hidden = false; modalOpen = true; paintDraft();
    setTimeout(() => $("p-name").focus(), 0);
  }
  function closeProfile() { $("pmodal").hidden = true; modalOpen = false; }
  function saveProfile() {
    let name = cleanName($("p-name").value);
    if (name.length < 2) name = (name || "Jugador") + Math.floor(1000 + Math.random() * 9000);
    Object.assign(P(), { name: name.slice(0, 16), e: draft.e, c: draft.c, visible: $("p-vis").checked });
    save(); closeProfile(); refreshMe(); push(true);
    if (window.Game) Game.toast("✅", "Perfil guardado", P().name);
  }
  // mientras el editor esta abierto, las teclas no llegan al juego
  document.addEventListener("keydown", (e) => {
    if (!modalOpen) return;
    if (e.key === "Escape") { closeProfile(); e.stopImmediatePropagation(); return; }
    if (e.key === "Enter" && e.target && e.target.id === "p-name") { saveProfile(); e.stopImmediatePropagation(); return; }
    if (!e.target || !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) e.stopImmediatePropagation();
  }, true);

  // ---------- Inicio ----------
  if (!P().id) { P().id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2); save(); }
  buildEditor(); refreshMe(); connect();
  if (!P().name) setTimeout(() => openProfile(true), 600);

  window.Online = { refreshMe, update: () => push(false), openProfile, _render: render };
})();
