import { blankImage } from '../src/lib/format';
import { createMon, type CreateOptions } from '../src/lib/create';
import { fromNational } from '../src/lib/data';
import { Save } from '../src/lib/save';

export const blankSave = async () => Save.open(await blankImage(), 'blank.sav');

export const nat = fromNational;

export async function withParty(...species: number[]): Promise<Save> {
  const save = await blankSave();
  for (const n of species) save.put(-1, save.partyCount, createMon(save, { species: nat(n), level: 50 }));
  return save;
}

export const make = (save: Save, n: number, options: Partial<CreateOptions> = {}) => createMon(save, { species: nat(n), level: 50, ...options });

export function changedRanges(a: Uint8Array, b: Uint8Array): [number, number][] {
  const ranges: [number, number][] = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const last = ranges[ranges.length - 1];
    if (last && i - last[1] <= 16) last[1] = i;
    else ranges.push([i, i]);
  }
  return ranges;
}
