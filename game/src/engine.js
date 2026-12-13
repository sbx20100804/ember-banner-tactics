// Ember Banner — battle rules: movement, combat maths, experience and the
// enemy AI. Pure logic over plain unit objects; main.js owns animation.

import { COLS, ROWS, TERRAIN, WEAPONS, CLASSES, TRIANGLE } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;

export function makeUnit({ name, cls, side, x, y, level = 1, weapon, ai, lord, hair, skin, hard }) {
  const c = CLASSES[cls];
  const u = {
    id: nextId++, name, cls, side, x, y, level, ai: ai || 'chase',
    lord: !!lord, boss: ai === 'boss',
    hair: hair || '#4a3826', skin: skin || '#eec39e',
    weapon: WEAPONS[weapon || c.weapon],
    mov: c.mov, fly: !!c.fly, armor: !!c.armor, mounted: !!c.mounted,
    exp: 0, acted: false, alive: true, tonics: side === 'player' ? 2 : 0,
    px: x, py: y, // painted position (tiles, fractional while animating)
    flash: 0, lungeX: 0, lungeY: 0, fade: 1,
  };
  for (const s of ['hp', 'str', 'skl', 'spd', 'def', 'res']) u[s] = c.base[s];
  // Levels above 1 apply expected growth deterministically, so a foe of a
  // given level is identical every run (heroes roll real growths in play).
  for (const s of ['hp', 'str', 'skl', 'spd', 'def', 'res']) {
    u[s] += Math.floor(((level - 1) * c.growth[s]) / 100);
  }
  if (hard && side === 'enemy') { u.str += 1; u.hp += 2; }
  u.maxhp = u.hp;
  return u;
}

