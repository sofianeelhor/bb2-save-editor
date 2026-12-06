import { describe, expect, test } from 'vitest';
import { ITEM_IDS, abilityName, formCount, formName, itemName, itemPocket, moveName, natDex, speciesName } from '../src/lib/data';
import { POCKETS, Save } from '../src/lib/save';
import { livingDex } from '../src/lib/create';
import { evolve, planEvolution } from '../src/lib/evolution';
import { hatch, makeEgg } from '../src/lib/eggs';
import { heal, levelOfMon, setForm, setNickname } from '../src/lib/edit';
import { blankSave, make, nat, withParty } from './helpers';

const item = (name: string) => ITEM_IDS.find((id) => itemName(id) === name)!;
const reopen = async (save: Save) => Save.open(await save.serialize());

describe('party and boxes', () => {
  test('moves between the party and the boxes', async () => {
    const save = await withParty(448, 495);
    save.move({ box: -1, slot: 0 }, { box: 0, slot: 0 });
    expect(save.partyCount).toBe(1);
    expect(natDex(save.mon(-1, 0)!.species)).toBe(495);
    expect(natDex(save.mon(0, 0)!.species)).toBe(448);
    expect(save.mon(0, 0)!.isParty).toBe(false);
    save.move({ box: 0, slot: 0 }, { box: -1, slot: 1 });
    expect(save.partyCount).toBe(2);
    expect(save.mon(-1, 1)!.stats[0]).toBeGreaterThan(0);
    expect(() => save.release(-1, 0) || save.release(-1, 0)).toThrow('The party cannot be left empty.');
  });

  test('keeps a Pokémon that is not an egg in the party', async () => {
    const save = await withParty(4);
    save.put(0, 0, make(save, 4, { egg: true }));
    save.move({ box: 0, slot: 0 }, { box: -1, slot: 1 });
    expect(() => save.move({ box: -1, slot: 0 }, { box: 0, slot: 5 })).toThrow('The party needs a Pokémon that is not an egg.');
  });

  test('swaps and deletes boxes with their names and wallpapers', async () => {
    const save = await blankSave();
    save.put(0, 0, make(save, 1));
    save.put(1, 0, make(save, 4));
    save.setBoxName(0, 'Grass');
    save.setWallpaper(0, 17);
    save.swapBoxes(0, 30);
    expect([save.boxName(30), save.wallpaper(30), natDex(save.mon(30, 0)!.species)]).toEqual(['Grass', 17, 1]);
    expect(save.unlockedBoxes).toBe(32);
    expect(save.deleteBox(1)).toBe(0);
    expect(natDex(save.mon(29, 0)!.species)).toBe(1);
    expect(save.boxName(29)).toBe('Grass');
    expect(natDex(save.mon(0, 0)!.species)).toBe(4);
    const again = await reopen(save);
    expect([again.boxName(29), again.wallpaper(29), natDex(again.mon(0, 0)!.species)]).toEqual(['Grass', 17, 4]);
  });

  test('undoes one edit at a time', async () => {
    const save = await blankSave();
    save.setTrainer({ money: 10 });
    save.setTrainer({ money: 20 });
    save.undo();
    expect(save.money).toBe(10);
    save.undo();
    expect(save.money).toBe(0);
    expect(save.dirty).toBe(false);
  });
});

describe('trainer, bag and Pokédex', () => {
  test('caps money, BP and play time', async () => {
    const save = await blankSave();
    save.setTrainer({ name: 'Hilda', money: 1e9, bp: 1e6, badges: 0xff, playTime: [1200, 75, 75] });
    const again = await reopen(save);
    expect([again.trainerName, again.money, again.bp, again.badges, again.playTime]).toEqual(['Hilda', 9999999, 9999, 255, [999, 59, 59]]);
  });

  test('fills pockets within their room and keeps items in their own pocket', async () => {
    const save = await blankSave();
    const items = POCKETS[0];
    save.setPocket(items, [{ id: item('Water Stone'), count: 5000 }]);
    expect(save.pocket(items)).toEqual([{ id: item('Water Stone'), count: 999 }]);
    expect(() => save.setPocket(items, [{ id: item('Potion'), count: 1 }])).toThrow('That item goes in another pocket.');
    const all = save.pocketItems(items).map((id) => ({ id, count: 1 }));
    if (all.length > items.capacity) expect(() => save.setPocket(items, all)).toThrow(`holds ${items.capacity} kinds`);
    for (const pocket of POCKETS) {
      const ids = save.pocketItems(pocket).slice(0, pocket.capacity);
      save.setPocket(pocket, ids.map((id) => ({ id, count: 3 })));
    }
    const again = await reopen(save);
    for (const pocket of POCKETS) expect(again.pocket(pocket).length).toBe(Math.min(again.pocketItems(pocket).length, pocket.capacity));
    expect(itemPocket(item('Potion'))).toBe('Medicine');
  });

  test('marks the Pokédex and registers what comes in', async () => {
    const save = await blankSave();
    save.setDex(nat(800), true, false);
    expect([save.seen(nat(800)), save.caught(nat(800))]).toEqual([true, false]);
    save.put(0, 0, make(save, 25));
    expect(save.caught(nat(25))).toBe(true);
    save.fillDex(false);
    expect(save.dexCounts()).toEqual({ seen: 1025, caught: 1, total: 1025 });
    save.fillDex(true);
    const again = await reopen(save);
    expect(again.dexCounts()).toEqual({ seen: 1025, caught: 1025, total: 1025 });
  });

  test('a living dex fills 1025 slots in order', async () => {
    const save = await blankSave();
    expect(livingDex(save, 100, true)).toEqual({ placed: 1025, replaced: 0 });
    const again = await reopen(save);
    expect(again.unlockedBoxes).toBe(40);
    expect(natDex(again.mon(34, 4)!.species)).toBe(1025);
    expect(again.mon(0, 0)!.isShiny).toBe(true);
    expect(levelOfMon(again.mon(10, 10)!)).toBe(100);
    expect(again.dexCounts().caught).toBe(1025);
  });
});

