import { ascii, crc16, equal, setU16, setU32, sha256, u16, u32 } from './bytes';
import { encrypt } from './mon';
import { writeText } from './text';

export const FILE_SIZE = 0x100000;
export const MIRROR = 0xc5000;
export const TABLE = 0x36200;
export const COUNTER = 0x362b4;
const TABLE_SIZE = 0x362b8;
const MAGIC_AT = 0x362bc;
const TABLE_CRC = 0x362c2;
export const COPY_END = 0x362c4;
const MAGIC = 0x31053527;

export const EXT_SLOTS = [0x80000, 0xa0000];
const EXT_SIZE = 0x20000;
export const EXT_HEADER = 0x80;
const EXT_LENGTH = 0x0c;
const EXT_COUNTER = 0x14;
const BINDING = 0x34;
const SELF = 0x54;
const EXT_MAGIC = ascii('B2DEXEXT');
const SALT = ascii('B2DEX-native-v2\0');
const COMMIT = ascii('B2DEX-COMMIT-v1!');
export const EXT_DEX_COPY = 0x4000;

const DESMUME_FOOTER = 0x7a;
const DESMUME_END = ascii('|-DESMUME SAVE-|');

export const BOX_NAMES_BLOCK = 0;
export const BAG_BLOCK = 25;
export const PARTY_BLOCK = 26;
export const TRAINER_BLOCK = 27;
export const DAYCARE_BLOCK = 50;
export const MISC_BLOCK = 52;
export const DEX_BLOCK = 54;
export const SUBWAY_BLOCK = 57;
export const NEW_BOX_NAMES_BLOCK = 89;
export const BLOCK_COUNT = 90;

const boxes = (first: number) => Array.from({ length: 16 }, (_, i) => [first + i * 0x1000, 0xff0]);

export const BLOCKS: number[][] = [
  [0x00000, 0x03e0],
  ...Array.from({ length: 24 }, (_, i) => [0x400 + i * 0x1000, 0xff0]),
  [0x18400, 0x09ec], [0x18e00, 0x0534], [0x19400, 0x00b0],
  [0x19500, 0x00a8], [0x19600, 0x1338], [0x1aa00, 0x07c4], [0x1b200, 0x0d54], [0x1c000, 0x0094],
  [0x1c100, 0x0658], [0x1c800, 0x0a94], [0x1d300, 0x01ac], [0x1d500, 0x03ec], [0x1d900, 0x005c],
  [0x1da00, 0x01e0], [0x1dc00, 0x00a8], [0x1dd00, 0x0460], [0x1e200, 0x1400], [0x1f700, 0x02a4],
  [0x1fa00, 0x00e0], [0x1fb00, 0x034c], [0x1ff00, 0x04e0], [0x20400, 0x00f8], [0x20500, 0x02fc],
  [0x20800, 0x0094], [0x20900, 0x035c], [0x20d00, 0x01d4], [0x20f00, 0x01e0],
  [0x21100, 0x00f0], [0x21200, 0x01b4], [0x21400, 0x04dc], [0x21900, 0x0034], [0x21a00, 0x003c], [0x21b00, 0x01ac],
  [0x21d00, 0x0b90], [0x22900, 0x00ac], [0x22a00, 0x0850], [0x23300, 0x0284], [0x23600, 0x0010],
  [0x23700, 0x00a8], [0x23800, 0x016c], [0x23a00, 0x0080], [0x23b00, 0x00fc], [0x23c00, 0x16a8],
  [0x25300, 0x0498], [0x25800, 0x0060], [0x25900, 0x00fc], [0x25a00, 0x03e4], [0x25e00, 0x00f0],
  ...boxes(0x25f00),
  [0x35f00, 0x0290],
];

export const boxBlock = (box: number) => (box < 24 ? 1 + box : 73 + box - 24);
export const blockStart = (block: number) => BLOCKS[block][0];

