// Upgrade cards. After every boss wave each player is dealt three cards and
// keeps one. Cards are either personal ("you": only the ship that picks it)
// or team-wide ("team": both ships, shared lives, enemies, score).
//
// Every effect is a plain number on ship.m (personal) or game.m (team) that
// game.js reads. To add a card, give it an apply() that nudges those numbers.
//
// Fields:
//   scope   'you' | 'team'
//   rarity  'common' | 'rare' | 'epic' | 'cursed'  (sets frame colour and odds)
//   icon    glyph key drawn by sprites.js glyph()
//   color   icon colour
//   max     how many times it can be taken (personal cards: per ship)
//   desc    what it does, in one short line with concrete numbers
//   soloDesc optional wording for single-player games (no "both ships")
//   cost    (cursed only) the catch, shown in red
//   can(g)  optional extra condition for it to be offered

import { PERM_KINDS, POWERUPS } from './powerups.js';

export const RARITY = {
  common: { label: 'Common', color: '#8a96c0', weight: 10 },
  rare: { label: 'Rare', color: '#5db8ff', weight: 5 },
  epic: { label: 'Epic', color: '#ffb13d', weight: 2 },
  cursed: { label: 'Cursed', color: '#ff4060', weight: 3 },
};

export const CATEGORY = {
  gun: 'Weapon',
  ability: 'Ability',
  defense: 'Defense',
  team: 'Teamwork',
  utility: 'Utility',
  risk: 'Risk',
};

