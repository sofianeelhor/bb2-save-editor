import { expect, test } from 'vitest';
import { iconCell } from '../src/lib/data';

test('icons follow the game for forms, female icons and eggs', () => {
  expect(iconCell(6, 1, false, false)).not.toBe(iconCell(6, 0, false, false));
  expect(iconCell(493, 5, false, false)).toBe(iconCell(493, 0, false, false));
  expect(iconCell(493, 17, false, false)).not.toBe(iconCell(493, 0, false, false));
  expect(iconCell(592, 0, true, false)).not.toBe(iconCell(592, 0, false, false));
  expect(iconCell(25, 0, true, false)).toBe(iconCell(25, 0, false, false));
  expect(iconCell(201, 40, false, false)).toBe(iconCell(201, 0, false, false));
  expect(iconCell(490, 0, false, true)).not.toBe(iconCell(1, 0, false, true));
  expect(iconCell(1000, 0, false, true)).toBe(iconCell(1, 0, false, true));
  expect(iconCell(9999, 0, false, false)).toBe(-1);
});
