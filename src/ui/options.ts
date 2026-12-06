import {
  ABILITY_IDS, BALL_ITEMS, BY_NATIONAL, ITEM_IDS, LOCATION_IDS, MOVE_IDS, abilityName, ballName, itemName, locationName, moveName, natDex, speciesName,
} from '../lib/data';

export type Option = { value: number; label: string };

const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label);
const none: Option = { value: 0, label: '(none)' };

export const SPECIES_OPTIONS: Option[] = BY_NATIONAL.map((id) => ({ value: id, label: `${speciesName(id)} #${natDex(id)}` }));
export const MOVE_OPTIONS: Option[] = [none, ...MOVE_IDS.filter((id) => id > 0).map((id) => ({ value: id, label: moveName(id) })).sort(byLabel)];
export const ITEM_OPTIONS: Option[] = [none, ...ITEM_IDS.filter((id) => id > 0).map((id) => ({ value: id, label: itemName(id) })).sort(byLabel)];
export const ABILITY_OPTIONS: Option[] = ABILITY_IDS.filter((id) => id > 0).map((id) => ({ value: id, label: abilityName(id) })).sort(byLabel);
export const BALL_OPTIONS: Option[] = BALL_ITEMS.map((_, ball) => ({ value: ball, label: ballName(ball) })).filter((o) => o.value > 0);

const repeated = new Set(LOCATION_IDS.map(locationName).filter((name, i, all) => all.indexOf(name) !== i));
export const LOCATION_OPTIONS: Option[] = [
  none,
  ...LOCATION_IDS.filter((id) => id > 0).map((id) => ({ value: id, label: repeated.has(locationName(id)) ? `${locationName(id)} (${id})` : locationName(id) })).sort(byLabel),
];

export const itemsOf = (ids: number[]): Option[] => ids.map((id) => ({ value: id, label: itemName(id) })).sort(byLabel);
