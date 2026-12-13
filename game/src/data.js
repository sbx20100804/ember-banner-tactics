// Ember Banner — static game data: terrain, weapons, classes, chapters.
// Everything here is original: names, maps and numbers were made for this game.

export const COLS = 14;
export const ROWS = 10;

// Terrain: move cost (Infinity = impassable on foot), defense added to the
// unit standing there, avoid (hit% subtracted from attackers), heal at the
// start of the owner's phase, and whether ranged weapons gain +1 max range.
export const TERRAIN = {
  '.': { name: 'Plain',   cost: 1,        def: 0, avoid: 0,  heal: 0,    blurb: 'Open ground.' },
  '=': { name: 'Road',    cost: 1,        def: 0, avoid: 0,  heal: 0,    blurb: 'Easy marching.' },
  F:   { name: 'Forest',  cost: 2,        def: 2, avoid: 20, heal: 0,    blurb: 'Cover: +2 Def, +20 avoid. Slow to cross.' },
  H:   { name: 'Hill',    cost: 2,        def: 3, avoid: 15, heal: 0,    blurb: 'High ground: +3 Def, +15 avoid, +1 bow/tome range.' },
  '~': { name: 'River',   cost: Infinity, def: 0, avoid: 0,  heal: 0,    blurb: 'Too deep to ford. Fliers cross freely.' },
  B:   { name: 'Bridge',  cost: 1,        def: 0, avoid: 0,  heal: 0,    blurb: 'A narrow crossing. Hold it well.' },
  '#': { name: 'Wall',    cost: Infinity, def: 0, avoid: 0,  heal: 0,    blurb: 'Solid stone. Only fliers pass over.' },
  G:   { name: 'Gate',    cost: 1,        def: 3, avoid: 20, heal: 0.2,  blurb: 'Fortified: +3 Def, +20 avoid, heals 20% each turn.' },
  V:   { name: 'Village', cost: 1,        def: 2, avoid: 10, heal: 0.2,  blurb: 'Shelter: +2 Def, +10 avoid, heals 20% each turn.' },
};

// Weapon triangle: sword beats axe, axe beats lance, lance beats sword.
// The advantaged side gains +1 damage and +15 hit.
export const TRIANGLE = { sword: 'axe', axe: 'lance', lance: 'sword' };

export const WEAPONS = {
  emberbrand: { name: 'Emberbrand', type: 'sword', mt: 7, hit: 90, crit: 10, range: [1, 1] },
  ironSword:  { name: 'Iron Sword', type: 'sword', mt: 5, hit: 90, crit: 0,  range: [1, 1] },
  ironLance:  { name: 'Iron Lance', type: 'lance', mt: 6, hit: 85, crit: 0,  range: [1, 1] },
  steelLance: { name: 'Steel Lance', type: 'lance', mt: 8, hit: 78, crit: 0, range: [1, 1] },
  ironAxe:    { name: 'Iron Axe',   type: 'axe',   mt: 7, hit: 75, crit: 0,  range: [1, 1] },
  steelAxe:   { name: 'Steel Axe',  type: 'axe',   mt: 9, hit: 68, crit: 0,  range: [1, 1] },
  shortBow:   { name: 'Short Bow',  type: 'bow',   mt: 5, hit: 88, crit: 0,  range: [2, 3] },
  longBow:    { name: 'Long Bow',   type: 'bow',   mt: 7, hit: 80, crit: 5,  range: [2, 3] },
  flameTome:  { name: 'Flame Tome', type: 'tome',  mt: 6, hit: 88, crit: 0,  range: [1, 2], magic: true },
  galeTome:   { name: 'Gale Tome',  type: 'tome',  mt: 5, hit: 95, crit: 10, range: [1, 2], magic: true },
  hexTome:    { name: 'Hex Tome',   type: 'tome',  mt: 7, hit: 82, crit: 5,  range: [1, 2], magic: true },
  mendStaff:  { name: 'Mend Staff', type: 'staff', mt: 0, hit: 100, crit: 0, range: [1, 2], heal: true },
  wardenMaul: { name: 'Ashen Maul', type: 'axe',   mt: 11, hit: 72, crit: 10, range: [1, 1] },
};

