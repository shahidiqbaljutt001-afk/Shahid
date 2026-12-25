import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Play, RotateCw, Sparkles } from 'lucide-react';
import { fetchSession, settleRoyalRoundApi, wagerRoyalRoundApi } from '../../services/api';
import { emitWinBanner } from '../../services/winTicker';

const CHIP_VALUES = [10_000, 50_000, 100_000, 500_000, 1_000_000] as const;
const CHIP_LABELS = ['10K', '50K', '100K', '500K', '1M'] as const;

interface GameOption {
  id: string;
  label: string;
  emoji: string;
  multiplier: number;
}

const GAME_OPTIONS: Record<string, { title: string; emoji: string; options: GameOption[] }> = {
  teenpatti: {
    title: 'TEEN PATTI',
    emoji: '🃏',
    options: [
      { id: 'wolf', label: 'Wolf', emoji: '🐺', multiplier: 2.9 },
      { id: 'lion', label: 'Lion', emoji: '🦁', multiplier: 2.9 },
      { id: 'dolphin', label: 'Dolphin', emoji: '🐬', multiplier: 2.9 },
    ],
  },
  fruitwheel: {
    title: 'LUCK 77',
    emoji: '🎡',
    options: [
      { id: 'watermelon', label: 'Watermelon', emoji: '🍉', multiplier: 2 },
      { id: '777', label: '77', emoji: '7️⃣', multiplier: 8 },
      { id: 'plum', label: 'Plum', emoji: '🍇', multiplier: 2 },
    ],
  },
  dragontiger: {
    title: 'DRAGON TIGER',
    emoji: '🐉',
    options: [
      { id: 'dragon', label: 'Dragon', emoji: '🐉', multiplier: 2 },
      { id: 'tie', label: 'Tie', emoji: '⚡', multiplier: 45 },
      { id: 'tiger', label: 'Tiger', emoji: '🐅', multiplier: 2 },
    ],
  },
  bigeater: {
    title: 'BIG EATER',
    emoji: '🍽️',
    options: [
      { id: 'chicken', label: 'Chicken', emoji: '🍗', multiplier: 10 },
      { id: 'steak', label: 'Steak', emoji: '🥩', multiplier: 15 },
      { id: 'shrimp', label: 'Shrimp', emoji: '🦐', multiplier: 25 },
      { id: 'fish', label: 'Fish', emoji: '🐟', multiplier: 45 },
      { id: 'tomato', label: 'Tomato', emoji: '🍅', multiplier: 5 },
      { id: 'radish', label: 'Radish', emoji: '🥕', multiplier: 5 },
      { id: 'mushroom', label: 'Mushroom', emoji: '🍄', multiplier: 5 },
      { id: 'corn', label: 'Corn', emoji: '🌽', multiplier: 5 },
    ],
  },
};

interface RoyalRound {
  roundId: string;
  endsAt: number;
  balance: number;
  wagers: Record<string, number>;
  requestIds: string[];
  status: 'betting' | 'result';
  result?: {
    label: string;
    choice?: string;
    multiplier: number;
    payout: number;
    grid?: string[];
    hands?: Record<string, string[]>;
    crashAt?: number;
  };
}

interface RoyalGameRoundProps {
  gameId: string;
  onNotify: (message: string) => void;
  onAnnounceWin?: (summary: string) => void;
}

function makeRoundId(): string {
  return crypto.randomUUID();
}

function randomInt(max: number): number {
  return Math.floor(Math.random() * max);
}

function randomWeightedChoice<T extends { id: string; weight: number }>(items: readonly T[]): T {
  let value = randomInt(items.reduce((sum, item) => sum + item.weight, 0));
  for (const item of items) {
    value -= item.weight;
    if (value < 0) return item;
  }
  return items[items.length - 1];
}

