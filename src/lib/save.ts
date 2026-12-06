import { setU16, setU32, u16, u32 } from './bytes';
import { ITEM_IDS, SPECIES_IDS, genderRatio, itemPocket, type Pocket } from './data';
import { refreshPartyTail } from './edit';
import {
  BAG_BLOCK, BLOCKS, BOX_NAMES_BLOCK, COPY_END, DAYCARE_BLOCK, DEX_BLOCK, EXT_HEADER, MISC_BLOCK, NEW_BOX_NAMES_BLOCK,
  PARTY_BLOCK, SUBWAY_BLOCK, TRAINER_BLOCK, blockStart, boxBlock, image, payloadLength, readLayout, seal, type Layout,
} from './format';
import { Mon, PARTY, STORED, emptyRecord } from './mon';
import { readText, writeText } from './text';

export const BOXES = 40;
export const SLOTS = 30;
export const PARTY_SLOTS = 6;

export type Place = { box: number; slot: number };
export type BagPocket = { name: Pocket; offset: number; capacity: number; max: number };
export type BagItem = { id: number; count: number };

export const POCKETS: BagPocket[] = [
  { name: 'Items', offset: 0x000, capacity: 310, max: 999 },
  { name: 'Medicine', offset: 0x7d8, capacity: 48, max: 999 },
  { name: 'TMs', offset: 0x624, capacity: 109, max: 1 },
  { name: 'Berries', offset: 0x898, capacity: 64, max: 999 },
  { name: 'Key', offset: 0x4d8, capacity: 83, max: 1 },
];

const UNLOCKED = 0x3dd;
const WALLPAPERS = 0x3c4;
const NEW_WALLPAPERS = 0x280;
const NAME_STRIDE = 0x28;
const NAME_SIZE = 0x14;
const DAYCARE_SLOT = 4 + PARTY + 4;

const EXT_CAUGHT = 0x000;
const EXT_SEEN = 0x200;
const EXT_SHOWN = 0xa00;
const EXT_FORMS = 0x2000;
const DEX_CAUGHT = 0x08;
const DEX_SEEN = 0x5c;
const DEX_SHOWN = 0x1ac;
const DEX_REGION = 0x54;
const DEX_LANGUAGES = 0x328;
const DEX_LANGUAGE_BIT: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 7: 5, 8: 6 };

const getBit = (b: Uint8Array, o: number, bit: number) => ((b[o + (bit >> 3)] >> (bit & 7)) & 1) === 1;
const putBit = (b: Uint8Array, o: number, bit: number, on: boolean) => {
  const i = o + (bit >> 3);
  b[i] = on ? b[i] | (1 << (bit & 7)) : b[i] & ~(1 << (bit & 7));
};

type State = { main: Uint8Array; payload: Uint8Array; changed: Set<number>; payloadChanged: boolean };

export class Save {
  private constructor(
    readonly name: string,
    private readonly file: Uint8Array,
    private readonly layout: Layout,
    public main: Uint8Array,
    public payload: Uint8Array,
  ) {}

  private changed = new Set<number>();
  private payloadChanged = false;
  private history: State[] = [];
  private depth = 0;

  static async open(file: Uint8Array, name = 'save.sav'): Promise<Save> {
    const img = image(file);
    if (!img) throw new Error(`${name} is not a 1 MB Nintendo DS save.`);
    const layout = await readLayout(img);
    if (!layout) throw new Error(`${name} is not a Pokémon Boundless Black 2 save, or it is damaged.`);
    const main = img.slice(layout.copy, layout.copy + COPY_END);
    const payload = layout.live >= 0 ? img.slice(layout.live + EXT_HEADER, layout.live + EXT_HEADER + payloadLength(img, layout.live)) : new Uint8Array(0);
    return new Save(name, file.slice(), layout, main, payload);
  }

  get readOnly(): string | null { return this.layout.readOnly; }
  get dirty(): boolean { return this.changed.size > 0 || this.payloadChanged; }
  get canUndo(): boolean { return this.history.length > 0; }

