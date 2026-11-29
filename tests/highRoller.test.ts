import { describe, expect, it } from 'vitest';
import { BJ_HIGH_LIMITS, BJ_LIMITS, bjLimits } from '../src/casino/blackjack';
import { BACCARAT_HIGH_LIMITS, betBlocker as baccaratBlocker } from '../src/casino/baccarat';
import { chipsFor, HIGH_ROLLER_MIN_BANK, highRollerBlocker } from '../src/casino/stakes';
import { betBlocker as threeCardBlocker, THREE_CARD_HIGH_LIMITS } from '../src/casino/threeCard';

describe('High Roller room', () => {
  it('opens at the bank threshold', () => {
    expect(highRollerBlocker(HIGH_ROLLER_MIN_BANK - 1)).toMatch(/High Roller/);
    expect(highRollerBlocker(HIGH_ROLLER_MIN_BANK)).toBeNull();
  });

  it('has its own limits and chips; the floor is unchanged', () => {
    expect(bjLimits()).toBe(BJ_LIMITS);
    expect(bjLimits('high')).toBe(BJ_HIGH_LIMITS);
    expect(BJ_HIGH_LIMITS.max).toBeGreaterThan(BJ_LIMITS.max);
    expect(chipsFor('floor')).toEqual([5, 10, 25, 100, 500]);
    expect(chipsFor('high')).toEqual([500, 1000, 5000, 25000]);
    // Every high-room minimum can be built from its chips.
    for (const min of [BJ_HIGH_LIMITS.min, BACCARAT_HIGH_LIMITS.min, THREE_CARD_HIGH_LIMITS.anteMin, THREE_CARD_HIGH_LIMITS.pairPlusMin]) expect(min % 500).toBe(0);
  });

  it('baccarat: a high bet is over the floor limit but fine upstairs', () => {
    const bank = 1_000_000;
    expect(baccaratBlocker({ banker: 25_000 }, bank)).toMatch(/Table limit/);
    expect(baccaratBlocker({ banker: 25_000 }, bank, 'high')).toBeNull();
    expect(baccaratBlocker({ banker: 100 }, bank, 'high')).toMatch(/Minimum/);
    expect(baccaratBlocker({ banker: 60_000 }, bank, 'high')).toMatch(/Table limit/);
  });

  it('three card: high ante limits, and the Play bet must still be covered', () => {
    expect(threeCardBlocker(5_000, 0, 1_000_000)).toMatch(/Ante limit/);
    expect(threeCardBlocker(5_000, 1_000, 1_000_000, 'high')).toBeNull();
    expect(threeCardBlocker(10_000, 0, 15_000, 'high')).toMatch(/Play bet/);
  });
});

describe('High Roller room (service)', () => {
  it('turns away a short bank, takes high bets once the bank qualifies, keeps the floor limits on the floor', async () => {
    const { newCareer, RYAN } = await import('./helpers');
    const { isDomainError } = await import('../src/core/errors');
    const { s } = await newCareer();
    await s.casino.visit();
    const short = await s.casino.wager('blackjack', s.casino.newRoundId('blackjack'), 'main', 1_000, 'high').catch((e) => e);
    expect(isDomainError(short) && short.message).toMatch(/High Roller/);
    await s.economy.post({ ownerId: RYAN, amount: 500_000, type: 'job_wage', sourceId: 'test', idempotencyKey: 'hr-grant' });
    const before = await s.economy.getBalance(RYAN);
    expect(await s.casino.wager('blackjack', s.casino.newRoundId('blackjack'), 'main', 25_000, 'high')).toBe(before - 25_000);
    const floor = await s.casino.wager('blackjack', s.casino.newRoundId('blackjack'), 'main', 25_000).catch((e) => e);
    expect(isDomainError(floor)).toBe(true);
    const r = await s.casino.playBaccarat({ banker: 50_000 }, 'high');
    expect(r.staked).toBe(50_000);
    const p = await s.casino.startThreeCard(10_000, 5_000, 'high');
    expect(p.hi).toBe(true);
    expect(await s.casino.finishThreeCard(p.roundId, true)).not.toBeNull();
  });
});

describe('Whale tables', () => {
  it('open at $10M, run to $10M a hand, and the floor rules are unchanged', async () => {
    const { stakesBlocker, WHALE_MIN_BANK, chipsFor } = await import('../src/casino/stakes');
    const { bjLimits } = await import('../src/casino/blackjack');
    expect(stakesBlocker('whale', WHALE_MIN_BANK - 1)).toMatch(/Whale/);
    expect(stakesBlocker('whale', WHALE_MIN_BANK)).toBeNull();
    expect(bjLimits('whale').max).toBe(10_000_000);
    expect(chipsFor('whale')).toEqual([250_000, 1_000_000, 5_000_000]);
    const { newCareer, RYAN } = await import('./helpers');
    const { s } = await newCareer();
    await s.casino.visit();
    await s.economy.post({ ownerId: RYAN, amount: 5_000_000, type: 'job_wage', sourceId: 't', idempotencyKey: 'w1' });
    expect(await s.casino.wager('blackjack', s.casino.newRoundId('blackjack'), 'main', 1_000_000, 'whale').catch((e) => e.message)).toMatch(/Whale/);
    await s.economy.post({ ownerId: RYAN, amount: 20_000_000, type: 'job_wage', sourceId: 't', idempotencyKey: 'w2' });
    const before = await s.economy.getBalance(RYAN);
    expect(await s.casino.wager('blackjack', s.casino.newRoundId('blackjack'), 'main', 10_000_000, 'whale')).toBe(before - 10_000_000);
    expect((await s.casino.playBaccarat({ player: 5_000_000 }, 'whale')).staked).toBe(5_000_000);
  });
});
