import { describe, expect, test } from 'vitest';
import { ITEM_IDS, abilityName, formName, itemName, moveName, natDex, speciesName } from '../src/lib/data';
import { exportRecord, importRecord } from '../src/lib/pk5';
import { monFromSet, parseSets, showdownText } from '../src/lib/showdown';
import { encrypt } from '../src/lib/mon';
import { levelOfMon } from '../src/lib/edit';
import { blankSave, make, nat } from './helpers';

const item = (name: string) => ITEM_IDS.find((id) => itemName(id) === name)!;

describe('.pk5 files', () => {
  test('a Pokémon Generation 5 holds is a .pk5 that comes back the same', async () => {
    const save = await blankSave();
    const mon = make(save, 448, { level: 42 });
    mon.item = item('Leftovers');
    mon.refreshChecksum();
    const file = exportRecord(mon);
    expect(file.name).toBe('Lucario.pk5');
    expect(file.bytes.length).toBe(136);
    const back = importRecord(file.bytes, file.name);
    expect(back.notes).toEqual([]);
    expect(back.mon.data).toEqual(mon.stored().data);
    expect(importRecord(encrypt(file.bytes), 'x.pk5').mon.data).toEqual(mon.stored().data);
  });

  test("the hack's own Pokémon is a .pk5bb2 kept whole", async () => {
    const save = await blankSave();
    const mon = make(save, 700, { abilitySlot: 2 });
    const file = exportRecord(mon);
    expect(file.name).toBe('Sylveon.pk5bb2');
    expect(importRecord(file.bytes, file.name).mon.data).toEqual(mon.stored().data);
  });

  test('a party .pk5 keeps its level when the hack grows it at another rate', async () => {
    const save = await blankSave();
    const mon = make(save, 448, { level: 30 }).asParty();
    mon.level = 31;
    const bytes = mon.encrypted();
    const back = importRecord(bytes, 'lucario.pk5');
    expect(levelOfMon(back.mon)).toBe(31);
    expect(back.notes[0]).toMatch('the level stays 31');
  });

  test('refuses what is not a Pokémon', () => {
    expect(() => importRecord(new Uint8Array(136).fill(7), 'junk.pk5')).toThrow('junk.pk5 is not a Pokémon of Generation 5 or of Boundless Black 2.');
    expect(() => importRecord(new Uint8Array(100), 'short.pk5')).toThrow('short.pk5 is not a Pokémon');
  });
});

describe('Showdown sets', () => {
  test('a Pokémon comes back from its own set', async () => {
    const save = await blankSave();
    const mon = make(save, 448, { level: 77, nature: 13, gender: 0, shiny: true, ivs: [31, 0, 31, 31, 31, 31] });
    mon.item = item('Life Orb');
    mon.evs = [4, 252, 0, 0, 0, 252];
    mon.nickname = 'Aura';
    mon.isNicknamed = true;
    const text = showdownText(mon);
    expect(text.split('\n')[0]).toBe('Aura (Lucario) (M) @ Life Orb');
    const { sets, errors } = parseSets(text);
    expect(errors).toEqual([]);
    const back = monFromSet(save, sets[0]);
    expect([back.species, levelOfMon(back), back.nature, back.isShiny, back.gender, back.item, back.nickname]).toEqual([
      mon.species, 77, 13, true, 0, mon.item, 'Aura',
    ]);
    expect(back.evs).toEqual(mon.evs);
    expect(back.ivs).toEqual(mon.ivs);
    expect(back.moves).toEqual(mon.moves);
    expect(abilityName(back.ability)).toBe(abilityName(mon.ability));
  });

  test('reads forms, symbols and the newer move names', async () => {
    const save = await blankSave();
    const { sets, errors } = parseSets(`Rotom-Wash @ Leftovers
Ability: Levitate
- Hydro Pump

Charizard-Mega-X
- Feint Attack
- High Jump Kick

Nidoran-F
- Vise Grip

Raichu-Alola (F)
Ability: Surge Surfer

Ho-Oh
Ability: Regenerator
- Sacred Fire

Missingno`);
    expect(errors).toEqual(['Missingno does not exist in Boundless Black 2.']);
    expect(sets.map((s) => `${speciesName(s.species)} ${formName(s.species, s.form)}`.trim())).toEqual([
      'Rotom Wash', 'Charizard Mega X', 'Nidoran♀', 'Raichu Alolan Form', 'Ho-Oh',
    ]);
    expect(sets[1].moves.map(moveName)).toEqual(['Faint Attack', 'Hi Jump Kick']);
    expect(sets[2].moves.map(moveName)).toEqual(['ViceGrip']);
    const hooh = monFromSet(save, sets[4]);
    expect(abilityName(hooh.ability)).toBe('Regenerator');
    expect(hooh.hiddenAbility).toBe(true);
    expect(natDex(monFromSet(save, sets[3]).species)).toBe(26);
  });

  test('tells what it leaves out', async () => {
    const save = await blankSave();
    const { sets } = parseSets('Pikachu @ Banana\nAbility: Drizzle\n- Thunderbolt\n- Moonwalk');
    const mon = monFromSet(save, sets[0]);
    expect(sets[0].notes).toEqual([
      'Banana is not in Boundless Black 2 and is left out.',
      'Moonwalk is not in Boundless Black 2 and is left out.',
      'Pikachu cannot have Drizzle in Boundless Black 2: it gets Static.',
    ]);
    expect(mon.moves.map(moveName)[0]).toBe('Thunderbolt');
    expect(nat(25)).toBe(mon.species);
  });
});
