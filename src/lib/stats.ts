const curve = (rate: number, n: number): number => {
  if (n <= 1) return 0;
  const cube = n ** 3;
  switch (rate) {
    case 1:
      return n <= 50 ? Math.floor((cube * (100 - n)) / 50)
        : n <= 68 ? Math.floor((cube * (150 - n)) / 100)
        : n <= 98 ? Math.floor((cube * Math.floor((1911 - 10 * n) / 3)) / 500)
        : Math.floor((cube * (160 - n)) / 100);
    case 2:
      return n <= 15 ? Math.floor((cube * (Math.floor((n + 1) / 3) + 24)) / 50)
        : n <= 36 ? Math.floor((cube * (n + 14)) / 50)
        : Math.floor((cube * (Math.floor(n / 2) + 32)) / 50);
    case 3:
      return Math.floor((6 * cube) / 5) - 15 * n * n + 100 * n - 140;
    case 4:
      return Math.floor((4 * cube) / 5);
    case 5:
      return Math.floor((5 * cube) / 4);
    default:
      return cube;
  }
};

const TABLE = [0, 1, 2, 3, 4, 5].map((rate) => Array.from({ length: 101 }, (_, n) => curve(rate, n)));

export const expAt = (rate: number, level: number): number => TABLE[rate][Math.min(Math.max(level, 1), 100)];

export function levelOf(rate: number, exp: number): number {
  const table = TABLE[rate];
  let level = 1;
  while (level < 100 && table[level + 1] <= exp) level++;
  return level;
}

const NATURE_ORDER = [1, 2, 5, 3, 4];

export const natureEffect = (nature: number) => ({ up: NATURE_ORDER[Math.floor(nature / 5) % 5], down: NATURE_ORDER[nature % 5] });

export function computeStats(bases: number[], ivs: number[], evs: number[], nature: number, level: number, oneHp = false): number[] {
  const { up, down } = natureEffect(nature);
  return bases.map((base, i) => {
    const raw = Math.floor(((2 * base + ivs[i] + Math.floor(evs[i] / 4)) * level) / 100);
    if (i === 0) return oneHp ? 1 : raw + level + 10;
    const stat = raw + 5;
    if (up === down) return stat;
    return i === up ? Math.floor((stat * 110) / 100) : i === down ? Math.floor((stat * 90) / 100) : stat;
  });
}
