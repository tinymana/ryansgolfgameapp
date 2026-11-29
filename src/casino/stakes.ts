/**
 * Table stakes: the main floor, or the High Roller room (bigger limits, bigger chips).
 * Same games, same rules, same odds and payouts: only the table limits and the chips change.
 * In-game money only.
 */
export type Stakes = 'floor' | 'high' | 'whale';

/** The High Roller room opens while the bank holds at least this much. */
export const HIGH_ROLLER_MIN_BANK = 100_000;
/**
 * The Whale tables (inside the High Roller room) appear while the bank holds this much.
 * Their limits run to $10M a hand: the only realistic road to the billion-dollar easter egg.
 */
export const WHALE_MIN_BANK = 10_000_000;

/** Chips each room offers in its racks. */
export const FLOOR_CHIPS = [5, 10, 25, 100, 500] as const;
export const HIGH_CHIPS = [500, 1_000, 5_000, 25_000] as const;
export const WHALE_CHIPS = [250_000, 1_000_000, 5_000_000] as const;
export const chipsFor = (s: Stakes): readonly number[] => (s === 'whale' ? WHALE_CHIPS : s === 'high' ? HIGH_CHIPS : FLOOR_CHIPS);

/** Bank a room needs (0 for the main floor). */
export const minBankFor = (s: Stakes) => (s === 'whale' ? WHALE_MIN_BANK : s === 'high' ? HIGH_ROLLER_MIN_BANK : 0);

/** Why Ryan can't sit down at a High Roller table right now, if he can't. */
export function highRollerBlocker(balance: number): string | null {
  return balance >= HIGH_ROLLER_MIN_BANK ? null : `The High Roller room needs $${HIGH_ROLLER_MIN_BANK.toLocaleString('en-US')} in the bank`;
}

/** Why Ryan can't open a new hand at these stakes, if he can't. */
export function stakesBlocker(s: Stakes, balance: number): string | null {
  if (s === 'whale') return balance >= WHALE_MIN_BANK ? null : `The Whale tables need $${WHALE_MIN_BANK.toLocaleString('en-US')} in the bank`;
  if (s === 'high') return highRollerBlocker(balance);
  return null;
}
