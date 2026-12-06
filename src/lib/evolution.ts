import { abilityName, evolutionsOf, formCount, growth, isMove, itemName, levelUpMoves, moveName, natDex, speciesName, type Evolution } from './data';
import { changeSpecies, levelOfMon, packMoves, refreshPartyTail, setMoves, shownStats, statsOf } from './edit';
import type { Mon } from './mon';
import type { Save } from './save';
import { expAt } from './stats';

export type MoveOffer = { move: number; name: string; onEvolution: boolean };
export type EvolutionOption = {
  id: number;
  species: number;
  form: number;
  name: string;
  requirement: string;
  met: boolean;
  available: boolean;
  blocked: string | null;
  meet: string | null;
  usesItem: string | null;
  abilityBefore: string;
  abilityAfter: string;
  statsBefore: number[];
  statsAfter: number[];
  moves: MoveOffer[];
};

const EVERSTONE = 229;
const KARRABLAST = 588;
const SHEDINJA_WAY = 15;
const ITEM_WAYS = [8, 17, 18, 41, 44];
const NEED_HAX = 'The editor cannot check this condition. Evolve it in the game, or allow any evolution.';

const isTrade = (method: number) => method >= 5 && method <= 7;
const levelOfWay = (way: Evolution) =>
  [4, 9, 10, 11, 12, 13, 14, 23, 24, 32, 33, 35, 43].includes(way.method) ? way.param : [34, 45].includes(way.method) ? way.param & 0xff : 0;
const friendshipOfWay = (way: Evolution) => ([1, 2, 3].includes(way.method) ? 220 : [36, 37, 39].includes(way.method) ? way.param : 0);
const formAfter = (mon: Mon, way: Evolution) => (way.form >= 0 ? way.form : mon.form < formCount(way.species) ? mon.form : 0);

function requirement(mon: Mon, way: Evolution): string {
  const p = way.param;
  const level = `Level ${levelOfWay(way)}`;
  switch (way.method) {
    case 1: case 39: return 'Level up with high friendship';
    case 2: case 36: return 'Level up with high friendship by day';
    case 3: case 37: return 'Level up with high friendship at night';
    case 4: case 14: return level;
    case 5: return 'Trade';
    case 6: return `Trade holding ${itemName(p)}`;
    case 7: return natDex(mon.species) === KARRABLAST ? 'Trade with Shelmet' : 'Trade with Karrablast';
    case 8: case 44: return `Use ${itemName(p)}`;
    case 9: return `${level} with Attack > Defense`;
    case 10: return `${level} with Attack = Defense`;
    case 11: return `${level} with Defense > Attack`;
    case 12: case 13: return `${level} (personality decides which)`;
    case 16: return 'Level up with high Beauty';
    case 17: return `Use ${itemName(p)} (male)`;
    case 18: return `Use ${itemName(p)} (female)`;
    case 19: return `Level up holding ${itemName(p)} by day`;
    case 20: return `Level up holding ${itemName(p)} at night`;
    case 21: return `Level up knowing ${moveName(p)}`;
    case 22: return `Level up with ${speciesName(p)} in the party`;
    case 23: return `${level} (male)`;
    case 24: return `${level} (female)`;
    case 25: return 'Level up at a magnetic field';
    case 26: return 'Level up near a Moss Rock';
    case 27: return 'Level up near an Ice Rock';
    case 32: return `${level} by day`;
    case 33: return `${level} at night`;
    case 34: return `${level} with a Dark-type in the party`;
    case 35: return `${level} in the rain`;
    case 38: return `Level up after walking ${p.toLocaleString('en')} steps with it`;
    case 41: return `Use ${itemName(p)} under a full moon`;
    case 42: return 'Level up with high friendship knowing a Fairy move';
    case 43: return `${level} at dusk`;
    case 45: return `${level} (nature decides the form)`;
    default: return "A condition of the hack's own";
  }
}

