import speciesJson from '../data/species.json';
import formsJson from '../data/forms.json';
import movesJson from '../data/moves.json';
import itemsJson from '../data/items.json';
import abilitiesJson from '../data/abilities.json';
import evolutionsJson from '../data/evolutions.json';
import learnsetsJson from '../data/learnsets.json';
import eggMovesJson from '../data/eggmoves.json';
import breedingJson from '../data/breeding.json';
import locationsJson from '../data/locations.json';
import iconsJson from '../data/icons.json';

type SpeciesEntry = { name: string; natDex: number; base: number[]; growth: number; types: number[]; gender: number; abilities: number[]; forms?: number; rom?: string };
type FormEntry = { name?: string; pk: string; base: number[]; types: number[]; abilities: number[] };
export type Pocket = 'Items' | 'Medicine' | 'TMs' | 'Berries' | 'Key';
export type Evolution = { method: number; param: number; species: number; form: number };

const numbered = <T>(json: unknown) => new Map(Object.entries(json as Record<string, T>).map(([k, v]) => [Number(k), v]));
const keyed = <T>(json: unknown) => new Map(Object.entries(json as Record<string, T>));

const species = numbered<SpeciesEntry>(speciesJson);
const forms = keyed<FormEntry>(formsJson);
const moves = numbered<{ name: string; pp: number; type: number }>(movesJson);
const items = numbered<{ name: string; pocket: Pocket; national?: number }>(itemsJson);
const abilities = numbered<{ name: string; national?: number }>(abilitiesJson);
const evolutions = keyed<number[][]>(evolutionsJson);
const learnsets = keyed<number[]>(learnsetsJson);
const eggMoves = numbered<number[]>(eggMovesJson);
const breeding = numbered<number[]>(breedingJson);
const locations = numbered<string>(locationsJson);
const icons = iconsJson as Record<string, number[]>;

const inverse = (pairs: [number, number | undefined][]) => {
  const map = new Map<number, number>();
  for (const [id, national] of pairs.sort((a, b) => a[0] - b[0])) if (national && !map.has(national)) map.set(national, id);
  return map;
};

const speciesOfNational = new Map([...species].map(([id, s]) => [s.natDex, id]));
const abilityOfNational = inverse([...abilities].map(([id, a]) => [id, a.national]));
const itemOfNational = inverse([...items].map(([id, i]) => [id, i.national]));

export const SPECIES_IDS = [...species.keys()].sort((a, b) => a - b);
export const MOVE_IDS = [...moves.keys()].sort((a, b) => a - b);
export const ITEM_IDS = [...items.keys()].sort((a, b) => a - b);
export const ABILITY_IDS = [...abilities.keys()].sort((a, b) => a - b);
export const LOCATION_IDS = [...locations.keys()].sort((a, b) => a - b);
export const BY_NATIONAL = [...SPECIES_IDS].sort((a, b) => species.get(a)!.natDex - species.get(b)!.natDex);

export const isSpecies = (id: number) => species.has(id);
export const natDex = (id: number) => species.get(id)?.natDex ?? 0;
export const fromNational = (national: number) => speciesOfNational.get(national) ?? 0;
export const speciesName = (id: number) => species.get(id)?.name ?? `Species ${id}`;
export const gameName = (id: number) => species.get(id)?.rom ?? species.get(id)?.name ?? '';
export const formCount = (id: number) => Math.max(species.get(id)?.forms ?? 1, 1);
export const genderRatio = (id: number) => species.get(id)?.gender ?? 255;
export const growth = (id: number) => species.get(id)?.growth ?? 0;

export const ICON_COLUMNS = 16;
export function iconCell(id: number, f: number, female: boolean, egg: boolean): number {
  if (egg) return icons.egg[id === 490 ? 1 : 0];
  const cells = (female && icons[`${id}f`]) || icons[id];
  return cells ? (cells[f] ?? cells[0]) : -1;
}

const form = (id: number, f: number) => forms.get(`${id}-${f}`);
export const baseStats = (id: number, f = 0) => form(id, f)?.base ?? species.get(id)?.base ?? [1, 1, 1, 1, 1, 1];
export const types = (id: number, f = 0) => form(id, f)?.types ?? species.get(id)?.types ?? [0];
export const abilitiesOf = (id: number, f = 0) => form(id, f)?.abilities ?? species.get(id)?.abilities ?? [0, 0, 0];

const UNOWN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!?';
const NUMBERED: Record<number, string[]> = {
  412: ['Plant', 'Sandy', 'Trash'],
  421: ['Overcast', 'Sunshine'],
  422: ['West', 'East'],
  423: ['West', 'East'],
  550: ['Red-Striped', 'Blue-Striped'],
  585: ['Spring', 'Summer', 'Autumn', 'Winter'],
  586: ['Spring', 'Summer', 'Autumn', 'Winter'],
  649: ['', 'Douse', 'Shock', 'Burn', 'Chill'],
  712: ['', 'Battle Bond', 'Ash'],
  865: ['', 'Gulping', 'Gorging'],
  868: ['', '', 'Mega ♂', 'Mega ♀'],
  941: ['', '', '', 'Mega Curly', 'Mega Droopy', 'Mega Stretchy'],
  1013: ['', '', 'Mega'],
};
const PK_LABELS: Record<string, string> = { Gmax: 'Gigantamax', '#1g': 'Gigantamax Rapid Strike' };

