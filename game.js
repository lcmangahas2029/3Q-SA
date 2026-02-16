(function () {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas) return;

  let ctx = null;
  try {
    ctx = canvas.getContext("2d", { alpha: true });
  } catch (_) {
    ctx = canvas.getContext("2d");
  }
  if (!ctx) return;

  const ui = {
    level: document.getElementById("uiLevel"),
    score: document.getElementById("uiScore"),
    lives: document.getElementById("uiLives"),
    high: document.getElementById("uiHigh"),
    msg: document.getElementById("uiMessage"),
    btnStart: document.getElementById("btnStart"),
    btnPractice: document.getElementById("btnPractice"),
    btnReset: document.getElementById("btnReset")
  };

  const STORAGE_HIGH = "bb_high_score";
  const START_LIVES = 5;

  function safeGetItem(k) {
    try {
      return window.localStorage ? localStorage.getItem(k) : null;
    } catch (_) {
      return null;
    }
  }
  function safeSetItem(k, v) {
    try {
      if (window.localStorage) localStorage.setItem(k, v);
    } catch (_) {}
  }

  let audioCtx = null;
  function soundOn() {
    return window.BPP && typeof window.BPP.getSoundOn === "function"
      ? window.BPP.getSoundOn()
      : true;
  }
  function beep(kind) {
    if (!soundOn()) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const now = audioCtx.currentTime;

      o.type = "sine";
      const f = kind === "good" ? 640 : kind === "bad" ? 220 : 520;
      o.frequency.setValueAtTime(f, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(now);
      o.stop(now + 0.13);
    } catch (_) {}
  }

  const W = canvas.width;
  const H = canvas.height;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function readHigh() {
    const raw = safeGetItem(STORAGE_HIGH);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  }
  function writeHigh(v) {
    safeSetItem(STORAGE_HIGH, String(v));
  }

  function setMsg(html) {
    if (ui.msg) ui.msg.innerHTML = html;
  }
  function updateUI() {
    if (ui.level) ui.level.textContent = String(level);
    if (ui.score) ui.score.textContent = String(score);
    if (ui.lives) ui.lives.textContent = String(lives);
    if (ui.high) ui.high.textContent = String(readHigh());
  }

  const ITEMS = [
    { id: "pearl", emoji: "🟤", score: 25 },
    { id: "jelly", emoji: "🧡", score: 40 },
    { id: "ice", emoji: "🧊", score: 15 }
  ];
  const DANGER = { id: "cursed", emoji: "🧨" };

  const LEVELS = [
    { goal: 300,  spawnMs: 980, speed: 90,  dangerChance: 0.06, maxOnScreen: 7 },
    { goal: 700,  spawnMs: 910, speed: 105, dangerChance: 0.08, maxOnScreen: 8 },
    { goal: 1200, spawnMs: 840, speed: 125, dangerChance: 0.10, maxOnScreen: 9 },
    { goal: 1800, spawnMs: 780, speed: 155, dangerChance: 0.12, maxOnScreen: 10 },
    { goal: 2500, spawnMs: 700, speed: 200, dangerChance: 0.15, maxOnScreen: 11 },
    { goal: 3300, spawnMs: 630, speed: 255, dangerChance: 0.18, maxOnScreen: 12 }
  ];

  let running = false;
  let paused = false;
  let practice = false;

  let level = 1;
  let score = 0;
  let lives = START_LIVES;

  let entities = [];
  let lastSpawn = 0;
  let lastTime = 0;

  const keys = new Set();

  const player = {
    x: W / 2,
    y: H - 48,
    w: 74,
    h: 36,
    speed: 410
  };

  function startGame(isPractice) {
    practice = !!isPractice;
    running = true;
    paused = false;

    level = 1;
    score = 0;
    lives = practice ? 99 : START_LIVES;

    entities = [];
    lastSpawn = 0;
    lastTime = performance.now();

    player.x = W / 2;

    setMsg(practice ? "Practice mode ✨" : "Catch toppings. Avoid 🧨.");
    updateUI();
    requestAnimationFrame(loop);
  }

  function endGame(win) {
    running = false;
    paused = false;

    const high = readHigh();
    if (score > high) writeHigh(score);

    updateUI();
    setMsg(
      win
        ? `🎉 You win! Score: <strong>${score}</strong>`
        : `💔 You lose! Score: <strong>${score}</strong> (Press Start)`
    );
    beep(win ? "good" : "bad");
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    setMsg(paused ? "⏸️ Paused (P)" : "Go!");
  }

  function currentCfg() {
    return LEVELS[clamp(level - 1, 0, LEVELS.length - 1)];
  }

  function spawn(dt) {
    const cfg = currentCfg();
    lastSpawn += dt;

    if (entities.length >= cfg.maxOnScreen) return;
    if (lastSpawn < cfg.spawnMs) return;
    lastSpawn = 0;

    const isDanger = Math.random() < cfg.dangerChance;
    const chosen = isDanger ? DANGER : ITEMS[Math.floor(Math.random() * ITEMS.length)];

    const r = chosen.id === "cursed" ? 20 : 18;

    entities.push({
      id: chosen.id,
      emoji: chosen.emoji,
      score: chosen.score || 0,
      x: 22 + Math.random() * (W - 44),
      y: -22,
      r: r,
      vy: cfg.speed + Math.random() * 26
    });
  }

  function hit(rect, circ) {
    const cx = clamp(circ.x, rect.x - rect.w / 2, rect.x + rect.w / 2);
    const cy = clamp(circ.y, rect.y - rect.h / 2, rect.y + rect.h / 2);
    const dx = circ.x - cx;
    const dy = circ.y - cy;
    return (dx * dx + dy * dy) <= (circ.r * circ.r);
  }

  function catchItem(e) {
    if (e.id === "cursed") {
      if (!practice) return endGame(false);
      setMsg("🧨 Cursed Straw! (Practice: safe)");
      beep("bad");
      return;
    }

    score += e.score;
    beep("good");

    const cfg = currentCfg();
    if (score >= cfg.goal) {
      level = Math.min(LEVELS.length, level + 1);
      beep("good");
      if (!practice && level > LEVELS.length) return endGame(true);
      setMsg(`✨ Level ${level}!`);
    }
  }

  function drawBG() {
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = "rgba(75,43,24,0.10)";
    for (let i = 0; i < 6; i++) {
      const x = (i * 180 + (performance.now() * 0.02)) % (W + 260) - 130;
      const y = 42 + (i % 3) * 36;
      ctx.beginPath();
      ctx.ellipse(x, y, 74, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(139,85,46,0.16)";
    ctx.fillRect(0, H - 58, W, 58);
  }

  function roundRect(x, y, w, h, r, fill) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
    if (fill) ctx.fill();
  }

  function drawPlayer() {
    const x = player.x;
    const y = player.y;

    ctx.fillStyle = "rgba(26,15,10,0.12)";
    ctx.beginPath();
    ctx.ellipse(x, y + 22, player.w * 0.40, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const grd = ctx.createLinearGradient(x - 40, y - 28, x + 40, y + 28);
    grd.addColorStop(0, "rgba(255,249,241,0.95)");
    grd.addColorStop(1, "rgba(215,171,124,0.26)");
    ctx.fillStyle = grd;
    roundRect(x - player.w / 2, y - player.h / 2, player.w, player.h, 14, true);

    ctx.fillStyle = "rgba(75,43,24,0.22)";
    roundRect(x - player.w / 2 + 6, y - player.h / 2 + 16, player.w - 12, 14, 9, true);

    ctx.fillStyle = "rgba(139,85,46,0.30)";
    roundRect(x - player.w / 2 + 10, y - player.h / 2 - 8, player.w - 20, 10, 9, true);

    ctx.fillStyle = "rgba(42,20,10,0.35)";
    roundRect(x + 16, y - player.h / 2 - 24, 8, 20, 8, true);

    ctx.fillStyle = "rgba(26,15,10,0.85)";
    ctx.beginPath();
    ctx.arc(x - 9, y - 2, 2.3, 0, Math.PI * 2);
    ctx.arc(x + 2, y - 2, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(26,15,10,0.70)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x - 3, y + 5, 6.5, 0, Math.PI);
    ctx.stroke();
  }

  function drawEntity(e) {
    ctx.font = "20px system-ui, Apple Color Emoji, Segoe UI Emoji";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const glow = e.id === "cursed" ? "rgba(255,80,80,0.14)" : "rgba(75,43,24,0.09)";
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#000";
    ctx.fillText(e.emoji, e.x, e.y);
  }

  function render() {
    drawBG();
    for (const e of entities) drawEntity(e);
    drawPlayer();

    if (paused) {
      ctx.fillStyle = "rgba(26,15,10,0.28)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,249,241,0.96)";
      ctx.font = "800 30px Baloo 2, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Paused", W / 2, H / 2);
    }
  }

  function update(dt) {
    const dir =
      (keys.has("ArrowRight") || keys.has("d") || keys.has("D") ? 1 : 0) -
      (keys.has("ArrowLeft") || keys.has("a") || keys.has("A") ? 1 : 0);

    player.x += dir * player.speed * (dt / 1000);
    player.x = clamp(player.x, player.w / 2 + 6, W - player.w / 2 - 6);

    spawn(dt);

    for (const e of entities) e.y += e.vy * (dt / 1000);

    const catcher = { x: player.x, y: player.y, w: player.w, h: player.h };

    const kept = [];
    for (const e of entities) {
      if (hit(catcher, e)) {
        catchItem(e);
        if (!running) return;
      } else if (e.y < H + 30) {
        kept.push(e);
      } else {
        if (!practice) lives = Math.max(0, lives - 1);
        if (!practice && lives <= 0) return endGame(false);
      }
    }
    entities = kept;

    const high = readHigh();
    if (score > high) writeHigh(score);
    updateUI();
  }

  function loop(t) {
    if (!running) return;
    const dt = Math.min(42, t - lastTime);
    lastTime = t;

    if (!paused) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener(
    "keydown",
    (ev) => {
      const k = ev.key;
      if (k === "ArrowLeft" || k === "ArrowRight") ev.preventDefault();
      if (k === "p" || k === "P") togglePause();
      keys.add(k);
    },
    { passive: false }
  );

  window.addEventListener("keyup", (ev) => keys.delete(ev.key));

  if (ui.btnStart) ui.btnStart.addEventListener("click", () => startGame(false));
  if (ui.btnPractice) ui.btnPractice.addEventListener("click", () => startGame(true));
  if (ui.btnReset)
    ui.btnReset.addEventListener("click", () => {
      writeHigh(0);
      updateUI();
      setMsg("High score reset!");
    });

  updateUI();
  setMsg("Click <strong>Start</strong> to play!");
})();