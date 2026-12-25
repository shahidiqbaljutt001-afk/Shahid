import React, { useState } from 'react';
import { playDiceSfx, playMoveSfx, playWinSfx } from '../../services/sfx';
import { createShuffledDeck, type PlayingCard, type SoloGameProps } from './gameShared';

const CardBadge: React.FC<{ card: PlayingCard; hidden?: boolean; highlight?: boolean; onClick?: () => void }> = ({
  card,
  hidden,
  highlight,
  onClick,
}) => {
  const isRed = card.suit === '♥' || card.suit === '♦';
  if (hidden) {
    return (
      <div className="w-14 h-20 sm:w-16 sm:h-24 rounded-xl bg-gradient-to-br from-[#2B1B4E] to-[#130D24] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] font-display text-lg">
        RJ
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`w-14 h-20 sm:w-16 sm:h-24 rounded-xl bg-[#F8F5EE] border-2 flex flex-col items-center justify-between p-1.5 shadow-md transition-transform ${
        highlight ? 'border-[#D4AF37] -translate-y-1.5 ring-2 ring-[#F3CF65]' : 'border-[#D4AF37]/40'
      } ${onClick ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'}`}
    >
      <span className={`self-start text-xs font-bold leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </span>
      <span className={`text-xl leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>{card.suit}</span>
      <span className={`self-end text-xs font-bold leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </span>
    </button>
  );
};

/* ============================================================================
   6. ROYAL BLACKJACK 21
   ============================================================================ */
function scoreBlackjack(hand: PlayingCard[]): number {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.rank === 'A') {
      total += 11;
      aces++;
    } else if (c.value >= 10) {
      total += 10;
    } else {
      total += c.value;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

export const BlackjackGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [playerHand, setPlayerHand] = useState<PlayingCard[]>([]);
  const [dealerHand, setDealerHand] = useState<PlayingCard[]>([]);
  const [phase, setPhase] = useState<'bet' | 'playing' | 'done'>('bet');
  const [status, setStatus] = useState('Choose a wager and deal.');
  const [activeWager, setActiveWager] = useState(0);

  const deal = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playDiceSfx();
    const d = createShuffledDeck();
    const p = [d.pop()!, d.pop()!];
    const dl = [d.pop()!, d.pop()!];
    setDeck(d);
    setPlayerHand(p);
    setDealerHand(dl);
    setActiveWager(wager);

    const pScore = scoreBlackjack(p);
    if (pScore === 21) {
      setPhase('done');
      playWinSfx();
      setStatus('Natural Blackjack! Paid 2.5×');
      onComplete({ won: true, wager, multiplier: 2.5, summary: 'Natural Blackjack 21!' });
    } else {
      setPhase('playing');
      setStatus('Hit or Stand?');
    }
  };

  const finishDealer = (currDeck: PlayingCard[], pHand: PlayingCard[], dlHand: PlayingCard[], betAmt: number) => {
    const d = [...currDeck];
    const dealer = [...dlHand];
    while (scoreBlackjack(dealer) < 17 && d.length > 0) {
      dealer.push(d.pop()!);
    }
    setDealerHand(dealer);
    setPhase('done');

    const pTotal = scoreBlackjack(pHand);
    const dTotal = scoreBlackjack(dealer);

    if (pTotal > 21) {
      setStatus(`Bust (${pTotal}). Dealer wins.`);
      onComplete({ won: false, wager: betAmt, multiplier: 0, summary: 'Blackjack bust.' });
    } else if (dTotal > 21 || pTotal > dTotal) {
      playWinSfx();
      setStatus(`You win (${pTotal} vs ${dTotal})!`);
      onComplete({ won: true, wager: betAmt, multiplier: 2, summary: `Won Blackjack ${pTotal} vs ${dTotal}` });
    } else if (pTotal === dTotal) {
      setStatus(`Push (${pTotal} vs ${dTotal}) — wager returned.`);
      onComplete({ won: false, wager: betAmt, multiplier: 1, summary: `Blackjack push ${pTotal}` });
    } else {
      setStatus(`Dealer wins (${dTotal} vs ${pTotal}).`);
      onComplete({ won: false, wager: betAmt, multiplier: 0, summary: `Dealer Blackjack ${dTotal} vs ${pTotal}` });
    }
  };

  const hit = () => {
    if (phase !== 'playing') return;
    playMoveSfx();
    const d = [...deck];
    const nextP = [...playerHand, d.pop()!];
    setDeck(d);
    setPlayerHand(nextP);
    if (scoreBlackjack(nextP) >= 21) {
      finishDealer(d, nextP, dealerHand, activeWager);
    }
  };

  const doubleDown = async () => {
    if (phase !== 'playing' || playerHand.length !== 2 || userCoins < activeWager) return;
    if (onWager) {
      const ok = await onWager(activeWager);
      if (!ok) return;
    }
    const doubled = activeWager * 2;
    setActiveWager(doubled);
    const d = [...deck];
    const nextP = [...playerHand, d.pop()!];
    setDeck(d);
    setPlayerHand(nextP);
    finishDealer(d, nextP, dealerHand, doubled);
  };

  return (
    <div className="space-y-5 max-w-lg mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>

      {phase !== 'bet' && (
        <div className="space-y-4 p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
          <div>
            <div className="text-xs text-[#A89EC0] mb-2">
              Dealer {phase === 'done' ? `(${scoreBlackjack(dealerHand)})` : ''}
            </div>
            <div className="flex justify-center gap-2">
              {dealerHand.map((c, i) => (
                <CardBadge key={i} card={c} hidden={phase === 'playing' && i === 1} />
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#F3CF65] mb-2">You ({scoreBlackjack(playerHand)})</div>
            <div className="flex justify-center gap-2 flex-wrap">
              {playerHand.map((c, i) => (
                <CardBadge key={i} card={c} />
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === 'bet' || phase === 'done' ? (
        <div className="space-y-3">
          <div className="flex justify-center gap-2">
            {[25, 50, 100, 250].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setWager(amt)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono-num font-bold border ${
                  wager === amt ? 'bg-[#7C3AED] border-[#9333EA] text-white' : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
                }`}
              >
                {amt}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={userCoins < wager}
            onClick={deal}
            className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-sm font-bold disabled:opacity-40"
          >
            Deal ({wager} Coins)
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={hit}
            className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold"
          >
            Hit
          </button>
          <button
            type="button"
            onClick={() => finishDealer(deck, playerHand, dealerHand, activeWager)}
            className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold"
          >
            Stand
          </button>
          {playerHand.length === 2 && userCoins >= activeWager && (
            <button
              type="button"
              onClick={doubleDown}
              className="min-h-[44px] px-4 rounded-xl bg-[#1F1733] border border-[#D4AF37]/40 text-[#F3CF65] text-sm font-semibold"
            >
              Double
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   7. HI-LO CARD STREAK
   ============================================================================ */
export const HiLoGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [current, setCurrent] = useState<PlayingCard | null>(null);
  const [streak, setStreak] = useState(0);
  const [phase, setPhase] = useState<'bet' | 'playing' | 'done'>('bet');
  const [status, setStatus] = useState('Guess Higher or Lower to multiply your wager!');

  const multiplier = Number((1 + streak * 0.45).toFixed(2));

  const start = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playMoveSfx();
    const d = createShuffledDeck();
    setCurrent(d.pop()!);
    setDeck(d);
    setStreak(0);
    setPhase('playing');
    setStatus('Will the next card be Higher or Lower?');
  };

  const guess = (dir: 'high' | 'low') => {
    if (phase !== 'playing' || !current || deck.length === 0) return;
    const d = [...deck];
    const nextCard = d.pop()!;
    setDeck(d);
    const prevVal = current.value;
    setCurrent(nextCard);

    const isWin =
      (dir === 'high' && nextCard.value >= prevVal) || (dir === 'low' && nextCard.value <= prevVal);
    if (isWin) {
      playMoveSfx();
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setStatus(`Correct! Streak ${nextStreak} (${(1 + nextStreak * 0.45).toFixed(2)}×)`);
    } else {
      setPhase('done');
      setStatus(`Busted! Card was ${nextCard.rank}${nextCard.suit}.`);
      onComplete({ won: false, wager, multiplier: 0, summary: `Hi-Lo busted at streak ${streak}` });
    }
  };

  const cashOut = () => {
    if (phase !== 'playing' || streak === 0) return;
    playWinSfx();
    setPhase('done');
    setStatus(`Cashed out ${multiplier}× (${Math.round(wager * multiplier)} coins)!`);
    onComplete({ won: true, wager, multiplier, summary: `Hi-Lo cashout at ${multiplier}×` });
  };

  return (
    <div className="space-y-5 max-w-md mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>
      {current && (
        <div className="flex flex-col items-center gap-2 p-5 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
          <CardBadge card={current} />
          <div className="text-xs font-mono-num text-[#C4B5FD]">
            Streak: {streak} · Multiplier: {multiplier}×
          </div>
        </div>
      )}

      {phase !== 'playing' ? (
        <div className="space-y-3">
          <div className="flex justify-center gap-2">
            {[25, 50, 100].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setWager(amt)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono-num font-bold border ${
                  wager === amt ? 'bg-[#7C3AED] text-white border-[#9333EA]' : 'bg-[#09080D] text-[#B6ACC8] border-white/10'
                }`}
              >
                {amt}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={userCoins < wager}
            onClick={start}
            className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold disabled:opacity-40"
          >
            Start Streak ({wager} Coins)
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => guess('high')}
            className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold"
          >
            Higher or Equal ↑
          </button>
          <button
            type="button"
            onClick={() => guess('low')}
            className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] text-white text-sm font-bold"
          >
            Lower or Equal ↓
          </button>
          {streak > 0 && (
            <button
              type="button"
              onClick={cashOut}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-[#09080D] text-sm font-bold"
            >
              Cash Out ({Math.round(wager * multiplier)})
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   8. VIDEO POKER (JACKS OR BETTER)
   ============================================================================ */
function evaluatePokerHand(hand: PlayingCard[]): { name: string; mult: number } {
  const vals = hand.map((c) => c.value).sort((a, b) => a - b);
  const suits = new Set(hand.map((c) => c.suit));
  const counts = new Map<number, number>();
  vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  const freqs = Array.from(counts.values()).sort((a, b) => b - a);
  const isFlush = suits.size === 1;
  const isWheel = JSON.stringify(vals) === JSON.stringify([2, 3, 4, 5, 14]);
  const isStraight = isWheel || vals.every((v, i) => i === 0 || v === vals[i - 1] + 1);

  if (isFlush && isStraight && vals[0] === 10) return { name: 'Royal Flush!', mult: 9 };
  if (isFlush && isStraight) return { name: 'Straight Flush!', mult: 8 };
  if (freqs[0] === 4) return { name: 'Four of a Kind!', mult: 7 };
  if (freqs[0] === 3 && freqs[1] === 2) return { name: 'Full House!', mult: 5 };
  if (isFlush) return { name: 'Flush!', mult: 4 };
  if (isStraight) return { name: 'Straight!', mult: 3.5 };
  if (freqs[0] === 3) return { name: 'Three of a Kind!', mult: 3 };
  if (freqs[0] === 2 && freqs[1] === 2) return { name: 'Two Pair!', mult: 2 };
  const jacksOrBetter = Array.from(counts.entries()).some(([val, cnt]) => cnt === 2 && val >= 11);
  if (jacksOrBetter) return { name: 'Jacks or Better!', mult: 1.5 };
  return { name: 'No Winning Hand', mult: 0 };
}

export const VideoPokerGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [hand, setHand] = useState<PlayingCard[]>([]);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [phase, setPhase] = useState<'bet' | 'hold' | 'done'>('bet');
  const [status, setStatus] = useState('Deal 5 cards, tap cards to Hold, then Draw.');

  const deal = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playDiceSfx();
    const d = createShuffledDeck();
    setHand(d.splice(0, 5));
    setDeck(d);
    setHeld([false, false, false, false, false]);
    setPhase('hold');
    setStatus('Tap cards to Hold, then click Draw.');
  };

  const draw = () => {
    if (phase !== 'hold') return;
    playMoveSfx();
    const d = [...deck];
    const finalHand = hand.map((card, i) => (held[i] ? card : d.pop()!));
    setHand(finalHand);
    setPhase('done');
    const res = evaluatePokerHand(finalHand);
    if (res.mult > 0) {
      playWinSfx();
      setStatus(`${res.name} Paid ${res.mult}×`);
      onComplete({ won: true, wager, multiplier: res.mult, summary: `Video Poker: ${res.name}` });
    } else {
      setStatus('No winning combination.');
      onComplete({ won: false, wager, multiplier: 0, summary: 'Video Poker round' });
    }
  };

  return (
    <div className="space-y-5 max-w-xl mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>

      {hand.length > 0 && (
        <div className="flex justify-center gap-2 flex-wrap p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
          {hand.map((card, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <CardBadge
                card={card}
                highlight={held[i]}
                onClick={
                  phase === 'hold'
                    ? () => setHeld((prev) => prev.map((h, idx) => (idx === i ? !h : h)))
                    : undefined
                }
              />
              {phase === 'hold' && (
                <span className="text-[10px] font-bold text-[#F3CF65] h-4">{held[i] ? 'HELD' : ''}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {phase === 'hold' ? (
        <button
          type="button"
          onClick={draw}
          className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold"
        >
          Draw Replacements
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-center gap-2">
            {[25, 50, 100].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setWager(amt)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono-num font-bold border ${
                  wager === amt ? 'bg-[#7C3AED] text-white border-[#9333EA]' : 'bg-[#09080D] text-[#B6ACC8] border-white/10'
                }`}
              >
                {amt}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={userCoins < wager}
            onClick={deal}
            className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold disabled:opacity-40"
          >
            Deal Poker ({wager} Coins)
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   9. VELVET BACCARAT (PUNTO BANCO)
   ============================================================================ */
function baccaratPoints(cards: PlayingCard[]): number {
  const sum = cards.reduce((acc, c) => acc + (c.rank === 'A' ? 1 : c.value >= 10 ? 0 : c.value), 0);
  return sum % 10;
}

export const BaccaratGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [side, setSide] = useState<'player' | 'banker' | 'tie'>('player');
  const [pCards, setPCards] = useState<PlayingCard[]>([]);
  const [bCards, setBCards] = useState<PlayingCard[]>([]);
  const [status, setStatus] = useState('Back Player (2×), Banker (1.95×), or Tie (8×).');

  const playRound = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playDiceSfx();
    const d = createShuffledDeck();
    const p = [d.pop()!, d.pop()!];
    const b = [d.pop()!, d.pop()!];
    let pPts = baccaratPoints(p);
    let bPts = baccaratPoints(b);

    if (pPts < 8 && bPts < 8) {
      let pThirdVal: number | null = null;
      if (pPts <= 5) {
        const c3 = d.pop()!;
        p.push(c3);
        pThirdVal = c3.rank === 'A' ? 1 : c3.value >= 10 ? 0 : c3.value;
      }
      if (pThirdVal === null) {
        if (bPts <= 5) b.push(d.pop()!);
      } else {
        if (
          bPts <= 2 ||
          (bPts === 3 && pThirdVal !== 8) ||
          (bPts === 4 && pThirdVal >= 2 && pThirdVal <= 7) ||
          (bPts === 5 && pThirdVal >= 4 && pThirdVal <= 7) ||
          (bPts === 6 && (pThirdVal === 6 || pThirdVal === 7))
        ) {
          b.push(d.pop()!);
        }
      }
      pPts = baccaratPoints(p);
      bPts = baccaratPoints(b);
    }

    setPCards(p);
    setBCards(b);
    const outcome = pPts > bPts ? 'player' : bPts > pPts ? 'banker' : 'tie';
    if (outcome === side) {
      playWinSfx();
      const mult = side === 'tie' ? 8 : side === 'banker' ? 1.95 : 2;
      setStatus(`${outcome.toUpperCase()} wins (${pPts} vs ${bPts})! Paid ${mult}×`);
      onComplete({ won: true, wager, multiplier: mult, summary: `Baccarat ${outcome} win` });
    } else if (outcome === 'tie' && side !== 'tie') {
      setStatus(`Tie (${pPts} vs ${bPts}) — Wager refunded.`);
      onComplete({ won: false, wager, multiplier: 1, summary: 'Baccarat tie refund' });
    } else {
      setStatus(`${outcome.toUpperCase()} wins (${pPts} vs ${bPts}).`);
      onComplete({ won: false, wager, multiplier: 0, summary: `Baccarat ${outcome}` });
    }
  };

  return (
    <div className="space-y-5 max-w-lg mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>
      {pCards.length > 0 && (
        <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
          <div>
            <div className="text-xs text-[#C4B5FD] mb-2">Player ({baccaratPoints(pCards)})</div>
            <div className="flex justify-center gap-1.5 flex-wrap">
              {pCards.map((c, i) => (
                <CardBadge key={i} card={c} />
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#F3CF65] mb-2">Banker ({baccaratPoints(bCards)})</div>
            <div className="flex justify-center gap-1.5 flex-wrap">
              {bCards.map((c, i) => (
                <CardBadge key={i} card={c} />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-center gap-2">
        {(['player', 'banker', 'tie'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold border uppercase ${
              side === s ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]' : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
            }`}
          >
            {s === 'player' ? 'Player (2×)' : s === 'banker' ? 'Banker (1.95×)' : 'Tie (8×)'}
          </button>
        ))}
      </div>

      <div className="flex justify-center gap-2">
        {[25, 50, 100, 250].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setWager(amt)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-mono-num font-bold border ${
              wager === amt ? 'bg-[#7C3AED] text-white border-[#9333EA]' : 'bg-[#09080D] text-[#B6ACC8] border-white/10'
            }`}
          >
            {amt}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={userCoins < wager}
        onClick={playRound}
        className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold disabled:opacity-40"
      >
        Deal Baccarat ({wager} Coins)
      </button>
    </div>
  );
};

/* ============================================================================
   10. CROWN HIGH CARD WAR
   ============================================================================ */
export const HighCardWarGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [playerCard, setPlayerCard] = useState<PlayingCard | null>(null);
  const [dealerCard, setDealerCard] = useState<PlayingCard | null>(null);
  const [status, setStatus] = useState('Draw the higher card against the Royal Dealer.');

  const draw = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playDiceSfx();
    const d = createShuffledDeck();
    let p = d.pop()!;
    let dl = d.pop()!;
    let isWar = false;
    if (p.value === dl.value) {
      isWar = true;
      d.pop(); // burn
      p = d.pop()!;
      dl = d.pop()!;
    }
    setPlayerCard(p);
    setDealerCard(dl);

    if (p.value > dl.value) {
      playWinSfx();
      setStatus(`${isWar ? 'WAR VICTORY! ' : ''}Your ${p.rank}${p.suit} beats ${dl.rank}${dl.suit}!`);
      onComplete({ won: true, wager, multiplier: isWar ? 2.5 : 2, summary: 'Won High Card War' });
    } else if (p.value === dl.value) {
      setStatus(`Double Tie (${p.rank}) — wager returned.`);
      onComplete({ won: false, wager, multiplier: 1, summary: 'High Card tie' });
    } else {
      setStatus(`${isWar ? 'WAR LOSS: ' : ''}Dealer's ${dl.rank}${dl.suit} beats ${p.rank}${p.suit}.`);
      onComplete({ won: false, wager, multiplier: 0, summary: 'High Card loss' });
    }
  };

  return (
    <div className="space-y-5 max-w-md mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>
      {playerCard && dealerCard && (
        <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25 justify-items-center">
          <div>
            <div className="text-xs text-[#F3CF65] mb-2">You</div>
            <CardBadge card={playerCard} />
          </div>
          <div>
            <div className="text-xs text-[#C4B5FD] mb-2">Dealer</div>
            <CardBadge card={dealerCard} />
          </div>
        </div>
      )}

      <div className="flex justify-center gap-2">
        {[25, 50, 100].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setWager(amt)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono-num font-bold border ${
              wager === amt ? 'bg-[#7C3AED] text-white border-[#9333EA]' : 'bg-[#09080D] text-[#B6ACC8] border-white/10'
            }`}
          >
            {amt}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={userCoins < wager}
        onClick={draw}
        className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold disabled:opacity-40"
      >
        Draw Card ({wager} Coins)
      </button>
    </div>
  );
};

/* ============================================================================
   11. ROYAL TEEN PATTI (3-Card Showdown)
   ============================================================================ */
function scoreTeenPatti(cards: PlayingCard[]): { rank: number; name: string; tie: number[] } {
  const vals = cards.map((c) => c.value).sort((a, b) => b - a);
  const sameSuit = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const isSeq =
    (vals[0] === vals[1] + 1 && vals[1] === vals[2] + 1) ||
    JSON.stringify(vals) === JSON.stringify([14, 3, 2]);

  if (vals[0] === vals[1] && vals[1] === vals[2]) return { rank: 6, name: 'Trail (Three of a Kind)', tie: vals };
  if (sameSuit && isSeq) return { rank: 5, name: 'Pure Sequence', tie: vals };
  if (isSeq) return { rank: 4, name: 'Sequence', tie: vals };
  if (sameSuit) return { rank: 3, name: 'Color (Flush)', tie: vals };
  if (vals[0] === vals[1] || vals[1] === vals[2]) {
    const pairVal = vals[0] === vals[1] ? vals[0] : vals[1];
    const kicker = vals[0] === vals[1] ? vals[2] : vals[0];
    return { rank: 2, name: 'Pair', tie: [pairVal, kicker] };
  }
  return { rank: 1, name: 'High Card', tie: vals };
}

function compareTeenPatti(a: ReturnType<typeof scoreTeenPatti>, b: ReturnType<typeof scoreTeenPatti>): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < Math.min(a.tie.length, b.tie.length); i++) {
    if (a.tie[i] !== b.tie[i]) return a.tie[i] - b.tie[i];
  }
  return 0;
}

export const TeenPattiGame: React.FC<SoloGameProps> = ({ userCoins, onWager, onComplete }) => {
  const [wager, setWager] = useState(50);
  const [pHand, setPHand] = useState<PlayingCard[]>([]);
  const [dHand, setDHand] = useState<PlayingCard[]>([]);
  const [status, setStatus] = useState('3-card Royal Teen Patti vs Dealer.');

  const deal = async () => {
    if (onWager) {
      const ok = await onWager(wager);
      if (!ok) return;
    }
    playDiceSfx();
    const d = createShuffledDeck();
    const p = d.splice(0, 3);
    const dl = d.splice(0, 3);
    setPHand(p);
    setDHand(dl);

    const ps = scoreTeenPatti(p);
    const ds = scoreTeenPatti(dl);
    const cmp = compareTeenPatti(ps, ds);

    if (cmp > 0) {
      playWinSfx();
      const mult = ps.rank >= 5 ? 3 : ps.rank >= 3 ? 2.5 : 2;
      setStatus(`You win with ${ps.name} vs Dealer's ${ds.name} (${mult}×)!`);
      onComplete({ won: true, wager, multiplier: mult, summary: `Teen Patti ${ps.name}` });
    } else if (cmp === 0) {
      setStatus(`Tie (${ps.name}) — wager returned.`);
      onComplete({ won: false, wager, multiplier: 1, summary: 'Teen Patti tie' });
    } else {
      setStatus(`Dealer's ${ds.name} beats your ${ps.name}.`);
      onComplete({ won: false, wager, multiplier: 0, summary: 'Teen Patti loss' });
    }
  };

  return (
    <div className="space-y-5 max-w-lg mx-auto text-center">
      <div className="text-sm font-semibold text-[#F3CF65]">{status}</div>
      {pHand.length > 0 && (
        <div className="space-y-4 p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
          <div>
            <div className="text-xs text-[#C4B5FD] mb-2">Dealer · {scoreTeenPatti(dHand).name}</div>
            <div className="flex justify-center gap-2">
              {dHand.map((c, i) => (
                <CardBadge key={i} card={c} />
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#F3CF65] mb-2">You · {scoreTeenPatti(pHand).name}</div>
            <div className="flex justify-center gap-2">
              {pHand.map((c, i) => (
                <CardBadge key={i} card={c} />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-center gap-2">
        {[25, 50, 100, 250].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setWager(amt)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-mono-num font-bold border ${
              wager === amt ? 'bg-[#7C3AED] text-white border-[#9333EA]' : 'bg-[#09080D] text-[#B6ACC8] border-white/10'
            }`}
          >
            {amt}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={userCoins < wager}
        onClick={deal}
        className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] text-sm font-bold disabled:opacity-40"
      >
        Show Hand ({wager} Coins)
      </button>
    </div>
  );
};