export function formName(id: number, f: number): string {
  const entry = form(id, f);
  if (!entry) return '';
  if (entry.name) return entry.name;
  const nat = natDex(id);
  if (nat === 201) return `Unown ${UNOWN[f]}`;
  if (nat === 493 && entry.pk.startsWith('#')) return TYPES[Number(entry.pk.slice(1))];
  if (entry.pk.startsWith('#')) return NUMBERED[nat]?.[Number(entry.pk.slice(1))] || `Form ${f}`;
  return PK_LABELS[entry.pk] ?? entry.pk;
}

export const formKey = (id: number, f: number) => form(id, f)?.pk ?? '';

const BATTLE_FORMS = /^(Mega|Gmax|#1g|Primal|Zen|Galar Zen|Busted|Hangry|Blade|Hero|School|Noice Face|Complete|Ultra|Terastal|Stellar|Sunny|Rainy|Snowy|Pirouette|Crowned)/;
export function battleOnly(id: number, f: number): boolean {
  const entry = form(id, f);
  if (!entry || entry.name) return false;
  const nat = natDex(id);
  if (nat === 865 || (nat === 868 && f >= 2) || (nat === 941 && f >= 3) || (nat === 1013 && f >= 1) || (nat === 712 && f === 3)) return true;
  return BATTLE_FORMS.test(entry.pk);
}

export function evolutionsOf(id: number, f: number): Evolution[] {
  const ways = (f !== 0 && evolutions.get(`${id}-${f}`)) || evolutions.get(`${id}`) || [];
  return ways.map(([method, param, s, fo]) => ({ method, param, species: s, form: fo }));
}

const parents = (() => {
  const map = new Map<string, [number, number]>();
  const entries = [...evolutions].map(([key, ways]) => {
    const [s, f] = key.split('-').map(Number);
    return { s, f: f || 0, ways };
  });
  entries.sort((a, b) => a.s - b.s || a.f - b.f);
  for (const { s, f, ways } of entries) {
    const sources = f !== 0 ? [f] : [...Array(formCount(s)).keys()].filter((x) => x === 0 || !evolutions.has(`${s}-${x}`));
    for (const source of sources)
      for (const [, , target, targetForm] of ways) {
        const chosen = targetForm >= 0;
        const key = `${target}-${chosen ? targetForm : source < formCount(target) ? source : 0}`;
        if (!map.has(key)) map.set(key, [s, chosen ? 0 : source]);
      }
  }
  return map;
})();

export function baseOf(id: number, f: number): [number, number] {
  let current: [number, number] = [id, f];
  for (let step = 0; step < 8; step++) {
    const parent = parents.get(`${current[0]}-${current[1]}`) ?? (current[1] !== 0 ? parents.get(`${current[0]}-0`) : undefined);
    if (!parent) break;
    current = parent;
  }
  return current;
}

export function canHatch(id: number): boolean {
  const [base] = baseOf(id, 0);
  const seen = new Set([base]);
  const queue = [base];
  while (queue.length) {
    const s = queue.shift()!;
    const groups = breeding.get(s)?.slice(2) ?? [15];
    if (groups.some((g) => g !== 13 && g !== 15)) return true;
    for (let f = 0; f < formCount(s); f++)
      for (const way of evolutionsOf(s, f)) if (!seen.has(way.species)) seen.add(way.species), queue.push(way.species);
  }
  return false;
}

export function levelUpMoves(id: number, f: number): [number, number][] {
  const flat = (f !== 0 && learnsets.get(`${id}-${f}`)) || learnsets.get(`${id}`) || [];
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) pairs.push([flat[i], flat[i + 1]]);
  return pairs;
}

export const eggMovesOf = (id: number) => eggMoves.get(id) ?? [];
export const hatchCycles = (id: number) => breeding.get(id)?.[0] ?? 0;
export const baseFriendship = (id: number) => breeding.get(id)?.[1] ?? 70;

export const isMove = (id: number) => id === 0 || moves.has(id);
export const moveName = (id: number) => (id === 0 ? '' : moves.get(id)?.name ?? `Move ${id}`);
export const movePp = (id: number) => moves.get(id)?.pp ?? 0;
export const moveType = (id: number) => moves.get(id)?.type ?? 0;
export const maxPp = (move: number, ups: number) => (move === 0 ? 0 : Math.floor((movePp(move) * (5 + ups)) / 5));

export const isItem = (id: number) => id === 0 || items.has(id);
export const itemName = (id: number) => (id <= 0 ? '' : items.get(id)?.name ?? `Item ${id}`);
export const itemPocket = (id: number): Pocket | '' => items.get(id)?.pocket ?? '';
export const itemNational = (id: number) => items.get(id)?.national ?? 0;
export const itemFromNational = (national: number) => itemOfNational.get(national) ?? 0;

