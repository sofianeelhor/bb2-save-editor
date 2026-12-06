import { describe, expect, test } from 'vitest';
import { BLOCKS, EXT_SLOTS, MIRROR, MISC_BLOCK, TABLE, blankImage } from '../src/lib/format';
import { Save } from '../src/lib/save';
import { natDex } from '../src/lib/data';
import { ascii } from '../src/lib/bytes';
import { ISSUE_98, SAVES } from './files';
import { changedRanges, make } from './helpers';

const TABLE_CRC = 0x362c2;
const SEAL = [0x34, 0x74];

function allowed(blocks: number[]): [number, number][] {
  const ranges: [number, number][] = [];
  for (const copy of [0, MIRROR]) {
    for (const k of blocks) ranges.push([copy + BLOCKS[k][0], copy + BLOCKS[k][0] + BLOCKS[k][1] + 3]);
    ranges.push([copy + TABLE, copy + TABLE + 2 * BLOCKS.length - 1], [copy + TABLE_CRC, copy + TABLE_CRC + 1]);
  }
  for (const slot of EXT_SLOTS) ranges.push([slot + SEAL[0], slot + SEAL[1] - 1]);
  return ranges;
}

const inside = (changes: [number, number][], ranges: [number, number][]) =>
  changes.every(([a, b]) => ranges.some(([x, y]) => a >= x && b <= y));

describe('a blank save', () => {
  test('opens writable and saves back to itself', async () => {
    const img = await blankImage();
    const save = await Save.open(img);
    expect(save.readOnly).toBeNull();
    expect(save.partyCount).toBe(0);
    expect(save.unlockedBoxes).toBe(8);
    expect(await save.serialize()).toEqual(img);
  });

  test('an edit changes only its block, the table and the seal', async () => {
    const img = await blankImage();
    const save = await Save.open(img);
    save.setTrainer({ money: 123456 });
    const out = await save.serialize();
    expect(inside(changedRanges(img, out), allowed([MISC_BLOCK]))).toBe(true);
    const again = await Save.open(out);
    expect(again.readOnly).toBeNull();
    expect(again.money).toBe(123456);
    expect(out.subarray(0, 0x362c4)).toEqual(out.subarray(MIRROR, MIRROR + 0x362c4));
  });

  test('a Pokémon in box 30 unlocks the boxes up to 32 and comes back', async () => {
    const save = await Save.open(await blankImage());
    save.put(29, 7, make(save, 448));
    expect(save.unlockedBoxes).toBe(32);
    const again = await Save.open(await save.serialize());
    expect(again.mon(29, 7)?.species).toBe(448);
    expect(again.unlockedBoxes).toBe(32);
  });

  test('a cut-off save opens read-only from its good copy', async () => {
    const img = await blankImage();
    img[BLOCKS[MISC_BLOCK][0]] ^= 1;
    const save = await Save.open(img);
    expect(save.readOnly).toMatch('Its two copies differ');
    expect(save.money).toBe(0);
    expect(() => save.setTrainer({ money: 1 })).toThrow('This save is read-only.');
    img[MIRROR + BLOCKS[MISC_BLOCK][0]] ^= 1;
    await expect(Save.open(img)).rejects.toThrow('damaged');
  });

  test('a save another tool changed opens read-only', async () => {
    const img = await blankImage();
    const save = await Save.open(img);
    save.setTrainer({ money: 5 });
    const out = await save.serialize();
    out.set(img.subarray(EXT_SLOTS[0], EXT_SLOTS[0] + 0x20000), EXT_SLOTS[0]);
    const other = await Save.open(out);
    expect(other.readOnly).toMatch('Its seal is not the one');
    expect(other.money).toBe(5);
  });

  test('a DeSmuME footer is kept', async () => {
    const img = await blankImage();
    const footer = new Uint8Array(0x7a);
    footer.set(ascii('|-DESMUME SAVE-|'), 0x7a - 16);
    const file = new Uint8Array(img.length + footer.length);
    file.set(img);
    file.set(footer, img.length);
    const save = await Save.open(file);
    save.setTrainer({ bp: 77 });
    const out = await save.serialize();
    expect(out.length).toBe(file.length);
    expect(out.subarray(img.length)).toEqual(footer);
    expect((await Save.open(out)).bp).toBe(77);
  });

  test('a file of another size is refused', async () => {
    await expect(Save.open(new Uint8Array(512 * 1024), 'x.sav')).rejects.toThrow('x.sav is not a 1 MB Nintendo DS save.');
    await expect(Save.open(new Uint8Array(0x100000), 'y.sav')).rejects.toThrow('y.sav is not a Pokémon Boundless Black 2 save');
  });
});

describe.skipIf(SAVES.length === 0)('real saves', () => {
  test.each(SAVES.map((s) => [s.path, s] as const))('%s saves back byte for byte', async (_, file) => {
    const save = await Save.open(file.bytes);
    expect(save.readOnly).toBeNull();
    expect(await save.serialize()).toEqual(file.bytes);
  });

  test.each(SAVES.map((s) => [s.path, s] as const))('%s: an edit stays inside its block and the seal', async (_, file) => {
    const save = await Save.open(file.bytes);
    const before = save.everyMon().map(({ mon }) => mon.data.join());
    save.setTrainer({ money: save.money + 1 });
    const out = await save.serialize();
    expect(inside(changedRanges(file.bytes, out), allowed([MISC_BLOCK]))).toBe(true);
    const again = await Save.open(out);
    expect(again.readOnly).toBeNull();
    expect(again.money).toBe(save.money);
    expect(again.everyMon().map(({ mon }) => mon.data.join())).toEqual(before);
  });
});

describe.skipIf(!ISSUE_98)('the issue 98 save', () => {
  test('reads as the game shows it', async () => {
    const save = await Save.open(ISSUE_98!.bytes);
    expect([save.trainerName, save.tid, save.sid, save.money, save.badges]).toEqual(['Elliot', 8506, 60826, 16064, 3]);
    expect(save.playTime).toEqual([3, 24, 5]);
    expect(save.partyCount).toBe(3);
    expect(save.dexCounts()).toEqual({ seen: 101, caught: 6, total: 1025 });
    const sylveon = save.readable(-1, 2);
    expect(natDex(sylveon.species)).toBe(700);
    expect(sylveon.stats).toEqual([77, 52, 34, 77, 66, 36]);
    expect(save.readable(-1, 1).isShiny).toBe(true);
  });
});