export const CARDS = {
  /* ---------- weapon ---------- */
  hollow: {
    name: 'Hollow Point', cat: 'gun', scope: 'you', rarity: 'common', icon: 'dmg', color: '#ff7a5c', max: 3,
    desc: 'Your shots deal +30% damage.',
    apply: (g, s) => { s.m.dmg *= 1.3; },
  },
  trigger: {
    name: 'Hair Trigger', cat: 'gun', scope: 'you', rarity: 'common', icon: 'rate', color: '#ffd84a', max: 3,
    desc: 'You fire 25% faster.',
    apply: (g, s) => { s.m.rate *= 1.25; },
  },
  longbarrel: {
    name: 'Long Barrel', cat: 'gun', scope: 'you', rarity: 'common', icon: 'range', color: '#7dffb0', max: 1,
    desc: 'Your shots fly 30% faster and reach 60% farther.',
    apply: (g, s) => { s.m.shotSpd *= 1.3; s.m.range *= 1.6; },
  },
  splitter: {
    name: 'Splitter', cat: 'gun', scope: 'you', rarity: 'rare', icon: 'split', color: '#7dffb0', max: 1,
    desc: 'Shots that hit split into 2 shards (half damage each).',
    apply: (g, s) => { s.m.split = 1; },
  },
  ricochet: {
    name: 'Ricochet', cat: 'gun', scope: 'you', rarity: 'common', icon: 'bounce', color: '#5dffea', max: 1,
    desc: 'Your shots bounce off a wall once, then vanish at the next one.',
    apply: (g, s) => { s.m.bounce = 1; },
  },
  lucky: {
    name: 'Lucky Shot', cat: 'gun', scope: 'you', rarity: 'common', icon: 'crit', color: '#ffe066', max: 2,
    desc: '15% of your shots deal triple damage.',
    apply: (g, s) => { s.m.crit += 0.15; },
  },
  executioner: {
    name: 'Executioner', cat: 'gun', scope: 'you', rarity: 'rare', icon: 'skull', color: '#ff5d8f', max: 1,
    desc: 'Double damage to enemies under 35% health.',
    apply: (g, s) => { s.m.exec = 1; },
  },
  seeker: {
    name: 'Seeker Rounds', cat: 'gun', scope: 'you', rarity: 'rare', icon: 'seek', color: '#c79bff', max: 1,
    desc: 'Your shots curve toward nearby enemies.',
    apply: (g, s) => { s.m.seek = 1; },
  },
  sideguns: {
    name: 'Side Guns', cat: 'gun', scope: 'you', rarity: 'rare', icon: 'side', color: '#c9a2ff', max: 1,
    desc: 'Every other volley also fires left and right.',
    apply: (g, s) => { s.m.side = 1; },
  },
  rearguns: {
    name: 'Tail Gun', cat: 'gun', scope: 'you', rarity: 'common', icon: 'rear', color: '#c9a2ff', max: 1,
    desc: 'You also fire a shot straight behind you.',
    apply: (g, s) => { s.m.rear = 1; },
  },
  chain: {
    name: 'Chain Spark', cat: 'gun', scope: 'you', rarity: 'rare', icon: 'chain', color: '#9fe8ff', max: 2,
    desc: 'Your kills zap the closest enemy for 3 damage.',
    apply: (g, s) => { s.m.chain += 3; },
  },
  arsenal: {
    name: 'Arsenal', cat: 'gun', scope: 'you', rarity: 'epic', icon: 'arsenal', color: '#ffd84a', max: 2,
    desc: '+1 level to each permanent upgrade (Fire rate, Damage, Thrusters, Barrel).',
    can: (g, s) => PERM_KINDS.some((k) => s.perm[k] < POWERUPS[k].max),
    apply: (g, s) => { for (const k of PERM_KINDS) s.perm[k] = Math.min(POWERUPS[k].max, s.perm[k] + 1); },
  },
  giantslayer: {
    name: 'Giant Slayer', cat: 'gun', scope: 'team', rarity: 'common', icon: 'crown', color: '#ff3df0', max: 3,
    desc: 'Both ships deal +35% damage to bosses.', soloDesc: 'Deal +35% damage to bosses.',
    apply: (g) => { g.m.boss *= 1.35; },
  },

  /* ---------- abilities ---------- */
  quickdash: {
    name: 'Quick Dash', cat: 'ability', scope: 'you', rarity: 'common', icon: 'dash', color: '#5dffea', max: 2,
    desc: 'Dash recharges 35% faster.',
    apply: (g, s) => { s.m.dashCd *= 0.65; },
  },
  ram: {
    name: 'Battering Ram', cat: 'ability', scope: 'you', rarity: 'common', icon: 'ram', color: '#ff9a3d', max: 1,
    desc: 'Dash goes 40% farther and rams for triple damage.',
    apply: (g, s) => { s.m.ram *= 3; s.m.dashLen *= 1.4; },
  },
  shockstep: {
    name: 'Shockstep', cat: 'ability', scope: 'you', rarity: 'rare', icon: 'dashnova', color: '#9fe8ff', max: 1,
    desc: 'Every dash ends in a small nova blast.',
    apply: (g, s) => { s.m.dashNova = 1; },
  },
  bigbang: {
    name: 'Big Bang', cat: 'ability', scope: 'you', rarity: 'common', icon: 'nova', color: '#ffffff', max: 2,
    desc: 'Nova reaches 40% wider and hits twice as hard.',
    apply: (g, s) => { s.m.novaR *= 1.4; s.m.novaDmg *= 2; },
  },
  novabattery: {
    name: 'Nova Battery', cat: 'ability', scope: 'you', rarity: 'common', icon: 'battery', color: '#7dffb0', max: 2,
    desc: 'Nova recharges 35% faster.',
    apply: (g, s) => { s.m.novaCd *= 0.65; },
  },
  novaguard: {
    name: 'Nova Guard', cat: 'ability', scope: 'you', rarity: 'rare', icon: 'shield', color: '#6fc3ff', max: 1,
    desc: 'Using nova gives you a shield for 6 s.',
    can: (g, s) => !s.m.noShield,
    apply: (g, s) => { s.m.novaShield = 6; },
  },
  afterburner: {
    name: 'Afterburner', cat: 'ability', scope: 'you', rarity: 'common', icon: 'speed', color: '#5dffea', max: 2,
    desc: 'You move 15% faster.',
    apply: (g, s) => { s.m.speed *= 1.15; },
  },

  /* ---------- defense ---------- */
  spareparts: {
    name: 'Spare Parts', cat: 'defense', scope: 'team', rarity: 'common', icon: 'heart', color: '#ff5d8f', max: 99,
    desc: '+2 shared lives right now.',
    can: (g) => g.lives < g.maxLives,
    apply: (g) => { g.lives = Math.min(g.maxLives, g.lives + 2); },
  },
  bulwark: {
    name: 'Bulwark', cat: 'defense', scope: 'team', rarity: 'rare', icon: 'heartplus', color: '#ff5d8f', max: 2,
    desc: 'Max lives +3, and +1 life now.',
    apply: (g) => { g.maxLives += 3; g.lives++; },
  },
  aegis: {
    name: 'Aegis', cat: 'defense', scope: 'you', rarity: 'epic', icon: 'regen', color: '#6fc3ff', max: 2,
    desc: 'Shield now. It regrows 20 s after it breaks (11 s at level 2).',
    can: (g, s) => !s.m.noShield,
    apply: (g, s) => { s.m.regen = s.m.regen ? 11 : 20; s.temp.shield = Infinity; },
  },
  laststand: {
    name: 'Last Stand', cat: 'defense', scope: 'team', rarity: 'epic', icon: 'laststand', color: '#ffffff', max: 2,
    desc: 'Once: the hit that would end the run wipes the screen of bullets and leaves you on 1 life instead.',
    apply: (g) => { g.m.lastStand++; },
  },

  /* ---------- utility ---------- */
  overcharge: {
    name: 'Overcharge', cat: 'utility', scope: 'you', rarity: 'common', icon: 'clock', color: '#ffe066', max: 2,
    desc: 'Timed power-ups you grab last 60% longer.',
    apply: (g, s) => { s.m.buffDur *= 1.6; },
  },
  magnet: {
    name: 'Tractor Beam', cat: 'utility', scope: 'team', rarity: 'common', icon: 'magnet', color: '#c79bff', max: 1,
    desc: 'Pickups fly to you from 3× farther and last twice as long.',
    apply: (g) => { g.m.magnet = 1; },
  },
  scavenger: {
    name: 'Scavenger', cat: 'utility', scope: 'team', rarity: 'common', icon: 'scav', color: '#ffd84a', max: 2,
    desc: 'Enemies drop power-ups 50% more often.',
    apply: (g) => { g.m.drop *= 1.5; },
  },

  /* ---------- teamwork ---------- */
  wingmen: {
    name: 'Wingmen', cat: 'team', scope: 'team', rarity: 'rare', icon: 'buddy', color: '#ffffff', max: 1,
    desc: 'While your ships are close together, both fire 35% faster.',
    apply: (g) => { g.m.buddy = 1; },
  },
  crossfire: {
    name: 'Crossfire', cat: 'team', scope: 'team', rarity: 'rare', icon: 'cross', color: '#ffffff', max: 1,
    desc: 'Enemies hit by both ships within 1 s take +60% damage.',
    apply: (g) => { g.m.crossfire = 1; },
  },
  tether: {
    name: 'Soul Tether', cat: 'team', scope: 'team', rarity: 'epic', icon: 'tether', color: '#ffffff', max: 1,
    desc: 'A weak link beam always joins your ships (35% of Link beam damage).',
    apply: (g) => { g.m.tether = 1; },
  },
  supercharge: {
    name: 'Supercharged Link', cat: 'team', scope: 'team', rarity: 'common', icon: 'link', color: '#ffffff', max: 2,
    desc: 'Link beam pickups last twice as long and burn 50% hotter.',
    apply: (g) => { g.m.linkDur *= 2; g.m.linkDmg *= 1.5; },
  },
  relay: {
    name: 'Relay', cat: 'team', scope: 'team', rarity: 'rare', icon: 'relay', color: '#ffffff', max: 1,
    desc: 'When either of you uses an ability, the other\'s cooldowns drop by 2 s.',
    apply: (g) => { g.m.relay = 2; },
  },

  /* ---------- cursed: strong upside, real downside ---------- */
  bloodpact: {
    name: 'Blood Pact', cat: 'risk', scope: 'team', rarity: 'cursed', icon: 'blood', color: '#ff4060', max: 2,
    desc: 'Both ships deal +40% damage.', soloDesc: 'Deal +40% damage.', cost: 'Lose 1 life now.',
    can: (g) => g.lives > 1,
    apply: (g) => { g.lives--; for (const s of g.ships) s.m.dmg *= 1.4; },
  },
  overclock: {
    name: 'Overclock', cat: 'risk', scope: 'team', rarity: 'cursed', icon: 'gauge', color: '#ff4060', max: 2,
    desc: 'Both ships fire 30% faster.', soloDesc: 'Fire 30% faster.', cost: 'Enemies move and attack 12% faster.',
    apply: (g) => { for (const s of g.ships) s.m.rate *= 1.3; g.m.espd *= 1.12; },
  },
  highstakes: {
    name: 'High Stakes', cat: 'risk', scope: 'team', rarity: 'cursed', icon: 'dice', color: '#ff4060', max: 2,
    desc: 'All score ×1.5 for the rest of the run.', cost: 'Enemies have +25% health.',
    apply: (g) => { g.m.score *= 1.5; g.m.ehp *= 1.25; },
  },
  glass: {
    name: 'Glass Cannon', cat: 'risk', scope: 'you', rarity: 'cursed', icon: 'glass', color: '#ff4060', max: 1,
    desc: 'Your shots deal +80% damage.', cost: 'You can no longer hold shields.',
    can: (g, s) => !s.cards.includes('aegis') && !s.cards.includes('novaguard'),
    apply: (g, s) => { s.m.dmg *= 1.8; s.m.noShield = 1; s.m.regen = 0; s.temp.shield = 0; },
  },
};

