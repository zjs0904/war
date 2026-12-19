"use strict";

const canvas = document.querySelector("canvas"), g = canvas.getContext("2d");
const shade = document.querySelector("#shade"), panel = shade.querySelector("section");
const touch = document.querySelector("#touch");
const W = 640, H = 360, START = { x: 72, y: 178 };
const SAVE_KEY = "primal-stream-v1", LEGACY_KEY = "primal-islands-v1";
const SLING = "星纹弹弓";
const weapons = {
  枝棍: { damage: 15, durability: 24, range: 39 },
  骨刀: { damage: 23, durability: 20, range: 35 },
  石斧: { damage: 31, durability: 16, range: 45 },
  黑曜斧: { damage: 42, durability: 27, range: 49 },
  [SLING]: { damage: 22, durability: 32, range: 215 }
};
const keys = new Set();
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (min, max) => min + Math.random() * (max - min);
const choose = values => values[Math.floor(Math.random() * values.length)];
let clock = 0, notice = "", noticeUntil = 0, modal = false, saving = true;
let effects = [], shots = [];

function frog(x, y, wave, elite = false) {
  const threat = Math.min(10, wave - 1);
  const hp = (elite ? 89 : 29) + threat * (elite ? 9 : 4);
  return { x, y, hp, max: hp, elite, phase: "ready", timer: between(.2, .8), flash: 0 };
}
function waveEnemies(wave, player) {
  if (wave === 1) return [frog(186, 142, 1), frog(250, 232, 1), frog(462, 172, 1)];
  const slots = Array.from({ length: 16 }, (_, i) => ({
    x: 84 + (i % 4) * 153 + between(-12, 12),
    y: 83 + Math.floor(i / 4) * 72 + between(-9, 9)
  }));
  const safe = slots.filter(slot => distance(slot, player) > 122);
  return Array.from({ length: Math.min(safe.length, 10, 2 + wave) }, (_, i) => {
    const { x, y } = safe.splice(Math.floor(Math.random() * safe.length), 1)[0];
    return frog(x, y, wave, i === 0 && wave % 3 === 0);
  });
}
function readSave(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function newGame() {
  const old = readSave(LEGACY_KEY);
  const oldWeapon = old?.weapon;
  const weapon = oldWeapon && Object.hasOwn(weapons, oldWeapon.name) && oldWeapon.dur > 0
    ? { name: oldWeapon.name, dur: clamp(oldWeapon.dur, 1, weapons[oldWeapon.name].durability) } : null;
  return {
    wave: 1, kills: 0, best: 0, next: 0, hp: 100, x: START.x, y: START.y,
    coins: Number.isFinite(old?.coins) ? old.coins : 0,
    herbs: Number.isFinite(old?.herbs) ? Math.max(2, old.herbs) : 2,
    weapon, enemies: waveEnemies(1, START),
    items: [{ kind: "weapon", name: SLING, x: 96, y: 234 }, { kind: "weapon", name: "枝棍", x: 107, y: 144 }]
  };
}
const existing = readSave(SAVE_KEY);
const state = existing?.wave > 0 && Array.isArray(existing.enemies) && Array.isArray(existing.items) ? existing : newGame();
const player = { x: state.x, y: state.y, dx: 1, dy: 0, cd: 0, dash: 0, cooldown: 0, inv: 0 };
let active = false;
function save() {
  state.x = player.x; state.y = player.y;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); saving = true; }
  catch { saving = false; }
}
function tell(text) { notice = text; noticeUntil = clock + 2; }
function showDialog(title, text, buttonLabel, callback) {
  modal = true; keys.clear(); shade.hidden = false; panel.replaceChildren();
  const heading = document.createElement("h2"), body = document.createElement("p"), button = document.createElement("button");
  heading.textContent = title; body.textContent = text; button.textContent = buttonLabel;
  button.onclick = () => { shade.hidden = true; modal = false; callback(); };
  panel.append(heading, body, button); button.focus();
}
function pause() {
  save();
  showDialog("已暂停", saving ? "波次、装备和战场进度已保存。" : "浏览器限制了本地存档。", "继续战斗", () => {});
}
function defeat() {
  save();
  showDialog("倒下了", "满血回到河岸入口。武器、草药和当前波次都保留。", "复活", () => {
    Object.assign(player, START, { inv: 2, dash: 0, cooldown: 0, cd: 0 });
    state.hp = 100; shots = [];
    for (const e of state.enemies) { e.phase = "recover"; e.timer = .9; }
    save(); tell("已复活");
  });
}
function dropWeapon(name, x, y, dur = weapons[name].durability) {
  state.items.push({ kind: "weapon", name, dur, x: clamp(x, 32, 608), y: clamp(y, 66, 314) });
}
function nearbyItem() {
  return state.items.reduce((closest, item) =>
    distance(item, player) < (closest ? distance(closest, player) : 30) ? item : closest, null);
}
function interact() {
  const item = nearbyItem();
  if (!item) return;
  state.items.splice(state.items.indexOf(item), 1);
  if (item.kind === "weapon") {
    const old = state.weapon;
    if (old) dropWeapon(old.name, player.x + 18, player.y + 6, old.dur);
    state.weapon = { name: item.name, dur: item.dur ?? weapons[item.name].durability };
    tell("装备 " + item.name);
  } else {
    state.herbs += item.rare ? 2 : 1;
    if (item.rare) {
      const prize = choose([SLING, SLING, "黑曜斧"]);
      dropWeapon(prize, item.x, item.y);
      tell("稀有补给 · 草药 ×2 · " + prize);
    } else {
      const prize = choose(["枝棍", "骨刀", "石斧"]);
      dropWeapon(prize, item.x, item.y);
      tell("补给 · 草药 ×1 · " + prize);
    }
  }
  save();
}
function wear(weapon) {
  if (--weapon.dur <= 0) { state.weapon = null; tell(weapon.name + " 已损坏"); }
}
function damageEnemy(e, damage) {
  e.hp -= damage; e.flash = .13;
  effects.push({ type: "text", x: e.x, y: e.y - 11, value: damage, color: "#ffe49a", t: .52 });
  if (e.hp > 0) return;
  state.kills++;
  state.coins += e.elite ? 12 : 3;
  effects.push({ type: "burst", x: e.x, y: e.y, color: "#e6ad66", t: .28 });
}
function attack(kick) {
  if (player.cd > 0 || player.dash > 0) return;
  const weapon = state.weapon, stats = weapon && weapons[weapon.name];
  if (!kick && weapon?.name === SLING) {
    player.cd = .39;
    shots.push({ x: player.x, y: player.y, dx: player.dx, dy: player.dy, left: stats.range });
    wear(weapon); save(); return;
  }
  const range = kick ? 39 : stats?.range || 32, damage = kick ? 12 : stats?.damage || 10;
  player.cd = kick ? .46 : damage > 25 ? .37 : .24;
  effects.push({ type: "slash", x: player.x, y: player.y, angle: Math.atan2(player.dy, player.dx),
    range, color: kick ? "#9cf1dd" : "#ffdb92", t: .18 });
  let landed = false;
  for (const e of state.enemies) {
    const d = distance(player, e), dot = (e.x - player.x) * player.dx + (e.y - player.y) * player.dy;
    if (d > range + (e.elite ? 10 : 5) || (d > 13 && dot < d * .4)) continue;
    if (e.phase === "leap") continue;
    landed = true; damageEnemy(e, damage);
    if (kick && !e.elite) {
      e.phase = "recover"; e.timer = .62;
      e.x = clamp(e.x + player.dx * 14, 26, 614);
      e.y = clamp(e.y + player.dy * 14, 58, 316);
    }
  }
  if (!landed) return;
  if (weapon && !kick) wear(weapon);
  state.enemies = state.enemies.filter(e => e.hp > 0); save();
}
function moveShots(dt) {
  let landed = false;
  shots = shots.filter(shot => {
    const length = Math.min(shot.left, 418 * dt);
    let target = null, nearest = Infinity;
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.phase === "leap") continue;
      const along = clamp((e.x - shot.x) * shot.dx + (e.y - shot.y) * shot.dy, 0, length);
      if (along < nearest && Math.hypot(e.x - shot.x - along * shot.dx, e.y - shot.y - along * shot.dy) < (e.elite ? 17 : 11)) {
        nearest = along; target = e;
      }
    }
    if (target) { damageEnemy(target, weapons[SLING].damage); landed = true; return false; }
    shot.x += shot.dx * length; shot.y += shot.dy * length; shot.left -= length;
    return shot.left > 0 && shot.x > 0 && shot.x < W && shot.y > 48 && shot.y < 333;
  });
  if (landed) { state.enemies = state.enemies.filter(e => e.hp > 0); save(); }
}
function stream(y) { return 321 + 39 * Math.sin(y / 54); }
function bridge(y) { return Math.abs(y - 184) < 17; }
function movement() {
  const x = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
  const y = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
  if (!x && !y) return false;
  if (!player.dash) { const length = Math.hypot(x, y); player.dx = x / length; player.dy = y / length; }
  return true;
}
function command(key) {
  if (modal) return;
  if (key === "escape") { pause(); return; }
  active = true;
  if (key === "e") interact();
  if (key === "q" && state.herbs > 0 && state.hp < 100) {
    state.herbs--; state.hp = Math.min(100, state.hp + 40); tell("恢复生命"); save();
  }
  if (key === "j" || key === "k") attack(key === "k");
  if (key === " " && player.cooldown <= 0) {
    movement(); player.dash = .17; player.inv = .23; player.cooldown = .74;
  }
}
function damagePlayer(amount) {
  if (player.inv > 0) return;
  state.hp = Math.max(0, state.hp - amount); player.inv = .58;
  effects.push({ type: "text", x: player.x, y: player.y - 9, value: "−" + amount, color: "#ff806b", t: .52 });
  if (state.hp === 0) defeat();
}
function updateFrog(e, dt) {
  const threat = Math.min(10, state.wave - 1);
  e.flash = Math.max(0, e.flash - dt); e.timer -= dt;
  if (e.phase === "windup") {
    if (e.timer <= 0) { e.phase = "leap"; e.timer = .23; e.fromX = e.x; e.fromY = e.y; }
    return;
  }
  if (e.phase === "leap") {
    const t = clamp(1 - e.timer / .23, 0, 1);
    e.x = e.fromX + (e.targetX - e.fromX) * t;
    e.y = e.fromY + (e.targetY - e.fromY) * t;
    if (t === 1) {
      e.phase = "recover"; e.timer = e.elite ? .76 : 1.05;
      effects.push({ type: "burst", x: e.x, y: e.y, color: "#f1ac72", t: .28 });
      if (distance(e, player) < (e.elite ? 33 : 24)) damagePlayer((e.elite ? 25 : 15) + threat * 2);
    }
    return;
  }
  if (e.timer > 0) return;
  e.phase = "ready";
  const d = distance(e, player);
  if (d < (e.elite ? 114 : 86)) {
    e.phase = "windup"; e.timer = (e.elite ? .65 : .52) - threat * .013;
    e.targetX = player.x; e.targetY = player.y;
  } else if (d < 250 || e.elite) {
    const speed = (e.elite ? 58 : 49) + threat * 3;
    e.x += (player.x - e.x) / d * speed * dt;
    e.y += (player.y - e.y) / d * speed * dt;
  }
}
function advanceWave(dt) {
  if (state.next === 0) {
    state.best = Math.max(state.best, state.wave);
    state.next = 3; shots = []; tell("第 " + state.wave + " 波已清除"); save();
    return;
  }
  state.next = Math.max(0, state.next - dt);
  if (state.next > 0) return;
  state.wave++;
  state.enemies = waveEnemies(state.wave, player);
  if (!state.items.some(item => item.kind === "chest")) {
    state.items.push({ kind: "chest", x: player.x < 320 ? 517 : 119, y: 292,
      rare: state.wave % 3 === 0 || Math.random() < .15 });
  }
  tell("第 " + state.wave + " 波"); save();
}
let saveTimer = 1;
function step(dt) {
  clock += dt;
  if (!active || modal) return;
  for (const name of ["cd", "dash", "cooldown", "inv"]) player[name] = Math.max(0, player[name] - dt);
  const moving = movement();
  if (moving || player.dash) {
    const wet = !bridge(player.y) && Math.abs(player.x - stream(player.y)) < 32;
    const speed = player.dash > 0 ? 330 : wet ? 84 : 124;
    if (player.dash > 0 && !effects.some(effect => effect.type === "trail" && effect.t > .17)) {
      effects.push({ type: "trail", x: player.x, y: player.y, t: .20, color: "#82e3d6" });
    }
    player.x = clamp(player.x + player.dx * speed * dt, 25, 615);
    player.y = clamp(player.y + player.dy * speed * dt, 57, 318);
  }
  if (keys.has("j")) attack(false);
  if (keys.has("k")) attack(true);
  moveShots(dt);
  for (const e of state.enemies) { updateFrog(e, dt); if (modal) return; }
  if (state.enemies.length === 0) advanceWave(dt);
  effects = effects.filter(effect => (effect.t -= dt) > 0);
  if ((saveTimer -= dt) <= 0) { saveTimer = 1; save(); }
}