function makeOutcome(
  gameId: string,
  wagers: Record<string, number>,
  cashoutMultiplier: number
): NonNullable<RoyalRound['result']> {
  let choice: string | undefined;
  let multiplier = 0;
  let label = '';
  let grid: string[] | undefined;
  let hands: Record<string, string[]> | undefined;
  let crashAt: number | undefined;

  if (gameId === 'teenpatti') {
    const houses = ['wolf', 'lion', 'dolphin'];
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const suits = ['♠', '♥', '♦', '♣'];
    const deck = ranks.flatMap((rank, index) =>
      suits.map((suit) => ({ rank, value: index + 2, suit }))
    );
    for (let index = deck.length - 1; index > 0; index -= 1) {
      const swap = randomInt(index + 1);
      [deck[index], deck[swap]] = [deck[swap], deck[index]];
    }
    const scores = new Map<string, number>();
    hands = {};
    for (const house of houses) {
      const cards = deck.splice(0, 3);
      hands[house] = cards.map((card) => `${card.rank}${card.suit}`);
      const values = cards.map((card) => card.value).sort((a, b) => b - a);
      const counts = new Map<number, number>();
      for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
      const sameSuit = cards.every((card) => card.suit === cards[0].suit);
      const isStraight = (values[0] - values[1] === 1 && values[1] - values[2] === 1)
        || values.join(',') === '14,3,2';
      const group = [...counts.values()].sort((a, b) => b - a);
      const category = group[0] === 3 ? 5 : sameSuit && isStraight ? 4 : isStraight ? 3 : sameSuit ? 2 : group[0] === 2 ? 1 : 0;
      scores.set(house, category * 10_000 + values[0] * 100 + values[1] * 10 + values[2]);
    }
    const highScore = Math.max(...scores.values());
    const tiedHouses = houses.filter((house) => scores.get(house) === highScore);
    choice = tiedHouses[randomInt(tiedHouses.length)];
    multiplier = 2.9;
    label = `${choice.toUpperCase()} wins the three-card showdown`;
  } else if (gameId === 'fruitwheel') {
    const winner = randomWeightedChoice([
      { id: 'watermelon', weight: 4, multiplier: 2 },
      { id: 'plum', weight: 4, multiplier: 2 },
      { id: '777', weight: 2, multiplier: 8 },
    ]);
    choice = winner.id;
    multiplier = winner.multiplier;
    label = `The wheel landed on ${winner.id === '777' ? '77' : winner.id}`;
  } else if (gameId === 'dragontiger') {
    const dragon = 2 + randomInt(13);
    const tiger = 2 + randomInt(13);
    choice = dragon === tiger ? 'tie' : dragon > tiger ? 'dragon' : 'tiger';
    multiplier = choice === 'tie' ? 45 : 2;
    label = `Dragon ${dragon} · Tiger ${tiger} · ${choice.toUpperCase()} wins`;
  } else if (gameId === 'bigeater') {
    const winner = randomWeightedChoice([
      { id: 'chicken', weight: 10, multiplier: 10 },
      { id: 'steak', weight: 6, multiplier: 15 },
      { id: 'shrimp', weight: 4, multiplier: 25 },
      { id: 'fish', weight: 2, multiplier: 45 },
      { id: 'tomato', weight: 20, multiplier: 5 },
      { id: 'radish', weight: 19, multiplier: 5 },
      { id: 'mushroom', weight: 19, multiplier: 5 },
      { id: 'corn', weight: 20, multiplier: 5 },
    ]);
    choice = winner.id;
    multiplier = winner.multiplier;
    label = `${choice[0].toUpperCase()}${choice.slice(1)} was served`;
  }

  const payout = choice && multiplier > 0 ? Math.round((wagers[choice] || 0) * multiplier) : 0;
  return {
    label,
    choice,
    multiplier,
    payout,
    ...(grid ? { grid } : {}),
    ...(hands ? { hands } : {}),
    ...(crashAt ? { crashAt } : {}),
  };
}

