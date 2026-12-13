// Ember Banner — a turn-based tactics game in three chapters.
// Command Sera's company across grid battlefields: move on blue tiles,
// strike into red ones, mind the weapon triangle, terrain and the
// enemy's threat range, then end your turn and weather theirs.

import { COLS, ROWS, TERRAIN, CLASSES, ROSTER, CHAPTERS } from './data.js';
import {
  makeUnit, terrainAt, unitAt, moveRange, tilesInRange, threatTiles,
  forecast, healAmount, expFor, planEnemy, key, dist,
} from './engine.js';
import { drawTile, drawUnit, drawPortrait } from './art.js';
import { PAL, panel, text, wrapText, meter, hpColor, button, chip, divider, rr } from './ui.js';
import { makeRng } from './rng.js';
import { initAudio, setMuted, isMuted, sfx } from './audio.js';

const W = 1280, H = 720;
const TILE = 56, BX = 28, BY = 92;
const RX = 828, RW = 424;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261213', 10) || 20261213;
const shot = params.get('shot');

const store = {
  get(k, d) { try { const v = localStorage.getItem('ember-banner-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ember-banner-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const G = {
  screen: 'title', // title | intro | battle | victory | defeat
  chapter: 0, difficulty: store.get('difficulty', 'normal'),
  unlocked: store.get('unlocked', 0),
  rng: makeRng(seed), seed,
  map: [], units: [], turn: 1, phase: 'player', mode: 'idle',
  selected: null, inspected: null, hover: { x: 2, y: 4 }, cursor: { x: 2, y: 4 },
  moveTiles: new Map(), attackSet: new Set(), targetList: [], targetKind: null,
  menuItems: [], forecastTarget: null, danger: false, busy: false,
  buttons: [], particles: [], floats: [], projectiles: [], tweens: [],
  banner: null, message: '', messageT: 0, log: [], shake: 0, time: 0,
  mouse: { x: 0, y: 0 }, fast: false, help: false, levelUp: null,
  heroState: null, stats: { kills: 0, losses: 0, heals: 0 },
  undoWait: null, endArm: 0, preMove: null, result: null,
};
setMuted(store.get('muted', false));

const heroes = () => G.units.filter((u) => u.alive && u.side === 'player');
const foes = () => G.units.filter((u) => u.alive && u.side === 'enemy');
const lord = () => G.units.find((u) => u.lord);
const tileCenter = (x, y) => ({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2 });

function say(msg) {
  G.message = msg;
  G.messageT = 4;
  statusEl.textContent = msg;
}
function logEvent(msg) {
  G.log.unshift(msg);
  G.log = G.log.slice(0, 4);
}

// ---- Campaign / chapter setup ---------------------------------------------

function freshHeroState(chapterIdx) {
  const state = {};
  for (const r of ROSTER) {
    const level = 1 + chapterIdx * 2;
    const u = makeUnit({ name: r.name, cls: r.cls, side: 'player', x: 0, y: 0, level });
    state[r.id] = {
      level, exp: 0, hp: u.hp, str: u.str, skl: u.skl, spd: u.spd, def: u.def, res: u.res,
    };
  }
  return state;
}

function saveHeroes() {
  if (!G.heroState) G.heroState = {};
  for (const u of G.units) {
    if (u.side !== 'player' || !u.rosterId) continue;
    G.heroState[u.rosterId] = {
      level: u.level, exp: u.exp, hp: u.maxhp, str: u.str, skl: u.skl,
      spd: u.spd, def: u.def, res: u.res,
    };
  }
}

function startChapter(idx, carryRoster) {
  G.chapter = idx;
  const ch = CHAPTERS[idx];
  G.map = ch.map;
  G.rng = makeRng(G.seed + idx * 7919);
  if (!carryRoster || !G.heroState) G.heroState = freshHeroState(idx);
  G.units = [];
  for (const r of ROSTER) {
    if (r.join > idx || !ch.deploy[r.id]) continue;
    const [x, y] = ch.deploy[r.id];
    const saved = G.heroState[r.id];
    const u = makeUnit({
      name: r.name, cls: r.cls, side: 'player', x, y,
      level: saved.level, lord: r.lord, hair: r.hair, skin: r.skin,
    });
    Object.assign(u, {
      rosterId: r.id, exp: saved.exp, maxhp: saved.hp, hp: saved.hp,
      str: saved.str, skl: saved.skl, spd: saved.spd, def: saved.def, res: saved.res,
    });
    G.units.push(u);
  }
  for (const f of ch.foes) G.units.push(spawnFoe(f));
  G.turn = 1;
  G.phase = 'player';
  G.mode = 'idle';
  G.selected = null;
  G.inspected = null;
  G.danger = false;
  G.busy = false;
  G.log = [];
  G.stats = { kills: 0, losses: 0, heals: 0 };
  G.undoWait = null;
  G.result = null;
  const l = lord();
  G.cursor = { x: l.x, y: l.y };
  G.hover = { x: l.x, y: l.y };
  logEvent(`${ch.title} begins.`);
  say(ch.objective + '. Select a hero to move.');
}

function spawnFoe([name, cls, x, y, level, ai, weapon]) {
  const u = makeUnit({
    name, cls, side: 'enemy', x, y, level, ai, weapon,
    hard: G.difficulty === 'hard',
    hair: cls === 'hexer' ? '#2e2a33' : '#3a2c20',
  });
  return u;
}

function spawnReinforcements(list) {
  const spawned = [];
  for (const f of list) {
    let [x, y] = [f[2], f[3]];
    if (unitAt(G.units, x, y)) {
      outer: for (let r = 1; r < 5; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS
            && terrainAt(G.map, nx, ny).cost !== Infinity && !unitAt(G.units, nx, ny)) {
            x = nx; y = ny; break outer;
          }
        }
      }
    }
    const u = spawnFoe([f[0], f[1], x, y, f[4], f[5], f[6]]);
    G.units.push(u);
    spawned.push(u);
    burst(tileCenter(x, y).x, tileCenter(x, y).y, '#e05a4a', 16);
  }
  if (spawned.length) {
    logEvent(`Enemy reinforcements arrive (${spawned.length})!`);
    say('Enemy reinforcements have arrived!');
    sfx.enemyPhase();
  }
}

// ---- Animation plumbing -----------------------------------------------------

function wait(ms) {
  const scale = G.fast && G.phase === 'enemy' ? 0.35 : 1;
  return new Promise((resolve) => {
    G.tweens.push({ t: 0, dur: ms * scale / 1000, fn: () => {}, resolve });
  });
}
function tween(durMs, fn) {
  const scale = G.fast && G.phase === 'enemy' ? 0.4 : 1;
  return new Promise((resolve) => {
    G.tweens.push({ t: 0, dur: durMs * scale / 1000, fn, resolve });
  });
}
const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function burst(x, y, color, n = 14, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      life: 0.55 + Math.random() * 0.4, t: 0, color, size: 2 + Math.random() * 3.4,
    });
  }
}
function floatText(x, y, str, color = '#fff', size = 24) {
  G.floats.push({ x, y, str, color, size, t: 0, life: 1.15 });
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    unit.face = to.x > from.x ? 1 : to.x < from.x ? -1 : unit.face;
    sfx.step();
    await tween(105, (t) => {
      const e = easeInOut(t);
      unit.px = from.x + (to.x - from.x) * e;
      unit.py = from.y + (to.y - from.y) * e - Math.sin(t * Math.PI) * 0.07;
    });
  }
  const end = path[path.length - 1];
  unit.x = end.x; unit.y = end.y; unit.px = end.x; unit.py = end.y;
}

async function showBanner(title, sub, color) {
  G.banner = { title, sub, color, t: 0 };
  await wait(950);
  G.banner = null;
}

// ---- Selection, menus, actions ----------------------------------------------

function computeRanges(unit) {
  G.moveTiles = moveRange(G.map, G.units, unit);
  G.attackSet = new Set();
  if (!unit.weapon.heal) {
    for (const node of G.moveTiles.values()) {
      for (const t of tilesInRange(G.map, unit, node.x, node.y)) {
        if (!G.moveTiles.has(key(t.x, t.y))) G.attackSet.add(key(t.x, t.y));
      }
    }
  }
}

function selectUnit(unit) {
  G.selected = unit;
  G.inspected = unit;
  G.preMove = { x: unit.x, y: unit.y };
  computeRanges(unit);
  G.mode = 'move';
  sfx.select();
  say(`${unit.name} — blue tiles to move, red tiles in weapon reach. Click ${unit.name} again to act in place.`);
}

function deselect() {
  G.selected = null;
  G.mode = 'idle';
  G.menuItems = [];
  G.targetList = [];
  G.forecastTarget = null;
}

function targetsFrom(unit, kind) {
  const tiles = tilesInRange(G.map, unit, unit.x, unit.y);
  const out = [];
  for (const t of tiles) {
    const u = unitAt(G.units, t.x, t.y);
    if (!u) continue;
    if (kind === 'attack' && u.side === 'enemy') out.push(u);
    if (kind === 'heal' && u.side === 'player' && u !== unit && u.hp < u.maxhp) out.push(u);
  }
  return out;
}