  edit<T>(action: () => T): T {
    if (this.readOnly) throw new Error(`This save is read-only. ${this.readOnly}`);
    if (this.depth > 0) return action();
    const before = { main: this.main.slice(), payload: this.payload.slice(), changed: new Set(this.changed), payloadChanged: this.payloadChanged };
    this.depth++;
    try {
      const result = action();
      this.history.push(before);
      if (this.history.length > 60) this.history.shift();
      return result;
    } catch (error) {
      this.restore(before);
      throw error;
    } finally {
      this.depth--;
    }
  }

  undo(): boolean {
    const state = this.history.pop();
    if (!state) return false;
    this.restore(state);
    return true;
  }

  private restore(state: State) {
    this.main = state.main;
    this.payload = state.payload;
    this.changed = state.changed;
    this.payloadChanged = state.payloadChanged;
  }

  private block(k: number, write = false): Uint8Array {
    if (write) this.changed.add(k);
    const [offset, length] = BLOCKS[k];
    return this.main.subarray(offset, offset + length);
  }

  async serialize(): Promise<Uint8Array> {
    if (!this.dirty) return this.file.slice();
    const out = this.file.slice();
    await seal(out.subarray(0, 0x100000), this.main, [...this.changed].sort((a, b) => a - b), this.layout.live, this.payload);
    return out;
  }

  get partyCount(): number { return Math.min(this.main[blockStart(PARTY_BLOCK) + 4], PARTY_SLOTS); }
  private set partyCount(n: number) { this.block(PARTY_BLOCK, true)[4] = n; }

  private recordAt(box: number, slot: number): number {
    return box === -1 ? blockStart(PARTY_BLOCK) + 8 + slot * PARTY : blockStart(boxBlock(box)) + slot * STORED;
  }

  private bytes(box: number, slot: number): Uint8Array {
    const at = this.recordAt(box, slot);
    return this.main.subarray(at, at + (box === -1 ? PARTY : STORED));
  }

  exists(box: number, slot: number): boolean {
    return box === -1 ? slot >= 0 && slot < PARTY_SLOTS : box >= 0 && box < BOXES && slot >= 0 && slot < SLOTS;
  }

  mon(box: number, slot: number): Mon | null {
    if (!this.exists(box, slot) || (box === -1 && slot >= this.partyCount)) return null;
    const mon = Mon.fromEncrypted(this.bytes(box, slot));
    return mon.isEmpty ? null : mon;
  }

  readable(box: number, slot: number): Mon {
    const mon = this.mon(box, slot);
    if (!mon) throw new Error('That slot is empty.');
    if (!mon.valid) throw new Error("That Pokémon's record cannot be read.");
    return mon;
  }

  private store(box: number, slot: number, mon: Mon): void {
    const bytes = mon.encrypted();
    if (bytes.length !== (box === -1 ? PARTY : STORED)) throw new Error('A party record cannot go into a box, nor a box record into the party.');
    this.main.set(bytes, this.recordAt(box, slot));
    this.changed.add(box === -1 ? PARTY_BLOCK : boxBlock(box));
    if (box >= 0) this.unlockThrough(box);
  }

  private clear(box: number, slot: number): void {
    this.main.set(emptyRecord(box === -1), this.recordAt(box, slot));
    this.changed.add(box === -1 ? PARTY_BLOCK : boxBlock(box));
  }

  get unlockedBoxes(): number { return this.main[blockStart(BOX_NAMES_BLOCK) + UNLOCKED]; }

  private unlockThrough(box: number): void {
    if (box < this.unlockedBoxes) return;
    this.block(BOX_NAMES_BLOCK, true)[UNLOCKED] = Math.min(BOXES, (Math.floor(box / 8) + 1) * 8);
  }