export function shipMods() {
  return {
    dmg: 1, rate: 1, shotSpd: 1, range: 1, split: 0, bounce: 0, crit: 0, exec: 0, seek: 0, side: 0, rear: 0, chain: 0,
    dashCd: 1, dashLen: 1, ram: 1, dashNova: 0, novaR: 1, novaDmg: 1, novaCd: 1, novaShield: 0, speed: 1,
    regen: 0, buffDur: 1, noShield: 0,
  };
}

export function teamMods() {
  return {
    boss: 1, lastStand: 0, magnet: 0, drop: 1, buddy: 0, crossfire: 0, tether: 0, linkDur: 1, linkDmg: 1, relay: 0,
    espd: 1, score: 1, ehp: 1,
  };
}

// How many times a card has been taken that counts toward its cap for ship s.
export function owned(g, s, id) {
  const C = CARDS[id];
  const ships = C.scope === 'team' ? g.ships : [s];
  let n = 0;
  for (const sh of ships) for (const c of sh.cards) if (c === id) n++;
  return n;
}

function available(g, s, id) {
  const C = CARDS[id];
  if (g.solo && C.cat === 'team') return false; // teamwork cards need a partner
  return owned(g, s, id) < C.max && (!C.can || C.can(g, s));
}

// Deal three cards to each ship. The two hands never share a card, so the
// pair always sees six different options between them.
export function dealHands(g) {
  const taken = new Set();
  return g.ships.map((s) => {
    const hand = [];
    for (let k = 0; k < 3; k++) {
      let pool = Object.keys(CARDS).filter((id) => !taken.has(id) && !hand.includes(id) && available(g, s, id));
      // A small pool (late in a long run) may need to repeat the partner's cards.
      if (!pool.length) pool = Object.keys(CARDS).filter((id) => !hand.includes(id) && available(g, s, id));
      if (!pool.length) break;
      // Never more than one cursed card per hand.
      if (hand.some((id) => CARDS[id].rarity === 'cursed')) {
        const clean = pool.filter((id) => CARDS[id].rarity !== 'cursed');
        if (clean.length) pool = clean;
      }
      let total = 0;
      for (const id of pool) total += RARITY[CARDS[id].rarity].weight;
      let r = Math.random() * total, pick = pool[pool.length - 1];
      for (const id of pool) {
        r -= RARITY[CARDS[id].rarity].weight;
        if (r <= 0) { pick = id; break; }
      }
      hand.push(pick);
      taken.add(pick);
    }
    return hand;
  });
}

export function applyCard(g, s, id) {
  s.cards.push(id);
  CARDS[id].apply(g, s);
}
