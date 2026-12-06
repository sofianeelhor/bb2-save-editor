import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

export type SaveFile = { path: string; sha1: string; bytes: Uint8Array };

export const SAVES: SaveFile[] = (process.env.BB2_SAVES ?? '')
  .split(':')
  .filter((path) => path && existsSync(path))
  .map((path) => {
    const bytes = new Uint8Array(readFileSync(path));
    return { path, sha1: createHash('sha1').update(bytes).digest('hex'), bytes };
  });

export const ISSUE_98 = SAVES.find((s) => s.sha1.startsWith('0493657b'));
