/**
 * Table stakes: the main floor, or the High Roller room (bigger limits, bigger chips).
 * Same games, same rules, same odds and payouts: only the table limits and the chips change.
 * In-game money only.
 */
export type Stakes = 'floor' | 'high';

/** The High Roller room opens while the bank holds at least this much. */
export const HIGH_ROLLER_MIN_BANK = 100_000;

/** Chips each room offers in its racks. */
export const FLOOR_CHIPS = [5, 10, 25, 100, 500] as const;
export const HIGH_CHIPS = [500, 1_000, 5_000, 25_000] as const;
export const chipsFor = (s: Stakes): readonly number[] => (s === 'high' ? HIGH_CHIPS : FLOOR_CHIPS);

/** Why Ryan can't sit down at a High Roller table right now, if he can't. */
export function highRollerBlocker(balance: number): string | null {
  return balance >= HIGH_ROLLER_MIN_BANK ? null : `The High Roller room needs $${HIGH_ROLLER_MIN_BANK.toLocaleString('en-US')} in the bank`;
}