export const abilityName = (id: number) => (id === 0 ? '' : abilities.get(id)?.name ?? `Ability ${id}`);
export const abilityNational = (id: number) => abilities.get(id)?.national ?? 0;
export const abilityFromNational = (national: number) => abilityOfNational.get(national) ?? 0;

export const locationName = (id: number) => locations.get(id) ?? (id === 0 ? '' : `Location ${id}`);

export const NATURES = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
export const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy'];
export const STATS = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
export const BALL_ITEMS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 492, 493, 494, 495, 496, 497, 498, 499, 576];
export const ballName = (ball: number) => itemName(BALL_ITEMS[ball] ?? 0) || `Ball ${ball}`;
export const VERSIONS: [number, string][] = [[23, 'Black 2'], [22, 'White 2'], [21, 'Black'], [20, 'White'], [12, 'Platinum'], [10, 'Diamond'], [11, 'Pearl'], [7, 'HeartGold'], [8, 'SoulSilver'], [3, 'Emerald'], [2, 'Ruby'], [1, 'Sapphire'], [4, 'FireRed'], [5, 'LeafGreen'], [15, 'Colosseum/XD']];
export const LANGUAGES: [number, string][] = [[2, 'English'], [1, 'Japanese'], [3, 'French'], [4, 'Italian'], [5, 'German'], [7, 'Spanish'], [8, 'Korean']];
export const MARKINGS = ['●', '▲', '■', '♥', '★', '◆'];
export const WALLPAPERS = ['Forest', 'City', 'Desert', 'Savanna', 'Crag', 'Volcano', 'Snow', 'Cave', 'Beach', 'Seafloor', 'River', 'Sky', 'Poké Center', 'Machine', 'Checks', 'Simple', 'Monochrome', 'Team Plasma', 'Movie', 'PWT', 'Kyurem 1', 'Kyurem 2', 'Reshiram', 'Zekrom'];
export const BADGES = ['Basic', 'Toxic', 'Insect', 'Bolt', 'Quake', 'Jet', 'Legend', 'Wave'];

export type Ribbon = { group: string; name: string; offset: number; bit: number };
const contest = (group: string, offset: number, ranks: string[]): Ribbon[] =>
  ['Cool', 'Beauty', 'Cute', 'Smart', 'Tough'].flatMap((kind, k) =>
    ranks.map((rank, r) => ({ group, name: `${kind} Ribbon${rank ? ' ' + rank : ''}`, offset: offset + ((k * 4 + r) >> 3), bit: (k * 4 + r) & 7 })),
  );
const one = (name: string, offset: number, bit: number): Ribbon => ({ group: 'Other', name, offset, bit });
export const RIBBONS: Ribbon[] = [
  ...contest('Hoenn contests', 0x3c, ['', 'Super', 'Hyper', 'Master']),
  ...contest('Sinnoh contests', 0x60, ['', 'Great', 'Ultra', 'Master']),
  one('Champion Ribbon', 0x3e, 4), one('Sinnoh Champ Ribbon', 0x24, 0), one('Winning Ribbon', 0x3e, 5), one('Victory Ribbon', 0x3e, 6),
  one('Ability Ribbon', 0x24, 1), one('Great Ability Ribbon', 0x24, 2), one('Double Ability Ribbon', 0x24, 3), one('Multi Ability Ribbon', 0x24, 4),
  one('Pair Ability Ribbon', 0x24, 5), one('World Ability Ribbon', 0x24, 6), one('Artist Ribbon', 0x3e, 7), one('Effort Ribbon', 0x3f, 0),
  one('Alert Ribbon', 0x24, 7), one('Shock Ribbon', 0x25, 0), one('Downcast Ribbon', 0x25, 1), one('Careless Ribbon', 0x25, 2),
  one('Relax Ribbon', 0x25, 3), one('Snooze Ribbon', 0x25, 4), one('Smile Ribbon', 0x25, 5), one('Gorgeous Ribbon', 0x25, 6),
  one('Royal Ribbon', 0x25, 7), one('Gorgeous Royal Ribbon', 0x26, 0), one('Footprint Ribbon', 0x26, 1), one('Record Ribbon', 0x26, 2),
  one('Legend Ribbon', 0x26, 4), one('Country Ribbon', 0x3f, 4), one('National Ribbon', 0x3f, 5), one('Earth Ribbon', 0x3f, 6),
  one('World Ribbon', 0x3f, 7), one('Classic Ribbon', 0x27, 2), one('Premier Ribbon', 0x27, 3), one('Event Ribbon', 0x26, 3),
  one('Birthday Ribbon', 0x26, 6), one('Special Ribbon', 0x26, 7), one('Souvenir Ribbon', 0x27, 0), one('Wishing Ribbon', 0x27, 1),
  one('Battle Champion Ribbon', 0x3f, 1), one('Regional Champion Ribbon', 0x3f, 2), one('National Champion Ribbon', 0x3f, 3), one('World Champion Ribbon', 0x26, 5),
];