  update(box: number, slot: number, change: (mon: Mon) => void): Mon {
    return this.edit(() => {
      const mon = this.readable(box, slot);
      const species = mon.species;
      const egg = mon.isEgg;
      change(mon);
      refreshPartyTail(mon);
      mon.refreshChecksum();
      this.store(box, slot, mon);
      if (mon.species !== species || (egg && !mon.isEgg)) this.register(mon);
      return mon;
    });
  }

  put(box: number, slot: number, mon: Mon): void {
    this.edit(() => {
      if (!this.exists(box, slot)) throw new Error('That slot does not exist.');
      if (box === -1) {
        if (slot < this.partyCount) this.storeParty(slot, mon);
        else {
          if (this.partyCount >= PARTY_SLOTS) throw new Error('The party is full.');
          this.addToParty(mon);
        }
      } else this.store(box, slot, mon.stored());
      this.register(mon);
    });
  }

  private storeParty(slot: number, mon: Mon): void {
    const member = mon.isParty ? mon.clone() : mon.asParty();
    refreshPartyTail(member);
    this.store(-1, slot, member);
  }

  private addToParty(mon: Mon): void {
    const count = this.partyCount;
    this.partyCount = count + 1;
    this.storeParty(count, mon);
  }

  private compactParty(from: number): void {
    const count = this.partyCount;
    for (let i = from; i < count - 1; i++) this.main.copyWithin(this.recordAt(-1, i), this.recordAt(-1, i + 1), this.recordAt(-1, i + 1) + PARTY);
    this.clear(-1, count - 1);
    this.partyCount = count - 1;
  }

  private partyKeepsOne(leaving: number[]): void {
    const left = [...Array(this.partyCount).keys()].filter((i) => !leaving.includes(i));
    if (left.length === 0) throw new Error('The party cannot be left empty.');
    if (left.every((i) => this.mon(-1, i)?.isEgg)) throw new Error('The party needs a Pokémon that is not an egg.');
  }

  move(from: Place, to: Place): void {
    if (from.box === to.box && from.slot === to.slot) return;
    this.edit(() => {
      if (!this.exists(to.box, to.slot)) throw new Error('That slot does not exist.');
      const source = this.mon(from.box, from.slot);
      if (!source) throw new Error('That slot is empty.');
      const target = this.mon(to.box, to.slot);
      if ((from.box === -1) !== (to.box === -1) && (!source.valid || (target && !target.valid)))
        throw new Error("A record that cannot be read cannot change between the party and a box.");

      if (from.box === -1 && to.box === -1) {
        const count = this.partyCount;
        if (to.slot < count) {
          const held = this.bytes(-1, to.slot).slice();
          this.main.set(this.bytes(-1, from.slot).slice(), this.recordAt(-1, to.slot));
          this.main.set(held, this.recordAt(-1, from.slot));
          this.changed.add(PARTY_BLOCK);
          return;
        }
        const moving = this.bytes(-1, from.slot).slice();
        this.compactParty(from.slot);
        this.main.set(moving, this.recordAt(-1, count - 1));
        this.partyCount = count;
        return;
      }
      if (to.box === -1) {
        if (!target) {
          if (this.partyCount >= PARTY_SLOTS) throw new Error('The party is full.');
          this.addToParty(source);
          this.clear(from.box, from.slot);
          return;
        }
        if (source.isEgg && [...Array(this.partyCount).keys()].every((i) => i === to.slot || this.mon(-1, i)?.isEgg))
          throw new Error('The party needs a Pokémon that is not an egg.');
        this.storeParty(to.slot, source);
        this.store(from.box, from.slot, target.stored());
        return;
      }
      if (from.box === -1) {
        if (!target) {
          this.partyKeepsOne([from.slot]);
          this.store(to.box, to.slot, source.stored());
          this.compactParty(from.slot);
          return;
        }
        if (target.isEgg) this.partyKeepsOne([from.slot]);
        this.store(to.box, to.slot, source.stored());
        this.storeParty(from.slot, target);
        return;
      }
      const kept = this.bytes(to.box, to.slot).slice();
      this.main.set(this.bytes(from.box, from.slot).slice(), this.recordAt(to.box, to.slot));
      this.main.set(kept, this.recordAt(from.box, from.slot));
      this.changed.add(boxBlock(from.box));
      this.changed.add(boxBlock(to.box));
      this.unlockThrough(to.box);
    });
  }