describe('creating, evolving and hatching', () => {
  test('makes a Pokémon with the asked traits', async () => {
    const save = await blankSave();
    const mon = make(save, 133, { level: 37, gender: 1, shiny: true, nature: 3, abilitySlot: 2 });
    expect([levelOfMon(mon), mon.gender, mon.isShiny, mon.nature, mon.hiddenAbility]).toEqual([37, 1, true, 3, true]);
    expect([mon.otName, mon.tid, mon.metLevel, mon.version]).toEqual(['Trainer', save.tid, 37, 23]);
    expect(mon.moves.filter(Boolean).length).toBeGreaterThan(0);
    expect(mon.nickname).toBe('Eevee');
  });

  test('evolves with a stone from the bag', async () => {
    const save = await withParty(133);
    const plan = planEvolution(save, -1, 0, false);
    const vaporeon = plan.options.find((o) => natDex(o.species) === 134)!;
    expect(vaporeon.blocked).toBe('The bag has no Water Stone.');
    save.setPocket(POCKETS[0], [{ id: item('Water Stone'), count: 2 }]);
    expect(evolve(save, -1, 0, { id: vaporeon.id })).toBe('Eevee evolved into Vaporeon! Water Stone was used up.');
    expect(save.bagCount(item('Water Stone'))).toBe(1);
    expect(natDex(save.mon(-1, 0)!.species)).toBe(134);
    expect(save.caught(nat(134))).toBe(true);
  });

  test('evolves by trade and by level, keeping a nickname', async () => {
    const save = await withParty(64, 4);
    save.update(-1, 1, (mon) => setNickname(mon, 'Flamey'));
    expect(evolve(save, -1, 0, { id: 0 })).toBe('Kadabra evolved into Alakazam!');
    expect(evolve(save, -1, 1, { id: 0 })).toBe('Flamey evolved into Charmeleon! It is still called Flamey.');
    expect(save.mon(-1, 1)!.stats[0]).toBeGreaterThan(0);
  });

  test('refuses what the editor cannot check unless any evolution is allowed', async () => {
    const save = await withParty(133);
    const sylveon = planEvolution(save, -1, 0, false).options.find((o) => natDex(o.species) === 700)!;
    expect(sylveon.available).toBe(false);
    expect(planEvolution(save, -1, 0, true).options.find((o) => o.id === sylveon.id)!.available).toBe(true);
  });

  test('turns a Pokémon into an egg of its base form and hatches it', async () => {
    const save = await withParty(448);
    save.put(0, 0, make(save, 6, { shiny: true }));
    expect(makeEgg(save, 0, 0)).toMatch('Charizard is now an egg of Charmander');
    const egg = save.mon(0, 0)!;
    expect([natDex(egg.species), egg.isEgg, egg.isShiny, levelOfMon(egg)]).toEqual([4, true, true, 1]);
    expect(hatch(save, 0, 0)).toBe('Charmander hatched.');
    const hatched = (await reopen(save)).mon(0, 0)!;
    expect([hatched.isEgg, hatched.metLocation, hatched.nickname, hatched.friendship]).toEqual([false, 64, 'Charmander', 120]);
  });

  test('changes Rotom between forms with its move', async () => {
    const save = await blankSave();
    const rotom = make(save, 479, { level: 30 });
    const notes = setForm(rotom, 2);
    expect(formName(rotom.species, 2)).toBe('Wash');
    expect(rotom.moves).toContain(56);
    expect(notes.join(' ')).toMatch(moveName(56));
    expect(formCount(rotom.species)).toBe(6);
  });

  test('heals PP and HP', async () => {
    const save = await withParty(448);
    save.update(-1, 0, (mon) => {
      mon.hp = 1;
      mon.pp = [0, 0, 0, 0];
    });
    save.update(-1, 0, heal);
    const mon = save.mon(-1, 0)!;
    expect(mon.hp).toBe(mon.stats[0]);
    expect(mon.pp.every((pp, i) => pp > 0 || mon.moves[i] === 0)).toBe(true);
    expect(abilityName(mon.ability)).not.toBe('');
    expect(speciesName(mon.species)).toBe('Lucario');
  });
});
