import { setU16, setU32, u16, u32 } from './bytes';
import { genderRatio, isSpecies } from './data';
import { readText, writeText } from './text';

export const STORED = 136;
export const PARTY = 220;

const POSITION = [
  0, 1, 2, 3, 0, 1, 3, 2, 0, 2, 1, 3, 0, 3, 1, 2, 0, 2, 3, 1, 0, 3, 2, 1,
  1, 0, 2, 3, 1, 0, 3, 2, 2, 0, 1, 3, 3, 0, 1, 2, 2, 0, 3, 1, 3, 0, 2, 1,
  1, 2, 0, 3, 1, 3, 0, 2, 2, 1, 0, 3, 3, 1, 0, 2, 2, 3, 0, 1, 3, 2, 0, 1,
  1, 2, 3, 0, 1, 3, 2, 0, 2, 1, 3, 0, 3, 1, 2, 0, 2, 3, 1, 0, 3, 2, 1, 0,
];
const INVERSE = [0, 1, 2, 4, 3, 5, 6, 7, 12, 18, 13, 19, 8, 10, 14, 20, 16, 22, 9, 11, 15, 21, 17, 23];

function crypt(b: Uint8Array, start: number, end: number, seed: number): void {
  for (let i = start; i < end; i += 2) {
    seed = (Math.imul(0x41c64e6d, seed) + 0x6073) >>> 0;
    b[i] ^= (seed >>> 16) & 0xff;
    b[i + 1] ^= seed >>> 24;
  }
}

function shuffle(b: Uint8Array, row: number): void {
  const blocks = [0, 1, 2, 3].map((i) => b.slice(8 + 32 * i, 40 + 32 * i));
  for (let i = 0; i < 4; i++) b.set(blocks[POSITION[row * 4 + i]], 8 + 32 * i);
}

const checksum = (b: Uint8Array) => {
  let sum = 0;
  for (let i = 8; i < STORED; i += 2) sum += u16(b, i);
  return sum & 0xffff;
};

export function decrypt(encrypted: Uint8Array): Uint8Array {
  const b = encrypted.slice();
  const pid = u32(b, 0);
  crypt(b, 8, STORED, u16(b, 6));
  if (b.length > STORED) crypt(b, STORED, b.length, pid);
  shuffle(b, ((pid >>> 13) & 31) % 24);
  return b;
}

export function encrypt(plain: Uint8Array): Uint8Array {
  const b = plain.slice();
  const pid = u32(b, 0);
  shuffle(b, INVERSE[((pid >>> 13) & 31) % 24]);
  crypt(b, 8, STORED, u16(b, 6));
  if (b.length > STORED) crypt(b, STORED, b.length, pid);
  return b;
}

export const genderFromPid = (pid: number, ratio: number) =>
  ratio === 255 ? 2 : ratio === 254 ? 1 : ratio === 0 ? 0 : (pid & 0xff) < ratio ? 1 : 0;

const B2A = [0x42, 0x32, 0x41, 0x01];
const EV_ORDER = [0, 1, 2, 4, 5, 3];
const IV_ORDER = [0, 1, 2, 4, 5, 3];

export class Mon {
  readonly data: Uint8Array;

  constructor(plain: Uint8Array) {
    this.data = plain.slice();
  }

  static fromEncrypted(bytes: Uint8Array): Mon {
    return new Mon(decrypt(bytes));
  }

  static blank(party = false): Mon {
    return new Mon(new Uint8Array(party ? PARTY : STORED));
  }

  clone(): Mon {
    return new Mon(this.data);
  }

  get isParty() { return this.data.length === PARTY; }
  get isEmpty() { return this.data.subarray(0, STORED).every((b) => b === 0); }
  get checksumValid() { return checksum(this.data) === u16(this.data, 6); }
  get valid() { return this.checksumValid && isSpecies(this.species); }

  private b(o: number) { return this.data[o]; }
  private setB(o: number, v: number) { this.data[o] = v & 0xff; }
  private bit(o: number, bit: number) { return (this.data[o] >> bit) & 1; }
  private setBit(o: number, bit: number, on: boolean) { this.data[o] = on ? this.data[o] | (1 << bit) : this.data[o] & ~(1 << bit); }

