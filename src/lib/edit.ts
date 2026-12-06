import { abilitiesOf, abilityName, baseStats, formCount, gameName, genderRatio, growth, maxPp, moveName, natDex, speciesName } from './data';
import { genderFromPid, type Mon } from './mon';
import { computeStats, expAt, levelOf } from './stats';

export const levelFor = (species: number, exp: number) => levelOf(growth(species), exp);

export const levelOfMon = (mon: Mon) => (mon.isParty && mon.level >= 1 && mon.level <= 100 ? mon.level : levelFor(mon.species, mon.exp));

export function setLevel(mon: Mon, level: number): void {
  level = Math.min(Math.max(Math.round(level), 1), 100);
  if (level !== levelOfMon(mon)) mon.exp = expAt(growth(mon.species), level);
}

export const statsOf = (mon: Mon, level = levelOfMon(mon)) =>
  computeStats(baseStats(mon.species, mon.form), mon.ivs, mon.evs, mon.nature, level, natDex(mon.species) === 292);

export const shownStats = (mon: Mon) => (mon.isParty ? mon.stats : statsOf(mon));

export function refreshPartyTail(mon: Mon): void {
  if (!mon.isParty) return;
  const level = levelFor(mon.species, mon.exp);
  const before = mon.stats;
  const stats = statsOf(mon, level);
  const hp = mon.hp;
  mon.level = level;
  mon.stats = stats;
  mon.hp = hp >= before[0] ? stats[0] : Math.min(Math.max(hp + Math.max(0, stats[0] - before[0]), 0), stats[0]);
}

export function heal(mon: Mon): void {
  mon.pp = mon.moves.map((move, i) => maxPp(move, mon.ppUps[i]));
  if (mon.isParty && !mon.isEgg) {
    mon.hp = mon.stats[0];
    mon.status = 0;
  }
}

export const abilitySlot = (mon: Mon) => (mon.hiddenAbility ? 2 : (mon.pid >>> 16) & 1);

export const abilityIn = (abilities: number[], slot: number) => ((slot === 1 || slot === 2) && abilities[slot] !== 0 ? abilities[slot] : abilities[0]);

export function abilitySlots(mon: Mon): { slot: number; ability: number }[] {
  const abilities = abilitiesOf(mon.species, mon.form);
  return [0, 1, 2].filter((slot) => slot < 2 || abilities[2] !== 0).map((slot) => ({ slot, ability: abilityIn(abilities, slot) }));
}

export const shownAbilitySlot = (mon: Mon) =>
  abilitySlot(mon) === 2 && abilitiesOf(mon.species, mon.form)[2] === 0 ? (mon.pid >>> 16) & 1 : abilitySlot(mon);

export function setAbilitySlot(mon: Mon, slot: number): void {
  const abilities = abilitiesOf(mon.species, mon.form);
  if (slot < 0 || slot > 2 || (slot === 2 && abilities[2] === 0)) return;
  mon.hiddenAbility = slot === 2;
  if (slot < 2) mon.pid = ((mon.pid & ~0x10000) | (slot << 16)) >>> 0;
  mon.ability = abilityIn(abilities, slot);
}

export function setAbility(mon: Mon, ability: number): void {
  mon.ability = ability;
  const abilities = abilitiesOf(mon.species, mon.form);
  const slot = abilities.indexOf(ability);
  if (slot < 0) return;
  mon.hiddenAbility = slot === 2;
  if (slot < 2 && abilities[0] !== abilities[1]) mon.pid = ((mon.pid & ~0x10000) | (slot << 16)) >>> 0;
}

export function changeSpecies(mon: Mon, species: number, form = 0): void {
  const slot = abilitySlot(mon);
  mon.species = species;
  mon.form = form;
  mon.gender = genderFromPid(mon.pid, genderRatio(species));
  mon.ability = abilityIn(abilitiesOf(species, form), slot);
  if (!mon.isNicknamed && !mon.isEgg) mon.nickname = gameName(species);
}

export function setMoves(mon: Mon, wanted: (number | undefined)[]): void {
  const moves = mon.moves;
  const pp = mon.pp;
  const ups = mon.ppUps;
  wanted.forEach((move, i) => {
    if (move === undefined || move === moves[i]) return;
    moves[i] = move;
    if (move === 0) ups[i] = 0;
    pp[i] = maxPp(move, ups[i]);
  });
  mon.moves = moves;
  mon.pp = pp;
  mon.ppUps = ups;
}

export function setPpUps(mon: Mon, index: number, ups: number): void {
  const all = mon.ppUps;
  const pp = mon.pp;
  const move = mon.moves[index];
  all[index] = move === 0 ? 0 : Math.min(Math.max(ups, 0), 3);
  pp[index] = maxPp(move, all[index]);
  mon.ppUps = all;
  mon.pp = pp;
}