function rect(x, y, width, height, color) {
  g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), width, height);
}
function oval(x, y, rx, ry, color) {
  g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
}
function label(text, x, y, size = 12, color = "#fff0cf", align = "left") {
  g.fillStyle = color; g.textAlign = align; g.font = "bold " + size + "px system-ui, Microsoft YaHei"; g.fillText(text, x, y);
}
function line(x1, y1, x2, y2, color, width = 1) {
  g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
}
function terrain() {
  rect(0, 0, W, H, "#466d49");
  for (let i = 0; i < 330; i++) {
    const x = (i * 179 + Math.floor(i / 11) * 37) % W, y = 52 + (i * 97) % 279;
    rect(x, y, 2 + i % 9, 1 + i % 3, i % 5 ? "#6c8754" : "#36583f");
  }
  for (let y = 48; y <= 332; y += 2) {
    const x = stream(y);
    rect(x - 46, y, 92, 2, "#b49c68");
    rect(x - 37, y, 74, 2, "#357786"); rect(x - 27, y, 54, 2, "#448f9b");
    if (y % 10 === 0) rect(x + Math.sin(y * .47 - clock * 2) * 21, y, 9, 1, "#79b5ad");
  }
  const crossing = stream(184);
  rect(crossing - 57, 166, 114, 37, "#243e3a88");
  for (let x = crossing - 55; x < crossing + 55; x += 11) {
    rect(x, 169, 10, 30, "#73593e"); rect(x, 169, 9, 3, "#c4a374");
  }
  for (const y of [166, 198]) line(crossing - 57, y, crossing + 57, y, "#a28358", 3);
  for (const [x, y] of [[29,100],[105,280],[231,75],[582,105],[553,259],[609,300],[244,313],[483,62]]) {
    oval(x, y + 3, 14, 5, "#243d3888"); oval(x, y, 11, 6, "#566d64");
    oval(x - 3, y - 3, 6, 3, "#94a084");
  }
}
function drawFrog(e) {
  const size = e.elite ? 1.46 : 1;
  if (e.phase === "windup" || e.phase === "leap") {
    const radius = e.elite ? 33 : 24;
    oval(e.targetX, e.targetY, radius, radius, "#fb674158");
    g.strokeStyle = "#ffa371"; g.lineWidth = 1.6; g.beginPath();
    g.arc(e.targetX, e.targetY, radius, 0, Math.PI * 2); g.stroke();
    line(e.targetX - 5, e.targetY, e.targetX + 5, e.targetY, "#ffc591");
    line(e.targetX, e.targetY - 5, e.targetX, e.targetY + 5, "#ffc591");
  }
  const x = e.x;
  const jump = e.phase === "leap" ? Math.sin(Math.PI * clamp(e.timer / .23, 0, 1)) * 21 : 0;
  const y = e.y - jump + (e.phase === "windup" ? 3 : 0);
  const color = e.flash > 0 ? "#fff1ba" : e.elite ? "#cf995c" : "#8fbf62";
  oval(x, e.y + 5, 14 * size, 5 * size, "#17322d88");
  oval(x - 10 * size, y + 4, 5 * size, 5 * size, "#567646");
  oval(x + 10 * size, y + 4, 5 * size, 5 * size, "#567646");
  oval(x, y, 12 * size, 8 * size, color); oval(x, y + 3, 7 * size, 3 * size, "#c3ce85");
  for (const sign of [-1, 1]) {
    oval(x + sign * 6 * size, y - 6 * size, 4 * size, 4 * size, color);
    oval(x + sign * 6 * size, y - 6 * size, 1.4 * size, 2 * size, "#1c282c");
  }
  if (e.hp < e.max || e.elite || e.phase === "windup") {
    rect(x - 13 * size, y - 18 * size, 26 * size, 3, "#252c29");
    rect(x - 13 * size, y - 18 * size, 26 * size * e.hp / e.max, 3, e.elite ? "#ffba6b" : "#e37f64");
  }
  if (e.elite) label("巨蛙", x, y - 21 * size, 9, "#ffdc96", "center");
}
function slingArt(x, y) {
  oval(x, y, 11, 11, "#bb7cff45");
  line(x, y + 6, x, y, "#f0c9ff", 3);
  line(x, y, x - 6, y - 7, "#daa7ff", 3);
  line(x, y, x + 6, y - 7, "#daa7ff", 3);
  line(x - 6, y - 7, x + 6, y - 7, "#fff2cb", 2);
}
function drawPlayer() {
  const { x, y, dx, dy } = player;
  const skin = player.inv > 0 && Math.floor(clock * 18) % 2 ? "#fff4d0" : "#eebb87";
  oval(x, y + 8, 11, 4, "#162f2f88");
  rect(x - 6, y, 4, 10, skin); rect(x + 3, y, 4, 10, skin);
  rect(x - 8, y - 10, 16, 14, "#c57b52"); rect(x - 8, y - 2, 16, 3, "#624334");
  oval(x, y - 15, 8, 8, skin); rect(x - 8, y - 21, 16, 5, "#392a2f");
  rect(x + dx * 4, y - 15 + dy, 2, 2, "#302727");
  oval(x + dx * 11, y + dy * 7 - 5, 4, 4, skin);
  if (state.weapon?.name === SLING) slingArt(x + dx * 15, y + dy * 12 - 5);
  else if (state.weapon) {
    line(x + dx * 8, y + dy * 7 - 5, x + dx * 21 + 2, y + dy * 18 - 8, "#55372e", 4);
    oval(x + dx * 21 + 2, y + dy * 18 - 8, 4, 4, "#e6d59e");
  }
}
function drawItem(item) {
  const { x, y } = item;
  oval(x, y + 5, 12, 4, "#1a312c88");
  if (item.kind === "chest") {
    if (item.rare) oval(x, y, 18 + Math.sin(clock * 4) * 4, 13, "#bd77ed58");
    rect(x - 11, y - 7, 22, 14, "#382b2c");
    rect(x - 10, y - 6, 20, 6, item.rare ? "#a568cf" : "#aa8148");
    rect(x - 9, y + 1, 18, 5, item.rare ? "#654280" : "#795438");
    rect(x - 3, y - 2, 6, 6, "#ffe2a1");
  } else if (item.name === SLING) slingArt(x, y);
  else {
    line(x - 8, y + 5, x + 7, y - 7, "#66412e", 5); oval(x + 7, y - 7, 5, 4, "#d8c28e");
  }
}
function drawEffects() {
  for (const effect of effects) {
    if (effect.type === "text") {
      label(effect.value, effect.x, effect.y - (.52 - effect.t) * 24, 13, effect.color, "center");
      continue;
    }
    if (effect.type === "trail") {
      g.globalAlpha = effect.t * 2; oval(effect.x, effect.y - 5, 8, 13, effect.color);
    } else {
      g.globalAlpha = Math.min(1, effect.t * 5);
      g.strokeStyle = effect.color; g.lineWidth = effect.type === "slash" ? 4 : 2; g.beginPath();
      if (effect.type === "slash") g.arc(effect.x, effect.y, effect.range, effect.angle - .70, effect.angle + .70);
      else g.arc(effect.x, effect.y, 6 + (.28 - effect.t) * 75, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}
function drawHud() {
  rect(0, 0, W, 47, "#122830");
  label("溪流竞技场", 14, 21, 15);
  label("第 " + state.wave + " 波    击倒 " + state.kills, 14, 37, 10, "#cad8b4");
  rect(133, 13, 109, 10, "#493036"); rect(133, 13, 109 * state.hp / 100, 10, "#f17f66");
  label("生命 " + state.hp + "   草药 " + state.herbs, 187, 38, 10, "#ffe6bd", "center");
  const w = state.weapon;
  label(w ? w.name + "  " + w.dur + "/" + weapons[w.name].durability : "赤手空拳", 258, 20, 13, w?.name === SLING ? "#e8b9ff" : "#ffdc9b");
  label("贝币 " + state.coins + "    最高清除 " + state.best + " 波", 258, 37, 10, "#c2d6bf");
  rect(422, 14, 84, 5, "#30494a"); rect(422, 14, 84 * (1 - player.cooldown / .74), 5, "#81dfc8");
  label(player.cooldown > 0 ? "闪避冷却" : "闪避就绪", 464, 35, 10, "#b0e6d6", "center");
  rect(550, 10, 74, 26, "#3b5252"); label("暂停", 587, 27, 12, "#fff0cf", "center");
  rect(0, 333, W, 27, "#122830");
  const status = "WASD 移动   J 攻击   K 踢击   空格 闪避   E 拾取   Q 草药";
  label(status, 320, 350, 11, "#dce4c5", "center");
  if (!saving) label("无法存档", 627, 350, 9, "#ffa98d", "right");
}
function draw() {
  terrain();
  for (const item of state.items) drawItem(item);
  for (const e of state.enemies) drawFrog(e);
  drawEffects(); drawPlayer();
  for (const shot of shots) {
    line(shot.x - shot.dx * 12, shot.y - shot.dy * 12, shot.x, shot.y, "#d89eff", 2);
    oval(shot.x, shot.y, 3, 3, "#fff1df");
  }
  drawHud();
  const item = nearbyItem();
  if (item) label("E  " + (item.kind === "weapon" ? item.name : item.rare ? "稀有补给" : "打开补给"), item.x, item.y - 18, 10, "#fff8ce", "center");
  const message = state.next > 0 ? Math.ceil(state.next) + " 秒后刷新" :
    !active ? "移动即开战 · 左下方可拾取星纹弹弓" : clock < noticeUntil ? notice : "";
  if (message) {
    rect(186, 54, 268, 23, "#122a30dd"); label(message, 320, 69, 11, "#ffe2ac", "center");
  }
}

let last = performance.now();
function frame(now) {
  step(clamp((now - last) / 1000, 0, .033)); last = now; draw(); requestAnimationFrame(frame);
}
canvas.addEventListener("pointerdown", event => {
  if (modal) return;
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * W / bounds.width, y = (event.clientY - bounds.top) * H / bounds.height;
  if (x >= 550 && y <= 47) { pause(); return; }
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  const angle = Math.atan2(y - player.y, x - player.x);
  if (!player.dash) { player.dx = Math.cos(angle); player.dy = Math.sin(angle); }
  command("j");
});
const commands = new Set(["w","a","s","d","arrowup","arrowleft","arrowdown","arrowright","j","k","e","q"," ","escape"]);
window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if (modal || !commands.has(key)) return;
  event.preventDefault(); keys.add(key);
  if (!event.repeat) command(key);
});
window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
for (const button of touch.querySelectorAll("button")) {
  const key = button.dataset.k;
  button.onpointerdown = event => {
    if (modal) return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); keys.add(key); command(key);
  };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = () => keys.delete(key);
}
window.addEventListener("blur", () => keys.clear());
window.addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) { keys.clear(); save(); } });
touch.hidden = false;
if (state.hp <= 0) defeat();
requestAnimationFrame(frame);