  release(box: number, slot: number): void {
    this.edit(() => {
      if (!this.mon(box, slot)) return;
      if (box === -1) {
        this.partyKeepsOne([slot]);
        this.compactParty(slot);
      } else this.clear(box, slot);
    });
  }

  firstEmpty(after: Place = { box: 0, slot: -1 }): Place | null {
    for (let i = Math.max(after.box, 0) * SLOTS + after.slot + 1; i < BOXES * SLOTS; i++) {
      const place = { box: Math.floor(i / SLOTS), slot: i % SLOTS };
      if (!this.mon(place.box, place.slot)) return place;
    }
    return null;
  }

  private nameAt(box: number) {
    return box < 24 ? blockStart(BOX_NAMES_BLOCK) + 4 + box * NAME_STRIDE : blockStart(NEW_BOX_NAMES_BLOCK) + (box - 24) * NAME_STRIDE;
  }
  private wallpaperAt(box: number) {
    return box < 24 ? blockStart(BOX_NAMES_BLOCK) + WALLPAPERS + box : blockStart(NEW_BOX_NAMES_BLOCK) + NEW_WALLPAPERS + box - 24;
  }
  private namesBlock = (box: number) => (box < 24 ? BOX_NAMES_BLOCK : NEW_BOX_NAMES_BLOCK);

  boxName(box: number): string {
    return readText(this.main, this.nameAt(box), NAME_SIZE).trim() || `Box ${box + 1}`;
  }

  setBoxName(box: number, name: string): void {
    this.edit(() => {
      writeText(this.main, this.nameAt(box), NAME_SIZE, name.trim() || `Box ${box + 1}`, 8);
      this.changed.add(this.namesBlock(box));
    });
  }

  wallpaper(box: number): number { return this.main[this.wallpaperAt(box)]; }

  setWallpaper(box: number, wallpaper: number): void {
    this.edit(() => {
      this.main[this.wallpaperAt(box)] = wallpaper;
      this.changed.add(this.namesBlock(box));
    });
  }

  private swapBytes(a: number, b: number, length: number) {
    const kept = this.main.slice(a, a + length);
    this.main.copyWithin(a, b, b + length);
    this.main.set(kept, b);
  }

  swapBoxes(a: number, b: number): void {
    if (a === b) return;
    this.edit(() => this.swapBoxesNow(a, b));
  }

  private swapBoxesNow(a: number, b: number): void {
    this.swapBytes(blockStart(boxBlock(a)), blockStart(boxBlock(b)), SLOTS * STORED);
    this.swapBytes(this.nameAt(a), this.nameAt(b), NAME_SIZE);
    this.swapBytes(this.wallpaperAt(a), this.wallpaperAt(b), 1);
    for (const k of [boxBlock(a), boxBlock(b), this.namesBlock(a), this.namesBlock(b)]) this.changed.add(k);
    for (const box of [a, b]) if ([...Array(SLOTS).keys()].some((slot) => this.mon(box, slot))) this.unlockThrough(box);
  }

  deleteBox(box: number): number {
    return this.edit(() => {
      let released = 0;
      for (let slot = 0; slot < SLOTS; slot++) {
        if (!this.mon(box, slot)) continue;
        const free = this.freeOutside(box);
        if (free) {
          this.main.set(this.bytes(box, slot).slice(), this.recordAt(free.box, free.slot));
          this.changed.add(boxBlock(free.box));
          this.unlockThrough(free.box);
        } else released++;
        this.clear(box, slot);
      }
      for (let moving = box; moving < BOXES - 1; moving++) this.swapBoxesNow(moving, moving + 1);
      return released;
    });
  }