export function image(file: Uint8Array): Uint8Array | null {
  if (file.length === FILE_SIZE) return file.subarray(0, FILE_SIZE);
  if (file.length === FILE_SIZE + DESMUME_FOOTER && equal(file.subarray(file.length - 16), DESMUME_END)) return file.subarray(0, FILE_SIZE);
  return null;
}

const hasTable = (img: Uint8Array, copy: number) => u32(img, copy + MAGIC_AT) === MAGIC && u32(img, copy + TABLE_SIZE) === COPY_END;
const tableCrc = (img: Uint8Array, copy: number) => crc16(img.subarray(copy + TABLE, copy + COUNTER));
export const counter = (img: Uint8Array, copy: number) => u32(img, copy + COUNTER);

function copyValid(img: Uint8Array, copy: number): boolean {
  if (!hasTable(img, copy) || tableCrc(img, copy) !== u16(img, copy + TABLE_CRC)) return false;
  return BLOCKS.every(([offset, length], k) => {
    const crc = crc16(img.subarray(copy + offset, copy + offset + length));
    return u16(img, copy + offset + length + 2) === crc && u16(img, copy + TABLE + 2 * k) === crc;
  });
}

export const payloadLength = (img: Uint8Array, slot: number) => u32(img, slot + EXT_LENGTH);

async function selfHash(img: Uint8Array, slot: number): Promise<Uint8Array> {
  const length = payloadLength(img, slot);
  const data = new Uint8Array(EXT_HEADER + length);
  data.set(img.subarray(slot, slot + EXT_HEADER + length));
  data.fill(0, SELF, SELF + 32);
  return sha256(data);
}

async function binding(img: Uint8Array, copy: number): Promise<Uint8Array> {
  const total = SALT.length + BLOCKS.reduce((sum, [, length]) => sum + 8 + length, 0) + COPY_END - TABLE;
  const data = new Uint8Array(total);
  data.set(SALT);
  let at = SALT.length;
  BLOCKS.forEach(([offset, length], k) => {
    setU32(data, at, k);
    setU32(data, at + 4, length);
    data.set(img.subarray(copy + offset, copy + offset + length), at + 8);
    at += 8 + length;
  });
  data.set(img.subarray(copy + TABLE, copy + COPY_END), at);
  return sha256(data);
}

async function slotIntact(img: Uint8Array, slot: number): Promise<boolean> {
  if (!equal(img.subarray(slot, slot + 8), EXT_MAGIC) || !equal(img.subarray(slot + EXT_SIZE - 16, slot + EXT_SIZE), COMMIT)) return false;
  if (payloadLength(img, slot) > EXT_SIZE - EXT_HEADER - 16) return false;
  return equal(await selfHash(img, slot), img.subarray(slot + SELF, slot + SELF + 32));
}

export type Layout = { copy: number; live: number; readOnly: string | null };

export async function readLayout(img: Uint8Array): Promise<Layout | null> {
  if (img.length !== FILE_SIZE || (!hasTable(img, 0) && !hasTable(img, MIRROR))) return null;
  const a = copyValid(img, 0);
  const b = copyValid(img, MIRROR);
  if (!a && !b) return null;
  const copy = a && (!b || counter(img, 0) >= counter(img, MIRROR)) ? 0 : MIRROR;
  const intact = await Promise.all(EXT_SLOTS.map((slot) => slotIntact(img, slot)));
  if (!intact.some(Boolean)) return null;
  const live = EXT_SLOTS.filter((slot, i) => intact[i] && u32(img, slot + EXT_COUNTER) === counter(img, copy));
  const dex = BLOCKS[DEX_BLOCK];
  let readOnly: string | null = null;
  if (!a || !b || !equal(img.subarray(0, COPY_END), img.subarray(MIRROR, MIRROR + COPY_END)))
    readOnly = 'Its two copies differ, as when a save in the game was cut off. Save once in the game, then open it again.';
  else if (live.length !== 1)
    readOnly = 'No hack data matches its last save, so the seal the game checks cannot be redone.';
  else if (
    !equal(await binding(img, copy), img.subarray(live[0] + BINDING, live[0] + BINDING + 32)) ||
    payloadLength(img, live[0]) < EXT_DEX_COPY + dex[1] ||
    !equal(img.subarray(live[0] + EXT_HEADER + EXT_DEX_COPY, live[0] + EXT_HEADER + EXT_DEX_COPY + dex[1]), img.subarray(copy + dex[0], copy + dex[0] + dex[1]))
  )
    readOnly = 'Its seal is not the one Boundless Black 2 v1.0.9 writes (another version, or a save another tool changed). The game would erase it.';
  return { copy, live: live.length === 1 ? live[0] : -1, readOnly };
}

