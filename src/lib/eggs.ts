import { baseOf, canHatch, eggMovesOf, gameName, hatchCycles, isMove, levelUpMoves, maxPp, moveName, speciesName } from './data';
import { changeSpecies, today } from './edit';
import type { Mon } from './mon';
import type { Save } from './save';

const HATCHED_FRIENDSHIP = 120;
const HATCH_LOCATION = 64;
const LINK_TRADE = 30003;
export const DAY_CARE = 60002;
const STEPS_PER_CYCLE = 257;
const EGG_NAMES: Record<number, string> = { 1: 'タマゴ', 3: 'Œuf', 4: 'Uovo', 5: 'Ei', 7: 'Huevo', 8: '알' };

export const eggName = (language: number) => EGG_NAMES[language] ?? 'Egg';

export const eggCycles = (mon: Mon) => ({ cycles: mon.friendship, max: Math.max(mon.friendship, hatchCycles(mon.species)), steps: (mon.friendship + 1) * STEPS_PER_CYCLE });

export function setHatchCounter(save: Save, box: number, slot: number, cycles: number): void {
  save.update(box, slot, (mon) => {
    if (!mon.isEgg) throw new Error('Only an egg has a hatch counter.');
    const max = Math.max(mon.friendship, hatchCycles(mon.species));
    if (cycles < 0 || cycles > max) throw new Error(`This egg holds 0 to ${max} cycles.`);
    mon.friendship = cycles;
  });
}

export function hatch(save: Save, box: number, slot: number): string {
  save.update(box, slot, (mon) => {
    if (!mon.isEgg) throw new Error('This Pokémon is not an egg.');
    mon.isEgg = false;
    mon.friendship = HATCHED_FRIENDSHIP;
    if (mon.eggLocation === LINK_TRADE) mon.eggLocation = mon.metLocation;
    mon.metLocation = HATCH_LOCATION;
    mon.metLevel = 1;
    mon.metDate = today();
    mon.nickname = gameName(mon.species);
    mon.isNicknamed = false;
  });
  return `${speciesName(save.readable(box, slot).species)} hatched.`;
}

export type EggMoveChoice = { move: number; name: string; source: string };

export function eggMoveChoices(mon: Mon): EggMoveChoice[] {
  const choices = new Map<number, EggMoveChoice>();
  const add = (move: number, source: string) => {
    if (move > 0 && isMove(move) && !choices.has(move)) choices.set(move, { move, name: moveName(move), source });
  };
  const learnset = levelUpMoves(mon.species, mon.form);
  mon.moves.forEach((m) => add(m, 'Known now'));
  learnset.filter(([, level]) => level === 1).forEach(([m]) => add(m, 'Level 1'));
  eggMovesOf(mon.species).forEach((m) => add(m, 'Egg move'));
  learnset.filter(([, level]) => level > 1).forEach(([m]) => add(m, 'From both parents'));
  const rank: Record<string, number> = { 'Known now': 0, 'Egg move': 1, 'Level 1': 2 };
  return [...choices.values()].sort((a, b) => (rank[a.source] ?? 3) - (rank[b.source] ?? 3) || a.name.localeCompare(b.name));
}

export function startWith(mon: Mon, moves: number[]): void {
  const padded = [...moves, 0, 0, 0, 0].slice(0, 4);
  mon.moves = padded;
  mon.ppUps = [0, 0, 0, 0];
  mon.pp = padded.map((m) => maxPp(m, 0));
}

export function setEggMoves(save: Save, box: number, slot: number, moves: number[]): void {
  save.update(box, slot, (mon) => {
    if (!mon.isEgg) throw new Error("Only an egg's first moves are set here.");
    const set = [...new Set(moves.filter((m) => m > 0))].slice(0, 4);
    if (set.length === 0) throw new Error('An egg needs at least one move.');
    const allowed = new Set(eggMoveChoices(mon).map((c) => c.move));
    const bad = set.filter((m) => !allowed.has(m));
    if (bad.length) throw new Error(`An egg cannot start with ${bad.map(moveName).join(', ')}.`);
    startWith(mon, set);
  });
}

export function makeEggRefusal(save: Save, mon: Mon, box: number, slot: number): string | null {
  if (mon.isEgg) return 'It is already an egg.';
  if (!canHatch(mon.species)) return `${speciesName(mon.species)} never comes from an egg.`;
  if (box === -1 && ![...Array(save.partyCount).keys()].some((i) => i !== slot && save.mon(-1, i)?.isEgg === false))
    return 'The party needs a Pokémon that is not an egg.';
  return null;
}

export function turnIntoEgg(save: Save, mon: Mon): void {
  const [species, form] = baseOf(mon.species, mon.form);
  const shiny = mon.isShiny;
  changeSpecies(mon, species, form);
  mon.exp = 0;
  mon.item = 0;
  mon.evs = [0, 0, 0, 0, 0, 0];
  mon.contest = [0, 0, 0, 0, 0, 0];
  mon.data[0x24] = mon.data[0x25] = mon.data[0x26] = 0;
  mon.data[0x27] &= 0xf0;
  mon.data.fill(0, 0x3c, 0x40);
  mon.data[0x60] = mon.data[0x61] = 0;
  mon.data[0x62] &= 0xf0;
  mon.pokerus = 0;
  mon.fateful = false;
  mon.isEgg = true;
  mon.friendship = hatchCycles(species);
  mon.tid = save.tid;
  mon.sid = save.sid;
  mon.otGender = save.trainerGender;
  mon.language = save.language;
  mon.version = 23;
  mon.metLocation = 0;
  mon.metDate = '';
  mon.metLevel = 1;
  mon.eggLocation = DAY_CARE;
  mon.eggDate = today();
  if (save.trainerName) mon.otName = save.trainerName;
  mon.nickname = eggName(save.language);
  mon.isNicknamed = true;
  const first = [...new Set(levelUpMoves(species, form).filter(([, l]) => l === 1).map(([m]) => m))].slice(-4);
  startWith(mon, first.length ? first : [mon.moves.find((m) => m !== 0) ?? 0]);
  if (mon.isShiny !== shiny) mon.setShiny(shiny);
  mon.status = 0;
}

export function makeEgg(save: Save, box: number, slot: number): string {
  const before = save.readable(box, slot);
  const refusal = makeEggRefusal(save, before, box, slot);
  if (refusal) throw new Error(refusal);
  save.update(box, slot, (mon) => turnIntoEgg(save, mon));
  return `${speciesName(before.species)} is now an egg of ${speciesName(baseOf(before.species, before.form)[0])}, with its nature, IVs and shininess.`;
}