export function packMoves(mon: Mon): void {
  const order = [0, 1, 2, 3].sort((a, b) => Number(mon.moves[a] === 0) - Number(mon.moves[b] === 0) || a - b);
  const [moves, pp, ups] = [mon.moves, mon.pp, mon.ppUps];
  mon.moves = order.map((i) => moves[i]);
  mon.pp = order.map((i) => pp[i]);
  mon.ppUps = order.map((i) => ups[i]);
}

export function setGender(mon: Mon, gender: number): void {
  const ratio = genderRatio(mon.species);
  if (ratio === 0 || ratio === 254 || ratio === 255 || (gender !== 0 && gender !== 1))
    throw new Error(`${speciesName(mon.species)} is always ${ratio === 255 ? 'genderless' : ratio === 254 ? 'female' : 'male'}.`);
  mon.setGenderByPid(gender, ratio);
}

export function setNickname(mon: Mon, name: string): void {
  if (mon.isEgg) return;
  const wanted = name.trim() || gameName(mon.species);
  mon.nickname = wanted;
  mon.isNicknamed = mon.nickname !== gameName(mon.species);
}

const ROTOM_MOVES = [0, 315, 56, 59, 403, 437];
const THUNDER_SHOCK = 84;

function rotomMove(mon: Mon, form: number): string | null {
  const moves = mon.moves;
  const wanted: (number | undefined)[] = [undefined, undefined, undefined, undefined];
  const next = ROTOM_MOVES[form] ?? 0;
  const at = moves.findIndex((m) => m !== 0 && ROTOM_MOVES.includes(m));
  if (next === 0) {
    if (at < 0) return null;
    const note = `Forgot ${moveName(moves[at])}.`;
    if (moves.filter((m) => m !== 0).length === 1) {
      wanted[at] = THUNDER_SHOCK;
      setMoves(mon, wanted);
      return `${note} Learned ${moveName(THUNDER_SHOCK)}.`;
    }
    wanted[at] = 0;
    setMoves(mon, wanted);
    packMoves(mon);
    return note;
  }
  if (at >= 0) {
    if (moves[at] === next) return null;
    wanted[at] = next;
    setMoves(mon, wanted);
    return `${moveName(moves[at])} became ${moveName(next)}.`;
  }
  if (moves.includes(next)) return null;
  const free = moves.indexOf(0);
  wanted[free < 0 ? 3 : free] = next;
  setMoves(mon, wanted);
  return free < 0 ? `Learned ${moveName(next)} in place of ${moveName(moves[3])}.` : `Learned ${moveName(next)}.`;
}

export function setForm(mon: Mon, form: number): string[] {
  if (form === mon.form || form < 0 || form >= formCount(mon.species)) return [];
  const notes: string[] = [];
  const slot = abilitySlot(mon);
  const before = mon.ability;
  mon.form = form;
  mon.ability = abilityIn(abilitiesOf(mon.species, form), slot);
  if (mon.ability !== before) notes.push(`Ability now ${abilityName(mon.ability)}.`);
  if (natDex(mon.species) === 479) {
    const note = rotomMove(mon, form);
    if (note) notes.push(note);
  }
  return notes;
}

export function setPid(mon: Mon, pid: number): string[] {
  const [shiny, gender, ability] = [mon.isShiny, mon.gender, mon.ability];
  mon.pid = pid >>> 0;
  mon.gender = genderFromPid(mon.pid, genderRatio(mon.species));
  if (!mon.hiddenAbility) mon.ability = abilityIn(abilitiesOf(mon.species, mon.form), (mon.pid >>> 16) & 1);
  const notes: string[] = [];
  if (mon.isShiny !== shiny) notes.push(mon.isShiny ? 'Now shiny.' : 'No longer shiny.');
  if (mon.gender !== gender) notes.push(`Gender now ${['male', 'female', 'genderless'][mon.gender]}.`);
  if (mon.ability !== ability) notes.push(`Ability now ${abilityName(mon.ability)}.`);
  return notes;
}

export function setTrainerIds(mon: Mon, tid: number, sid: number): void {
  const xor = mon.shinyXor;
  mon.tid = tid;
  mon.sid = sid;
  const lo = mon.pid & 0xffff;
  mon.pid = ((((tid ^ sid ^ xor ^ lo) & 0xffff) << 16) | lo) >>> 0;
}

export const pokerusStatus = (mon: Mon): 'none' | 'infected' | 'cured' =>
  (mon.pokerus & 0xf) > 0 ? 'infected' : mon.pokerus >> 4 > 0 ? 'cured' : 'none';

export function setPokerus(mon: Mon, status: 'none' | 'infected' | 'cured'): void {
  const strain = mon.pokerus >> 4 || 1;
  mon.pokerus = status === 'none' ? 0 : status === 'cured' ? strain << 4 : (strain << 4) | ((strain % 4) + 1);
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