export async function seal(img: Uint8Array, main: Uint8Array, changed: Iterable<number>, live: number, payload: Uint8Array): Promise<void> {
  const blocks = [...changed];
  for (const copy of [0, MIRROR]) {
    for (const k of blocks) {
      const [offset, length] = BLOCKS[k];
      img.set(main.subarray(offset, offset + length), copy + offset);
      const crc = crc16(main.subarray(offset, offset + length));
      setU16(img, copy + offset + length + 2, crc);
      setU16(img, copy + TABLE + 2 * k, crc);
    }
    setU16(img, copy + TABLE_CRC, tableCrc(img, copy));
  }
  img.set(payload, live + EXT_HEADER);
  const [dexOffset, dexLength] = BLOCKS[DEX_BLOCK];
  img.set(img.subarray(dexOffset, dexOffset + dexLength), live + EXT_HEADER + EXT_DEX_COPY);
  img.set(await binding(img, 0), live + BINDING);
  img.set(await selfHash(img, live), live + SELF);
}

export async function blankImage(): Promise<Uint8Array> {
  const img = new Uint8Array(FILE_SIZE);
  const main = img.subarray(0, COPY_END);
  const emptyBox = encrypt(new Uint8Array(136));
  const emptyParty = encrypt(new Uint8Array(220));
  for (let box = 0; box < 40; box++)
    for (let slot = 0; slot < 30; slot++) main.set(emptyBox, blockStart(boxBlock(box)) + slot * 136);
  for (let slot = 0; slot < 6; slot++) main.set(emptyParty, blockStart(PARTY_BLOCK) + 8 + slot * 220);
  main[blockStart(BOX_NAMES_BLOCK) + 0x3dd] = 8;
  for (let box = 0; box < 40; box++)
    main[box < 24 ? blockStart(BOX_NAMES_BLOCK) + 0x3c4 + box : blockStart(NEW_BOX_NAMES_BLOCK) + 0x280 + box - 24] = box % 16;
  const trainer = blockStart(TRAINER_BLOCK);
  writeText(main, trainer + 4, 0x10, 'Trainer', 7);
  main[trainer + 0x1e] = 2;
  main[trainer + 0x1f] = 23;
  setU32(main, COUNTER, 1);
  setU32(main, TABLE_SIZE, COPY_END);
  setU32(main, MAGIC_AT, MAGIC);
  img.copyWithin(MIRROR, 0, COPY_END);
  const slot = EXT_SLOTS[0];
  img.set(EXT_MAGIC, slot);
  setU16(img, slot + 8, 1);
  setU16(img, slot + 0x0a, EXT_HEADER);
  setU32(img, slot + EXT_LENGTH, 0x471c);
  setU32(img, slot + 0x10, 0x1000);
  setU32(img, slot + EXT_COUNTER, 1);
  setU32(img, slot + 0x1c, 1);
  img.set(COMMIT, slot + EXT_SIZE - 16);
  const payload = new Uint8Array(0x471c);
  payload.fill(0xff, 0x2000, 0x4000);
  await seal(img, img.slice(0, COPY_END), BLOCKS.keys(), slot, payload);
  return img;
}
