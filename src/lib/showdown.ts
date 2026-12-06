import {
  ABILITY_IDS, ITEM_IDS, MOVE_IDS, NATURES, SPECIES_IDS, STATS, abilitiesOf, abilityName, formCount, formKey, formName, genderRatio,
  itemName, maxPp, moveName, natDex, speciesName,
} from './data';
import { createMon } from './create';
import { levelOfMon, setNickname } from './edit';
import type { Mon } from './mon';
import type { Save } from './save';

export const normalize = (name: string) =>
  name.replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES: Record<string, string> = {
  feintattack: 'faintattack', highjumpkick: 'hijumpkick', smellingsalts: 'smellingsalt', visegrip: 'vicegrip',
};

const index = (ids: number[], name: (id: number) => string) => {
  const map = new Map<string, number>();
  for (const id of ids) if (id > 0 && !map.has(normalize(name(id)))) map.set(normalize(name(id)), id);
  return map;
};

let tables: { species: Map<string, number>; moves: Map<string, number>; items: Map<string, number>; abilities: Map<string, number> } | null = null;
const lookup = () =>
  (tables ??= {
    species: index(SPECIES_IDS, speciesName),
    moves: index(MOVE_IDS, moveName),
    items: index(ITEM_IDS, itemName),
    abilities: index(ABILITY_IDS, abilityName),
  });

const findMove = (name: string) => {
  const key = normalize(name.replace(/\s*\[.*\]$/, ''));
  return lookup().moves.get(key) ?? lookup().moves.get(ALIASES[key] ?? '') ?? 0;
};

export function formLabel(species: number, form: number): string {
  if (form === 0) return '';
  const nat = natDex(species);
  if (nat === 201) return '';
  const pk = formKey(species, form);
  return (pk && !pk.startsWith('#') ? pk : formName(species, form)).replace(/♂/g, 'M').replace(/♀/g, 'F');
}

const showdownName = (species: number) => speciesName(species).replace('♀', '-F').replace('♂', '-M');

function findSpecies(text: string, bracketForm: string): [number, number] | null {
  const { species } = lookup();
  const formOf = (id: number, label: string) => {
    const key = normalize(label);
    if (!key) return 0;
    for (let f = 1; f < formCount(id); f++)
      if ([formLabel(id, f), formName(id, f), formKey(id, f)].some((l) => l && normalize(l) === key)) return f;
    return -1;
  };
  const whole = species.get(normalize(text));
  if (whole) {
    const form = formOf(whole, bracketForm);
    return form >= 0 ? [whole, form] : null;
  }
  const parts = text.split('-');
  for (let cut = parts.length - 1; cut >= 1; cut--) {
    const id = species.get(normalize(parts.slice(0, cut).join('-')));
    if (!id) continue;
    const form = formOf(id, parts.slice(cut).join('-'));
    if (form >= 0) return [id, form];
  }
  return null;
}

export type ShowdownSet = {
  species: number; form: number; nickname: string; gender?: number; item: number; ability: string; level: number; shiny: boolean;
  friendship?: number; nature?: number; evs: number[]; ivs: number[]; moves: number[]; notes: string[];
};

