import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Dices, Flame, Play, RotateCcw, Sparkles, TrendingUp, Users } from 'lucide-react';
import {
  cashoutCrashApi,
  playColorCrownApi,
  playGreedyKingApi,
  playLucky77Api,
  startCrashApi,
} from '../../services/api';
import {
  playChipStackSfx,
  playCrashBoomSfx,
  playCrashTickSfx,
  playDiceSfx,
  playJackpotSfx,
  playLadderClimbSfx,
  playLoseSfx,
  playMoveSfx,
  playRouletteSweepSfx,
  playSnakeSlideSfx,
  playWinSfx,
} from '../../services/sfx';
import type { GameRoomSnapshot, UserProfile } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface PartyGameCommonProps extends SoloGameProps {
  user?: UserProfile;
  onUserUpdated?: (u: UserProfile) => void;
  onNotify?: (msg: string) => void;
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

const PARTY_CHIPS = [10000, 50000, 100000, 500000];

const formatChip = (val: number) => {
  if (val >= 1000000) return `${(val / 1000000).toFixed(val % 1000000 === 0 ? 0 : 1)}M`;
  if (val >= 1000) return `${Math.round(val / 1000)}K`;
  return String(val);
};

// =========================================================================
// 1. LUCKY 77 (Twin Dice Party Betting: Under 7, Lucky 7, Over 7, Doubles 15x)
// =========================================================================
export const Lucky77Game: React.FC<PartyGameCommonProps> = ({
  userCoins,
  onUserUpdated,
  onNotify,
  roomSnapshot,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'lucky_77' && roomSnapshot.status === 'playing');
  const [chip, setChip] = useState(10000);
  const [bets, setBets] = useState<Record<'under' | 'lucky7' | 'over' | 'doubles', number>>({
    under: 0,
    lucky7: 0,
    over: 0,
    doubles: 0,
  });
  const [lastBet, setLastBet] = useState<Record<'under' | 'lucky7' | 'over' | 'doubles', number> | null>(null);
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number]>([3, 4]);
  const [history, setHistory] = useState<Array<{ dice: [number, number]; total: number; win: number }>>([]);
  const [resultBanner, setResultBanner] = useState<string>('Place chips on Under 7, Lucky 7, Over 7 or Doubles 77!');

  const totalBet = bets.under + bets.lucky7 + bets.over + bets.doubles;

  const placeChip = (zone: 'under' | 'lucky7' | 'over' | 'doubles') => {
    if (rolling) return;
    if (userCoins < (isOnline ? chip : totalBet + chip)) {
      onNotify?.('Not enough Royal Coins for that chip.');
      return;
    }
    playChipStackSfx();
    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ kind: 'bet', choice: zone, amount: chip });
    } else {
      setBets((prev) => ({ ...prev, [zone]: prev[zone] + chip }));
    }
  };

  const handleRoll = async () => {
    if (rolling) return;
    if (isOnline && onSendRoomAction) {
      setRolling(true);
      playDiceSfx();
      onSendRoomAction({ kind: 'spin' });
      setTimeout(() => setRolling(false), 650);
      return;
    }
    if (totalBet <= 0) {
      onNotify?.('Place at least one chip before rolling.');
      return;
    }
    setRolling(true);
    playDiceSfx();
    setLastBet({ ...bets });

    const interval = setInterval(() => {
      setDice([Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1]);
    }, 80);

    try {
      const res = await playLucky77Api(bets);
      setTimeout(() => {
        clearInterval(interval);
        setRolling(false);
        setDice(res.dice);
        onUserUpdated?.(res.user);
        setHistory((h) => [{ dice: res.dice, total: res.total, win: res.payout }, ...h.slice(0, 11)]);
        if (res.payout > 0) {
          if (res.dice[0] === 6 && res.dice[1] === 6) playJackpotSfx();
          else playWinSfx();
          setResultBanner(`Rolled ${res.dice[0]} + ${res.dice[1]} = ${res.total}! Won +${res.payout.toLocaleString()} coins!`);
        } else {
          playLoseSfx();
          setResultBanner(`Rolled ${res.dice[0]} + ${res.dice[1]} = ${res.total}. Try again!`);
        }
        setBets({ under: 0, lucky7: 0, over: 0, doubles: 0 });
      }, 650);
    } catch (err) {
      clearInterval(interval);
      setRolling(false);
      onNotify?.(err instanceof Error ? err.message : 'Roll failed');
    }
  };

  useEffect(() => {
    if (!isOnline || !roomSnapshot) return;
    const s = roomSnapshot.state as { lastResult?: { dice?: [number, number] } | null };
    if (s.lastResult?.dice) setDice(s.lastResult.dice);
    setResultBanner(roomSnapshot.lastActionText);
  }, [isOnline, roomSnapshot]);

  const zones: Array<{ id: 'under' | 'lucky7' | 'over' | 'doubles'; title: string; mult: string; tone: string }> = [
    { id: 'under', title: 'UNDER 7 (2-6)', mult: '2x', tone: 'from-violet-700/70 to-indigo-900/70 border-violet-400/50' },
    { id: 'lucky7', title: 'LUCKY 7', mult: '5x', tone: 'from-amber-500/70 to-yellow-800/70 border-[#F3CF65]' },
    { id: 'over', title: 'OVER 7 (8-12)', mult: '2x', tone: 'from-emerald-700/70 to-teal-900/70 border-emerald-400/50' },
    { id: 'doubles', title: 'DOUBLES (6-6: 15x)', mult: '5x–15x', tone: 'from-rose-600/70 to-purple-900/70 border-rose-400/50' },
  ];

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-b from-[#2A154B] to-[#120B21] border-2 border-[#D4AF37]/50 text-center space-y-3">
        <div className="flex justify-center gap-4">
          {dice.map((d, i) => (
            <div
              key={i}
              className={`w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FFE69A] to-[#B8860B] border-2 border-white/60 flex items-center justify-center text-3xl font-black text-[#0B0912] shadow-xl ${
                rolling ? 'animate-bounce' : ''
              }`}
            >
              {d}
            </div>
          ))}
        </div>
        <div className="text-lg font-display font-bold text-[#F3CF65] tabular-nums">Total: {dice[0] + dice[1]}</div>
        <p className="text-xs text-[#E6DDF7]">{resultBanner}</p>
      </div>

      {/* Betting Pads */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {zones.map((z) => (
          <button
            key={z.id}
            type="button"
            disabled={rolling}
            onClick={() => placeChip(z.id)}
            className={`min-h-[82px] p-3 rounded-2xl bg-gradient-to-br ${z.tone} border flex flex-col items-center justify-between transition-transform active:scale-95`}
          >
            <span className="text-xs font-extrabold text-white">{z.title}</span>
            <span className="text-lg font-display font-black text-[#F3CF65]">{z.mult}</span>
            <span className="text-[11px] font-mono-num text-white/90">
              {bets[z.id] > 0 ? `Bet: ${formatChip(bets[z.id])}` : 'Tap to Bet'}
            </span>
          </button>
        ))}
      </div>

      {/* Chip Selector & Action Bar */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-3">
        <div className="flex flex-wrap gap-2 justify-center">
          {PARTY_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              className={`min-h-[42px] px-4 rounded-full font-bold text-xs border transition-all ${
                chip === c
                  ? 'bg-[#D4AF37] text-[#0B0912] border-white shadow-lg'
                  : 'bg-[#251A42] text-[#F3CF65] border-[#D4AF37]/40'
              }`}
            >
              {formatChip(c)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 justify-between items-center">
          <div className="flex gap-2">
            {!isOnline && lastBet && (
              <button
                type="button"
                disabled={rolling}
                onClick={() => setBets(lastBet)}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Repeat
              </button>
            )}
            {!isOnline && totalBet > 0 && (
              <button
                type="button"
                disabled={rolling}
                onClick={() => setBets({ under: 0, lucky7: 0, over: 0, doubles: 0 })}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-[#A89EC0]"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={rolling}
            onClick={handleRoll}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center gap-2 ml-auto"
          >
            <Dices className="w-4 h-4" />
            {rolling ? 'Rolling...' : isOnline ? 'Roll Party Dice' : `Roll (${formatChip(totalBet)})`}
          </button>
        </div>
      </div>

      {history.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {history.map((h, i) => (
            <div
              key={i}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num border shrink-0 ${
                h.win > 0 ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-white/5 border-white/10 text-[#A89EC0]'
              }`}
            >
              {h.dice[0]}+{h.dice[1]}={h.total}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 2. GREEDY KING (8-Sector Carousel Wheel up to 45x Crown)
// =========================================================================
const GREEDY_SECTORS = [
  { id: 'crown', label: 'Crown', emoji: '👑', mult: 45 },
  { id: 'scepter', label: 'Scepter', emoji: '🔱', mult: 25 },
  { id: 'ring', label: 'Ring', emoji: '💍', mult: 15 },
  { id: 'goblet', label: 'Goblet', emoji: '🏆', mult: 10 },
  { id: 'fan', label: 'Fan', emoji: '🪶', mult: 5 },
  { id: 'rose', label: 'Rose', emoji: '🌹', mult: 5 },
  { id: 'scroll', label: 'Decree', emoji: '📜', mult: 5 },
  { id: 'gem', label: 'Gem', emoji: '💎', mult: 5 },
];

export const GreedyKingGame: React.FC<PartyGameCommonProps> = ({
  userCoins,
  onUserUpdated,
  onNotify,
  roomSnapshot,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'greedy_king' && roomSnapshot.status === 'playing');
  const [chip, setChip] = useState(10000);
  const [bets, setBets] = useState<Record<string, number>>({});
  const [lastBet, setLastBet] = useState<Record<string, number> | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [winnerIdx, setWinnerIdx] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{ emoji: string; mult: number; payout: number }>>([]);
  const [banner, setBanner] = useState('Bet on Royal Sectors — Imperial Crown pays 45x!');

  const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);

  const placeSectorBet = (sectorId: string) => {
    if (spinning) return;
    if (userCoins < (isOnline ? chip : totalBet + chip)) {
      onNotify?.('Not enough Royal Coins.');
      return;
    }
    playChipStackSfx();
    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ kind: 'bet', choice: sectorId, amount: chip });
    } else {
      setBets((prev) => ({ ...prev, [sectorId]: (prev[sectorId] || 0) + chip }));
    }
  };

  const runSpotlightSweep = (targetIdx: number, onDone: () => void) => {
    const totalSteps = 24 + targetIdx;
    let step = 0;
    const tick = () => {
      step += 1;
      setActiveIdx(step % 8);
      playRouletteSweepSfx(step);
      if (step < totalSteps) {
        const delay = 45 + Math.floor((step / totalSteps) ** 2 * 140);
        setTimeout(tick, delay);
      } else {
        setWinnerIdx(targetIdx);
        onDone();
      }
    };
    tick();
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (isOnline && onSendRoomAction) {
      setSpinning(true);
      onSendRoomAction({ kind: 'spin' });
      setTimeout(() => setSpinning(false), 1200);
      return;
    }
    if (totalBet <= 0) {
      onNotify?.('Tap one or more Royal Sectors to place chips first.');
      return;
    }
    setSpinning(true);
    setWinnerIdx(null);
    setLastBet({ ...bets });
    try {
      const res = await playGreedyKingApi(bets);
      runSpotlightSweep(res.winningSectorIndex, () => {
        setSpinning(false);
        onUserUpdated?.(res.user);
        const sec = GREEDY_SECTORS[res.winningSectorIndex];
        setHistory((h) => [{ emoji: sec.emoji, mult: sec.mult, payout: res.payout }, ...h.slice(0, 11)]);
        if (res.payout > 0) {
          if (sec.mult >= 25) playJackpotSfx();
          else playWinSfx();
          setBanner(`${sec.emoji} ${sec.label} (${sec.mult}x)! You won +${res.payout.toLocaleString()} coins!`);
        } else {
          playLoseSfx();
          setBanner(`Landed on ${sec.emoji} ${sec.label} (${sec.mult}x).`);
        }
        setBets({});
      });
    } catch (err) {
      setSpinning(false);
      onNotify?.(err instanceof Error ? err.message : 'Spin failed');
    }
  };

  useEffect(() => {
    if (!isOnline || !roomSnapshot) return;
    const s = roomSnapshot.state as { lastResult?: { winningSectorIndex?: number } | null };
    if (typeof s.lastResult?.winningSectorIndex === 'number') {
      setWinnerIdx(s.lastResult.winningSectorIndex);
      setActiveIdx(s.lastResult.winningSectorIndex);
    }
    setBanner(roomSnapshot.lastActionText);
  }, [isOnline, roomSnapshot]);

  return (
    <div className="space-y-4">
      {/* 8-Sector Luminous Royal Carousel Grid */}
      <div className="p-4 rounded-3xl bg-gradient-to-b from-[#2E1454] to-[#120A22] border-2 border-[#D4AF37]/60 space-y-3">
        <div className="grid grid-cols-4 gap-2">
          {GREEDY_SECTORS.map((sec, idx) => {
            const lit = activeIdx === idx;
            const won = winnerIdx === idx;
            const betVal = bets[sec.id] || 0;
            return (
              <button
                key={sec.id}
                type="button"
                disabled={spinning}
                onClick={() => placeSectorBet(sec.id)}
                className={`min-h-[86px] p-2 rounded-2xl border flex flex-col items-center justify-between transition-all ${
                  won
                    ? 'bg-[#D4AF37] text-[#0B0912] border-white scale-105 shadow-xl shadow-[#D4AF37]/40'
                    : lit && spinning
                      ? 'bg-[#7C3AED] text-white border-[#F3CF65] scale-105'
                      : betVal > 0
                        ? 'bg-[#2A1B4D] border-[#F3CF65] text-white'
                        : 'bg-[#19112B] border-white/15 text-[#E6DDF7]'
                }`}
              >
                <span className="text-2xl leading-none">{sec.emoji}</span>
                <span className="text-[11px] font-bold leading-tight">{sec.label}</span>
                <span className={`text-xs font-black ${won ? 'text-[#0B0912]' : 'text-[#F3CF65]'}`}>{sec.mult}x</span>
                {betVal > 0 && (
                  <span className="text-[10px] font-mono-num px-1.5 rounded bg-black/40 text-[#FFE69A]">
                    {formatChip(betVal)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs font-semibold text-[#FFE69A]">{banner}</p>
      </div>

      {/* Chips & Spin Bar */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-3">
        <div className="flex flex-wrap gap-2 justify-center">
          {PARTY_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              className={`min-h-[42px] px-4 rounded-full font-bold text-xs border ${
                chip === c ? 'bg-[#D4AF37] text-[#0B0912] border-white' : 'bg-[#251A42] text-[#F3CF65] border-[#D4AF37]/40'
              }`}
            >
              {formatChip(c)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {!isOnline && lastBet && (
              <button
                type="button"
                disabled={spinning}
                onClick={() => setBets(lastBet)}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Repeat
              </button>
            )}
            {!isOnline && totalBet > 0 && (
              <button
                type="button"
                disabled={spinning}
                onClick={() => setBets({})}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-[#A89EC0]"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={spinning}
            onClick={handleSpin}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center gap-2 ml-auto"
          >
            <Sparkles className="w-4 h-4" />
            {spinning ? 'Spinning...' : isOnline ? 'Spin Party Wheel' : `Spin (${formatChip(totalBet)})`}
          </button>
        </div>
      </div>

      {history.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2.5 py-1 rounded-lg text-xs border shrink-0 ${
                h.payout > 0 ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-white/5 border-white/10 text-[#A89EC0]'
              }`}
            >
              {h.emoji} {h.mult}x
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. SNAKES & LADDERS HD (10x10 Zig-Zag Board, AI & Online)
// =========================================================================
const SL_LADDERS_MAP: Record<number, number> = { 3: 22, 8: 26, 20: 29, 27: 56, 36: 44, 51: 67, 71: 92, 80: 99 };
const SL_SNAKES_MAP: Record<number, number> = { 17: 4, 19: 7, 21: 9, 43: 34, 54: 31, 62: 18, 64: 60, 87: 24, 93: 73, 95: 75, 98: 79 };

function tileCenter(num: number): [number, number] {
  const idx = Math.max(0, Math.min(99, num - 1));
  const rowFromBottom = Math.floor(idx / 10);
  const colInRow = idx % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const rowFromTop = 9 - rowFromBottom;
  return [col * 50 + 25, rowFromTop * 50 + 25];
}

export const SnakesLaddersHdGame: React.FC<PartyGameCommonProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'snakes_ladders' && roomSnapshot.status !== 'waiting');
  const [positions, setPositions] = useState<[number, number]>([1, 1]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [status, setStatus] = useState('Roll the dice to climb to tile 100!');

  const view = useMemo(() => {
    if (isOnline && roomSnapshot) {
      const s = roomSnapshot.state as { positions?: Record<string, number>; turnIndex?: number; lastRoll?: number | null };
      const tIdx = s.turnIndex ?? 0;
      return {
        players: roomSnapshot.players.map((p, idx) => ({
          id: p.userId,
          name: p.displayName,
          pos: s.positions?.[p.userId] ?? 1,
          color: ['#F3CF65', '#A855F7', '#10B981', '#F43F5E'][idx % 4],
        })),
        turnIndex: tIdx,
        lastRoll: s.lastRoll ?? null,
        isMyTurn: roomSnapshot.status === 'playing' && roomSnapshot.players[tIdx]?.userId === currentUserId,
        winner: roomSnapshot.winnerName,
        status: roomSnapshot.lastActionText,
      };
    }
    return {
      players: [
        { id: 'you', name: 'You', pos: positions[0], color: '#F3CF65' },
        { id: 'ai', name: 'Royal AI', pos: positions[1], color: '#A855F7' },
      ],
      turnIndex,
      lastRoll,
      isMyTurn: !winner && turnIndex === 0,
      winner,
      status,
    };
  }, [isOnline, roomSnapshot, currentUserId, positions, turnIndex, lastRoll, winner, status]);

  const executeSoloRoll = (pIdx: number) => {
    if (winner) return;
    playDiceSfx();
    const roll = Math.floor(Math.random() * 6) + 1;
    setLastRoll(roll);
    const start = positions[pIdx];
    let nxt = start + roll;
    if (nxt > 100) nxt = 100 - (nxt - 100);
    let note = `${pIdx === 0 ? 'You' : 'Royal AI'} rolled ${roll} → tile ${nxt}`;
    if (SL_LADDERS_MAP[nxt]) {
      nxt = SL_LADDERS_MAP[nxt];
      playLadderClimbSfx();
      note = `${pIdx === 0 ? 'You' : 'Royal AI'} climbed a Golden Ladder to ${nxt}!`;
    } else if (SL_SNAKES_MAP[nxt]) {
      nxt = SL_SNAKES_MAP[nxt];
      playSnakeSlideSfx();
      note = `${pIdx === 0 ? 'You' : 'Royal AI'} slid down a Cobra to ${nxt}!`;
    } else {
      playMoveSfx();
    }

    const nextPos: [number, number] = [...positions] as [number, number];
    nextPos[pIdx] = nxt;
    setPositions(nextPos);
    setStatus(note);

    if (nxt === 100) {
      const won = pIdx === 0;
      setWinner(won ? 'You Win!' : 'Royal AI Wins!');
      if (won) playWinSfx();
      else playLoseSfx();
      onComplete({ won, summary: won ? 'Won Snakes & Ladders HD' : 'Lost Snakes & Ladders HD' });
      return;
    }

    if (roll !== 6) setTurnIndex(pIdx === 0 ? 1 : 0);
  };

  useEffect(() => {
    if (isOnline || winner || turnIndex !== 1) return;
    const t = setTimeout(() => executeSoloRoll(1), 650);
    return () => clearTimeout(t);
  });

  const tiles = useMemo(() => {
    const arr: Array<{ num: number; x: number; y: number; dark: boolean }> = [];
    for (let num = 1; num <= 100; num++) {
      const [cx, cy] = tileCenter(num);
      const r = Math.floor((cy - 25) / 50);
      const c = Math.floor((cx - 25) / 50);
      arr.push({ num, x: cx - 25, y: cy - 25, dark: (r + c) % 2 === 0 });
    }
    return arr;
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
          {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
          {isOnline ? 'Online Snakes & Ladders' : 'Snakes & Ladders HD'}
        </span>
        {!isOnline && (
          <button
            type="button"
            onClick={() => {
              setPositions([1, 1]);
              setTurnIndex(0);
              setLastRoll(null);
              setWinner(null);
              setStatus('Fresh board ready — Roll Dice!');
            }}
            className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        )}
      </div>

      <div className="w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden border-2 border-[#D4AF37]/60 bg-[#140F23] shadow-2xl">
        <svg viewBox="0 0 500 500" className="w-full h-auto block select-none">
          {tiles.map((t) => (
            <g key={t.num}>
              <rect
                x={t.x}
                y={t.y}
                width="50"
                height="50"
                fill={t.num === 100 ? '#D4AF37' : t.dark ? '#281E44' : '#1B1330'}
                stroke="#3A2D5E"
                strokeWidth="0.8"
              />
              <text
                x={t.x + 6}
                y={t.y + 14}
                fontSize="10"
                fontWeight="700"
                fill={t.num === 100 ? '#0B0912' : '#C4B5FD'}
              >
                {t.num}
              </text>
            </g>
          ))}

          {/* Ladders */}
          {Object.entries(SL_LADDERS_MAP).map(([fromS, to]) => {
            const [x1, y1] = tileCenter(Number(fromS));
            const [x2, y2] = tileCenter(to);
            return (
              <g key={`lad-${fromS}`} opacity="0.85">
                <line x1={x1 - 4} y1={y1} x2={x2 - 4} y2={y2} stroke="#F3CF65" strokeWidth="3" strokeDasharray="6 4" />
                <line x1={x1 + 4} y1={y1} x2={x2 + 4} y2={y2} stroke="#F3CF65" strokeWidth="3" strokeDasharray="6 4" />
              </g>
            );
          })}

          {/* Snakes */}
          {Object.entries(SL_SNAKES_MAP).map(([fromS, to]) => {
            const [x1, y1] = tileCenter(Number(fromS));
            const [x2, y2] = tileCenter(to);
            const mx = (x1 + x2) / 2 + 18;
            const my = (y1 + y2) / 2;
            return (
              <path
                key={`snk-${fromS}`}
                d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                fill="none"
                stroke="#10B981"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.8"
              />
            );
          })}

          {/* Player Tokens */}
          {view.players.map((p, idx) => {
            const [cx, cy] = tileCenter(p.pos);
            const ox = idx % 2 === 0 ? -8 : 8;
            const oy = idx < 2 ? -6 : 8;
            return (
              <g key={p.id}>
                <circle cx={cx + ox} cy={cy + oy} r="10.5" fill={p.color} stroke="#0B0912" strokeWidth="2.2" />
                <text x={cx + ox} y={cy + oy + 3.5} textAnchor="middle" fontSize="9" fontWeight="900" fill="#0B0912">
                  {idx + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#F3CF65]">{view.winner || view.status}</p>
          <div className="flex flex-wrap gap-3 mt-1 text-[11px] text-[#C4B5FD]">
            {view.players.map((p, idx) => (
              <span key={p.id} className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                {p.name}: #{p.pos}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={!view.isMyTurn || Boolean(view.winner)}
          onClick={() => (isOnline ? onSendRoomAction?.({ kind: 'roll' }) : executeSoloRoll(0))}
          className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center gap-2 disabled:opacity-40"
        >
          <Dices className="w-4 h-4" />
          {view.lastRoll ? `Roll (${view.lastRoll})` : 'Roll Dice'}
        </button>
      </div>
    </div>
  );
};

// =========================================================================
// 4. ROYAL FALCON CRASH (Live 60fps Curve + Server-Authoritative Cashout)
// =========================================================================
export const RoyalCrashGame: React.FC<PartyGameCommonProps> = ({ userCoins, onUserUpdated, onNotify }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [betAmount, setBetAmount] = useState(10000);
  const [autoCashout, setAutoCashout] = useState(2.5);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'cashed' | 'crashed'>('idle');
  const [liveMult, setLiveMult] = useState(1.0);
  const [history, setHistory] = useState<number[]>([2.41, 1.38, 6.12, 1.85, 3.74]);
  const [banner, setBanner] = useState('Choose chip & launch the Golden Falcon — Cash Out before Crash!');

  const flightRef = useRef<{ flightId: string; crashAt: number; startedAt: number; settled: boolean } | null>(null);
  const lastTickMultRef = useRef(1.0);

  const settleFlight = async (crashed: boolean, mult: number) => {
    const f = flightRef.current;
    if (!f || f.settled) return;
    f.settled = true;
    try {
      const res = await cashoutCrashApi({ flightId: f.flightId, multiplier: mult, crashed });
      onUserUpdated?.(res.user);
      setHistory((h) => [res.crashAt, ...h.slice(0, 9)]);
      if (res.payout > 0) {
        playWinSfx();
        setPhase('cashed');
        setBanner(`Cashed out at ${res.finalMultiplier.toFixed(2)}x! Won +${res.payout.toLocaleString()} Royal Coins!`);
      } else {
        playCrashBoomSfx();
        setPhase('crashed');
        setBanner(`Falcon crashed at ${res.crashAt.toFixed(2)}x!`);
      }
    } catch (err) {
      setPhase('idle');
      onNotify?.(err instanceof Error ? err.message : 'Settlement error');
    }
  };

  const handleLaunch = async () => {
    if (phase === 'flying') return;
    if (userCoins < betAmount) {
      onNotify?.('Not enough Royal Coins.');
      return;
    }
    try {
      const res = await startCrashApi(betAmount);
      onUserUpdated?.(res.user);
      flightRef.current = {
        flightId: res.flightId,
        crashAt: res.crashAt,
        startedAt: performance.now(),
        settled: false,
      };
      lastTickMultRef.current = 1.0;
      setLiveMult(1.0);
      setPhase('flying');
      setBanner('Falcon ascending! Tap Cash Out anytime...');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Launch failed');
    }
  };

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const f = flightRef.current;

      let currentMult = liveMult;
      if (phase === 'flying' && f && !f.settled) {
        const elapsedSec = (now - f.startedAt) / 1000;
        currentMult = Math.min(50, Math.exp(0.145 * elapsedSec));
        if (currentMult - lastTickMultRef.current >= 0.25) {
          lastTickMultRef.current = currentMult;
          playCrashTickSfx(currentMult);
        }
        if (autoCashout >= 1.1 && currentMult >= autoCashout && autoCashout < f.crashAt) {
          setLiveMult(autoCashout);
          settleFlight(false, autoCashout);
        } else if (currentMult >= f.crashAt) {
          setLiveMult(f.crashAt);
          settleFlight(true, f.crashAt);
        } else {
          setLiveMult(currentMult);
        }
      }

      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Dark nebula sky + subtle grid
        ctx.fillStyle = '#0D0918';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(196, 181, 253, 0.08)';
        ctx.lineWidth = 1;
        for (let x = 60; x < w; x += 60) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let y = 40; y < h; y += 40) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }

        const progress = Math.min(1, Math.log(Math.max(1, currentMult)) / Math.log(12));
        const endX = 36 + progress * (w - 84);
        const endY = h - 26 - Math.pow(progress, 0.85) * (h - 62);

        // Glowing golden flight curve
        ctx.beginPath();
        ctx.moveTo(28, h - 26);
        ctx.quadraticCurveTo(endX * 0.55, h - 26, endX, endY);
        ctx.strokeStyle = phase === 'crashed' ? '#F43F5E' : '#F3CF65';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Falcon marker
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(phase === 'crashed' ? '💥' : '🦅', endX, endY);
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [phase, autoCashout]);

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl overflow-hidden border-2 border-[#D4AF37]/50 bg-[#0D0918]">
        <canvas ref={canvasRef} width={520} height={210} className="w-full h-[185px] sm:h-[210px] block" />
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
          <div
            className={`text-4xl sm:text-5xl font-display font-black tabular-nums drop-shadow-lg ${
              phase === 'crashed' ? 'text-rose-400' : phase === 'cashed' ? 'text-emerald-400' : 'text-[#F3CF65]'
            }`}
          >
            {liveMult.toFixed(2)}x
          </div>
          <div className="text-xs font-semibold text-[#E6DDF7] mt-1 px-3 py-0.5 rounded-full bg-black/50">
            {banner}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PARTY_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={phase === 'flying'}
                onClick={() => setBetAmount(c)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border ${
                  betAmount === c ? 'bg-[#D4AF37] text-[#0B0912] border-white' : 'bg-[#251A42] text-[#F3CF65] border-[#D4AF37]/40'
                }`}
              >
                {formatChip(c)}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#C4B5FD]">
            <span>Auto Cashout:</span>
            <input
              type="number"
              min={1.2}
              max={50}
              step={0.5}
              disabled={phase === 'flying'}
              value={autoCashout}
              onChange={(e) => setAutoCashout(Number(e.target.value) || 2)}
              className="w-16 min-h-[36px] px-2 rounded-lg bg-[#0B0912] border border-white/15 text-[#F3CF65] font-bold text-center"
            />
            <span>x</span>
          </label>
        </div>

        {phase === 'flying' ? (
          <button
            type="button"
            onClick={() => settleFlight(false, liveMult)}
            className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-[#062319] font-black text-base inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/30 active:scale-95"
          >
            <TrendingUp className="w-5 h-5" />
            CASH OUT {Math.round(betAmount * liveMult).toLocaleString()} COINS
          </button>
        ) : (
          <button
            type="button"
            onClick={handleLaunch}
            className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-black text-base inline-flex items-center justify-center gap-2 shadow-lg active:scale-95"
          >
            <Flame className="w-5 h-5" />
            Launch Flight ({formatChip(betAmount)})
          </button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {history.map((m, i) => (
          <span
            key={i}
            className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold border shrink-0 ${
              m >= 2 ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300' : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
            }`}
          >
            {m.toFixed(2)}x
          </span>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 5. COLOR CROWN PARTY (6-Gem 3-Dice Multiplier Party Wheel)
// =========================================================================
const GEMS = [
  { id: 'gold', label: 'Royal Gold', bg: 'from-amber-400 to-yellow-600', text: '#0B0912', emoji: '👑' },
  { id: 'amethyst', label: 'Amethyst', bg: 'from-purple-500 to-indigo-700', text: '#FFFFFF', emoji: '🔮' },
  { id: 'ruby', label: 'Imperial Ruby', bg: 'from-rose-500 to-red-700', text: '#FFFFFF', emoji: '❤️' },
  { id: 'emerald', label: 'Emerald', bg: 'from-emerald-400 to-teal-700', text: '#FFFFFF', emoji: '💚' },
  { id: 'sapphire', label: 'Sapphire', bg: 'from-sky-400 to-blue-700', text: '#FFFFFF', emoji: '💎' },
  { id: 'pearl', label: 'Silver Pearl', bg: 'from-slate-200 to-slate-400', text: '#0B0912', emoji: '🪩' },
];

export const ColorCrownGame: React.FC<PartyGameCommonProps> = ({
  userCoins,
  onUserUpdated,
  onNotify,
  roomSnapshot,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'color_crown' && roomSnapshot.status === 'playing');
  const [chip, setChip] = useState(10000);
  const [bets, setBets] = useState<Record<string, number>>({});
  const [lastBet, setLastBet] = useState<Record<string, number> | null>(null);
  const [rolling, setRolling] = useState(false);
  const [rolled, setRolled] = useState<[string, string, string]>(['gold', 'amethyst', 'emerald']);
  const [banner, setBanner] = useState('1 Match = 2x · 2 Matches = 4x · Triple Match = 10x!');

  const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);

  const placeGemBet = (id: string) => {
    if (rolling) return;
    if (userCoins < (isOnline ? chip : totalBet + chip)) {
      onNotify?.('Insufficient Royal Coins.');
      return;
    }
    playChipStackSfx();
    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ kind: 'bet', choice: id, amount: chip });
    } else {
      setBets((prev) => ({ ...prev, [id]: (prev[id] || 0) + chip }));
    }
  };

  const handleRoll = async () => {
    if (rolling) return;
    if (isOnline && onSendRoomAction) {
      setRolling(true);
      playDiceSfx();
      onSendRoomAction({ kind: 'spin' });
      setTimeout(() => setRolling(false), 650);
      return;
    }
    if (totalBet <= 0) {
      onNotify?.('Tap one or more gems to bet first.');
      return;
    }
    setRolling(true);
    playDiceSfx();
    setLastBet({ ...bets });
    try {
      const res = await playColorCrownApi(bets);
      setTimeout(() => {
        setRolling(false);
        setRolled(res.rolledColors);
        onUserUpdated?.(res.user);
        if (res.payout > 0) {
          playWinSfx();
          setBanner(`Won +${res.payout.toLocaleString()} Royal Coins!`);
        } else {
          playLoseSfx();
          setBanner('No match this round — tap Repeat to spin again!');
        }
        setBets({});
      }, 600);
    } catch (err) {
      setRolling(false);
      onNotify?.(err instanceof Error ? err.message : 'Roll failed');
    }
  };

  useEffect(() => {
    if (!isOnline || !roomSnapshot) return;
    const s = roomSnapshot.state as { lastResult?: { rolledColors?: [string, string, string] } | null };
    if (s.lastResult?.rolledColors) setRolled(s.lastResult.rolledColors);
    setBanner(roomSnapshot.lastActionText);
  }, [isOnline, roomSnapshot]);

  return (
    <div className="space-y-4">
      {/* 3 Crown Dice Display */}
      <div className="p-4 rounded-2xl bg-gradient-to-b from-[#2A154B] to-[#120B21] border-2 border-[#D4AF37]/50 text-center space-y-3">
        <div className="flex justify-center gap-3">
          {rolled.map((gemId, i) => {
            const g = GEMS.find((x) => x.id === gemId) || GEMS[0];
            return (
              <div
                key={i}
                className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${g.bg} border-2 border-white/60 flex flex-col items-center justify-center shadow-xl ${
                  rolling ? 'animate-spin' : ''
                }`}
              >
                <span className="text-2xl leading-none">{g.emoji}</span>
              </div>
            );
          })}
        </div>
        <p className="text-xs font-semibold text-[#FFE69A]">{banner}</p>
      </div>

      {/* 6 Gem Color Pads */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {GEMS.map((g) => (
          <button
            key={g.id}
            type="button"
            disabled={rolling}
            onClick={() => placeGemBet(g.id)}
            className={`min-h-[76px] p-3 rounded-2xl bg-gradient-to-br ${g.bg} border-2 border-white/25 flex flex-col items-center justify-center gap-1 shadow-md active:scale-95`}
            style={{ color: g.text }}
          >
            <div className="flex items-center gap-1.5 text-sm font-extrabold">
              <span>{g.emoji}</span>
              <span>{g.label}</span>
            </div>
            <span className="text-[11px] font-mono-num font-bold opacity-90">
              {bets[g.id] ? `Bet: ${formatChip(bets[g.id])}` : 'Tap to Bet'}
            </span>
          </button>
        ))}
      </div>

      {/* Chips & Roll */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-3">
        <div className="flex flex-wrap gap-2 justify-center">
          {PARTY_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChip(c)}
              className={`min-h-[42px] px-4 rounded-full font-bold text-xs border ${
                chip === c ? 'bg-[#D4AF37] text-[#0B0912] border-white' : 'bg-[#251A42] text-[#F3CF65] border-[#D4AF37]/40'
              }`}
            >
              {formatChip(c)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {!isOnline && lastBet && (
              <button
                type="button"
                disabled={rolling}
                onClick={() => setBets(lastBet)}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Repeat
              </button>
            )}
            {!isOnline && totalBet > 0 && (
              <button
                type="button"
                disabled={rolling}
                onClick={() => setBets({})}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 text-xs font-bold text-[#A89EC0]"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={rolling}
            onClick={handleRoll}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center gap-2 ml-auto"
          >
            <Play className="w-4 h-4" />
            {rolling ? 'Rolling...' : isOnline ? 'Roll Gems' : `Roll (${formatChip(totalBet)})`}
          </button>
        </div>
      </div>
    </div>
  );
};
