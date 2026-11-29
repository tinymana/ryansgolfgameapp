/**
 * The High Roller room: the same blackjack, baccarat and Three Card Poker as the main floor,
 * with high limits and bigger chips ($500 to $25,000). Same rules, odds and payouts; only the
 * limits change. It opens while the bank holds HIGH_ROLLER_MIN_BANK (the service enforces it
 * on every new bet; this screen only explains it). In-game money only.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { BJ_HIGH_LIMITS } from '../../casino/blackjack';
import { BACCARAT_HIGH_LIMITS } from '../../casino/baccarat';
import { HIGH_ROLLER_MIN_BANK } from '../../casino/stakes';
import { THREE_CARD_HIGH_LIMITS } from '../../casino/threeCard';
import { useGame } from '../GameContext';
import { formatMoney, shortMoney } from '../format';
import { Baccarat, ThreeCard } from './WWTables';

type HighTable = 'blackjack' | 'baccarat' | 'threecard';

const TABLES: { id: HighTable; label: string; limits: string }[] = [
  { id: 'blackjack', label: 'Blackjack', limits: `${shortMoney(BJ_HIGH_LIMITS.min)}–${shortMoney(BJ_HIGH_LIMITS.max)}` },
  { id: 'baccarat', label: 'Baccarat', limits: `${shortMoney(BACCARAT_HIGH_LIMITS.min)}–${shortMoney(BACCARAT_HIGH_LIMITS.max)}` },
  { id: 'threecard', label: 'Three Card', limits: `${shortMoney(THREE_CARD_HIGH_LIMITS.anteMin)}–${shortMoney(THREE_CARD_HIGH_LIMITS.anteMax)}` },
];

export const highRollerOpen = (balance: number) => balance >= HIGH_ROLLER_MIN_BANK;

/** The tab: greyed out (but still opens, to explain itself) until the bank can cover the room. */
export function HighRollerTab({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { state } = useGame();
  const locked = !highRollerOpen(state.balance);
  return (
    <button
      className={`vip-tab hr-tab ${on ? 'on' : ''} ${locked ? 'locked' : ''}`}
      aria-disabled={locked}
      title={locked ? `High Roller room: opens with ${formatMoney(HIGH_ROLLER_MIN_BANK)} in the bank` : 'High Roller room: high-limit tables'}
      onClick={onClick}
      data-testid="casino-high"
    >
      {locked ? '🔒 ' : '💎 '}High Roller
    </button>
  );
}

/** The room. `blackjack` is passed in so the floor's Blackjack component (kept mounted) is reused with high stakes. */
export function HighRollerRoom({ active, blackjack }: { active: boolean; blackjack: ReactNode }) {
  const { state } = useGame();
  const open = highRollerOpen(state.balance);
  const [table, setTable] = useState<HighTable>('blackjack');
  // Once seated this visit, a hand in progress stays on screen even if the bank dips under the line.
  const [seated, setSeated] = useState(open);
  useEffect(() => {
    if (open) setSeated(true);
  }, [open]);

  if (!seated) {
    return (
      <section className="hub-card hr-room hr-locked" hidden={!active} data-testid="hr-locked">
        <h2 className="hub-title">💎 High Roller Room</h2>
        <p>Velvet rope, quieter carpet, chips the size of coasters. The tables run {formatMoney(BJ_HIGH_LIMITS.min)} to {formatMoney(BACCARAT_HIGH_LIMITS.max)} a hand.</p>
        <p className="warn-text">The host lifts the rope when your bank reaches <b>{formatMoney(HIGH_ROLLER_MIN_BANK)}</b>. You have {formatMoney(state.balance)}.</p>
      </section>
    );
  }

  return (
    <div className="hr-room" hidden={!active} data-testid="hr-room">
      <section className="hub-card hr-head">
        <div>
          <h2 className="hub-title">💎 High Roller Room</h2>
          <p className="muted">Same games, same odds, same payouts. Bigger chips: $500, $1K, $5K and $25K. In-game money only.</p>
          {!open && <p className="warn-text" data-testid="hr-under">Your bank is under {formatMoney(HIGH_ROLLER_MIN_BANK)}: finish what&rsquo;s on the table, but no new bets in here.</p>}
        </div>
        <nav className="subtabs hr-tables" aria-label="High Roller tables">
          {TABLES.map((t) => (
            <button key={t.id} className={table === t.id ? 'on' : ''} onClick={() => setTable(t.id)} data-testid={`hr-${t.id}`}>
              {t.label} <small>{t.limits}</small>
            </button>
          ))}
        </nav>
      </section>
      {/* Blackjack stays mounted so a hand survives switching tables; the others save their own state. */}
      <div hidden={table !== 'blackjack'}>{blackjack}</div>
      {active && table === 'baccarat' && <Baccarat stakes="high" />}
      {active && table === 'threecard' && <ThreeCard stakes="high" />}
    </div>
  );
}