export function parseSets(text: string): { sets: ShowdownSet[]; errors: string[] } {
  const sets: ShowdownSet[] = [];
  const errors: string[] = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    try {
      sets.push(parseSet(lines));
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  return { sets, errors };
}

function statLine(line: string, fill: number): number[] {
  const values = Array(6).fill(fill);
  for (const part of line.split('/')) {
    const match = /^\s*(\d+)\s+(\w+)\s*$/.exec(part);
    const at = match ? STATS.findIndex((s) => s.toLowerCase() === match[2].toLowerCase()) : -1;
    if (match && at >= 0) values[at] = Number(match[1]);
  }
  return values;
}

function parseSet(lines: string[]): ShowdownSet {
  const notes: string[] = [];
  let [head, item = ''] = lines[0].split(/\s+@\s+/);
  let gender: number | undefined;
  const genderMatch = /\s*\((M|F)\)\s*$/.exec(head);
  if (genderMatch) {
    gender = genderMatch[1] === 'F' ? 1 : 0;
    head = head.slice(0, genderMatch.index);
  }
  let bracket = '';
  const bracketMatch = /\s*\[([^\]]+)\]\s*$/.exec(head);
  if (bracketMatch) {
    bracket = bracketMatch[1];
    head = head.slice(0, bracketMatch.index);
  }
  let nickname = '';
  let speciesText = head.trim();
  const nickMatch = /^(.*\S)\s+\(([^()]+)\)$/.exec(head.trim());
  if (nickMatch && findSpecies(nickMatch[2], bracket)) [nickname, speciesText] = [nickMatch[1], nickMatch[2]];
  const found = findSpecies(speciesText, bracket);
  if (!found) throw new Error(`${speciesText}${bracket ? ` [${bracket}]` : ''} does not exist in Boundless Black 2.`);
  const [species, form] = found;

  const set: ShowdownSet = {
    species, form, nickname, gender, item: 0, ability: '', level: 100, shiny: false,
    evs: [0, 0, 0, 0, 0, 0], ivs: [31, 31, 31, 31, 31, 31], moves: [], notes,
  };
  if (item) {
    set.item = lookup().items.get(normalize(item)) ?? 0;
    if (!set.item) notes.push(`${item} is not in Boundless Black 2 and is left out.`);
  }
  for (const line of lines.slice(1)) {
    const [key, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    if (line.startsWith('-')) {
      const name = line.slice(1).trim();
      const move = findMove(name);
      if (!move) notes.push(`${name} is not in Boundless Black 2 and is left out.`);
      else if (!set.moves.includes(move) && set.moves.length < 4) set.moves.push(move);
    } else if (/ Nature$/.test(line)) {
      const nature = NATURES.findIndex((n) => n.toLowerCase() === line.replace(/ Nature$/, '').trim().toLowerCase());
      if (nature >= 0) set.nature = nature;
    } else if (key === 'Ability') set.ability = value;
    else if (key === 'Level') set.level = Math.min(Math.max(Number(value) || 100, 1), 100);
    else if (key === 'Shiny') set.shiny = /^yes$/i.test(value);
    else if (key === 'Happiness' || key === 'Friendship') set.friendship = Math.min(Math.max(Number(value) || 0, 0), 255);
    else if (key === 'EVs') set.evs = statLine(value, 0).map((v) => Math.min(v, 255));
    else if (key === 'IVs') set.ivs = statLine(value, 31).map((v) => Math.min(v, 31));
  }
  return set;
}

export function monFromSet(save: Save, set: ShowdownSet): Mon {
  const abilities = abilitiesOf(set.species, set.form);
  let slot: number | undefined;
  if (set.ability) {
    const wanted = lookup().abilities.get(normalize(set.ability));
    const at = wanted ? abilities.indexOf(wanted) : -1;
    slot = Math.max(at, 0);
    if (at < 0) set.notes.push(`${speciesName(set.species)} cannot have ${set.ability} in Boundless Black 2: it gets ${abilityName(abilities[0])}.`);
  }
  const ratio = genderRatio(set.species);
  const mon = createMon(save, {
    species: set.species, form: set.form, level: set.level, shiny: set.shiny, nature: set.nature, abilitySlot: slot,
    gender: ratio > 0 && ratio < 254 ? set.gender : undefined, ivs: set.ivs,
  });
  mon.evs = set.evs;
  if (set.moves.length) {
    const moves = [...set.moves, 0, 0, 0, 0].slice(0, 4);
    mon.moves = moves;
    mon.ppUps = [0, 0, 0, 0];
    mon.pp = moves.map((m) => maxPp(m, 0));
  }
  mon.item = set.item;
  if (set.friendship !== undefined) mon.friendship = set.friendship;
  if (set.nickname) setNickname(mon, set.nickname);
  mon.refreshChecksum();
  return mon;
}

export function showdownText(mon: Mon): string {
  if (mon.isEgg) return '';
  const form = formLabel(mon.species, mon.form);
  const name = showdownName(mon.species) + (form ? `-${form.replace(/ /g, '-')}` : '');
  const ratio = genderRatio(mon.species);
  const gender = ratio > 0 && ratio < 254 ? (mon.gender === 1 ? ' (F)' : ' (M)') : '';
  const lines = [
    (mon.isNicknamed && mon.nickname ? `${mon.nickname} (${name})` : name) + gender + (mon.item ? ` @ ${itemName(mon.item)}` : ''),
    `Ability: ${abilityName(mon.ability)}`,
  ];
  const level = levelOfMon(mon);
  if (level !== 100) lines.push(`Level: ${level}`);
  if (mon.isShiny) lines.push('Shiny: Yes');
  if (mon.friendship !== 255) lines.push(`Happiness: ${mon.friendship}`);
  const evs = mon.evs.map((v, i) => (v > 0 ? `${v} ${STATS[i]}` : '')).filter(Boolean);
  if (evs.length) lines.push(`EVs: ${evs.join(' / ')}`);
  lines.push(`${NATURES[mon.nature % 25]} Nature`);
  const ivs = mon.ivs.map((v, i) => (v < 31 ? `${v} ${STATS[i]}` : '')).filter(Boolean);
  if (ivs.length) lines.push(`IVs: ${ivs.join(' / ')}`);
  for (const move of mon.moves) if (move) lines.push(`- ${moveName(move)}`);
  return lines.join('\n');
}