  get pid() { return u32(this.data, 0); }
  set pid(v) { setU32(this.data, 0, v >>> 0); }
  get species() { return u16(this.data, 0x08); }
  set species(v) { setU16(this.data, 0x08, v); }
  get item() { return u16(this.data, 0x0a); }
  set item(v) { setU16(this.data, 0x0a, v); }
  get tid() { return u16(this.data, 0x0c); }
  set tid(v) { setU16(this.data, 0x0c, v); }
  get sid() { return u16(this.data, 0x0e); }
  set sid(v) { setU16(this.data, 0x0e, v); }
  get exp() { return u32(this.data, 0x10); }
  set exp(v) { setU32(this.data, 0x10, v); }
  get friendship() { return this.b(0x14); }
  set friendship(v) { this.setB(0x14, Math.min(Math.max(v, 0), 255)); }

  get ability() {
    const marked = B2A.every((c, i) => this.data[0x44 + i] === c);
    return marked ? (this.data[0x43] << 8) | this.data[0x15] : this.data[0x15];
  }
  set ability(v) {
    this.data[0x15] = v & 0xff;
    if (v > 0xff) {
      this.data[0x43] = v >> 8;
      this.data.set(B2A, 0x44);
    } else this.data.fill(0, 0x43, 0x48);
  }

  get markings() { return this.b(0x16); }
  set markings(v) { this.setB(0x16, v & 0x3f); }
  get language() { return this.b(0x17); }
  set language(v) { this.setB(0x17, v); }

  get evs() { return EV_ORDER.map((k) => this.data[0x18 + k]); }
  set evs(v) { EV_ORDER.forEach((k, i) => this.setB(0x18 + k, Math.min(Math.max(v[i], 0), 255))); }
  get contest() { return [0, 1, 2, 3, 4, 5].map((i) => this.data[0x1e + i]); }
  set contest(v) { v.forEach((x, i) => this.setB(0x1e + i, Math.min(Math.max(x, 0), 255))); }

  ribbon(offset: number, bit: number) { return this.bit(offset, bit) === 1; }
  setRibbon(offset: number, bit: number, on: boolean) { this.setBit(offset, bit, on); }

  get moves() { return [0, 1, 2, 3].map((i) => u16(this.data, 0x28 + 2 * i)); }
  set moves(v) { v.forEach((m, i) => setU16(this.data, 0x28 + 2 * i, m)); }
  get pp() { return [0, 1, 2, 3].map((i) => this.data[0x30 + i]); }
  set pp(v) { v.forEach((p, i) => this.setB(0x30 + i, p)); }
  get ppUps() { return [0, 1, 2, 3].map((i) => this.data[0x34 + i]); }
  set ppUps(v) { v.forEach((p, i) => this.setB(0x34 + i, p)); }

  private get iv32() { return u32(this.data, 0x38); }
  private set iv32(v) { setU32(this.data, 0x38, v >>> 0); }
  get ivs() { return IV_ORDER.map((k) => (this.iv32 >>> (5 * k)) & 31); }
  set ivs(v) {
    let iv = this.iv32 & 0xc0000000;
    IV_ORDER.forEach((k, i) => (iv |= (Math.min(Math.max(v[i], 0), 31) << (5 * k)) >>> 0));
    this.iv32 = iv >>> 0;
  }
  get isEgg() { return ((this.iv32 >>> 30) & 1) === 1; }
  set isEgg(v) { this.iv32 = v ? (this.iv32 | 0x40000000) >>> 0 : this.iv32 & ~0x40000000; }
  get isNicknamed() { return this.iv32 >>> 31 === 1; }
  set isNicknamed(v) { this.iv32 = v ? (this.iv32 | 0x80000000) >>> 0 : this.iv32 & 0x7fffffff; }

  get fateful() { return this.bit(0x40, 0) === 1; }
  set fateful(v) { this.setBit(0x40, 0, v); }
  get gender() { return this.bit(0x40, 2) ? 2 : this.bit(0x40, 1) ? 1 : 0; }
  set gender(v) { this.setB(0x40, (this.data[0x40] & ~6) | (v === 2 ? 4 : v === 1 ? 2 : 0)); }
  get form() { return this.data[0x40] >> 3; }
  set form(v) { this.setB(0x40, (this.data[0x40] & 7) | (v << 3)); }
  get nature() { return this.b(0x41); }
  set nature(v) { this.setB(0x41, v); }
  get hiddenAbility() { return this.bit(0x42, 0) === 1; }
  set hiddenAbility(v) { this.setBit(0x42, 0, v); }