function unmet(save: Save, mon: Mon, way: Evolution, bagFree: boolean): string | null {
  const p = way.param;
  if (isTrade(way.method)) {
    if (mon.item === EVERSTONE) return 'It holds an Everstone, which stops trade evolution.';
    return way.method === 6 && mon.item !== p ? `It has to hold ${itemName(p)}.` : null;
  }
  if (((way.method === 17 || way.method === 23) && mon.gender !== 0) || ((way.method === 18 || way.method === 24) && mon.gender !== 1))
    return "Its gender can't evolve that way.";
  if (ITEM_WAYS.includes(way.method)) return bagFree || save.bagCount(p) > 0 ? null : `The bag has no ${itemName(p)}.`;
  const friendship = friendshipOfWay(way);
  if (friendship > 0 && mon.friendship < friendship) return `Friendship is ${mon.friendship}; it needs ${friendship}.`;
  if ((way.method === 19 || way.method === 20) && mon.item !== p) return `It has to hold ${itemName(p)}.`;
  if (way.method === 21 && !mon.moves.includes(p)) return `It has to know ${moveName(p)}.`;
  if (![1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 19, 20, 21, 23, 24, 36, 37, 39].includes(way.method)) return NEED_HAX;
  const stats = shownStats(mon);
  if (way.method === 9 && stats[1] <= stats[2]) return 'Its Attack has to be higher than its Defense.';
  if (way.method === 11 && stats[2] <= stats[1]) return 'Its Defense has to be higher than its Attack.';
  if (way.method === 10 && stats[1] !== stats[2]) return 'Its Attack and Defense have to be equal.';
  if ((way.method === 12 || way.method === 13) && ((mon.pid >>> 16) % 10 < 5) !== (way.method === 12)) return 'Its personality decides the other evolution.';
  const needed = levelOfWay(way);
  return levelOfMon(mon) < needed ? `It has to reach level ${needed}.` : null;
}

function give(mon: Mon, item: number, steps: string[]) {
  const old = mon.item;
  mon.item = item;
  steps.push(item === 0 ? `Takes its ${itemName(old)}` : old === 0 ? `Gives it ${itemName(item)} to hold` : `Gives it ${itemName(item)} in place of ${itemName(old)}`);
}

function meet(save: Save, mon: Mon, way: Evolution): { prepared: Mon; description: string; bagFree: boolean } | null {
  const p = way.param;
  const prepared = mon.clone();
  const steps: string[] = [];
  let bagFree = false;
  if (isTrade(way.method)) {
    const wanted = way.method === 6 ? p : prepared.item === EVERSTONE ? 0 : prepared.item;
    if (wanted !== prepared.item) give(prepared, wanted, steps);
  } else if (ITEM_WAYS.includes(way.method)) {
    if (save.bagCount(p) === 0) {
      bagFree = true;
      steps.push(`Uses ${itemName(p)} without taking one from the bag`);
    }
  } else {
    const friendship = friendshipOfWay(way);
    if (friendship > 0 && prepared.friendship < friendship) {
      prepared.friendship = friendship;
      steps.push(`Raises friendship to ${friendship}`);
    }
    if ((way.method === 19 || way.method === 20) && prepared.item !== p) give(prepared, p, steps);
    if (way.method === 21 && !prepared.moves.includes(p)) {
      const moves = prepared.moves;
      const at = moves.indexOf(0) >= 0 ? moves.indexOf(0) : 3;
      const wanted: (number | undefined)[] = [undefined, undefined, undefined, undefined];
      wanted[at] = p;
      setMoves(prepared, wanted);
      steps.push(moves[at] === 0 ? `Teaches it ${moveName(p)}` : `Teaches it ${moveName(p)} in place of ${moveName(moves[at])}`);
    }
    const needed = levelOfWay(way);
    if (needed > 0 && levelOfMon(prepared) < needed) {
      prepared.exp = expAt(growth(prepared.species), needed);
      refreshPartyTail(prepared);
      steps.push(`Raises it to level ${needed}`);
    }
  }
  if (steps.length === 0 || unmet(save, prepared, way, bagFree) !== null) return null;
  return { prepared, description: steps.join(', '), bagFree };
}

function become(mon: Mon, way: Evolution) {
  if ([6, 19, 20].includes(way.method)) mon.item = 0;
  changeSpecies(mon, way.species, formAfter(mon, way));
}

function moveOffers(mon: Mon, way: Evolution): MoveOffer[] {
  const level = levelOfMon(mon);
  const known = mon.moves;
  const offers: MoveOffer[] = [];
  for (const [move, at] of levelUpMoves(way.species, formAfter(mon, way)))
    if ((at === 0 || at === level) && move !== 0 && isMove(move) && !known.includes(move) && !offers.some((o) => o.move === move))
      offers.push({ move, name: moveName(move), onEvolution: at === 0 });
  return offers;
}