  private freeOutside(box: number): Place | null {
    for (let i = 0; i < BOXES * SLOTS; i++) {
      const place = { box: Math.floor(i / SLOTS), slot: i % SLOTS };
      if (place.box !== box && !this.mon(place.box, place.slot)) return place;
    }
    return null;
  }

  private get trainerAt() { return blockStart(TRAINER_BLOCK); }
  get trainerName(): string { return readText(this.main, this.trainerAt + 4, 0x10); }
  get tid(): number { return u16(this.main, this.trainerAt + 0x14); }
  get sid(): number { return u16(this.main, this.trainerAt + 0x16); }
  get language(): number { return this.main[this.trainerAt + 0x1e] || 2; }
  get trainerGender(): number { return this.main[this.trainerAt + 0x21] & 1; }
  get money(): number { return u32(this.main, blockStart(MISC_BLOCK)); }
  get badges(): number { return this.main[blockStart(MISC_BLOCK) + 4]; }
  get bp(): number { return u16(this.main, blockStart(SUBWAY_BLOCK)); }
  get playTime(): [number, number, number] {
    const at = this.trainerAt + 0x24;
    return [u16(this.main, at), this.main[at + 2], this.main[at + 3]];
  }

  setTrainer(change: { name?: string; money?: number; badges?: number; bp?: number; playTime?: [number, number, number] }): void {
    this.edit(() => {
      if (change.name !== undefined && change.name.trim()) writeText(this.block(TRAINER_BLOCK, true), 4, 0x10, change.name, 7);
      if (change.money !== undefined) setU32(this.block(MISC_BLOCK, true), 0, Math.min(Math.max(Math.round(change.money), 0), 9_999_999));
      if (change.badges !== undefined) this.block(MISC_BLOCK, true)[4] = change.badges & 0xff;
      if (change.bp !== undefined) setU16(this.block(SUBWAY_BLOCK, true), 0, Math.min(Math.max(Math.round(change.bp), 0), 9999));
      if (change.playTime) {
        const [h, m, s] = change.playTime;
        const trainer = this.block(TRAINER_BLOCK, true);
        setU16(trainer, 0x24, Math.min(Math.max(h, 0), 999));
        trainer[0x26] = Math.min(Math.max(m, 0), 59);
        trainer[0x27] = Math.min(Math.max(s, 0), 59);
      }
    });
  }

  pocket(pocket: BagPocket): BagItem[] {
    const at = blockStart(BAG_BLOCK) + pocket.offset;
    const items: BagItem[] = [];
    for (let i = 0; i < pocket.capacity; i++) {
      const id = u16(this.main, at + 4 * i);
      if (id !== 0) items.push({ id, count: u16(this.main, at + 4 * i + 2) });
    }
    return items;
  }

  pocketItems(pocket: BagPocket): number[] {
    return ITEM_IDS.filter((id) => itemPocket(id) === pocket.name);
  }

  setPocket(pocket: BagPocket, items: BagItem[]): void {
    this.edit(() => this.writePocket(pocket, items));
  }

  private writePocket(pocket: BagPocket, items: BagItem[]): void {
    const kept = items.filter((item) => item.id > 0 && item.count > 0);
    if (kept.length > pocket.capacity) throw new Error(`The ${pocket.name} pocket holds ${pocket.capacity} kinds of items.`);
    for (const item of kept) if (itemPocket(item.id) !== pocket.name) throw new Error(`That item goes in another pocket.`);
    const bag = this.block(BAG_BLOCK, true).subarray(pocket.offset, pocket.offset + pocket.capacity * 4);
    bag.fill(0);
    kept.forEach((item, i) => {
      setU16(bag, 4 * i, item.id);
      setU16(bag, 4 * i + 2, Math.min(item.count, pocket.max));
    });
  }