  get nickname() { return readText(this.data, 0x48, 22); }
  set nickname(v) { writeText(this.data, 0x48, 22, v, 10); }
  get version() { return this.b(0x5f); }
  set version(v) { this.setB(0x5f, v); }
  get otName() { return readText(this.data, 0x68, 16); }
  set otName(v) { writeText(this.data, 0x68, 16, v, 7); }

  date(o: number): string {
    const [y, m, d] = [this.data[o], this.data[o + 1], this.data[o + 2]];
    return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${2000 + y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
  }
  setDate(o: number, iso: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    this.data.set(match ? [Number(match[1]) - 2000, Number(match[2]), Number(match[3])] : [0, 0, 0], o);
  }
  get eggDate() { return this.date(0x78); }
  set eggDate(v) { this.setDate(0x78, v); }
  get metDate() { return this.date(0x7b); }
  set metDate(v) { this.setDate(0x7b, v); }
  get eggLocation() { return u16(this.data, 0x7e); }
  set eggLocation(v) { setU16(this.data, 0x7e, v); }
  get metLocation() { return u16(this.data, 0x80); }
  set metLocation(v) { setU16(this.data, 0x80, v); }
  get pokerus() { return this.b(0x82); }
  set pokerus(v) { this.setB(0x82, v); }
  get ball() { return this.b(0x83); }
  set ball(v) { this.setB(0x83, v); }
  get metLevel() { return this.data[0x84] & 0x7f; }
  set metLevel(v) { this.setB(0x84, (this.data[0x84] & 0x80) | (v & 0x7f)); }
  get otGender() { return this.data[0x84] >> 7; }
  set otGender(v) { this.setB(0x84, (this.data[0x84] & 0x7f) | ((v & 1) << 7)); }

  get shinyXor() { return (this.tid ^ this.sid ^ (this.pid >>> 16) ^ (this.pid & 0xffff)) & 0xffff; }
  get isShiny() { return this.shinyXor < 8; }

  setShiny(shiny: boolean) {
    const xor = this.shinyXor;
    const wanted = shiny ? xor & 1 : xor | 0x8000;
    const lo = this.pid & 0xffff;
    const hi = (this.tid ^ this.sid ^ wanted ^ lo) & 0xffff;
    this.pid = ((hi << 16) | lo) >>> 0;
  }

  setGenderByPid(gender: number, ratio = genderRatio(this.species)) {
    const low = this.pid & 0xff;
    const wanted = gender === 1 ? low & 1 : 0xfe | (low & 1);
    const lo = (this.pid & 0xff00) | wanted;
    const hi = (this.tid ^ this.sid ^ lo ^ this.shinyXor) & 0xffff;
    this.pid = ((hi << 16) | lo) >>> 0;
    this.gender = genderFromPid(this.pid, ratio);
  }

  get status() { return this.isParty ? u32(this.data, 0x88) : 0; }
  set status(v) { if (this.isParty) setU32(this.data, 0x88, v); }
  get level() { return this.isParty ? this.data[0x8c] : 0; }
  set level(v) { if (this.isParty) this.data[0x8c] = v; }
  get hp() { return this.isParty ? u16(this.data, 0x8e) : 0; }
  set hp(v) { if (this.isParty) setU16(this.data, 0x8e, v); }
  get stats() { return this.isParty ? [0x90, 0x92, 0x94, 0x98, 0x9a, 0x96].map((o) => u16(this.data, o)) : []; }
  set stats(v) { if (this.isParty) [0x90, 0x92, 0x94, 0x98, 0x9a, 0x96].forEach((o, i) => setU16(this.data, o, v[i])); }

  refreshChecksum() { setU16(this.data, 6, checksum(this.data)); }

  stored(): Mon { return new Mon(this.data.subarray(0, STORED)); }

  asParty(): Mon {
    const party = new Uint8Array(PARTY);
    party.set(this.data.subarray(0, STORED));
    return new Mon(party);
  }

  encrypted(): Uint8Array {
    const plain = this.data.slice();
    setU16(plain, 6, checksum(plain));
    return encrypt(plain);
  }
}

export const emptyRecord = (party = false) => encrypt(new Uint8Array(party ? PARTY : STORED));