function describe(save: Save, mon: Mon, way: Evolution, id: number, hax: boolean, bagFree = false): EvolutionOption {
  const why = unmet(save, mon, way, bagFree);
  const available = why === null || hax;
  if (!available) {
    const met = meet(save, mon, way);
    if (met) {
      const after = describe(save, met.prepared, way, id, hax, met.bagFree);
      if (after.available)
        return { ...after, requirement: requirement(mon, way), met: false, available: false, blocked: why, statsBefore: shownStats(mon), meet: met.description };
    }
  }
  const preview = mon.clone();
  become(preview, way);
  return {
    id,
    species: way.species,
    form: formAfter(mon, way),
    name: speciesName(way.species),
    requirement: requirement(mon, way),
    met: why === null,
    available,
    blocked: available ? null : why,
    meet: null,
    usesItem: [6, 19, 20].includes(way.method) || (ITEM_WAYS.includes(way.method) && !bagFree) ? itemName(way.param) : null,
    abilityBefore: abilityName(mon.ability),
    abilityAfter: abilityName(preview.ability),
    statsBefore: shownStats(mon),
    statsAfter: statsOf(preview, levelOfMon(mon)),
    moves: moveOffers(mon, way),
  };
}

export function planEvolution(save: Save, box: number, slot: number, hax: boolean): { options: EvolutionOption[]; reason: string | null } {
  const mon = save.readable(box, slot);
  if (mon.isEgg) return { options: [], reason: 'An egg has to hatch before it can evolve.' };
  const options = evolutionsOf(mon.species, mon.form)
    .map((way, id) => ({ way, id }))
    .filter(({ way }) => way.method !== SHEDINJA_WAY)
    .map(({ way, id }) => describe(save, mon, way, id, hax));
  return { options, reason: options.length ? null : `${speciesName(mon.species)} does not evolve in Boundless Black 2.` };
}

export type EvolveRequest = { id: number; hax?: boolean; meet?: boolean; moves?: { move: number; slot: number }[]; intoFreeSlots?: boolean };

export function evolve(save: Save, box: number, slot: number, request: EvolveRequest): string {
  return save.edit(() => {
    const original = save.readable(box, slot);
    if (original.isEgg) throw new Error('An egg has to hatch before it can evolve.');
    const ways = evolutionsOf(original.species, original.form);
    const way = ways[request.id];
    if (!way || way.method === SHEDINJA_WAY) throw new Error('That evolution is not available.');
    let mon = original.clone();
    let bagFree = false;
    let option = describe(save, mon, way, request.id, !!request.hax);
    if (!option.available && request.meet) {
      const met = meet(save, mon, way);
      if (met) {
        [mon, bagFree] = [met.prepared, met.bagFree];
        option = describe(save, mon, way, request.id, !!request.hax, bagFree);
      }
    }
    if (!option.available) throw new Error(option.blocked ?? 'That evolution is not possible now.');
    const before = original.isNicknamed ? original.nickname : speciesName(original.species);
    become(mon, way);
    learn(mon, option, request);
    if (ITEM_WAYS.includes(way.method) && !bagFree) save.takeFromBag(way.param);
    save.update(box, slot, (stored) => stored.data.set(mon.data.subarray(0, 136)));
    return `${before} evolved into ${speciesName(mon.species)}!` + (option.usesItem ? ` ${option.usesItem} was used up.` : '') + (mon.isNicknamed ? ` It is still called ${mon.nickname}.` : '');
  });
}

function learn(mon: Mon, option: EvolutionOption, request: EvolveRequest) {
  const choices = [...(request.moves ?? [])];
  const moves = mon.moves;
  if (request.intoFreeSlots)
    for (const offer of option.moves.filter((o) => choices.every((c) => c.move !== o.move))) {
      const free = [0, 1, 2, 3].find((i) => moves[i] === 0 && choices.every((c) => c.slot !== i));
      if (free !== undefined) choices.push({ move: offer.move, slot: free });
    }
  const wanted: (number | undefined)[] = [undefined, undefined, undefined, undefined];
  let learned = false;
  for (const choice of choices) {
    if (choice.slot < 0 || choice.slot > 3 || option.moves.every((o) => o.move !== choice.move) || moves.includes(choice.move)) continue;
    wanted[choice.slot] = choice.move;
    learned = true;
  }
  if (!learned) return;
  const ups = mon.ppUps;
  wanted.forEach((m, i) => m !== undefined && (ups[i] = 0));
  mon.ppUps = ups;
  setMoves(mon, wanted);
  packMoves(mon);
}

