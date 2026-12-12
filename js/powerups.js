// cls: temp = timed buff for the ship that grabs it
//      perm = lasts the rest of the run for the ship that grabs it
//      shared = affects the whole team
export const POWERUPS = {
  spread: { cls: 'temp', name: 'Spread', color: '#7dffb0', dur: 10, desc: 'Every shot becomes a three-way fan.' },
  rapid: { cls: 'temp', name: 'Overdrive', color: '#ffe066', dur: 10, desc: 'Fire 80% faster.' },
  pierce: { cls: 'temp', name: 'Piercer', color: '#c79bff', dur: 10, desc: 'Shots pass through enemies and keep going.' },
  shield: { cls: 'temp', name: 'Shield', color: '#6fc3ff', dur: 15, desc: 'A bubble that absorbs the next hit.' },
  link: { cls: 'shared', name: 'Link beam', color: '#ffffff', dur: 8, desc: 'An energy beam joins both ships. It burns enemies and blocks bullets that cross it.' },
  heart: { cls: 'shared', name: 'Extra life', color: '#ff5d8f', desc: 'One more shared life, up to 9.' },
  rate: { cls: 'perm', name: 'Fire rate', max: 5, color: '#ffd84a', desc: '+15% fire rate per level.' },
  dmg: { cls: 'perm', name: 'Damage', max: 5, color: '#ff7a5c', desc: '+35% shot and ram damage per level.' },
  speed: { cls: 'perm', name: 'Thrusters', max: 5, color: '#5dffea', desc: '+12% move speed per level.' },
  barrel: { cls: 'perm', name: 'Extra barrel', max: 5, color: '#c9a2ff', desc: 'Adds a parallel stream of shots.' },
};

export const TEMP_KINDS = ['spread', 'rapid', 'pierce', 'shield'];
export const PERM_KINDS = ['rate', 'dmg', 'speed', 'barrel'];
