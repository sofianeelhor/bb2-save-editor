import { describe, expect, test } from 'vitest';
import { Mon, decrypt, encrypt } from '../src/lib/mon';
import { expAt, levelOf } from '../src/lib/stats';
import { abilitySlot, setAbilitySlot, setGender, statsOf } from '../src/lib/edit';
import { abilitiesOf, natDex } from '../src/lib/data';
import { blankSave, make, nat } from './helpers';

describe('a Pokémon record', () => {
  test('encrypts and decrypts back, stored and in the party', async () => {
    const save = await blankSave();
    const mon = make(save, 448, { nature: 13 });
    expect(mon.checksumValid).toBe(true);
    const party = mon.asParty();
    for (const record of [mon, party]) {
      const bytes = record.encrypted();
      expect(bytes).not.toEqual(record.data);
      expect(decrypt(bytes)).toEqual(record.data);
      expect(encrypt(decrypt(bytes))).toEqual(bytes);
    }
  });

  test('keeps an ability past 255 with the B2A mark', () => {
    const mon = Mon.blank();
    mon.ability = 300;
    expect([mon.data[0x15], mon.data[0x43], ...mon.data.subarray(0x44, 0x48)]).toEqual([0x2c, 0x01, 0x42, 0x32, 0x41, 0x01]);
    expect(mon.ability).toBe(300);
    mon.ability = 10;
    expect(mon.ability).toBe(10);
    expect([...mon.data.subarray(0x43, 0x48)]).toEqual([0, 0, 0, 0, 0]);
  });

  test('turns shiny and back without moving its gender or ability slot', async () => {
    const save = await blankSave();
    for (let i = 0; i < 50; i++) {
      const mon = make(save, 133, { gender: i % 2, abilitySlot: i % 2 });
      const [gender, slot] = [mon.gender, abilitySlot(mon)];
      mon.setShiny(true);
      expect([mon.isShiny, mon.gender, abilitySlot(mon)]).toEqual([true, gender, slot]);
      mon.setShiny(false);
      expect([mon.isShiny, mon.gender, abilitySlot(mon)]).toEqual([false, gender, slot]);
    }
  });

  test('changes gender through the PID and stays shiny', async () => {
    const save = await blankSave();
    const mon = make(save, 133, { gender: 0, shiny: true });
    setGender(mon, 1);
    expect([mon.gender, mon.isShiny]).toEqual([1, true]);
    expect(() => setGender(make(save, 132), 1)).toThrow('Ditto is always genderless.');
  });

  test('computes party stats as the game does', async () => {
    const save = await blankSave();
    const lucario = make(save, 448, { nature: 13, ivs: [31, 31, 31, 31, 31, 31] });
    expect(statsOf(lucario)).toEqual([145, 130, 90, 121, 90, 121]);
    const shedinja = make(save, 292, { level: 80 });
    expect(statsOf(shedinja)[0]).toBe(1);
  });

  test('picks the hidden ability slot', async () => {
    const save = await blankSave();
    const eevee = make(save, 133);
    setAbilitySlot(eevee, 2);
    expect([eevee.hiddenAbility, eevee.ability]).toEqual([true, abilitiesOf(nat(133))[2]]);
  });
});

describe('experience', () => {
  test('matches the growth curves at level 100', () => {
    expect([0, 1, 2, 3, 4, 5].map((rate) => expAt(rate, 100))).toEqual([1000000, 600000, 1640000, 1059860, 800000, 1250000]);
    expect(expAt(1, 70)).toBe(276458);
  });

  test('gives the level back from its own EXP', () => {
    for (let rate = 0; rate < 6; rate++)
      for (let level = 1; level <= 100; level++) {
        expect(levelOf(rate, expAt(rate, level))).toBe(level);
        if (level < 100) expect(levelOf(rate, expAt(rate, level + 1) - 1)).toBe(level);
      }
  });
});

test('national numbers map to the hack and back', () => {
  for (const n of [1, 448, 649, 650, 700, 1025]) expect(natDex(nat(n))).toBe(n);
});