  bagCount(id: number): number {
    const pocket = POCKETS.find((p) => p.name === itemPocket(id));
    return pocket ? this.pocket(pocket).filter((item) => item.id === id).reduce((sum, item) => sum + item.count, 0) : 0;
  }

  takeFromBag(id: number): void {
    const pocket = POCKETS.find((p) => p.name === itemPocket(id));
    if (!pocket) return;
    const items = this.pocket(pocket).map((item) => (item.id === id ? { ...item, count: item.count - 1 } : item));
    this.writePocket(pocket, items);
  }

  private get hasArrays(): boolean { return this.payload.length >= EXT_FORMS + 2 * 4096; }

  seen(id: number): boolean {
    if (this.hasArrays) return [0, 1, 2, 3].some((r) => getBit(this.payload, EXT_SEEN + r * 0x200, id));
    const dex = this.block(DEX_BLOCK);
    return id <= 649 && [0, 1, 2, 3].some((r) => getBit(dex, DEX_SEEN + r * DEX_REGION, id - 1));
  }

  caught(id: number): boolean {
    return this.hasArrays ? getBit(this.payload, EXT_CAUGHT, id) : id <= 649 && getBit(this.block(DEX_BLOCK), DEX_CAUGHT, id - 1);
  }

  dexCounts(): { seen: number; caught: number; total: number } {
    return { seen: SPECIES_IDS.filter((id) => this.seen(id)).length, caught: SPECIES_IDS.filter((id) => this.caught(id)).length, total: SPECIES_IDS.length };
  }

  setDex(id: number, seen: boolean, caught: boolean): void {
    this.edit(() => {
      this.requireArrays();
      this.writeDex(id, seen || caught, caught, genderRatio(id) === 254, false);
    });
  }

  fillDex(caught = true): void {
    this.edit(() => {
      this.requireArrays();
      for (const id of SPECIES_IDS) this.writeDex(id, true, caught || this.caught(id), genderRatio(id) === 254, false);
    });
  }

  private requireArrays() {
    if (!this.hasArrays) throw new Error("This save's Pokédex data is too short to edit.");
  }

  register(mon: Mon): void {
    if (!this.hasArrays || mon.isEgg || !mon.valid) return;
    this.writeDex(mon.species, true, true, mon.gender === 1, mon.isShiny);
  }

  private writeDex(id: number, seen: boolean, caught: boolean, female: boolean, shiny: boolean): void {
    const region = (shiny ? 2 : 0) | (female ? 1 : 0);
    const vanilla = id <= 649;
    const dex = this.block(DEX_BLOCK, vanilla);
    this.payloadChanged = true;
    putBit(this.payload, EXT_CAUGHT, id, caught);
    if (vanilla) {
      putBit(dex, DEX_CAUGHT, id - 1, caught);
      const language = DEX_LANGUAGE_BIT[this.language];
      if (caught && id <= 493 && language !== undefined) putBit(dex, DEX_LANGUAGES, (id - 1) * 7 + language, true);
    }
    if (!seen) {
      for (let r = 0; r < 4; r++) {
        putBit(this.payload, EXT_SEEN + r * 0x200, id, false);
        putBit(this.payload, EXT_SHOWN + r * 0x200, id, false);
        if (vanilla) {
          putBit(dex, DEX_SEEN + r * DEX_REGION, id - 1, false);
          putBit(dex, DEX_SHOWN + r * DEX_REGION, id - 1, false);
        }
      }
      setU16(this.payload, EXT_FORMS + 2 * id, 0xffff);
      return;
    }
    putBit(this.payload, EXT_SEEN + region * 0x200, id, true);
    if (vanilla) putBit(dex, DEX_SEEN + region * DEX_REGION, id - 1, true);
    if (![0, 1, 2, 3].some((r) => getBit(this.payload, EXT_SHOWN + r * 0x200, id))) {
      putBit(this.payload, EXT_SHOWN + region * 0x200, id, true);
      if (vanilla) putBit(dex, DEX_SHOWN + region * DEX_REGION, id - 1, true);
    }
    if (u16(this.payload, EXT_FORMS + 2 * id) === 0xffff) setU16(this.payload, EXT_FORMS + 2 * id, 0);
  }