// Class bases at level 1 plus growth rates (%) used on level-up.
// str doubles as magic for tome users. `fly` ignores terrain cost.
export const CLASSES = {
  banneret: { label: 'Banneret', weapon: 'emberbrand', mov: 5,
    base: { hp: 27, str: 9, skl: 9, spd: 9, def: 8, res: 6 },
    growth: { hp: 80, str: 55, skl: 60, spd: 55, def: 45, res: 40 } },
  knight: { label: 'Knight', weapon: 'ironLance', mov: 4, armor: true,
    base: { hp: 31, str: 9, skl: 6, spd: 4, def: 13, res: 4 },
    growth: { hp: 90, str: 50, skl: 40, spd: 25, def: 65, res: 25 } },
  archer: { label: 'Archer', weapon: 'shortBow', mov: 5,
    base: { hp: 22, str: 9, skl: 11, spd: 9, def: 6, res: 5 },
    growth: { hp: 70, str: 55, skl: 70, spd: 55, def: 35, res: 30 } },
  mage: { label: 'Mage', weapon: 'flameTome', mov: 5,
    base: { hp: 21, str: 11, skl: 9, spd: 8, def: 5, res: 10 },
    growth: { hp: 60, str: 65, skl: 55, spd: 50, def: 25, res: 60 } },
  cleric: { label: 'Cleric', weapon: 'mendStaff', mov: 5,
    base: { hp: 22, str: 10, skl: 8, spd: 9, def: 5, res: 12 },
    growth: { hp: 65, str: 60, skl: 50, spd: 55, def: 25, res: 70 } },
  rider: { label: 'Rider', weapon: 'ironLance', mov: 7, mounted: true,
    base: { hp: 26, str: 9, skl: 8, spd: 10, def: 8, res: 6 },
    growth: { hp: 80, str: 50, skl: 55, spd: 60, def: 40, res: 35 } },
  pegasus: { label: 'Pegasus Knight', weapon: 'ironLance', mov: 7, fly: true, mounted: true,
    base: { hp: 23, str: 8, skl: 10, spd: 12, def: 6, res: 10 },
    growth: { hp: 70, str: 45, skl: 65, spd: 70, def: 30, res: 55 } },
  brigand: { label: 'Brigand', weapon: 'ironAxe', mov: 5,
    base: { hp: 24, str: 8, skl: 5, spd: 6, def: 5, res: 2 },
    growth: { hp: 85, str: 55, skl: 35, spd: 40, def: 40, res: 20 } },
  soldier: { label: 'Soldier', weapon: 'ironLance', mov: 5,
    base: { hp: 23, str: 8, skl: 7, spd: 7, def: 7, res: 3 },
    growth: { hp: 80, str: 50, skl: 50, spd: 45, def: 45, res: 25 } },
  bowman: { label: 'Bowman', weapon: 'shortBow', mov: 5,
    base: { hp: 20, str: 7, skl: 9, spd: 8, def: 4, res: 3 },
    growth: { hp: 70, str: 50, skl: 60, spd: 50, def: 30, res: 25 } },
  hexer: { label: 'Hexer', weapon: 'hexTome', mov: 5,
    base: { hp: 19, str: 8, skl: 8, spd: 7, def: 3, res: 8 },
    growth: { hp: 60, str: 60, skl: 50, spd: 45, def: 20, res: 55 } },
  armor: { label: 'Armor', weapon: 'steelLance', mov: 4, armor: true,
    base: { hp: 28, str: 9, skl: 5, spd: 3, def: 11, res: 2 },
    growth: { hp: 90, str: 55, skl: 35, spd: 20, def: 65, res: 20 } },
  wyvern: { label: 'Wyvern Rider', weapon: 'steelAxe', mov: 7, fly: true, mounted: true,
    base: { hp: 24, str: 9, skl: 7, spd: 8, def: 8, res: 3 },
    growth: { hp: 85, str: 60, skl: 45, spd: 45, def: 50, res: 20 } },
  warden: { label: 'Ashen Warden', weapon: 'wardenMaul', mov: 5, armor: true,
    base: { hp: 30, str: 11, skl: 9, spd: 7, def: 10, res: 6 },
    growth: { hp: 90, str: 60, skl: 50, spd: 40, def: 60, res: 40 } },
};

// The player's company. `join` is the first chapter each hero fights in;
// levels and stats carry across the campaign.
export const ROSTER = [
  { id: 'sera',  name: 'Sera',  cls: 'banneret', join: 0, lord: true, hair: '#c94f30', skin: '#f2c49b' },
  { id: 'bram',  name: 'Bram',  cls: 'knight',   join: 0, hair: '#5a4632', skin: '#e8b088' },
  { id: 'tilda', name: 'Tilda', cls: 'archer',   join: 0, hair: '#2e6f5e', skin: '#f6d3ae' },
  { id: 'corin', name: 'Corin', cls: 'mage',     join: 0, hair: '#3b4a8f', skin: '#eec39e' },
  { id: 'mira',  name: 'Mira',  cls: 'cleric',   join: 0, hair: '#e8dcc0', skin: '#f6d3ae' },
  { id: 'joss',  name: 'Joss',  cls: 'rider',    join: 0, hair: '#7a4a21', skin: '#c98a5e' },
  { id: 'wren',  name: 'Wren',  cls: 'pegasus',  join: 1, hair: '#8f5fb8', skin: '#f2c49b' },
];