export const RoyalGameRound: React.FC<RoyalGameRoundProps> = ({
  gameId,
  onNotify,
  onAnnounceWin,
}) => {
  const game = GAME_OPTIONS[gameId];
  const [round, setRound] = useState<RoyalRound | null>(null);
  const [selectedChip, setSelectedChip] = useState<number>(CHIP_VALUES[0]);
  const [cashoutMultiplier, setCashoutMultiplier] = useState(2);
  const [clock, setClock] = useState(Date.now());
  const [busyChoice, setBusyChoice] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const settlingRoundRef = useRef<string | null>(null);
  const retryAfterRef = useRef(0);

  const createRound = useCallback(async () => {
    const roundId = makeRoundId();
    setLoadError(null);
    try {
      const session = await fetchSession();
      if (!session?.user) throw new Error('Sign in before playing Royal Games.');
      const balance = Number(session.user.coins);
      const endsAt = Date.now() + 10_000;
      setRound({
        roundId,
        endsAt,
        balance: Number.isSafeInteger(balance) && balance >= 0 ? balance : 0,
        wagers: {},
        requestIds: [],
        status: 'betting',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start a game round.';
      setLoadError(message);
      onNotify(message);
    }
  }, [onNotify]);

  useEffect(() => {
    void createRound();
  }, [createRound]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, []);

  const settleRound = useCallback(async (force = false) => {
    if (!round || round.status !== 'betting' || settlingRoundRef.current === round.roundId) return;
    if (!force && Date.now() < retryAfterRef.current) return;
    settlingRoundRef.current = round.roundId;
    setSettling(true);
    try {
      const result = makeOutcome(gameId, round.wagers, cashoutMultiplier);
      const summary = `${game.title}: ${result.label} (${result.payout > 0 ? `+${result.payout.toLocaleString()}` : '0'} coins)`;
      const settled = await settleRoyalRoundApi({
        gameId,
        payout: result.payout,
        summary,
      });
      retryAfterRef.current = 0;
      setRound({
        ...round,
        balance: settled.coins,
        status: 'result',
        result,
      });
      if (result.payout > 0) {
        emitWinBanner({
          id: `${gameId}:${round.roundId}`,
          gameId,
          gameName: game.title,
          winnerName: 'Winner',
          payout: result.payout,
        });
        onNotify(`YOU WON +${result.payout.toLocaleString()} Royal Coins!`);
        onAnnounceWin?.(summary);
      } else {
        onNotify(`RESULT: ${result.label}`);
      }
    } catch (error) {
      retryAfterRef.current = Date.now() + 1000;
      settlingRoundRef.current = null;
      onNotify(error instanceof Error ? error.message : 'Unable to settle this round.');
      setSettling(false);
    }
  }, [cashoutMultiplier, game, gameId, onAnnounceWin, onNotify, round]);

  useEffect(() => {
    if (round?.status === 'betting' && clock >= round.endsAt) void settleRound();
  }, [clock, round, settleRound]);

  useEffect(() => {
    if (round?.status !== 'result') return;
    const timer = window.setTimeout(() => {
      settlingRoundRef.current = null;
      setSettling(false);
      void createRound();
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [createRound, round]);

  const secondsLeft = useMemo(
    () => Math.max(0, Math.ceil(((round?.endsAt ?? clock) - clock) / 1000)),
    [clock, round?.endsAt],
  );
  const totalBet = useMemo(
    () => Object.values(round?.wagers ?? {}).reduce((sum, amount) => sum + amount, 0),
    [round?.wagers],
  );

  const placeBet = async (choice: string) => {
    if (!round || round.status !== 'betting' || busyChoice || settling) return;
    setBusyChoice(choice);
    try {
      if (round.balance < selectedChip) {
        throw new Error('You do not have enough coins for that bet.');
      }
      const res = await wagerRoyalRoundApi({
        gameId,
        amount: selectedChip,
        choice,
      });
      const requestId = crypto.randomUUID();
      setRound((current) =>
        current?.roundId === round.roundId
          ? {
              ...current,
              balance: res.coins,
              wagers: { ...current.wagers, [choice]: (current.wagers[choice] || 0) + selectedChip },
              requestIds: [...current.requestIds, requestId],
            }
          : current
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Bet could not be placed.');
    } finally {
      setBusyChoice(null);
    }
  };

  if (!game) return <p className="text-sm text-rose-300">This game is not configured.</p>;
  if (!round && loadError) {
    return (
      <div className="rounded-2xl border border-rose-400/30 bg-rose-950/20 p-6 text-center">
        <p className="text-sm text-rose-200">{loadError}</p>
        <button type="button" onClick={() => void createRound()} className="mt-4 min-h-11 rounded-xl bg-[#D4AF37] px-5 text-sm font-bold text-[#100B1B]">
          Retry game connection
        </button>
      </div>
    );
  }

  const isBetting = round?.status === 'betting' && secondsLeft > 0 && !settling;
  const winningChoice = round?.result?.choice;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-r from-[#21133B] to-[#100B1B] p-4">
        <div>
          <div className="flex items-center gap-2 text-[#F3CF65]">
            <span className="text-2xl">{game.emoji}</span>
            <h2 className="font-display text-lg font-black">{game.title}</h2>
          </div>
          <p className="mt-1 text-xs text-[#C4B5D9]">
            {isBetting ? 'Choose a chip and tap any spot before the timer ends.' : 'Betting is locked while the result is revealed.'}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className={`rounded-xl px-3 py-2 font-mono-num text-sm font-bold ${isBetting ? 'bg-[#D4AF37]/15 text-[#F3CF65]' : 'bg-white/10 text-white'}`}>
            {round ? (isBetting ? `BET · ${secondsLeft}s` : round.status === 'result' ? 'RESULT' : 'SPINNING') : 'LOADING'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/20 px-3 py-2 font-mono-num text-sm text-white">
            <Coins className="h-4 w-4 text-[#F3CF65]" />
            <span className="text-[9px] text-[#C4B5D9]">TEST</span>
            {round ? round.balance.toLocaleString() : '—'}
          </span>
        </div>
      </div>

      <div className={`relative overflow-hidden rounded-3xl border-2 border-[#D4AF37]/40 bg-gradient-to-br from-[#29174A] via-[#171027] to-[#0E0A18] p-4 sm:p-6 ${settling ? 'animate-pulse' : ''}`}>
        <div className="mb-4 flex min-h-14 items-center justify-center gap-3 text-center">
          {settling && <RotateCw className="h-5 w-5 animate-spin text-[#F3CF65]" />}
          {round?.status === 'result' && round.result ? (
            <div className="animate-bounce">
              <p className={`text-xl font-black ${round.result.payout > 0 ? 'text-emerald-300' : 'text-white'}`}>
                {round.result.payout > 0 ? 'YOU WON' : 'RESULT'}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#F3CF65]">{round.result.label}</p>
              <p className="font-mono-num text-sm text-white">
                {round.result.payout > 0 ? `+${round.result.payout.toLocaleString()} test coins` : 'No winning bet this round'}
              </p>
            </div>
          ) : gameId === 'fruitwheel' ? (
            <div className={`text-5xl ${settling ? 'animate-spin' : 'animate-pulse'}`}>{winningChoice ? game.options.find((item) => item.id === winningChoice)?.emoji : game.emoji}</div>
          ) : (
            <div className={`text-5xl ${settling ? 'animate-bounce' : 'animate-pulse'}`}>{winningChoice ? game.options.find((item) => item.id === winningChoice)?.emoji : game.emoji}</div>
          )}
        </div>

        {round?.result?.grid && (
          <div className="mx-auto grid max-w-xs grid-cols-3 gap-2 rounded-2xl border border-[#D4AF37]/30 bg-black/30 p-3">
            {round.result.grid.map((symbol, index) => (
              <span key={index} className="rounded-xl bg-white/10 p-2 text-center text-3xl">{symbol}</span>
            ))}
          </div>
        )}
        {round?.result?.hands && (
          <div className="mx-auto mb-4 grid max-w-2xl grid-cols-3 gap-2">
            {Object.entries(round.result.hands).map(([house, cards]) => (
              <div key={house} className={`rounded-xl border p-2 text-center ${winningChoice === house ? 'border-[#F3CF65] bg-[#D4AF37]/20' : 'border-white/10 bg-black/20'}`}>
                <p className="mb-2 text-[10px] font-bold uppercase text-[#C4B5D9]">{house}</p>
                <div className="flex justify-center gap-1">
                  {cards.map((card, index) => (
                    <span key={index} className="animate-[bounce_0.5s_ease-out] rounded-md bg-white px-1.5 py-2 font-mono-num text-xs font-black text-[#171027]" style={{ animationDelay: `${index * 100}ms` }}>
                      {card}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className={`grid gap-2 ${game.options.length >= 6 ? 'grid-cols-2 sm:grid-cols-4' : game.options.length === 3 ? 'grid-cols-3' : 'grid-cols-1'}`}>
          {game.options.map((option) => {
            const placed = round?.wagers[option.id] ?? 0;
            const isWinner = winningChoice === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={!isBetting || Boolean(busyChoice)}
                onClick={() => void placeBet(option.id)}
                className={`relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border p-3 text-center transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isWinner
                    ? 'scale-[1.02] border-emerald-300 bg-emerald-500/25 shadow-lg shadow-emerald-500/20'
                    : placed > 0
                      ? 'border-[#F3CF65] bg-[#D4AF37]/20'
                      : 'border-white/15 bg-black/20 hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/10'
                }`}
              >
                <span className="text-2xl">{option.emoji}</span>
                <span className="text-xs font-bold text-white">{option.label}</span>
                <span className="text-[11px] font-bold text-[#F3CF65]">{option.multiplier > 0 ? `${option.multiplier}×` : `${cashoutMultiplier}× cashout`}</span>
                {placed > 0 && <span className="rounded-full bg-black/40 px-2 py-0.5 font-mono-num text-[10px] text-[#FFE69A]">Bet {placed.toLocaleString()}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#161224] p-3">
        {CHIP_VALUES.map((value, index) => (
          <button
            key={value}
            type="button"
            disabled={!isBetting}
            onClick={() => setSelectedChip(value)}
            aria-pressed={selectedChip === value}
            className={`min-h-11 rounded-full border px-4 text-xs font-black transition-all active:scale-95 disabled:opacity-50 ${
              selectedChip === value
                ? 'scale-105 border-white bg-[#D4AF37] text-[#100B1B] shadow-lg shadow-[#D4AF37]/25'
                : 'border-[#D4AF37]/40 bg-[#251A42] text-[#F3CF65]'
            }`}
          >
            {CHIP_LABELS[index]}
          </button>
        ))}
        <span className="basis-full text-center text-[11px] text-[#A89EC0]">
          {totalBet.toLocaleString()} coins placed · synced live with your Royal Jutt wallet
        </span>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          disabled={!round || round.status !== 'betting' || totalBet === 0 || settling}
          onClick={() => void settleRound(true)}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] px-7 text-sm font-black text-[#100B1B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {settling ? 'Resolving…' : `PLAY NOW · ${totalBet.toLocaleString()}`}
        </button>
      </div>

      {round?.status === 'result' && round.result && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Game round result">
          <div className="w-full max-w-sm animate-bounce rounded-3xl border-2 border-[#F3CF65] bg-gradient-to-br from-[#2B1748] to-[#100B1B] p-7 text-center shadow-2xl shadow-[#D4AF37]/20">
            <div className="mb-2 text-5xl">{round.result.payout > 0 ? '👑' : game.emoji}</div>
            <h2 className={`font-display text-3xl font-black ${round.result.payout > 0 ? 'text-emerald-300' : 'text-[#F3CF65]'}`}>
              {round.result.payout > 0 ? 'YOU WON' : 'RESULT'}
            </h2>
            <p className="mt-3 text-sm font-semibold text-white">{round.result.label}</p>
            <p className="mt-2 font-mono-num text-xl font-black text-[#F3CF65]">
              {round.result.payout > 0 ? `+${round.result.payout.toLocaleString()} coins` : 'No winning bet this round'}
            </p>
            <p className="mt-4 text-xs text-[#A89EC0]">Next round starts automatically…</p>
          </div>
        </div>
      )}
    </div>
  );
};