function openMenu(unit) {
  const ch = CHAPTERS[G.chapter];
  G.menuItems = [];
  if (targetsFrom(unit, 'attack').length) G.menuItems.push({ id: 'attack', label: 'Attack' });
  if (unit.weapon.heal && targetsFrom(unit, 'heal').length) G.menuItems.push({ id: 'heal', label: 'Heal' });
  if (ch.kind === 'seize' && unit.lord && G.map[unit.y][unit.x] === 'G') {
    G.menuItems.push({ id: 'seize', label: 'Seize Gate' });
  }
  if (unit.tonics > 0 && unit.hp < unit.maxhp) {
    G.menuItems.push({ id: 'tonic', label: `Tonic ×${unit.tonics} (+12)` });
  }
  G.menuItems.push({ id: 'wait', label: 'Wait' });
  G.mode = 'menu';
  G.menuIndex = 0;
}

async function finishAction(unit, { waited = false } = {}) {
  unit.acted = true;
  G.undoWait = waited ? unit : null;
  deselect();
  if (checkEnd()) return;
  const next = heroes().find((u) => !u.acted);
  if (!next) say('All heroes have acted — End Turn (E) when ready.');
  else say(`${next.name} is ready. ${heroes().filter((u) => !u.acted).length} hero(es) left to act.`);
}

async function doMenuAction(id) {
  const unit = G.selected;
  if (!unit || G.busy) return;
  if (id === 'attack' || id === 'heal') {
    G.targetKind = id;
    G.targetList = targetsFrom(unit, id);
    G.mode = 'target';
    sfx.select();
    say(id === 'attack' ? 'Choose a target — hover to preview the forecast.' : 'Choose an ally to heal.');
    return;
  }
  if (id === 'wait') {
    sfx.confirm();
    logEvent(`${unit.name} waits.`);
    await finishAction(unit, { waited: true });
    return;
  }
  if (id === 'tonic') {
    G.busy = true;
    unit.tonics--;
    const healed = Math.min(12, unit.maxhp - unit.hp);
    unit.hp += healed;
    const c = tileCenter(unit.x, unit.y);
    floatText(c.x, c.y - 34, `+${healed}`, '#7fe89a', 26);
    burst(c.x, c.y, '#7fe89a', 12, 80);
    sfx.tonic();
    logEvent(`${unit.name} drinks a tonic (+${healed} HP).`);
    await wait(420);
    G.busy = false;
    await finishAction(unit);
    return;
  }
  if (id === 'seize') {
    G.busy = true;
    sfx.seize();
    const c = tileCenter(unit.x, unit.y);
    burst(c.x, c.y - 10, '#f4c95d', 42, 190);
    logEvent(`${unit.name} seizes the gate!`);
    await wait(800);
    G.busy = false;
    winChapter('The gate is yours. The road north lies open.');
  }
}

async function confirmTarget(target) {
  const unit = G.selected;
  if (!unit || G.busy) return;
  if (G.targetKind === 'heal') {
    G.busy = true;
    const amount = Math.min(healAmount(unit), target.maxhp - target.hp);
    target.hp += amount;
    const c = tileCenter(target.x, target.y);
    floatText(c.x, c.y - 36, `+${amount}`, '#7fe89a', 28);
    burst(c.x, c.y, '#7fe89a', 20, 90);
    sfx.heal();
    G.stats.heals++;
    logEvent(`${unit.name} heals ${target.name} (+${amount}).`);
    await wait(560);
    await gainExp(unit, 15);
    G.busy = false;
    await finishAction(unit);
    return;
  }
  // attack: forecast first, strike on confirm
  if (G.mode !== 'forecast' || G.forecastTarget !== target) {
    G.forecastTarget = target;
    G.mode = 'forecast';
    sfx.select();
    say('Forecast ready — click the target again (or Confirm) to strike. Esc to go back.');
    return;
  }
  G.busy = true;
  const att = unit, def = target;
  deselect();
  await resolveCombat(att, def);
  G.busy = false;
  if (att.alive) await finishAction(att);
  else checkEnd();
}

// ---- Combat -----------------------------------------------------------------