// Chapters. Map rows are COLS wide, ROWS tall, using TERRAIN keys.
// deploy: roster id -> [x, y]. foes: [name, class, x, y, level, ai, weapon?]
// ai: 'chase' hunts the company, 'guard' holds position until a hero is in
// reach, 'boss' guards and never leaves its tile unless it can strike.
export const CHAPTERS = [
  {
    title: 'Chapter 1 — The Ember Ford',
    objective: 'Rout the toll-takers',
    kind: 'rout',
    intro: [
      'The river road is the only way north, and Hob\'s toll-takers',
      'have seized both bridges. Sera raises the ember banner:',
      'no toll will be paid in coin or blood today.',
    ],
    map: [
      '..FF....~~....',
      '.F....H.~~.F..',
      '....FF..BB..F.',
      '..H.....~~....',
      '.....FF.~~.H..',
      '.F......~~....',
      '....==..BB..F.',
      '..F.==..~~....',
      '....==.F~~.H..',
      '..FF....~~..V.',
    ],
    deploy: { sera: [2, 4], bram: [3, 5], tilda: [1, 3], corin: [2, 6], mira: [1, 5], joss: [3, 7] },
    foes: [
      ['Toll Brigand', 'brigand', 10, 2, 1, 'chase'],
      ['Toll Brigand', 'brigand', 11, 6, 1, 'chase'],
      ['Bridge Soldier', 'soldier', 10, 6, 1, 'guard'],
      ['Bridge Soldier', 'soldier', 10, 1, 1, 'guard'],
      ['Ford Bowman', 'bowman', 12, 4, 1, 'guard'],
      ['Hexer', 'hexer', 12, 8, 1, 'chase'],
      ['Hob the Toll-Taker', 'brigand', 12, 5, 3, 'boss', 'steelAxe'],
    ],
    reinforcements: [],
  },
  {
    title: 'Chapter 2 — Gate of Cinders',
    objective: 'Sera must seize the gate',
    kind: 'seize',
    intro: [
      'Captain Vess holds the cinder gate, the last pass before',
      'the Ashen Court. Wren joins on pegasus wing — walls mean',
      'little to her. Break the line and take the gate.',
    ],
    map: [
      '..FF..H..#....',
      '.F.....F.#.F..',
      '....==...#....',
      '..H.==.F.G....',
      '.....==..#..F.',
      '.F...==..#....',
      '....==.H.#.V..',
      '..FF.....#....',
      '.....F...#..H.',
      '..H....F.#....',
    ],
    deploy: { sera: [2, 4], bram: [3, 5], tilda: [1, 3], corin: [2, 6], mira: [1, 5], joss: [3, 7], wren: [2, 2] },
    foes: [
      ['Gate Soldier', 'soldier', 7, 3, 2, 'guard'],
      ['Gate Soldier', 'soldier', 7, 5, 2, 'guard'],
      ['Road Brigand', 'brigand', 6, 7, 2, 'chase'],
      ['Road Brigand', 'brigand', 5, 1, 2, 'chase'],
      ['Wall Bowman', 'bowman', 10, 2, 3, 'guard'],
      ['Wall Bowman', 'bowman', 10, 7, 3, 'guard'],
      ['Hexer', 'hexer', 11, 4, 3, 'guard'],
      ['Gate Armor', 'armor', 9, 3, 4, 'boss'],
      ['Captain Vess', 'soldier', 11, 3, 5, 'boss', 'steelLance'],
    ],
    reinforcements: [
      { turn: 4, foes: [['Road Brigand', 'brigand', 0, 0, 2, 'chase'], ['Road Brigand', 'brigand', 0, 9, 2, 'chase']] },
    ],
  },
  {
    title: 'Chapter 3 — The Ashen Court',
    objective: 'Defeat the Ashen Warden',
    kind: 'boss',
    intro: [
      'Beyond the gate, the Warden waits in his ash-grey court,',
      'maul in hand, wyverns circling above the pillars.',
      'End his toll on the north road — for good.',
    ],
    map: [
      '.F....##....F.',
      '....F....F....',
      '..H...==...H..',
      '.....====.....',
      '.F..==GG==..F.',
      '....==GG==....',
      '..H...==...H..',
      '....F....F....',
      '.F....##....F.',
      '......==......',
    ],
    deploy: { sera: [2, 4], bram: [3, 5], tilda: [1, 3], corin: [2, 6], mira: [1, 5], joss: [3, 7], wren: [2, 2] },
    foes: [
      ['Court Soldier', 'soldier', 5, 3, 4, 'guard'],
      ['Court Soldier', 'soldier', 5, 6, 4, 'guard'],
      ['Court Bowman', 'bowman', 9, 2, 4, 'guard'],
      ['Court Bowman', 'bowman', 9, 7, 4, 'guard'],
      ['Hexer', 'hexer', 10, 4, 5, 'guard'],
      ['Court Armor', 'armor', 7, 4, 4, 'guard'],
      ['Wyvern Rider', 'wyvern', 11, 1, 5, 'chase'],
      ['Wyvern Rider', 'wyvern', 11, 8, 5, 'chase'],
      ['The Ashen Warden', 'warden', 7, 5, 7, 'boss'],
    ],
    reinforcements: [
      { turn: 3, foes: [['Court Brigand', 'brigand', 13, 0, 4, 'chase'], ['Court Brigand', 'brigand', 13, 9, 4, 'chase']] },
      { turn: 5, foes: [['Court Brigand', 'brigand', 13, 4, 4, 'chase']] },
    ],
  },
];

for (const ch of CHAPTERS) {
  if (ch.map.length !== ROWS || ch.map.some((r) => r.length !== COLS)) {
    throw new Error(`chapter map must be ${COLS}x${ROWS}: ${ch.title}`);
  }
}
