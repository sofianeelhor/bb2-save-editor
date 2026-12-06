import {
  abilitiesOf, abilityFromNational, abilityName, formCount, fromNational, genderRatio, growth, isMove, isSpecies, itemFromNational,
  maxPp, speciesName,
} from './data';
import { abilityIn } from './edit';
import { Mon, PARTY, STORED, decrypt, genderFromPid } from './mon';
import { expAt, levelOf } from './stats';

export const GEN5_FORMS: Record<number, number> = {
  201: 28, 351: 4, 386: 4, 412: 3, 413: 3, 421: 2, 422: 2, 423: 2, 479: 6, 487: 2, 492: 2, 493: 17,
  550: 2, 555: 2, 585: 4, 586: 4, 641: 2, 642: 2, 645: 2, 646: 3, 647: 2, 648: 2, 649: 5,
};
const LAST_SPECIES = 649;
const LAST_ABILITY = 164;
const LAST_MOVE = 559;
const LAST_ITEM = 638;
const LAST_BALL = 25;
const NO_ITEM_5 = 431;
const POKE_BALL = 4;
const B2A = [0x42, 0x32, 0x41, 0x01];

const hasMarker = (data: Uint8Array) => B2A.every((c, i) => data[0x44 + i] === c);

export function fitsGen5(mon: Mon): boolean {
  return (
    mon.species <= LAST_SPECIES && mon.form < (GEN5_FORMS[mon.species] ?? 1) && mon.ability <= LAST_ABILITY &&
    (mon.item === 0 || (mon.item <= LAST_ITEM && mon.item !== NO_ITEM_5)) && mon.moves.every((m) => m <= LAST_MOVE) && mon.ball <= LAST_BALL
  );
}

export function exportRecord(mon: Mon): { name: string; bytes: Uint8Array } {
  const record = mon.stored().clone();
  const official = fitsGen5(record);
  if (official) record.data.fill(0, 0x43, 0x48);
  record.refreshChecksum();
  return { name: `${speciesName(mon.species)}.${official ? 'pk5' : 'pk5bb2'}`, bytes: record.data.slice() };
}

function readRecord(bytes: Uint8Array): Mon | null {
  if (bytes.length !== STORED && bytes.length !== PARTY) return null;
  const plain = new Mon(bytes.slice(0, STORED));
  if (plain.checksumValid && !plain.isEmpty) return plain;
  const decrypted = new Mon(decrypt(bytes).slice(0, STORED));
  return decrypted.checksumValid && !decrypted.isEmpty ? decrypted : null;
}

export type Imported = { mon: Mon; notes: string[] };

export function importRecord(bytes: Uint8Array, fileName = ''): Imported {
  const read = readRecord(bytes);
  if (!read) throw new Error(`${fileName || 'This file'} is not a Pokémon of Generation 5 or of Boundless Black 2.`);
  const hack = /\.pk5bb2$/i.test(fileName) || read.species > LAST_SPECIES || hasMarker(read.data);
  return hack ? ownRecord(read) : officialRecord(read, bytes);
}

function ownRecord(mon: Mon): Imported {
  if (!isSpecies(mon.species)) throw new Error(`Species ${mon.species} does not exist in Boundless Black 2.`);
  if (mon.form >= formCount(mon.species)) throw new Error(`${speciesName(mon.species)} has no form ${mon.form} in Boundless Black 2.`);
  const unknown = mon.moves.filter((m) => !isMove(m));
  if (unknown.length) throw new Error(`${speciesName(mon.species)} knows move ${unknown[0]}, which Boundless Black 2 does not have.`);
  return { mon, notes: [] };
}

function officialRecord(source: Mon, bytes: Uint8Array): Imported {
  const notes: string[] = [];
  const species = fromNational(source.species);
  const name = speciesName(species) || `Species ${source.species}`;
  if (!species) throw new Error(`Species ${source.species} does not exist in Boundless Black 2.`);
  if (source.form >= (GEN5_FORMS[source.species] ?? 1) || source.form >= formCount(species))
    throw new Error(`${name} is in a form Boundless Black 2 does not have.`);
  const missing = source.moves.find((m) => m !== 0 && !isMove(m));
  if (missing) throw new Error(`${name} knows move ${missing}, which Boundless Black 2 does not have.`);
  const item = source.item === 0 ? 0 : itemFromNational(source.item);
  if (source.item !== 0 && item === 0) throw new Error(`${name} holds item ${source.item}, which Boundless Black 2 does not have.`);

  const mon = source.clone();
  mon.species = species;
  mon.item = item;
  const abilities = abilitiesOf(species, source.form);
  const slot = source.hiddenAbility ? 2 : (source.pid >>> 16) & 1;
  const wanted = abilityFromNational(source.ability);
  let at = wanted === 0 ? -1 : abilities[slot] === wanted ? slot : abilities.indexOf(wanted);
  if (at < 0) {
    at = slot === 2 && abilities[2] !== 0 ? 2 : slot === 1 && abilities[1] !== 0 ? 1 : 0;
    notes.push(`Its ability becomes ${abilityName(abilityIn(abilities, at))}: ${name} cannot have ability ${source.ability} in Boundless Black 2.`);
  }
  mon.ability = abilityIn(abilities, at);
  mon.hiddenAbility = at === 2;
  if (source.ball < 1 || source.ball > LAST_BALL) {
    mon.ball = POKE_BALL;
    notes.push('Its ball becomes a Poké Ball.');
  }
  const ups = source.ppUps.map((up, i) => (source.moves[i] === 0 ? 0 : Math.min(up, 3)));
  mon.ppUps = ups;
  mon.pp = source.moves.map((m, i) => maxPp(m, ups[i]));
  const partyLevel = bytes.length === PARTY ? decrypt(bytes)[0x8c] : 0;
  if (!mon.isEgg && partyLevel >= 1 && partyLevel <= 100 && levelOf(growth(species), mon.exp) !== partyLevel) {
    mon.exp = expAt(growth(species), partyLevel);
    notes.push(`Its EXP becomes ${mon.exp}: ${name} grows at another rate in Boundless Black 2, and the level stays ${partyLevel}.`);
  }
  const ratio = genderRatio(species);
  const fromPid = genderFromPid(mon.pid, ratio);
  if (ratio > 0 && ratio < 254 && (source.gender === 0 || source.gender === 1) && fromPid !== source.gender) {
    mon.setGenderByPid(source.gender, ratio);
    notes.push(`Its PID becomes ${mon.pid.toString(16).toUpperCase().padStart(8, '0')}, so that the game reads the same gender from it.`);
  } else mon.gender = fromPid;
  if (mon.gender !== source.gender)
    notes.push(`${name} is ${mon.gender === 2 ? 'genderless' : mon.gender === 1 ? 'always female' : 'always male'} in Boundless Black 2.`);
  mon.refreshChecksum();
  return { mon, notes };
}
