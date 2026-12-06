import { BY_NATIONAL, abilitiesOf, baseFriendship, gameName, genderRatio, growth, levelUpMoves, maxPp } from './data';
import { abilityIn, refreshPartyTail, today } from './edit';
import { turnIntoEgg } from './eggs';
import { Mon, genderFromPid } from './mon';
import { BOXES, SLOTS, type Place, type Save } from './save';
import { expAt } from './stats';

export const FARAWAY_PLACE = 2;

export type CreateOptions = {
  species: number;
  form?: number;
  level?: number;
  shiny?: boolean;
  nature?: number;
  gender?: number;
  abilitySlot?: number;
  ivs?: number[];
  ball?: number;
  egg?: boolean;
  metLocation?: number;
};

const random = (n: number) => Math.floor(Math.random() * n);
const random32 = () => (random(0x10000) << 16 | random(0x10000)) >>> 0;

export function wildMoves(species: number, form: number, level: number): number[] {
  const moves: number[] = [];
  for (const [move, at] of levelUpMoves(species, form)) {
    if (at > level || moves.includes(move)) continue;
    if (moves.length === 4) moves.shift();
    moves.push(move);
  }
  return [...moves, 0, 0, 0, 0].slice(0, 4);
}

export function createMon(save: Save, o: CreateOptions): Mon {
  const mon = Mon.blank();
  const form = o.form ?? 0;
  const level = o.egg ? 1 : Math.min(Math.max(o.level ?? 5, 1), 100);
  const abilities = abilitiesOf(o.species, form);
  const slot = o.abilitySlot ?? (abilities[0] !== abilities[1] ? random(2) : 0);
  const ratio = genderRatio(o.species);
  let pid = random32();
  pid = ((pid & ~0x10000) | ((slot === 1 ? 1 : slot === 2 ? random(2) : 0) << 16)) >>> 0;
  if (o.gender !== undefined && ratio > 0 && ratio < 254) {
    const low = o.gender === 1 ? random(ratio) : ratio + random(256 - ratio);
    pid = ((pid & ~0xff) | low) >>> 0;
  }
  mon.pid = pid;
  mon.tid = save.tid;
  mon.sid = save.sid;
  if (mon.isShiny !== !!o.shiny) mon.setShiny(!!o.shiny);
  mon.species = o.species;
  mon.form = form;
  mon.gender = genderFromPid(mon.pid, ratio);
  mon.exp = expAt(growth(o.species), level);
  mon.friendship = baseFriendship(o.species);
  mon.ability = abilityIn(abilities, slot);
  mon.hiddenAbility = slot === 2;
  mon.language = save.language;
  mon.ivs = o.ivs ?? Array.from({ length: 6 }, () => random(32));
  mon.nature = o.nature ?? random(25);
  const moves = wildMoves(o.species, form, level);
  mon.moves = moves;
  mon.pp = moves.map((m) => maxPp(m, 0));
  mon.nickname = gameName(o.species);
  mon.version = 23;
  mon.otName = save.trainerName || 'Trainer';
  mon.otGender = save.trainerGender;
  mon.metLocation = o.metLocation ?? FARAWAY_PLACE;
  mon.metLevel = level;
  mon.metDate = today();
  mon.ball = o.ball ?? 4;
  if (o.egg) turnIntoEgg(save, mon);
  mon.refreshChecksum();
  return mon;
}

export function partyMon(mon: Mon): Mon {
  const member = mon.isParty ? mon.clone() : mon.asParty();
  refreshPartyTail(member);
  return member;
}

export function livingDex(save: Save, level: number, shiny: boolean): { placed: number; replaced: number } {
  const entries: { place: Place; mon: Mon }[] = BY_NATIONAL.slice(0, BOXES * SLOTS).map((species, i) => ({
    place: { box: Math.floor(i / SLOTS), slot: i % SLOTS },
    mon: createMon(save, { species, level, shiny }),
  }));
  const replaced = entries.filter(({ place }) => save.mon(place.box, place.slot)).length;
  save.placeMany(entries);
  return { placed: entries.length, replaced };
}

export const livingDexReplaces = (save: Save) =>
  BY_NATIONAL.slice(0, BOXES * SLOTS).filter((_, i) => save.mon(Math.floor(i / SLOTS), i % SLOTS)).length;
