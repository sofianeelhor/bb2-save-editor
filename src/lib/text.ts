import { setU16, u16 } from './bytes';

const MALE = 0x246d;
const FEMALE = 0x246e;

export function readText(b: Uint8Array, o: number, bytes: number): string {
  let text = '';
  for (let i = 0; i < bytes; i += 2) {
    const c = u16(b, o + i);
    if (c === 0xffff || c === 0) break;
    text += c === MALE ? '♂' : c === FEMALE ? '♀' : String.fromCharCode(c);
  }
  return text;
}

export function fit(text: string, max: number): string {
  return [...text.trim()].filter((c) => c.length === 1 && c >= ' ' && c !== '\u007f').slice(0, max).join('');
}

export function writeText(b: Uint8Array, o: number, bytes: number, text: string, max: number): void {
  const chars = [...fit(text, max)];
  const fullWidth = chars.some((c) => {
    const n = c.charCodeAt(0);
    return n >> 12 !== 0 && n >> 12 !== 0xe && c !== '♂' && c !== '♀';
  });
  b.fill(0, o, o + bytes);
  chars.forEach((c, i) => setU16(b, o + 2 * i, !fullWidth && c === '♂' ? MALE : !fullWidth && c === '♀' ? FEMALE : c.charCodeAt(0)));
  if (chars.length * 2 < bytes) setU16(b, o + chars.length * 2, 0xffff);
}
