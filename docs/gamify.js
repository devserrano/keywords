"use strict";
// Logros, XP, niveles, rachas y avisos. Usa el estado global S de app.js (S.game).
(function () {
  const g = () => S.game;
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const TITLES = ["Novato", "Aprendiz", "Mecanografo", "Veloz", "Experto", "Maestro", "Leyenda"];
  const lvlOf = (xp) => Math.floor(Math.sqrt(xp / 60)) + 1;
  const xpAt = (l) => 60 * (l - 1) * (l - 1);
  const titleOf = (l) => TITLES[Math.min(TITLES.length - 1, Math.floor((l - 1) / 3))];
  const mastN = () => ORDER.filter(mastered).length;

  // [id, icono, nombre, descripcion, progreso(x) -> [actual, meta]]
  const A = [
    ["first", "🎯", "Primera leccion", "Completa 1 leccion", (x) => [x.lessons, 1]],
    ["l10", "🔟", "Constante", "Completa 10 lecciones", (x) => [x.lessons, 10]],
    ["l50", "💪", "Disciplinado", "Completa 50 lecciones", (x) => [x.lessons, 50]],
    ["l100", "🏅", "Imparable", "Completa 100 lecciones", (x) => [x.lessons, 100]],
    ["l250", "👑", "Leyenda del teclado", "Completa 250 lecciones", (x) => [x.lessons, 250]],
    ["w25", "🐢", "Calentando", "Llega a 25 wpm", (x) => [Math.floor(x.bestWpm), 25]],
    ["w35", "🚶", "Buen ritmo", "Llega a 35 wpm", (x) => [Math.floor(x.bestWpm), 35]],
    ["w45", "🏃", "Dedos agiles", "Llega a 45 wpm", (x) => [Math.floor(x.bestWpm), 45]],
    ["w60", "⚡", "Dedos veloces", "Llega a 60 wpm", (x) => [Math.floor(x.bestWpm), 60]],
    ["w80", "🚀", "Rayo", "Llega a 80 wpm", (x) => [Math.floor(x.bestWpm), 80]],
    ["w100", "🌟", "Supersonico", "Llega a 100 wpm", (x) => [Math.floor(x.bestWpm), 100]],
    ["p1", "✨", "Sin un fallo", "Termina una leccion con 100% de precision", (x) => [x.perfect, 1]],
    ["p5", "🧘", "Manos de cirujano", "5 lecciones perfectas", (x) => [x.perfect, 5]],
    ["p25", "💎", "Perfeccionista", "25 lecciones perfectas", (x) => [x.perfect, 25]],
    ["pr3", "🔁", "Triple perfecto", "3 lecciones perfectas seguidas", (x) => [x.perfectRowBest, 3]],
    ["fp", "🏎️", "Rapido y limpio", "Leccion perfecta a 40 wpm o mas", (x) => [x.fastPerfect, 1]],
    ["c25", "🔥", "En racha", "25 teclas seguidas sin error", (x) => [x.bestCombo, 25]],
    ["c50", "🔥", "Calentando motores", "50 teclas seguidas sin error", (x) => [x.bestCombo, 50]],
    ["c100", "☄️", "Cien sin fallar", "100 teclas seguidas sin error", (x) => [x.bestCombo, 100]],
    ["c200", "🌋", "Volcan", "200 teclas seguidas sin error", (x) => [x.bestCombo, 200]],
    ["k10", "🔤", "Diez letras", "Desbloquea 10 letras", (x) => [x.maxUnlocked, 10]],
    ["k15", "🔡", "Quince letras", "Desbloquea 15 letras", (x) => [x.maxUnlocked, 15]],
    ["k20", "📚", "Veinte letras", "Desbloquea 20 letras", (x) => [x.maxUnlocked, 20]],
    ["kn", "🇪🇸", "Domador de la Ñ", "Desbloquea la Ñ", (x) => [x.maxUnlocked, ORDER.indexOf("ñ") + 1]],
    ["kall", "📖", "Abecedario completo", "Desbloquea todas las letras", (x) => [x.maxUnlocked, ORDER.length]],
    ["m10", "🧠", "Letras dominadas", "Domina 10 letras a tu velocidad objetivo", () => [mastN(), 10]],
    ["mall", "🎓", "Maestro de letras", "Domina todas las letras", () => [mastN(), ORDER.length]],
    ["d3", "📅", "Tres dias seguidos", "Practica 3 dias seguidos", (x) => [x.bestStreak, 3]],
    ["d7", "🔥", "Semana de fuego", "Practica 7 dias seguidos", (x) => [x.bestStreak, 7]],
    ["d30", "🗓️", "Un mes completo", "Practica 30 dias seguidos", (x) => [x.bestStreak, 30]],
    ["g1", "✅", "Meta cumplida", "Cumple tu meta diaria", (x) => [x.goalDays.length, 1]],
    ["g7", "🏆", "Siete metas", "Cumple tu meta diaria 7 veces", (x) => [x.goalDays.length, 7]],
    ["ch1", "⌨️", "Mil letras", "Escribe 1,000 letras", (x) => [x.chars, 1000]],
    ["ch10", "📝", "Diez mil letras", "Escribe 10,000 letras", (x) => [x.chars, 10000]],
    ["ch50", "📜", "Cincuenta mil letras", "Escribe 50,000 letras", (x) => [x.chars, 50000]],
    ["t1", "⏱️", "Una hora", "Practica 1 hora en total", (x) => [Math.floor(x.secs / 60), 60]],
    ["t10", "⌛", "Diez horas", "Practica 10 horas en total", (x) => [Math.floor(x.secs / 60), 600]],
    ["adv1", "🧗", "Modo avanzado", "Completa 1 leccion en modo avanzado", (x) => [x.advLessons, 1]],
    ["adv10", "🏔️", "Escalador", "Completa 10 lecciones en modo avanzado", (x) => [x.advLessons, 10]],
    ["adv50", "🗻", "En la cima", "Completa 50 lecciones en modo avanzado", (x) => [x.advLessons, 50]],
    ["advw40", "📈", "Vocabulario veloz", "Llega a 40 wpm en modo avanzado", (x) => [Math.floor(x.advBestWpm), 40]],
    ["advw60", "🦅", "Maestro del vocabulario", "Llega a 60 wpm en modo avanzado", (x) => [Math.floor(x.advBestWpm), 60]],
    ["advp", "💠", "Avanzado impecable", "Leccion perfecta en modo avanzado", (x) => [x.advPerfect, 1]],
    ["early", "🌅", "Madrugador", "Practica entre las 5 y las 7 am", (x) => [x.early, 1]],
    ["night", "🦉", "Noctambulo", "Practica entre las 12 y las 5 am", (x) => [x.night, 1]],
  ];

  // ---------- Avisos y efectos ----------
  function toast(icon, title, desc) {
    const t = document.createElement("div"); t.className = "toast";
    const i = document.createElement("span"); i.className = "ti"; i.textContent = icon;
    const d = document.createElement("div");
    const b = document.createElement("b"); b.textContent = title;
    const s = document.createElement("small"); s.textContent = desc;
    d.append(b, s); t.append(i, d);
    $("toasts").appendChild(t);
    sound("chime");
    setTimeout(() => t.classList.add("out"), 4200);
    setTimeout(() => t.remove(), 4700);
  }
  let parts = [], fxOn = false;
  function confetti(n = 70) {
    const cv = $("fx"), ctx = cv.getContext("2d");
    cv.width = innerWidth; cv.height = innerHeight; cv.style.display = "block";
    const cols = ["#6cb2ff", "#e8a84a", "#7ddc7d", "#ff6f91", "#f1f1f1", "#c792ea"];
    for (let k = 0; k < n; k++) parts.push({ x: innerWidth / 2 + (Math.random() - 0.5) * 300, y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 12 - 4, s: 5 + Math.random() * 6, c: cols[k % cols.length], r: Math.random() * 6, life: 90 + Math.random() * 40 });
    if (fxOn) return; fxOn = true;
    (function frame() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter((p) => p.life-- > 0);
      for (const p of parts) { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += 0.2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); ctx.restore(); }
      if (parts.length) requestAnimationFrame(frame); else { fxOn = false; cv.style.display = "none"; }
    })();
  }
  let bannerTimer = 0;
  function banner(xp, lines) {
    const b = $("banner"); b.innerHTML = "";
    const h = document.createElement("div"); h.className = "bx"; h.textContent = "+" + xp + " XP"; b.appendChild(h);
    for (const l of lines) { const d = document.createElement("div"); d.textContent = l; b.appendChild(d); }
    b.classList.add("show"); clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove("show"), 4500);
  }

  // ---------- Racha en vivo ----------
  let combo = 0, lostTimer = 0, lost = false;
  const MILE = [10, 25, 50, 100, 150, 200, 300, 500];
  function paintCombo() {
    const el = $("combo");
    if (lost) return;
    if (combo >= 5) { el.textContent = "🔥 x" + combo; el.classList.add("on"); } else el.classList.remove("on");
  }
  function onKey(ok) {
    const x = g(), el = $("combo");
    if (ok) {
      combo++; if (combo > x.bestCombo) x.bestCombo = combo;
      paintCombo();
      if (MILE.includes(combo)) {
        el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
        if (combo >= 25) confetti(25);
        if (check()) save();
      }
    } else {
      if (combo >= 10) {
        lost = true; el.textContent = "Racha perdida: " + combo; el.classList.add("on", "lost");
        clearTimeout(lostTimer); lostTimer = setTimeout(() => { lost = false; el.classList.remove("lost"); paintCombo(); }, 1200);
      }
      combo = 0; paintCombo();
    }
  }

  // ---------- Logros ----------
  function check() {
    const x = g(), got = [];
    for (const a of A) {
      if (x.ach[a[0]]) continue;
      const p = a[4](x);
      if (p[0] >= p[1]) { x.ach[a[0]] = Date.now(); got.push(a); }
    }
    got.forEach((a, i) => setTimeout(() => toast(a[1], "Logro: " + a[2], a[3]), 700 + i * 900));
    if (got.length) confetti(90);
    return got.length;
  }

  // ---------- Fin de leccion ----------
  function onLesson(r) {
    const x = g(), lvl0 = lvlOf(x.xp), now = new Date(), today = dayKey(now);
    const perfect = r.miss === 0, record = x.lessons >= 1 && r.wpm > x.bestWpm;
    x.lessons++; x.chars += r.chars; x.secs += r.secs;
    x.bestWpm = Math.max(x.bestWpm, r.wpm); x.bestAcc = Math.max(x.bestAcc, r.acc);
    if (perfect) {
      x.perfect++; x.perfectRow++; x.perfectRowBest = Math.max(x.perfectRowBest, x.perfectRow);
      if (r.wpm >= 40) x.fastPerfect++;
    } else x.perfectRow = 0;
    if (r.mode === "advanced") { x.advLessons = (x.advLessons || 0) + 1; x.advBestWpm = Math.max(x.advBestWpm || 0, r.wpm); if (perfect) x.advPerfect = (x.advPerfect || 0) + 1; }
    const h = now.getHours(); if (h >= 5 && h < 7) x.early++; if (h < 5) x.night++;
    if (x.lastDay !== today) {
      const y = new Date(now); y.setDate(y.getDate() - 1);
      x.streak = x.lastDay === dayKey(y) ? x.streak + 1 : 1; x.lastDay = today;
      x.bestStreak = Math.max(x.bestStreak, x.streak);
    }
    x.maxUnlocked = Math.max(x.maxUnlocked, S.unlocked);
    const mins = (S.daily[new Date().toISOString().slice(0, 10)] || 0) / 60;
    let goalNow = false;
    if (mins >= S.settings.goalMin && !x.goalDays.includes(today)) { x.goalDays.push(today); goalNow = true; }

    let xp = Math.round((r.score / 10) * (r.mode === "advanced" ? 1.25 : 1)); const lines = [];
    if (r.mode === "advanced") lines.push("🧗 Modo avanzado  x1.25 XP");
    if (perfect) { xp += 25; lines.push("✨ Leccion perfecta  +25"); }
    if (record) { xp += 30; lines.push("🏁 Nuevo record: " + r.wpm.toFixed(1) + " wpm  +30"); }
    if (r.unlocked) { xp += 50; lines.push("🔓 Nueva letra " + r.unlocked.toUpperCase() + "  +50"); }
    if (goalNow) { xp += 40; lines.push("✅ Meta diaria cumplida  +40"); }
    x.xp += xp;
    banner(xp, lines);
    const lvl1 = lvlOf(x.xp);
    if (lvl1 > lvl0) { setTimeout(() => toast("⬆️", "Subiste al nivel " + lvl1, titleOf(lvl1)), 400); confetti(80); }
    else if (record || r.unlocked) confetti(45);
    check(); refresh(); if (window.Online) Online.update();
  }

  // ---------- Panel lateral y vista de logros ----------
  function streakNow() {
    const x = g(), y = new Date(); y.setDate(y.getDate() - 1);
    return x.lastDay === dayKey() || x.lastDay === dayKey(y) ? x.streak : 0;
  }
  function refresh() {
    const x = g(), l = lvlOf(x.xp), a = xpAt(l), b = xpAt(l + 1);
    $("lv-num").textContent = "Nivel " + l; $("lv-title").textContent = titleOf(l);
    $("lv-bar").style.width = Math.round(((x.xp - a) / (b - a)) * 100) + "%";
    $("lv-xp").textContent = x.xp - a + " / " + (b - a) + " XP";
    const s = streakNow(); $("lv-streak").textContent = s > 0 ? "🔥 " + s + (s === 1 ? " dia" : " dias") + " seguidos" : "Practica hoy para iniciar tu racha";
    if (!$("view-logros").hidden) renderView();
  }
  function renderView() {
    const x = g(), l = lvlOf(x.xp), done = A.filter((a) => x.ach[a[0]]).length;
    const tiles = [["Nivel", l + " · " + titleOf(l)], ["XP total", x.xp.toLocaleString()], ["Logros", done + " / " + A.length],
      ["Lecciones", x.lessons], ["Letras escritas", x.chars.toLocaleString()], ["Mejor velocidad", x.bestWpm.toFixed(1) + " wpm"],
      ["Mejor racha de teclas", x.bestCombo], ["Dias seguidos", streakNow() + " (mejor " + x.bestStreak + ")"],
      ["Tiempo total", Math.floor(x.secs / 60) + " min"]];
    let h = '<div class="tiles">' + tiles.map((t) => '<div class="tile"><small>' + t[0] + "</small><b>" + t[1] + "</b></div>").join("") + "</div>";
    h += '<div class="agrid">';
    const sorted = A.slice().sort((p, q) => (x.ach[q[0]] ? 1 : 0) - (x.ach[p[0]] ? 1 : 0) || 0);
    for (const a of sorted) {
      const ok = !!x.ach[a[0]], p = a[4](x), pct = Math.min(100, Math.round((p[0] / p[1]) * 100));
      h += '<div class="ach' + (ok ? " ok" : "") + '"><span class="ai">' + a[1] + '</span><div><b>' + a[2] + "</b><small>" + a[3] + "</small>" +
        (ok ? "<em>Desbloqueado " + new Date(x.ach[a[0]]).toLocaleDateString() + "</em>"
            : '<div class="pb"><i style="width:' + pct + '%"></i></div><em>' + Math.min(p[0], p[1]).toLocaleString() + " / " + p[1].toLocaleString() + "</em>") + "</div></div>";
    }
    $("logros-body").innerHTML = h + "</div>";
  }

  window.Game = { level: () => lvlOf(g().xp), onKey, onLesson, refresh, renderView, toast, resetCombo: () => { combo = 0; paintCombo(); } };
  refresh();
})();