export function terrainAt(map, x, y) {
  return TERRAIN[map[y][x]];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

function stepCost(map, unit, x, y) {
  if (unit.fly) return 1;
  return terrainAt(map, x, y).cost;
}

// Dijkstra over the grid. Allies may be passed through but not stopped on;
// enemies block outright. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
export function moveRange(map, units, unit) {
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  const best = new Map([[key(unit.x, unit.y), start]]);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const occ = unitAt(units, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + stepCost(map, unit, x, y);
      if (cost > unit.mov) continue;
      const k = key(x, y);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x, y, cost, path: [...cur.path, { x, y }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Cannot end the move on an occupied tile (own start tile excepted).
  for (const [k, node] of [...best]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Weapon reach from a tile; hills extend bow/tome max range by 1.
export function weaponRangeAt(map, unit, x, y) {
  const [lo, hi] = unit.weapon.range;
  const bonus = hi >= 2 && map[y][x] === 'H' ? 1 : 0;
  return [lo, hi + bonus];
}

export function tilesInRange(map, unit, x, y) {
  const [lo, hi] = weaponRangeAt(map, unit, x, y);
  const out = [];
  for (let ty = Math.max(0, y - hi); ty <= Math.min(ROWS - 1, y + hi); ty++) {
    for (let tx = Math.max(0, x - hi); tx <= Math.min(COLS - 1, x + hi); tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

// Every tile `unit` could attack after moving (its full threat).
export function threatTiles(map, units, unit) {
  const set = new Set();
  if (unit.weapon.heal) return set;
  for (const node of moveRange(map, units, unit).values()) {
    for (const t of tilesInRange(map, unit, node.x, node.y)) set.add(key(t.x, t.y));
  }
  return set;
}

export function triangleBonus(att, def) {
  if (TRIANGLE[att.weapon.type] === def.weapon.type) return 1;
  if (TRIANGLE[def.weapon.type] === att.weapon.type) return -1;
  return 0;
}

// One side's strike numbers against the other, standing on given tiles.
export function strike(map, att, def, attTile, defTile) {
  const tri = triangleBonus(att, def);
  const terr = terrainAt(map, defTile.x, defTile.y);
  const guard = att.weapon.magic ? def.res : def.def + (att.weapon.magic ? 0 : terr.def);
  const dmg = Math.max(0, att.str + att.weapon.mt + tri - guard);
  const hit = Math.max(0, Math.min(100,
    att.weapon.hit + att.skl * 2 + tri * 15 - (def.spd * 2 + terr.avoid)));
  const crit = Math.max(0, Math.min(60, Math.floor(att.skl / 2) + att.weapon.crit));
  const strikes = att.spd - def.spd >= 4 ? 2 : 1;
  return { dmg, hit, crit, strikes };
}

export function canCounter(map, def, att, defTile, attTile) {
  if (def.weapon.heal) return false;
  const [lo, hi] = weaponRangeAt(map, def, defTile.x, defTile.y);
  const d = Math.abs(attTile.x - defTile.x) + Math.abs(attTile.y - defTile.y);
  return d >= lo && d <= hi;
}

// Full forecast for att (on attTile) attacking def (on defTile).
export function forecast(map, att, def, attTile, defTile) {
  const a = strike(map, att, def, attTile, defTile);
  const counter = canCounter(map, def, att, defTile, attTile)
    ? strike(map, def, att, defTile, attTile) : null;
  return { att: a, def: counter };
}

export function healAmount(unit) {
  return 10 + Math.floor(unit.str / 2);
}

export function expFor(att, def, killed) {
  const base = killed ? 34 : 11;
  return Math.max(1, Math.min(60, base + (def.level - att.level) * 3));
}

// ---- Enemy AI ------------------------------------------------------------
// Returns { path, target } — where to move and whom to attack (target may be
// null for a pure advance). Scoring favours kills, expected damage, safe
// terrain, and not eating a counter; archers/hexers prefer to keep range.
export function planEnemy(map, units, unit) {
  const heroes = units.filter((u) => u.alive && u.side !== unit.side);
  if (!heroes.length) return { path: [{ x: unit.x, y: unit.y }], target: null };
  const range = moveRange(map, units, unit);

  if (unit.ai !== 'boss' || true) {
    let best = null;
    for (const node of range.values()) {
      if (unit.ai === 'boss' && (node.x !== unit.x || node.y !== unit.y)) {
        // Bosses only shift if the destination still lets them strike; the
        // scoring below handles that — but never let a boss wander off.
        if (!heroes.some((h) => {
          const [lo, hi] = weaponRangeAt(map, unit, node.x, node.y);
          const d = Math.abs(h.x - node.x) + Math.abs(h.y - node.y);
          return d >= lo && d <= hi;
        })) continue;
      }
      for (const hero of heroes) {
        const [lo, hi] = weaponRangeAt(map, unit, node.x, node.y);
        const d = Math.abs(hero.x - node.x) + Math.abs(hero.y - node.y);
        if (d < lo || d > hi) continue;
        const f = forecast(map, unit, hero, node, hero);
        const expected = f.att.dmg * f.att.strikes * f.att.hit / 100;
        let score = expected * 10;
        if (f.att.dmg * f.att.strikes >= hero.hp) score += 400; // kill
        if (hero.lord) score += 60;
        if (hero.hp <= 8) score += 50; // finish the wounded
        const terr = terrainAt(map, node.x, node.y);
        score += terr.def * 6 + terr.avoid * 0.4;
        if (f.def) score -= f.def.dmg * f.def.strikes * f.def.hit / 100 * 7;
        if (unit.weapon.range[0] >= 2 && d === 2) score += 8; // keep distance
        score -= node.cost * 0.5;
        if (!best || score > best.score) best = { score, node, target: hero };
      }
    }
    if (best) return { path: best.node.path, target: best.target };
  }

  if (unit.ai === 'guard' || unit.ai === 'boss') {
    return { path: [{ x: unit.x, y: unit.y }], target: null };
  }

  // Advance: end as close as possible to the nearest hero (by remaining
  // path distance), preferring defensive ground on ties.
  let best = null;
  for (const node of range.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
    const terr = terrainAt(map, node.x, node.y);
    const score = -nearest * 10 + terr.def * 3 + terr.avoid * 0.2 - node.cost * 0.1;
    if (!best || score > best.score) best = { score, node };
  }
  return { path: best.node.path, target: null };
}