async function strikeAnim(att, def) {
  const f = forecast(G.map, att, def, att, def);
  const mine = f.att;
  const aC = tileCenter(att.px, att.py);
  const dC = tileCenter(def.px, def.py);
  att.face = def.x >= att.x ? 1 : -1;
  const ranged = dist(att, def) > 1 || att.weapon.type === 'bow';
  if (ranged) {
    if (att.weapon.type === 'bow') sfx.bow(); else sfx.magic();
    const proj = { x: aC.x, y: aC.y - 26, t: 0, kind: att.weapon.type };
    G.projectiles.push(proj);
    await tween(300, (t) => {
      proj.t = t;
      proj.x = aC.x + (dC.x - aC.x) * t;
      proj.y = (aC.y - 26) + (dC.y - 24 - (aC.y - 26)) * t - Math.sin(t * Math.PI) * 46;
    });
    G.projectiles = G.projectiles.filter((p) => p !== proj);
  } else {
    if (att.weapon.type === 'axe') sfx.slash();
    else if (att.weapon.type === 'lance') sfx.pierce();
    else sfx.slash();
    const dx = Math.sign(def.x - att.x) * 0.34;
    const dy = Math.sign(def.y - att.y) * 0.34;
    await tween(240, (t) => {
      const k = Math.sin(t * Math.PI);
      att.lungeX = dx * k;
      att.lungeY = dy * k;
      att.swing = k;
    });
    att.lungeX = 0; att.lungeY = 0; att.swing = 0;
  }
  // roll
  if (!G.rng.chance(mine.hit)) {
    floatText(dC.x, dC.y - 40, 'MISS', '#cfd8e3', 22);
    sfx.miss();
    logEvent(`${att.name} misses ${def.name}.`);
    await wait(320);
    return { hit: false, killed: false };
  }
  const crit = G.rng.chance(mine.crit);
  const dmg = mine.dmg * (crit ? 3 : 1);
  def.hp = Math.max(0, def.hp - dmg);
  def.flash = 0.8;
  G.shake = crit ? 9 : 5;
  floatText(dC.x, dC.y - 42, crit ? `${dmg} CRIT!` : `${dmg}`, crit ? '#ffd24a' : '#ffffff', crit ? 32 : 27);
  burst(dC.x, dC.y - 14, crit ? '#ffd24a' : att.weapon.magic ? '#b48ce8' : '#e8e2d2', crit ? 30 : 16, crit ? 200 : 140);
  if (crit) sfx.crit(); else sfx.hurt();
  logEvent(`${att.name} hits ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  await wait(430);
  if (def.hp <= 0 && def.alive) {
    await killUnit(def, att);
    return { hit: true, killed: true };
  }
  return { hit: true, killed: false };
}

async function killUnit(unit, killer) {
  unit.alive = false;
  const c = tileCenter(unit.x, unit.y);
  burst(c.x, c.y - 16, unit.side === 'player' ? '#35b59f' : '#e05a4a', 34, 180);
  floatText(c.x, c.y - 52, unit.side === 'player' ? 'FALLEN' : 'DEFEATED', unit.side === 'player' ? '#ff9a8a' : '#f4c95d', 22);
  sfx.death();
  logEvent(`${unit.name} is defeated${killer ? ' by ' + killer.name : ''}.`);
  if (unit.side === 'enemy') G.stats.kills++; else G.stats.losses++;
  await tween(520, (t) => { unit.fade = 1 - t; });
  unit.fade = 0;
}

async function resolveCombat(att, def) {
  const f = forecast(G.map, att, def, att, def);
  const order = [];
  const aStrikes = f.att.strikes;
  const dStrikes = f.def ? f.def.strikes : 0;
  order.push([att, def]);
  if (dStrikes > 0) order.push([def, att]);
  if (aStrikes > 1) order.push([att, def]);
  if (dStrikes > 1) order.push([def, att]);
  let attKilled = false;
  for (const [a, d] of order) {
    if (!a.alive || !d.alive) break;
    const res = await strikeAnim(a, d);
    if (res.killed && a.side === 'player') attKilled = true;
  }
  if (att.alive && att.side === 'player') {
    await gainExp(att, expFor(att, def, !def.alive));
  }
  if (def.alive && def.side === 'player' && att.side === 'enemy') {
    await gainExp(def, expFor(def, att, !att.alive));
  }
  return attKilled;
}

async function gainExp(unit, amount) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.exp += amount;
  const c = tileCenter(unit.x, unit.y);
  floatText(c.x, c.y - 56, `+${amount} EXP`, '#a8e6ff', 17);
  while (unit.exp >= 100) {
    unit.exp -= 100;
    unit.level++;
    const growth = CLASSES[unit.cls].growth;
    const gains = {};
    for (const s of ['hp', 'str', 'skl', 'spd', 'def', 'res']) {
      gains[s] = G.rng.chance(growth[s]) ? 1 : 0;
      if (s === 'hp') { unit.maxhp += gains[s]; unit.hp += gains[s]; }
      else unit[s] += gains[s];
    }
    G.levelUp = { unit, gains };
    sfx.levelUp();
    burst(c.x, c.y - 20, '#f4c95d', 36, 170);
    logEvent(`${unit.name} reaches level ${unit.level}!`);
    await wait(1650);
    G.levelUp = null;
  }
}

// ---- Turn flow ----------------------------------------------------------------

function terrainHeal(side) {
  for (const u of G.units) {
    if (!u.alive || u.side !== side) continue;
    const heal = terrainAt(G.map, u.x, u.y).heal;
    if (heal && u.hp < u.maxhp) {
      const amount = Math.min(u.maxhp - u.hp, Math.ceil(u.maxhp * heal));
      u.hp += amount;
      const c = tileCenter(u.x, u.y);
      floatText(c.x, c.y - 36, `+${amount}`, '#7fe89a', 20);
    }
  }
}

async function endPlayerTurn() {
  if (G.busy || G.phase !== 'player' || G.screen !== 'battle') return;
  const unacted = heroes().filter((u) => !u.acted);
  if (unacted.length && performance.now() > G.endArm) {
    G.endArm = performance.now() + 3000;
    say(`${unacted.length} hero(es) have not acted. Press End Turn again to confirm.`);
    sfx.cancel();
    return;
  }
  G.endArm = 0;
  deselect();
  G.undoWait = null;
  G.busy = true;
  G.phase = 'enemy';
  sfx.enemyPhase();
  await showBanner('Enemy Phase', `Turn ${G.turn}`, PAL.crimsonBright);
  const ch = CHAPTERS[G.chapter];
  for (const wave of ch.reinforcements) {
    if (wave.turn === G.turn) spawnReinforcements(wave.foes);
  }
  terrainHeal('enemy');
  for (const foe of foes()) {
    if (!foe.alive || G.screen !== 'battle') continue;
    if (checkEnd()) break;
    const plan = planEnemy(G.map, G.units, foe);
    await animateMove(foe, plan.path);
    if (plan.target && plan.target.alive) {
      await resolveCombat(foe, plan.target);
    }
    await wait(120);
    if (checkEnd()) break;
  }
  G.busy = false;
  if (G.screen !== 'battle') return;
  G.turn++;
  G.phase = 'player';
  for (const h of heroes()) h.acted = false;
  terrainHeal('player');
  sfx.phase();
  await showBanner('Player Phase', `Turn ${G.turn} — ${CHAPTERS[G.chapter].objective}`, PAL.tealBright);
  say(`Turn ${G.turn}. ${foes().length} foe(s) remain.`);
}

function checkEnd() {
  if (G.screen !== 'battle') return true;
  const ch = CHAPTERS[G.chapter];
  if (!lord() || !lord().alive || heroes().length === 0) {
    loseChapter(!lord() || !lord().alive
      ? 'Sera has fallen. The ember banner drops into the ash.'
      : 'The company is broken. No one is left to carry the banner.');
    return true;
  }
  if (ch.kind === 'rout' && foes().length === 0) {
    winChapter('The toll-takers scatter. Both bridges are free.');
    return true;
  }
  if (ch.kind === 'boss' && !foes().some((u) => u.boss)) {
    winChapter('The Warden falls. The north road is free at last.');
    return true;
  }
  return false;
}

function winChapter(line) {
  saveHeroes();
  G.screen = 'victory';
  G.result = { line, turns: G.turn, kills: G.stats.kills, losses: G.stats.losses, heals: G.stats.heals };
  G.unlocked = Math.max(G.unlocked, Math.min(CHAPTERS.length - 1, G.chapter + 1));
  store.set('unlocked', G.unlocked);
  sfx.victory();
  say('Victory! ' + line);
}

function loseChapter(line) {
  G.screen = 'defeat';
  G.result = { line, turns: G.turn, kills: G.stats.kills, losses: G.stats.losses, heals: G.stats.heals };
  sfx.defeat();
  say('Defeat. ' + line);
}

// ---- Rendering ----------------------------------------------------------------

function addButton(x, y, w, h, label, action, { disabled = false, active = false, size = 17 } = {}) {
  const hover = !disabled && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  button(ctx, x, y, w, h, label, disabled ? 'disabled' : active ? 'active' : hover ? 'hover' : 'normal', size);
  if (!disabled) G.buttons.push({ x, y, w, h, action, label });
  return hover;
}

function drawBackdrop() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a2118');
  grad.addColorStop(0.5, '#241b12');
  grad.addColorStop(1, '#1a130c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // faint diamond pattern
  ctx.fillStyle = 'rgba(201,164,92,0.05)';
  for (let y = 0; y < H; y += 44) {
    for (let x = ((y / 44) % 2) * 22; x < W; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, y + 8); ctx.lineTo(x + 8, y + 16); ctx.lineTo(x, y + 24); ctx.lineTo(x - 8, y + 16);
      ctx.closePath(); ctx.fill();
    }
  }
}


// Painted-once caches: terrain and portraits are static, and repainting
// them every frame is what makes software rendering crawl.
let terrainCache = null;
let terrainCacheKey = '';
function drawTerrain() {
  const cacheKey = G.chapter + ':' + G.map.join('/');
  if (terrainCacheKey !== cacheKey) {
    terrainCacheKey = cacheKey;
    terrainCache = document.createElement('canvas');
    terrainCache.width = COLS * TILE;
    terrainCache.height = ROWS * TILE;
    const tc = terrainCache.getContext('2d');
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        drawTile(tc, G.map[y][x], x * TILE, y * TILE, TILE, x, y, 0);
      }
    }
  }
  ctx.drawImage(terrainCache, BX, BY);
  // rivers keep moving: repaint only water and bridge tiles each frame
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = G.map[y][x];
      if (ch === '~' || ch === 'B') {
        drawTile(ctx, ch, BX + x * TILE, BY + y * TILE, TILE, x, y, G.time);
      }
    }
  }
}

const portraitCache = new Map();
function cachedPortrait(u, x, y, w, h) {
  const cacheKey = `${u.id}-${w}x${h}`;
  let img = portraitCache.get(cacheKey);
  if (!img) {
    img = document.createElement('canvas');
    img.width = w; img.height = h;
    drawPortrait(img.getContext('2d'), u, 0, 0, w, h);
    portraitCache.set(cacheKey, img);
  }
  ctx.drawImage(img, x, y);
}

let threatCache = { sig: '', set: new Set() };
function dangerTiles() {
  const sig = G.units.filter((u) => u.alive).map((u) => `${u.id}:${u.x},${u.y}`).join('|');
  if (threatCache.sig !== sig) {
    const set = new Set();
    for (const foe of foes()) for (const k of threatTiles(G.map, G.units, foe)) set.add(k);
    threatCache = { sig, set };
  }
  return threatCache.set;
}

function drawBoard() {
  // wooden frame
  rr(ctx, BX - 10, BY - 4, COLS * TILE + 20, ROWS * TILE + 20, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fill();
  rr(ctx, BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14);
  ctx.fillStyle = '#4a3620';
  ctx.fill();
  rr(ctx, BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14);
  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  rr(ctx, BX, BY, COLS * TILE, ROWS * TILE, 8);
  ctx.clip();
  drawTerrain();

  const ch = CHAPTERS[G.chapter];
  // seize gate beacon
  if (ch.kind === 'seize') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (G.map[y][x] !== 'G') continue;
      const c = tileCenter(x, y);
      const pulse = 0.5 + Math.sin(G.time * 3.2) * 0.5;
      ctx.strokeStyle = `rgba(244,201,93,${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 20 + pulse * 6, 0, 7);
      ctx.stroke();
      text(ctx, 'SEIZE', c.x, BY + y * TILE - 2, { size: 12, align: 'center', weight: 800, color: '#ffe9a8' });
    }
  }

  // enemy danger zone
  if (G.danger && G.phase === 'player' && G.screen === 'battle') {
    const threat = dangerTiles();
    ctx.fillStyle = PAL.dangerRed;
    for (const k of threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
    }
  }

  // inspected enemy threat
  if (G.mode === 'idle' && G.inspected && G.inspected.side === 'enemy' && G.inspected.alive) {
    ctx.fillStyle = 'rgba(230,70,55,0.34)';
    for (const k of threatTiles(G.map, G.units, G.inspected)) {
      const [x, y] = k.split(',').map(Number);
      rr(ctx, BX + x * TILE + 3, BY + y * TILE + 3, TILE - 6, TILE - 6, 7);
      ctx.fill();
    }
  }

  // movement + attack ranges
  if (G.selected && ['move', 'menu', 'target', 'forecast'].includes(G.mode)) {
    if (G.mode === 'move') {
      for (const k of G.attackSet) {
        const [x, y] = k.split(',').map(Number);
        ctx.fillStyle = PAL.attackRed;
        rr(ctx, BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4, 8);
        ctx.fill();
      }
      for (const node of G.moveTiles.values()) {
        ctx.fillStyle = PAL.moveBlue;
        rr(ctx, BX + node.x * TILE + 2, BY + node.y * TILE + 2, TILE - 4, TILE - 4, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(190,225,255,0.65)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      // path preview to hovered tile
      const node = G.moveTiles.get(key(G.hover.x, G.hover.y));
      if (node && node.path.length > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (const p of node.path.slice(1)) {
          const c = tileCenter(p.x, p.y);
          ctx.beginPath(); ctx.arc(c.x, c.y, 4.5, 0, 7); ctx.fill();
        }
        const end = tileCenter(node.x, node.y);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(end.x, end.y, 13, 0, 7); ctx.stroke();
      }
    }
  }

  // target rings
  if (G.mode === 'target' || G.mode === 'forecast') {
    for (const t of G.targetList) {
      const c = tileCenter(t.x, t.y);
      const pulse = 0.5 + Math.sin(G.time * 5) * 0.5;
      ctx.strokeStyle = G.targetKind === 'heal'
        ? `rgba(110,240,150,${0.6 + pulse * 0.4})`
        : `rgba(255,90,70,${0.6 + pulse * 0.4})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y + 4, 24 + pulse * 3, 0, 7);
      ctx.stroke();
    }
  }

  // units, back row first
  const sorted = [...G.units].filter((u) => u.fade > 0).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const cx = BX + (u.px + u.lungeX) * TILE + TILE / 2;
    const baseY = BY + (u.py + u.lungeY) * TILE + TILE - 5;
    if (G.selected === u) {
      ctx.strokeStyle = `rgba(244,201,93,${0.75 + Math.sin(G.time * 5) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 2, 25, 9, 0, 0, 7);
      ctx.stroke();
    }
    drawUnit(ctx, u, cx, baseY, TILE * 0.98, G.time, { acted: u.acted && u.side === 'player', swing: u.swing || 0 });
    if (u.alive) {
      // HP bar
      const bw = 40, bx = cx - bw / 2, by = BY + u.py * TILE + 3;
      meter(ctx, bx, by, bw, 7, u.hp / u.maxhp, hpColor(u.hp / u.maxhp));
      // side pip + lord/boss marker
      ctx.fillStyle = u.side === 'player' ? PAL.tealBright : PAL.crimsonBright;
      ctx.beginPath(); ctx.arc(bx - 5, by + 3.5, 3.6, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (u.lord || u.boss) {
        const mx = bx + bw + 7, my = by + 3.5;
        ctx.fillStyle = '#f4c95d';
        ctx.beginPath();
        ctx.moveTo(mx, my - 6); ctx.lineTo(mx + 5, my); ctx.lineTo(mx, my + 6); ctx.lineTo(mx - 5, my);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7a5a1e';
        ctx.stroke();
      }
      if (u.acted && u.side === 'player') {
        text(ctx, 'done', cx, by - 8, { size: 11, align: 'center', weight: 700, color: '#d8d2c2' });
      }
    }
  }

  // projectiles
  for (const p of G.projectiles) {
    if (p.kind === 'bow') {
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p.x - 9, p.y + 4);
      ctx.lineTo(p.x + 7, p.y - 3);
      ctx.stroke();
      ctx.fillStyle = '#d7dde2';
      ctx.beginPath();
      ctx.moveTo(p.x + 12, p.y - 5); ctx.lineTo(p.x + 5, p.y - 6); ctx.lineTo(p.x + 7, p.y);
      ctx.closePath(); ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 13);
      grad.addColorStop(0, '#fff3c9');
      grad.addColorStop(0.45, '#f49a3e');
      grad.addColorStop(1, 'rgba(220,80,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 7); ctx.fill();
    }
  }

  // particles + floating text
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floats) {
    const a = Math.max(0, 1 - f.t / f.life);
    ctx.globalAlpha = a;
    text(ctx, f.str, f.x, f.y - f.t * 44, { size: f.size, align: 'center', weight: 800, color: f.color });
  }
  ctx.globalAlpha = 1;

  // cursor corners
  if (G.screen === 'battle' && !G.busy) {
    const cx = BX + G.cursor.x * TILE, cy = BY + G.cursor.y * TILE;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    const L = 13;
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox + dx * L, cy + oy);
      ctx.lineTo(cx + ox, cy + oy);
      ctx.lineTo(cx + ox, cy + oy + dy * L);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTopBar() {
  ctx.fillStyle = 'rgba(30,22,14,0.96)';
  ctx.fillRect(0, 0, W, 78);
  ctx.strokeStyle = 'rgba(201,164,92,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 78); ctx.lineTo(W, 78); ctx.stroke();
  const ch = CHAPTERS[G.chapter];
  text(ctx, 'EMBER BANNER', 28, 24, { size: 19, weight: 800, color: PAL.brassBright });
  text(ctx, ch.title, 28, 52, { size: 17, weight: 600, color: PAL.cream });
  chip(ctx, 330, 14, `Turn ${G.turn}`, '#5c4a2a');
  chip(ctx, 330, 44, G.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE',
    G.phase === 'player' ? PAL.teal : PAL.crimson);
  text(ctx, `Objective: ${ch.objective}`, 486, 26, { size: 17, weight: 700, color: PAL.cream });
  text(ctx, `Heroes ${heroes().length}   ·   Foes ${foes().length}   ·   ${G.difficulty === 'hard' ? 'Hard' : 'Normal'}`,
    486, 54, { size: 15, weight: 600, color: PAL.creamDim });
  const by = 16, bh = 46;
  addButton(838, by, 118, bh, G.danger ? 'Danger: On' : 'Danger (D)',
    () => { G.danger = !G.danger; sfx.select(); }, { active: G.danger, size: 15 });
  addButton(964, by, 128, bh, 'End Turn (E)', () => endPlayerTurn(),
    { disabled: G.busy || G.phase !== 'player', size: 16 });
  addButton(1100, by, 74, bh, 'Help', () => { G.help = true; sfx.select(); }, { size: 15 });
  addButton(1182, by, 74, bh, isMuted() ? 'Muted' : 'Sound',
    () => { setMuted(!isMuted()); store.set('muted', isMuted()); initAudio(); }, { size: 15 });
}

function statCell(x, y, label, value, w = 62) {
  text(ctx, label, x, y, { size: 13, weight: 700, color: PAL.creamDim });
  text(ctx, String(value), x + w, y, { size: 17, weight: 800, color: PAL.cream, align: 'right' });
}

function drawUnitCard(u, x, y, w) {
  panel(ctx, x, y, w, 356);
  cachedPortrait(u, x + 16, y + 16, 118, 148);
  const tx = x + 150;
  text(ctx, u.name, tx, y + 34, { size: 27, weight: 800, color: u.side === 'player' ? '#a8e6d8' : '#ffb0a0' });
  text(ctx, `${CLASSES[u.cls].label}  ·  Lv ${u.level}${u.lord ? '  ·  Lord' : ''}${u.boss ? '  ·  Boss' : ''}`,
    tx, y + 62, { size: 16, weight: 600, color: PAL.creamDim });
  text(ctx, `HP  ${u.hp} / ${u.maxhp}`, tx, y + 90, { size: 17, weight: 800, color: PAL.cream });
  meter(ctx, tx, y + 102, w - 170, 13, u.hp / u.maxhp, hpColor(u.hp / u.maxhp));
  if (u.side === 'player') {
    text(ctx, `EXP ${u.exp}`, tx, y + 132, { size: 14, weight: 700, color: '#a8e6ff' });
    meter(ctx, tx + 62, y + 126, w - 232, 10, u.exp / 100, '#4aa8d8');
  }
  const wpn = u.weapon;
  text(ctx, wpn.name, tx, y + 156, { size: 18, weight: 800, color: PAL.brassBright });
  text(ctx, wpn.heal
    ? `Heals ${healAmount(u)} HP  ·  Range ${wpn.range[0]}–${wpn.range[1]}`
    : `Mt ${wpn.mt}  ·  Hit ${wpn.hit}  ·  Crit ${wpn.crit}  ·  Range ${wpn.range[0]}–${wpn.range[1]}${wpn.magic ? '  ·  Magic' : ''}`,
    tx, y + 180, { size: 15, weight: 600, color: PAL.cream });
  divider(ctx, x + 18, y + 206, w - 36);
  const sx = x + 26, sy = y + 232, colW = (w - 52) / 3;
  statCell(sx, sy, u.weapon.magic || u.weapon.heal ? 'Mag' : 'Str', u.str, 56);
  statCell(sx + colW, sy, 'Skl', u.skl, 56);
  statCell(sx + colW * 2, sy, 'Spd', u.spd, 56);
  statCell(sx, sy + 34, 'Def', u.def, 56);
  statCell(sx + colW, sy + 34, 'Res', u.res, 56);
  statCell(sx + colW * 2, sy + 34, 'Mov', u.mov, 56);
  const terr = terrainAt(G.map, u.x, u.y);
  text(ctx, `On ${terr.name}: ${terr.blurb}`, x + 26, y + 306, { size: 14.5, weight: 600, color: '#bfe3c8' });
  const extras = [];
  if (u.fly) extras.push('Flies over terrain');
  if (u.armor) extras.push('Armored');
  if (u.tonics) extras.push(`Tonics ×${u.tonics}`);
  if (u.side === 'enemy') extras.push(u.ai === 'chase' ? 'Hunts your heroes' : 'Guards its ground');
  if (extras.length) text(ctx, extras.join('  ·  '), x + 26, y + 330, { size: 14.5, weight: 600, color: PAL.creamDim });
}

function forecastSide(u, s, x, y, w, isAtt) {
  cachedPortrait(u, x, y, 58, 74);
  const tx = x + 68;
  text(ctx, u.name, tx, y + 14, { size: 18, weight: 800, color: u.side === 'player' ? '#a8e6d8' : '#ffb0a0' });
  text(ctx, u.weapon.name, tx, y + 36, { size: 14, weight: 600, color: PAL.brassBright });
  if (!s) {
    text(ctx, 'No counter', tx, y + 60, { size: 15, weight: 700, color: PAL.creamDim });
  } else {
    text(ctx, `Damage ${s.dmg}${s.strikes > 1 ? ' ×2' : ''}`, tx, y + 58, { size: 16, weight: 800, color: PAL.cream });
    text(ctx, `Hit ${s.hit}% · Crit ${s.crit}%`, tx, y + 80, { size: 13.5, weight: 600, color: PAL.creamDim });
  }
  // HP with projected loss
  const bw = w - 20;
  meter(ctx, x + 10, y + 104, bw, 13, u.hp / u.maxhp, hpColor(u.hp / u.maxhp));
  if (s && !isAtt) {
    const after = Math.max(0, u.hp - s.dmg * s.strikes);
    ctx.fillStyle = 'rgba(20,10,8,0.72)';
    const lostW = (u.hp - after) / u.maxhp * (bw - 2);
    ctx.fillRect(x + 11 + after / u.maxhp * (bw - 2), y + 105, lostW, 11);
    text(ctx, after <= 0 ? 'LETHAL' : `HP ${u.hp} → ${after}`, x + w / 2, y + 132,
      { size: 15, align: 'center', weight: 800, color: after <= 0 ? '#ff8a76' : PAL.cream });
  } else {
    text(ctx, `HP ${u.hp} / ${u.maxhp}`, x + w / 2, y + 132,
      { size: 15, align: 'center', weight: 700, color: PAL.cream });
  }
}

function drawForecast(att, def, x, y, w) {
  panel(ctx, x, y, w, 356);
  text(ctx, 'COMBAT FORECAST', x + w / 2, y + 26, { size: 19, align: 'center', weight: 800, color: PAL.brassBright });
  const f = forecast(G.map, att, def, att, def);
  const half = (w - 36) / 2;
  forecastSide(att, f.att, x + 14, y + 48, half, true);
  forecastSide(def, f.def, x + 22 + half, y + 48, half, false);
  // VS badge on top, between the portraits
  ctx.fillStyle = PAL.crimson;
  ctx.beginPath(); ctx.arc(x + w / 2, y + 84, 19, 0, 7); ctx.fill();
  ctx.strokeStyle = PAL.brass;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'VS', x + w / 2, y + 85, { size: 15, align: 'center', weight: 800, color: '#fff' });
  divider(ctx, x + 18, y + 222, w - 36);
  const tri = f.att && def.weapon.type !== att.weapon.type
    ? (({ sword: 'axe', axe: 'lance', lance: 'sword' })[att.weapon.type] === def.weapon.type
      ? `${att.weapon.type} beats ${def.weapon.type}: +1 dmg, +15 hit`
      : ({ sword: 'axe', axe: 'lance', lance: 'sword' })[def.weapon.type] === att.weapon.type
        ? `${def.weapon.type} beats ${att.weapon.type}: foe advantaged`
        : 'No weapon-triangle advantage')
    : 'No weapon-triangle advantage';
  text(ctx, tri, x + w / 2, y + 244, { size: 15, align: 'center', weight: 600, color: '#bfe3c8' });
  const terr = terrainAt(G.map, def.x, def.y);
  text(ctx, `${def.name} stands on ${terr.name} (+${terr.def} Def, +${terr.avoid} avoid)`,
    x + w / 2, y + 268, { size: 14.5, align: 'center', weight: 600, color: PAL.creamDim });
  if (G.mode === 'forecast') {
    addButton(x + 34, y + 288, 160, 48, 'Strike!', () => confirmTarget(def), { size: 19 });
    addButton(x + w - 194, y + 288, 160, 48, 'Back (Esc)', () => {
      G.mode = 'target'; G.forecastTarget = null; sfx.cancel();
    }, { size: 16 });
  } else {
    text(ctx, 'Click the target to lock in this forecast.', x + w / 2, y + 310,
      { size: 15, align: 'center', weight: 600, color: PAL.creamDim });
  }
}

function drawRightPanel() {
  const x = RX, y = BY, w = RW;
  const hoverUnit = unitAt(G.units, G.hover.x, G.hover.y);
  const att = G.selected;
  let def = null;
  if ((G.mode === 'forecast' || G.mode === 'target') && att && G.targetKind === 'attack') {
    def = G.mode === 'forecast' ? G.forecastTarget
      : (hoverUnit && G.targetList.includes(hoverUnit) ? hoverUnit : G.targetList[0]);
  }
  if (att && def) {
    drawForecast(att, def, x, y, w);
  } else {
    const shown = (G.mode === 'target' && hoverUnit && G.targetList.includes(hoverUnit))
      ? hoverUnit : (hoverUnit || G.inspected || G.selected);
    if (shown && shown.alive) drawUnitCard(shown, x, y, w);
    else {
      panel(ctx, x, y, w, 356);
      text(ctx, 'The Company', x + 24, y + 36, { size: 24, weight: 800, color: PAL.brassBright });
      let ly = y + 76;
      for (const u of heroes()) {
        cachedPortrait(u, x + 22, ly - 17, 34, 42);
        text(ctx, `${u.name} · Lv ${u.level}`, x + 68, ly, { size: 16, weight: 700, color: u.acted ? PAL.creamDim : PAL.cream });
        meter(ctx, x + 220, ly - 6, 120, 11, u.hp / u.maxhp, hpColor(u.hp / u.maxhp));
        text(ctx, `${u.hp}/${u.maxhp}`, x + 352, ly, { size: 14, weight: 700, color: PAL.creamDim });
        ly += 48;
      }
      text(ctx, 'Hover any unit to inspect it. Click a foe to see', x + 24, y + 322, { size: 14.5, color: PAL.creamDim });
      text(ctx, 'its threat range; press D for every foe at once.', x + 24, y + 344, { size: 14.5, color: PAL.creamDim });
    }
  }
  // battle log
  const ly = y + 368;
  panel(ctx, x, ly, w, 192);
  text(ctx, 'Battle Log', x + 22, ly + 26, { size: 17, weight: 800, color: PAL.brassBright });
  let ey = ly + 56;
  if (!G.log.length) text(ctx, 'The banners are raised…', x + 22, ey, { size: 15, color: PAL.creamDim });
  for (const entry of G.log) {
    ey = wrapText(ctx, '•  ' + entry, x + 22, ey, w - 44, 21, { size: 15, color: PAL.cream }) + 4;
    if (ey > ly + 178) break;
  }
}

function drawMenu() {
  if (G.mode !== 'menu' || !G.selected) return;
  const u = G.selected;
  const c = tileCenter(u.x, u.y);
  const mw = 196, mh = G.menuItems.length * 52 + 16;
  let mx = c.x + 36, my = c.y - mh / 2;
  if (mx + mw > BX + COLS * TILE) mx = c.x - 36 - mw;
  my = Math.max(BY + 4, Math.min(BY + ROWS * TILE - mh - 4, my));
  panel(ctx, mx, my, mw, mh, { r: 12 });
  G.menuItems.forEach((item, i) => {
    addButton(mx + 10, my + 8 + i * 52, mw - 20, 44, item.label,
      () => doMenuAction(item.id), { active: i === G.menuIndex, size: 17 });
  });
}

function drawBottomBar() {
  ctx.fillStyle = 'rgba(30,22,14,0.96)';
  ctx.fillRect(0, 664, W, 56);
  ctx.strokeStyle = 'rgba(201,164,92,0.6)';
  ctx.beginPath(); ctx.moveTo(0, 664); ctx.lineTo(W, 664); ctx.stroke();
  const hints = {
    idle: 'Click a hero to move · Tab next hero · D danger · E end turn · H help',
    move: 'Click a blue tile to move · click the hero to act in place · Esc cancel',
    menu: 'Choose an action · Esc undo move',
    target: 'Click a highlighted target · Esc back',
    forecast: 'Confirm the strike · Esc back',
  };
  text(ctx, G.busy ? 'The battle unfolds…' : (hints[G.mode] || hints.idle),
    28, 692, { size: 15.5, weight: 600, color: PAL.creamDim });
  if (G.message) {
    text(ctx, G.message, W - 28, 692, { size: 15.5, weight: 700, color: '#ffe9a8', align: 'right' });
  }
}

function drawBanner() {
  if (!G.banner) return;
  const t = G.banner.t;
  const slide = Math.min(1, t / 0.22);
  const fade = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.23) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  const y = H / 2 - 64;
  ctx.fillStyle = 'rgba(24,16,10,0.88)';
  ctx.fillRect(0, y, W, 128);
  ctx.strokeStyle = G.banner.color;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.moveTo(0, y + 128); ctx.lineTo(W, y + 128); ctx.stroke();
  const x = W / 2 + (1 - easeInOut(slide)) * 260;
  text(ctx, G.banner.title, x, y + 48, { size: 46, align: 'center', weight: 800, color: G.banner.color });
  text(ctx, G.banner.sub, x, y + 94, { size: 19, align: 'center', weight: 600, color: PAL.cream });
  ctx.restore();
}

function drawLevelUp() {
  if (!G.levelUp) return;
  const { unit, gains } = G.levelUp;
  const w = 380, h = 300, x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.fillStyle = 'rgba(10,6,4,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h);
  cachedPortrait(unit, x + 24, y + 24, 96, 118);
  text(ctx, 'LEVEL UP!', x + 140, y + 52, { size: 30, weight: 800, color: PAL.brassBright });
  text(ctx, `${unit.name} · Lv ${unit.level}`, x + 140, y + 88, { size: 19, weight: 700, color: PAL.cream });
  const labels = { hp: 'HP', str: unit.weapon.magic || unit.weapon.heal ? 'Mag' : 'Str', skl: 'Skl', spd: 'Spd', def: 'Def', res: 'Res' };
  let gy = y + 168;
  Object.keys(labels).forEach((s, i) => {
    const gx = x + 44 + (i % 3) * 118;
    const yy = gy + Math.floor(i / 3) * 52;
    text(ctx, labels[s], gx, yy, { size: 17, weight: 700, color: PAL.creamDim });
    text(ctx, gains[s] ? '+1' : '—', gx + 52, yy,
      { size: 20, weight: 800, color: gains[s] ? '#7fe89a' : '#6e6250' });
  });
}

function drawTitle() {
  // dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2c2a4a');
  sky.addColorStop(0.45, '#7a4a52');
  sky.addColorStop(0.72, '#c97a4a');
  sky.addColorStop(1, '#3a2c20');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // sun + clouds
  const sun = ctx.createRadialGradient(980, 430, 10, 980, 430, 190);
  sun.addColorStop(0, 'rgba(255,220,150,0.95)');
  sun.addColorStop(0.35, 'rgba(244,160,80,0.55)');
  sun.addColorStop(1, 'rgba(244,160,80,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(760, 220, 440, 420);
  ctx.fillStyle = '#ffe6b0';
  ctx.beginPath(); ctx.arc(980, 430, 46, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(60,44,66,0.55)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.time * (4 + i)) % (W + 300)) - 150;
    const cy = 70 + i * 52;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 110, 17, 0, 0, 7);
    ctx.ellipse(cx + 60, cy + 8, 80, 13, 0, 0, 7);
    ctx.fill();
  }
  // ember motes
  for (let i = 0; i < 46; i++) {
    const ex = (i * 173 + Math.sin(G.time * 0.7 + i) * 26 + W) % W;
    const ey = H - ((i * 97 + G.time * (14 + (i % 5) * 5)) % (H * 0.85));
    ctx.fillStyle = `rgba(255,${150 + (i % 4) * 24},70,${0.35 + (i % 3) * 0.2})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + (i % 3), 0, 7); ctx.fill();
  }
  // far mountains + castle hill
  ctx.fillStyle = '#453a56';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 470 - Math.abs(Math.sin(x * 0.011)) * 120);
  ctx.lineTo(W, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33291f';
  ctx.beginPath();
  ctx.moveTo(0, 720); ctx.lineTo(0, 600);
  ctx.quadraticCurveTo(420, 540, 780, 592);
  ctx.quadraticCurveTo(1080, 556, 1280, 606);
  ctx.lineTo(1280, 720);
  ctx.closePath(); ctx.fill();
  // castle silhouette on the right hill
  ctx.fillStyle = '#241c2c';
  const kx = 1020, ky = 470;
  ctx.fillRect(kx, ky, 150, 110);
  ctx.fillRect(kx - 34, ky + 26, 44, 84);
  ctx.fillRect(kx + 140, ky + 26, 44, 84);
  for (const tx of [kx - 34, kx + 140]) {
    ctx.beginPath();
    ctx.moveTo(tx - 5, ky + 28); ctx.lineTo(tx + 22, ky - 26); ctx.lineTo(tx + 49, ky + 28);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(kx + 40, ky + 2); ctx.lineTo(kx + 75, ky - 58); ctx.lineTo(kx + 110, ky + 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4c95d';
  for (const [wx, wy] of [[kx + 30, ky + 40], [kx + 70, ky + 30], [kx + 112, ky + 44], [kx - 18, ky + 56], [kx + 156, ky + 56]]) {
    ctx.fillRect(wx, wy, 7, 11);
  }
  // the ember banner, planted left
  const bx = 196, by = 648;
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 330); ctx.stroke();
  ctx.fillStyle = '#f4c95d';
  ctx.beginPath(); ctx.arc(bx, by - 338, 8, 0, 7); ctx.fill();
  const wave = Math.sin(G.time * 2.4) * 9;
  const bannerGrad = ctx.createLinearGradient(bx, by - 330, bx + 170, by - 200);
  bannerGrad.addColorStop(0, '#c44536');
  bannerGrad.addColorStop(1, '#8a2c22');
  ctx.fillStyle = bannerGrad;
  ctx.beginPath();
  ctx.moveTo(bx + 4, by - 328);
  ctx.quadraticCurveTo(bx + 92, by - 318 + wave, bx + 178, by - 300 + wave * 1.6);
  ctx.lineTo(bx + 150, by - 238 + wave);
  ctx.lineTo(bx + 178, by - 182 + wave * 1.6);
  ctx.quadraticCurveTo(bx + 92, by - 198 + wave, bx + 4, by - 196);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f4c95d';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // flame sigil
  const fx = bx + 82, fy = by - 262 + wave * 0.7;
  ctx.fillStyle = '#f4c95d';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 34);
  ctx.quadraticCurveTo(fx + 22, fy - 4, fx + 13, fy + 18);
  ctx.quadraticCurveTo(fx + 6, fy + 30, fx, fy + 30);
  ctx.quadraticCurveTo(fx - 16, fy + 26, fx - 15, fy + 4);
  ctx.quadraticCurveTo(fx - 12, fy - 14, fx, fy - 34);
  ctx.fill();
  ctx.fillStyle = '#e05a2e';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 12);
  ctx.quadraticCurveTo(fx + 11, fy + 6, fx + 5, fy + 18);
  ctx.quadraticCurveTo(fx - 7, fy + 20, fx - 6, fy + 4);
  ctx.quadraticCurveTo(fx - 4, fy - 5, fx, fy - 12);
  ctx.fill();

  // company silhouettes along the ridge
  if (!drawTitle.parade) {
    drawTitle.parade = ROSTER.map((r, i) => {
      const u = makeUnit({
        name: r.name, cls: r.cls, side: 'player', x: i, y: 0, lord: r.lord, hair: r.hair, skin: r.skin,
      });
      u.id = 900 + i;
      return u;
    });
  }
  drawTitle.parade.forEach((u, i) => {
    drawUnit(ctx, u, 470 + i * 74, 668 - Math.abs(i - 3) * 5, 62, G.time, {});
  });

  text(ctx, 'EMBER BANNER', W / 2 + 90, 128, { size: 84, align: 'center', weight: 800, color: '#f7ecd2' });
  text(ctx, 'A turn-based tactics tale in three chapters', W / 2 + 90, 182,
    { size: 22, align: 'center', weight: 600, color: '#ffd9a8' });
  divider(ctx, W / 2 - 140, 212, 460);

  const bw = 400, bx2 = W / 2 + 90 - bw / 2;
  let y = 238;
  CHAPTERS.forEach((ch, i) => {
    const locked = i > G.unlocked;
    addButton(bx2, y, bw, 52, locked ? `Chapter ${i + 1} — locked` : ch.title,
      () => { initAudio(); sfx.confirm(); startChapter(i, false); G.screen = 'intro'; },
      { disabled: locked, size: 18 });
    y += 64;
  });
  addButton(bx2, y, 194, 48, `Difficulty: ${G.difficulty === 'hard' ? 'Hard' : 'Normal'}`,
    () => {
      G.difficulty = G.difficulty === 'hard' ? 'normal' : 'hard';
      store.set('difficulty', G.difficulty);
      sfx.select();
    }, { size: 16 });
  addButton(bx2 + 206, y, 194, 48, 'How to Play', () => { G.help = true; sfx.select(); }, { size: 16 });
  text(ctx, 'Mouse + keyboard · H help · M mute · add ?seed=123 to replay a battle',
    W / 2 + 90, y + 82, { size: 15, align: 'center', weight: 600, color: 'rgba(247,236,210,0.85)' });
}

function drawIntro() {
  drawBackdrop();
  drawBoard();
  ctx.fillStyle = 'rgba(12,8,5,0.62)';
  ctx.fillRect(0, 0, W, H);
  const ch = CHAPTERS[G.chapter];
  const w = 680, h = 400, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, ch.title, W / 2, y + 62, { size: 38, align: 'center', weight: 800, color: PAL.brassBright });
  divider(ctx, x + 90, y + 102, w - 180);
  ch.intro.forEach((line, i) => {
    text(ctx, line, W / 2, y + 142 + i * 34, { size: 20, align: 'center', weight: 600, color: PAL.cream });
  });
  chip(ctx, W / 2 - 150, y + 252, `Objective: ${ch.objective}`, PAL.teal);
  text(ctx, 'If Sera falls, the chapter is lost.', W / 2, y + 300,
    { size: 16, align: 'center', weight: 600, color: '#ffb0a0' });
  addButton(W / 2 - 130, y + 322, 260, 56, 'Begin Battle', () => {
    initAudio(); sfx.phase(); G.screen = 'battle';
    showBanner('Player Phase', `Turn 1 — ${ch.objective}`, PAL.tealBright);
  }, { size: 20 });
}

function drawEndScreen(victory) {
  drawBackdrop();
  drawBoard();
  ctx.fillStyle = victory ? 'rgba(16,26,18,0.48)' : 'rgba(30,10,8,0.58)';
  ctx.fillRect(0, 0, W, H);
  const w = 640, h = 440, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, victory ? 'VICTORY' : 'DEFEAT', W / 2, y + 64,
    { size: 54, align: 'center', weight: 800, color: victory ? '#8fe8a8' : '#ff9a8a' });
  text(ctx, CHAPTERS[G.chapter].title, W / 2, y + 112,
    { size: 19, align: 'center', weight: 700, color: PAL.brassBright });
  wrapText(ctx, G.result.line, W / 2, y + 150, w - 120, 27,
    { size: 19, align: 'center', weight: 600, color: PAL.cream });
  divider(ctx, x + 90, y + 196, w - 180);
  const rows = [
    ['Turns taken', G.result.turns],
    ['Foes defeated', G.result.kills],
    ['Heroes fallen', G.result.losses],
    ['Heals given', G.result.heals],
  ];
  rows.forEach(([label, value], i) => {
    const rx = x + 110 + (i % 2) * 250;
    const ry = y + 232 + Math.floor(i / 2) * 46;
    text(ctx, label, rx, ry, { size: 16, weight: 600, color: PAL.creamDim });
    text(ctx, String(value), rx + 170, ry, { size: 22, weight: 800, color: PAL.cream, align: 'right' });
  });
  const by = y + 340;
  if (victory && G.chapter < CHAPTERS.length - 1) {
    addButton(x + 60, by, 240, 56, 'Next Chapter', () => {
      sfx.confirm(); startChapter(G.chapter + 1, true); G.screen = 'intro';
    }, { size: 19 });
  } else if (victory) {
    text(ctx, 'The campaign is complete — the banner flies free.', W / 2, by - 22,
      { size: 17, align: 'center', weight: 700, color: '#8fe8a8' });
    addButton(x + 60, by, 240, 56, 'Play Again', () => {
      sfx.confirm(); startChapter(0, false); G.screen = 'intro';
    }, { size: 19 });
  } else {
    addButton(x + 60, by, 240, 56, 'Retry Chapter', () => {
      sfx.confirm(); startChapter(G.chapter, false); G.screen = 'intro';
    }, { size: 19 });
  }
  addButton(x + w - 300, by, 240, 56, 'Title Screen', () => {
    sfx.select(); G.screen = 'title';
  }, { size: 19 });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(10,6,4,0.72)';
  ctx.fillRect(0, 0, W, H);
  const w = 920, h = 600, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'How to Play', W / 2, y + 44, { size: 34, align: 'center', weight: 800, color: PAL.brassBright });
  const left = [
    ['Your turn', 'Click a hero: blue tiles are where they can move, red tiles are within weapon reach after moving. Click a tile, then choose Attack / Heal / Tonic / Wait. Esc undoes the move. Tab jumps to the next ready hero.'],
    ['Combat', 'The forecast shows damage, hit and crit for both sides before you commit. Faster units (Spd +4) strike twice. Crits deal triple damage. Bows strike at range 2–3 and cannot counter up close.'],
    ['Weapon triangle', 'Sword beats axe, axe beats lance, lance beats sword: +1 damage and +15 hit for the advantaged side. Tomes hit Resistance; steel hits Defense.'],
  ];
  const right = [
    ['Terrain', 'Forests and hills grant Def and avoid; hills extend bow/tome range by 1. Gates and villages heal 20% each turn. Rivers and walls block the grounded — fliers cross freely.'],
    ['Danger', 'Press D to paint every foe\'s threat range, or click a foe to see theirs alone. End Turn (E) hands over to the enemy AI: it hunts kills, keeps range with bows, and guards its ground.'],
    ['Campaign', 'Three chapters: rout, seize, and slay the Warden. Heroes gain EXP, level up, and carry their growth between chapters. If Sera falls, the chapter is lost. U undoes a Wait. F fast-forwards the enemy phase. M mutes.'],
  ];
  const col = (items, cx) => {
    let cy = y + 96;
    for (const [title, body] of items) {
      text(ctx, title, cx, cy, { size: 19, weight: 800, color: '#a8e6d8' });
      cy = wrapText(ctx, body, cx, cy + 28, 400, 23, { size: 15.5, weight: 500, color: PAL.cream }) + 18;
    }
  };
  col(left, x + 36);
  col(right, x + w / 2 + 16);
  addButton(W / 2 - 110, y + h - 72, 220, 50, 'Close (H)', () => { G.help = false; sfx.select(); }, { size: 18 });
}

function render() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  if (G.screen === 'title') {
    drawTitle();
  } else if (G.screen === 'intro') {
    drawIntro();
  } else if (G.screen === 'victory' || G.screen === 'defeat') {
    drawEndScreen(G.screen === 'victory');
  } else {
    drawBackdrop();
    drawBoard();
    drawTopBar();
    drawRightPanel();
    drawMenu();
    drawBottomBar();
    drawBanner();
    drawLevelUp();
  }
  if (G.help) drawHelp();
  ctx.restore();
}

// ---- Input --------------------------------------------------------------------

function toGameCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * W,
    y: (e.clientY - rect.top) / rect.height * H,
  };
}
function tileAtPoint(p) {
  const x = Math.floor((p.x - BX) / TILE);
  const y = Math.floor((p.y - BY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function cancel() {
  if (G.help) { G.help = false; return; }
  if (G.busy || G.screen !== 'battle') return;
  if (G.mode === 'forecast') { G.mode = 'target'; G.forecastTarget = null; sfx.cancel(); }
  else if (G.mode === 'target') { openMenu(G.selected); sfx.cancel(); }
  else if (G.mode === 'menu' && G.selected) {
    // undo the move, back to choosing a destination
    const u = G.selected;
    u.x = G.preMove.x; u.y = G.preMove.y; u.px = u.x; u.py = u.y;
    computeRanges(u);
    G.mode = 'move';
    sfx.cancel();
    say(`${u.name} steps back. Choose another tile, or Esc to deselect.`);
  } else if (G.mode === 'move') { deselect(); sfx.cancel(); }
}

async function boardClick(tile) {
  if (G.busy || G.phase !== 'player' || G.screen !== 'battle') return;
  const clicked = unitAt(G.units, tile.x, tile.y);
  if (G.mode === 'idle') {
    if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
    else if (clicked && clicked.side === 'player' && clicked.acted && G.undoWait === clicked) {
      clicked.acted = false;
      G.undoWait = null;
      selectUnit(clicked);
      say(`${clicked.name} shakes off the wait — act again.`);
    } else if (clicked) {
      G.inspected = clicked;
      sfx.cursor();
      say(clicked.side === 'enemy'
        ? `${clicked.name}: red tiles are its threat range.`
        : `${clicked.name} has already acted this turn.`);
    } else {
      G.inspected = null;
    }
    return;
  }
  if (G.mode === 'move' && G.selected) {
    const u = G.selected;
    if (tile.x === u.x && tile.y === u.y) { openMenu(u); sfx.select(); return; }
    const node = G.moveTiles.get(key(tile.x, tile.y));
    if (node) {
      G.busy = true;
      await animateMove(u, node.path);
      G.busy = false;
      openMenu(u);
      sfx.select();
    } else if (clicked && clicked.side === 'player' && !clicked.acted && clicked !== u) {
      selectUnit(clicked);
    } else {
      sfx.cancel();
    }
    return;
  }
  if ((G.mode === 'target' || G.mode === 'forecast') && clicked && G.targetList.includes(clicked)) {
    await confirmTarget(clicked);
    return;
  }
  if (G.mode === 'menu') cancel();
}

canvas.addEventListener('pointermove', (e) => {
  G.mouse = toGameCoords(e);
  const tile = tileAtPoint(G.mouse);
  if (tile) {
    if (tile.x !== G.hover.x || tile.y !== G.hover.y) {
      G.hover = tile;
      G.cursor = tile;
    }
  }
});
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  G.mouse = toGameCoords(e);
  if (e.button === 2) { cancel(); return; }
  // buttons first (topmost last drawn)
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (G.help) return;
  const tile = tileAtPoint(G.mouse);
  if (tile && G.screen === 'battle') {
    G.hover = tile;
    G.cursor = tile;
    boardClick(tile);
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); store.set('muted', isMuted()); return; }
  if (k === 'h') { G.help = !G.help; return; }
  if (G.help) { if (k === 'escape') G.help = false; return; }
  if (G.screen === 'intro' && (k === 'enter' || k === ' ')) {
    G.screen = 'battle';
    showBanner('Player Phase', `Turn 1 — ${CHAPTERS[G.chapter].objective}`, PAL.tealBright);
    return;
  }
  if (G.screen !== 'battle') return;
  if (k === 'escape') { cancel(); return; }
  if (k === 'd') { G.danger = !G.danger; sfx.select(); return; }
  if (k === 'f') { G.fast = !G.fast; say(G.fast ? 'Enemy phase fast-forward on.' : 'Enemy phase at normal speed.'); return; }
  if (k === 'e') { endPlayerTurn(); return; }
  if (k === 'u' && G.undoWait && !G.busy && G.phase === 'player') {
    const u = G.undoWait;
    u.acted = false;
    G.undoWait = null;
    selectUnit(u);
    return;
  }
  if (k === 'tab') {
    e.preventDefault();
    if (G.busy || G.phase !== 'player') return;
    const ready = heroes().filter((u) => !u.acted);
    if (!ready.length) { say('All heroes have acted — End Turn (E).'); return; }
    const idx = G.selected ? ready.indexOf(G.selected) : -1;
    const next = ready[(idx + 1) % ready.length];
    G.cursor = { x: next.x, y: next.y };
    G.hover = { x: next.x, y: next.y };
    selectUnit(next);
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0] };
  if (dirs[k]) {
    e.preventDefault();
    G.cursor = {
      x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dirs[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dirs[k][1])),
    };
    G.hover = { ...G.cursor };
    sfx.cursor();
    return;
  }
  if (k === 'enter' || k === ' ') {
    e.preventDefault();
    if (G.mode === 'menu' && G.menuItems[G.menuIndex]) { doMenuAction(G.menuItems[G.menuIndex].id); return; }
    if (G.mode === 'forecast' && G.forecastTarget) { confirmTarget(G.forecastTarget); return; }
    boardClick({ ...G.cursor });
    return;
  }
});

// ArrowRight conflicts with the D danger toggle only in letter form; arrows
// are handled by a second listener so 'd' stays the danger key.
window.addEventListener('keydown', (e) => {
  if (G.screen !== 'battle' || G.help) return;
  if (e.key === 'ArrowRight') {
    G.cursor = { x: Math.min(COLS - 1, G.cursor.x + 1), y: G.cursor.y };
    G.hover = { ...G.cursor };
    sfx.cursor();
  }
  if (G.mode === 'menu' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    G.menuIndex = (G.menuIndex + (e.key === 'ArrowDown' ? 1 : G.menuItems.length - 1)) % G.menuItems.length;
    sfx.cursor();
  }
});

// ---- Screenshot staging (?shot=...) -------------------------------------------
// Deterministic mid-battle tableaux so screenshots show the real game.

function place(u, x, y, hp) {
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== undefined) u.hp = hp;
}

function stageShot(name) {
  if (name === 'title') { G.screen = 'title'; G.unlocked = 2; return; }
  startChapter(name === 'chapter2' ? 1 : 0, false);
  G.screen = 'battle';
  const byName = (n) => G.units.find((u) => u.name === n);
  if (name === 'cover') {
    G.turn = 3;
    place(byName('Sera'), 6, 4, 21);
    place(byName('Bram'), 7, 6, 24);
    place(byName('Tilda'), 5, 2, 20);
    place(byName('Corin'), 5, 5, 16);
    place(byName('Mira'), 4, 4, 20);
    place(byName('Joss'), 6, 7, 19);
    const foesList = foes();
    place(foesList[0], 9, 2, 15);
    place(foesList[1], 9, 6, 24);
    place(foesList[2], 10, 5, 18);
    place(foesList[3], 10, 1, 23);
    place(foesList[4], 11, 4, 14);
    place(foesList[5], 11, 7, 19);
    place(foesList[6], 12, 5, 30);
    byName('Bram').acted = true;
    byName('Joss').acted = true;
    logEvent('Sera hits Bridge Soldier for 8.');
    logEvent('Tilda hits Toll Brigand for 9.');
    selectUnit(byName('Tilda'));
    G.hover = { x: 7, y: 2 };
    G.cursor = { x: 7, y: 2 };
    say('Tilda — blue tiles to move, red tiles in bow reach. The bridge is contested.');
  } else if (name === 'forecast') {
    G.turn = 2;
    place(byName('Sera'), 9, 6, 22);
    place(byName('Bram'), 8, 6, 26);
    place(byName('Tilda'), 6, 3, 20);
    place(byName('Corin'), 6, 6, 19);
    place(byName('Mira'), 5, 5, 20);
    place(byName('Joss'), 7, 7, 21);
    const foesList = foes();
    place(foesList[0], 10, 2, 24);
    place(foesList[1], 11, 7, 17);
    place(foesList[2], 10, 6, 15);
    place(foesList[3], 10, 1, 23);
    place(foesList[4], 12, 4, 20);
    place(foesList[5], 12, 8, 19);
    place(foesList[6], 12, 5, 30);
    selectUnit(byName('Sera'));
    G.preMove = { x: 9, y: 6 };
    G.targetKind = 'attack';
    G.targetList = targetsFrom(byName('Sera'), 'attack');
    G.forecastTarget = foesList[2];
    G.mode = 'forecast';
    G.hover = { x: 10, y: 6 };
    G.cursor = { x: 10, y: 6 };
    logEvent('Bram holds the south bridge.');
    say('Forecast ready — click the target again (or Strike!) to attack.');
  } else if (name === 'victory') {
    G.turn = 7;
    place(byName('Sera'), 2, 4, 17);
    place(byName('Bram'), 3, 6, 19);
    place(byName('Tilda'), 1, 2, 14);
    place(byName('Corin'), 2, 7, 12);
    place(byName('Mira'), 1, 5, 20);
    place(byName('Joss'), 3, 8, 15);
    for (const f of foes()) { f.alive = false; f.fade = 0; }
    G.stats = { kills: 7, losses: 0, heals: 3 };
    winChapter('The toll-takers scatter. Both bridges are free.');
    G.result.turns = 7;
  } else if (name === 'chapter2') {
    G.turn = 2;
    place(byName('Sera'), 5, 4, 24);
    place(byName('Wren'), 7, 2, 21);
    place(byName('Joss'), 5, 6, 20);
    G.danger = true;
    selectUnit(byName('Wren'));
    say('Wren flies over walls and rivers. Red tiles are the enemy threat range.');
  }
}

// ---- Main loop ------------------------------------------------------------------

function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(H * scale * dpr);
  canvas.style.width = `${Math.round(W * scale)}px`;
  canvas.style.height = `${Math.round(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  if (G.banner) G.banner.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 26);
  for (const u of G.units) u.flash = Math.max(0, u.flash - dt * 2.4);
  for (const p of G.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const f of G.floats) f.t += dt;
  G.floats = G.floats.filter((f) => f.t < f.life);
  for (const tw of [...G.tweens]) {
    tw.t += dt;
    const t = Math.min(1, tw.t / tw.dur);
    tw.fn(t);
    if (t >= 1) {
      G.tweens = G.tweens.filter((x) => x !== tw);
      tw.resolve();
    }
  }
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  render();
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else {
  startChapter(0, false);
  G.screen = 'title';
}
window.__game = G;
window.__startChapter = startChapter;
requestAnimationFrame(frame);