  daycare(slot: number): { mon: Mon; exp: number } | null {
    const at = blockStart(DAYCARE_BLOCK) + slot * DAYCARE_SLOT;
    if (u32(this.main, at) !== 1) return null;
    const mon = Mon.fromEncrypted(this.main.subarray(at + 4, at + 4 + PARTY));
    return !mon.isEmpty && mon.valid ? { mon, exp: u32(this.main, at + 4 + PARTY) } : null;
  }

  get daycareEgg(): boolean { return (this.main[blockStart(DAYCARE_BLOCK) + 0x1c8] & 1) === 1; }

  withdraw(slot: number): Place {
    return this.edit(() => {
      const left = this.daycare(slot);
      if (!left) throw new Error('That Day Care slot is empty.');
      const free = this.firstEmpty();
      if (!free) throw new Error('Every box is full.');
      this.store(free.box, free.slot, left.mon.stored());
      const block = this.block(DAYCARE_BLOCK, true);
      block.fill(0, slot * DAYCARE_SLOT, (slot + 1) * DAYCARE_SLOT);
      return free;
    });
  }

  everyMon(): { place: Place; mon: Mon }[] {
    const all: { place: Place; mon: Mon }[] = [];
    for (let slot = 0; slot < this.partyCount; slot++) {
      const mon = this.mon(-1, slot);
      if (mon) all.push({ place: { box: -1, slot }, mon });
    }
    for (let box = 0; box < BOXES; box++)
      for (let slot = 0; slot < SLOTS; slot++) {
        const mon = this.mon(box, slot);
        if (mon) all.push({ place: { box, slot }, mon });
      }
    return all;
  }

  updateMany(places: Place[], change: (mon: Mon) => void): number {
    return this.edit(() => {
      let touched = 0;
      for (const { box, slot } of places) {
        const mon = this.mon(box, slot);
        if (!mon || !mon.valid) continue;
        const before = mon.encrypted();
        change(mon);
        refreshPartyTail(mon);
        mon.refreshChecksum();
        const after = mon.encrypted();
        if (after.every((b, i) => b === before[i])) continue;
        this.store(box, slot, mon);
        this.register(mon);
        touched++;
      }
      return touched;
    });
  }

  placeMany(entries: { place: Place; mon: Mon }[]): void {
    this.edit(() => {
      for (const { place, mon } of entries) {
        this.store(place.box, place.slot, mon.stored());
        this.register(mon);
      }
    });
  }

  sortBoxes(key: (mon: Mon) => (number | string)[]): void {
    this.edit(() => {
      const records = [];
      for (let box = 0; box < BOXES; box++)
        for (let slot = 0; slot < SLOTS; slot++) {
          const mon = this.mon(box, slot);
          if (mon) records.push({ bytes: this.bytes(box, slot).slice(), key: mon.valid ? key(mon) : [Infinity], valid: mon.valid });
        }
      const order = records.map((r, i) => ({ ...r, i })).sort((a, b) => {
        for (let k = 0; k < Math.max(a.key.length, b.key.length); k++) {
          const [x, y] = [a.key[k], b.key[k]];
          if (x === y) continue;
          return typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : Number(x) - Number(y);
        }
        return a.i - b.i;
      });
      for (let i = 0; i < BOXES * SLOTS; i++) {
        const [box, slot] = [Math.floor(i / SLOTS), i % SLOTS];
        const next = order[i]?.bytes ?? emptyRecord();
        if (next.every((b, j) => b === this.main[this.recordAt(box, slot) + j])) continue;
        this.main.set(next, this.recordAt(box, slot));
        this.changed.add(boxBlock(box));
        if (order[i]) this.unlockThrough(box);
      }
    });
  }
}

