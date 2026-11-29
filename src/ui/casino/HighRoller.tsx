/**
 * The High Roller room: the same blackjack, baccarat and Three Card Poker as the main floor,
 * with high limits and bigger chips ($500 to $25,000). Same rules, odds and payouts; only the
 * limits change. It opens while the bank holds HIGH_ROLLER_MIN_BANK (the service enforces it
 * on every new bet; this screen only explains it). In-game money only.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { BJ_HIGH_LIMITS, BJ_WHALE_LIMITS } from '../../casino/blackjack';
import { BACCARAT_HIGH_LIMITS, BACCARAT_WHALE_LIMITS } from '../../casino/baccarat';
import { HIGH_ROLLER_MIN_BANK, WHALE_MIN_BANK } from '../../casino/stakes';
import { THREE_CARD_HIGH_LIMITS, THREE_CARD_WHALE_LIMITS } from '../../casino/threeCard';
import { useGame } from '../GameContext';
import { formatMoney, shortMoney } from '../format';
import { Baccarat, ThreeCard } from './WWTables';

type HighTable = 'blackjack' | 'baccarat' | 'threecard';

const range = (a: number, b: number) => `${shortMoney(a)}–${shortMoney(b)}`;
const TABLES: { id: HighTable; label: string; limits: string; whale: string }[] = [
  { id: 'blackjack', label: 'Blackjack', limits: range(BJ_HIGH_LIMITS.min, BJ_HIGH_LIMITS.max), whale: range(BJ_WHALE_LIMITS.min, BJ_WHALE_LIMITS.max) },
  { id: 'baccarat', label: 'Baccarat', limits: range(BACCARAT_HIGH_LIMITS.min, BACCARAT_HIGH_LIMITS.max), whale: range(BACCARAT_WHALE_LIMITS.min, BACCARAT_WHALE_LIMITS.max) },
  { id: 'threecard', label: 'Three Card', limits: range(THREE_CARD_HIGH_LIMITS.anteMin, THREE_CARD_HIGH_LIMITS.anteMax), whale: range(THREE_CARD_WHALE_LIMITS.anteMin, THREE_CARD_WHALE_LIMITS.anteMax) },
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

/**
 * The room. The Blackjack tables are passed in (the floor's component with high or whale
 * stakes) and stay mounted so a hand survives switching. The Whale tables ($250K to $10M)
 * only appear while the bank holds WHALE_MIN_BANK: no hint before then.
 */
export function HighRollerRoom({ active, blackjack, whaleBlackjack }: { active: boolean; blackjack: ReactNode; whaleBlackjack: ReactNode }) {
  const { state } = useGame();
  const open = highRollerOpen(state.balance);
  const whaleOpen = state.balance >= WHALE_MIN_BANK;
  const [table, setTable] = useState<HighTable>('blackjack');
  const [whale, setWhale] = useState(false);
  // A whale seat stays until the hand on it is done; it only goes when the bank drops and Ryan switches back.
  const [whaleSeen, setWhaleSeen] = useState(whaleOpen);
  useEffect(() => {
    if (whaleOpen) setWhaleSeen(true);
  }, [whaleOpen]);
  const stakes = whale ? 'whale' : 'high';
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
          <h2 className="hub-title">{whale ? '🐋 The Whale Tables' : '💎 High Roller Room'}</h2>
          <p className="muted">
            {whale
              ? 'Behind the second velvet rope. Same games, same odds, same payouts. Chips: $250K, $1M and $5M. In-game money only.'
              : 'Same games, same odds, same payouts. Bigger chips: $500, $1K, $5K and $25K. In-game money only.'}
          </p>
          {whaleSeen && (
            <div className="btn-row hr-stakes" role="group" aria-label="Room">
              <button className={`btn small ${!whale ? 'primary' : 'ghost'}`} onClick={() => setWhale(false)} data-testid="hr-stakes-high">💎 High Roller</button>
              <button className={`btn small ${whale ? 'primary' : 'ghost'}`} onClick={() => setWhale(true)} data-testid="hr-stakes-whale">🐋 Whale</button>
            </div>
          )}
          {whale && !whaleOpen && <p className="warn-text" data-testid="wh-under">Your bank is under {formatMoney(WHALE_MIN_BANK)}: finish what&rsquo;s on the table, but no new whale bets.</p>}
          {!open && <p className="warn-text" data-testid="hr-under">Your bank is under {formatMoney(HIGH_ROLLER_MIN_BANK)}: finish what&rsquo;s on the table, but no new bets in here.</p>}
        </div>
        <nav className="subtabs hr-tables" aria-label="High Roller tables">
          {TABLES.map((t) => (
            <button key={t.id} className={table === t.id ? 'on' : ''} onClick={() => setTable(t.id)} data-testid={`hr-${t.id}`}>
              {t.label} <small>{whale ? t.whale : t.limits}</small>
            </button>
          ))}
        </nav>
      </section>
      {/* Blackjack stays mounted so a hand survives switching tables; the others save their own state. */}
      <div hidden={table !== 'blackjack' || whale}>{blackjack}</div>
      {whaleSeen && <div hidden={table !== 'blackjack' || !whale}>{whaleBlackjack}</div>}
      {active && table === 'baccarat' && <Baccarat key={stakes} stakes={stakes} />}
      {active && table === 'threecard' && <ThreeCard key={stakes} stakes={stakes} />}
    </div>
  );
}
