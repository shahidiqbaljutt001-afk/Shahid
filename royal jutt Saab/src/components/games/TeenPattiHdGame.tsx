import React, { useMemo, useState } from 'react';
import { Bot, Eye, Coins, RotateCcw, Users } from 'lucide-react';
import { playCardDealSfx, playChipStackSfx, playLoseSfx, playWinSfx } from '../../services/sfx';
import type { GameRoomSnapshot } from '../../shared/types';
import { createShuffledDeck, type PlayingCard, type SoloGameProps } from './gameShared';

interface TeenPattiHdGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

function evaluateTp(cards: PlayingCard[]): { label: string; score: number } {
  const vals = [...cards].map((c) => c.value).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const flush = suits[0] === suits[1] && suits[1] === suits[2];
  const seqNorm = vals[0] === vals[1] + 1 && vals[1] === vals[2] + 1;
  const seqLow = vals[0] === 14 && vals[1] === 3 && vals[2] === 2;
  const seq = seqNorm || seqLow;
  const seqHigh = seqLow ? 3 : vals[0];
  const tie = vals[0] * 400 + vals[1] * 20 + vals[2];

  if (vals[0] === vals[1] && vals[1] === vals[2]) return { label: `Trail (${cards[0].rank}s)`, score: 600000 + vals[0] * 100 };
  if (flush && seq) return { label: 'Pure Sequence', score: 500000 + seqHigh * 100 };
  if (seq) return { label: 'Sequence', score: 400000 + seqHigh * 100 };
  if (flush) return { label: 'Color', score: 300000 + tie };
  if (vals[0] === vals[1] || vals[1] === vals[2] || vals[0] === vals[2]) {
    const pv = vals[0] === vals[1] ? vals[0] : vals[1] === vals[2] ? vals[1] : vals[0];
    return { label: 'Pair', score: 200000 + pv * 500 + tie };
  }
  return { label: 'High Card', score: 100000 + tie };
}

const MiniCard: React.FC<{ card: PlayingCard | null; size?: 'sm' | 'md' }> = ({ card, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-10 h-14 text-xs' : 'w-14 h-20 text-sm';
  if (!card) {
    return (
      <div className={`${dim} rounded-lg bg-gradient-to-br from-[#4C1D95] to-[#1E1038] border border-[#D4AF37]/60 flex items-center justify-center shadow`}>
        <span className="text-[#F3CF65] text-sm">👑</span>
      </div>
    );
  }
  const red = card.suit === '♥' || card.suit === '♦';
  return (
    <div
      className={`${dim} rounded-lg bg-[#FFFDF7] border border-[#D4AF37] flex flex-col justify-between p-1.5 font-bold shadow-md ${
        red ? 'text-rose-600' : 'text-slate-900'
      }`}
    >
      <span className="leading-none">{card.rank}</span>
      <span className="text-center text-base leading-none">{card.suit}</span>
      <span className="leading-none self-end rotate-180">{card.rank}</span>
    </div>
  );
};

export const TeenPattiHdGame: React.FC<TeenPattiHdGameProps> = ({
  userCoins,
  onWager,
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'teenpatti' && roomSnapshot.status !== 'waiting');

  // Solo AI Table state
  const [bootChip, setBootChip] = useState(10000);
  const [phase, setPhase] = useState<'idle' | 'betting' | 'showdown'>('idle');
  const [playerHand, setPlayerHand] = useState<PlayingCard[]>([]);
  const [aiHands, setAiHands] = useState<[PlayingCard[], PlayingCard[]]>([[], []]);
  const [aiPacked, setAiPacked] = useState<[boolean, boolean]>([false, false]);
  const [seen, setSeen] = useState(false);
  const [pot, setPot] = useState(0);
  const [totalPut, setTotalPut] = useState(0);
  const [currentStake, setCurrentStake] = useState(10000);
  const [statusMsg, setStatusMsg] = useState('Choose Boot stake and deal a 3-seat Teen Patti HD hand!');

  const dealSolo = async () => {
    if (onWager) {
      const ok = await onWager(bootChip);
      if (!ok) return;
    }
    playCardDealSfx();
    const deck = createShuffledDeck();
    setPlayerHand(deck.slice(0, 3));
    setAiHands([deck.slice(3, 6), deck.slice(6, 9)]);
    setAiPacked([false, false]);
    setSeen(false);
    setPot(bootChip * 3);
    setTotalPut(bootChip);
    setCurrentStake(bootChip);
    setPhase('betting');
    setStatusMsg('Cards dealt! Play Blind (1x) or Tap See Cards (2x Chaal).');
  };

  const handleSoloChaal = async (raise = false) => {
    if (phase !== 'betting') return;
    const base = raise ? currentStake * 2 : currentStake;
    const cost = seen ? base * 2 : base;
    if (cost > userCoins) {
      setStatusMsg('Not enough coins for that Chaal — Show or Pack.');
      return;
    }
    if (onWager) {
      const ok = await onWager(cost);
      if (!ok) return;
    }
    playChipStackSfx();
    let newPot = pot + cost;
    const nextAiPacked: [boolean, boolean] = [...aiPacked];
    [0, 1].forEach((aiIdx) => {
      if (nextAiPacked[aiIdx]) return;
      const ev = evaluateTp(aiHands[aiIdx]);
      if (ev.score < 104000 && Math.random() < 0.35 && (!nextAiPacked[0] || !nextAiPacked[1])) {
        nextAiPacked[aiIdx] = true;
      } else {
        newPot += base;
      }
    });

    setAiPacked(nextAiPacked);
    setCurrentStake(base);
    setPot(newPot);
    setTotalPut((t) => t + cost);

    if (nextAiPacked[0] && nextAiPacked[1]) {
      setPhase('showdown');
      playWinSfx();
      const mult = Math.min(9, Math.max(1, Math.round((newPot / Math.max(1, totalPut + cost)) * 10) / 10));
      setStatusMsg(`Both opponents Packed! You sweep ${newPot.toLocaleString()} Royal Coins!`);
      onComplete({ won: true, wager: totalPut + cost, multiplier: mult, summary: 'Won Teen Patti HD (Opponents Packed)' });
    } else {
      setStatusMsg(`Played ${seen ? 'Seen' : 'Blind'} ${raise ? 'Raise' : 'Chaal'}. Pot is ${newPot.toLocaleString()} coins.`);
    }
  };

  const handleSoloShow = async () => {
    if (phase !== 'betting') return;
    const cost = seen ? currentStake * 2 : currentStake;
    if (onWager && cost <= userCoins) {
      const ok = await onWager(cost);
      if (!ok) return;
    }
    const finalPot = pot + cost;
    const finalPut = totalPut + cost;
    setPot(finalPot);
    setPhase('showdown');
    setSeen(true);

    const pEval = evaluateTp(playerHand);
    const activeAis = [0, 1].filter((i) => !aiPacked[i]).map((i) => ({ i, ev: evaluateTp(aiHands[i]) }));
    const bestAi = activeAis.sort((a, b) => b.ev.score - a.ev.score)[0];

    const playerWon = !bestAi || pEval.score >= bestAi.ev.score;
    if (playerWon) {
      playWinSfx();
      const mult = Math.min(9, Math.max(2, Math.round((finalPot / Math.max(1, finalPut)) * 10) / 10));
      setStatusMsg(`SHOWDOWN WIN! Your ${pEval.label} beats AI's ${bestAi?.ev.label}! (+${finalPot.toLocaleString()})`);
      onComplete({ won: true, wager: finalPut, multiplier: mult, summary: `Teen Patti HD Showdown (${pEval.label})` });
    } else {
      playLoseSfx();
      setStatusMsg(`Showdown: AI's ${bestAi.ev.label} beat your ${pEval.label}.`);
      onComplete({ won: false, wager: finalPut, multiplier: 0, summary: `Teen Patti HD (${pEval.label})` });
    }
  };

  const handleSoloPack = () => {
    if (phase !== 'betting') return;
    setPhase('showdown');
    setSeen(true);
    playLoseSfx();
    setStatusMsg('You packed your hand.');
    onComplete({ won: false, wager: totalPut, multiplier: 0, summary: 'Packed in Teen Patti HD' });
  };

  // Online Room view values
  const onlineState = useMemo(() => {
    if (!isOnline || !roomSnapshot) return null;
    const s = roomSnapshot.state as {
      phase?: 'betting' | 'showdown';
      hands?: Record<string, Array<PlayingCard | null>>;
      seenMap?: Record<string, boolean>;
      packedMap?: Record<string, boolean>;
      evaluations?: Record<string, { label: string; score: number }>;
      turnIndex?: number;
      currentStake?: number;
    };
    const tIdx = s.turnIndex ?? 0;
    const isMyTurn = roomSnapshot.status === 'playing' && s.phase === 'betting' && roomSnapshot.players[tIdx]?.userId === currentUserId;
    const iSeen = Boolean(currentUserId && s.seenMap?.[currentUserId]);
    return { ...s, turnIndex: tIdx, isMyTurn, iSeen };
  }, [isOnline, roomSnapshot, currentUserId]);

  if (isOnline && roomSnapshot && onlineState) {
    const activeTurnPlayer = roomSnapshot.players[onlineState.turnIndex];
    const myCost = (onlineState.iSeen ? 2 : 1) * (onlineState.currentStake || 1000);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            <Users className="w-3.5 h-3.5" />
            Online Teen Patti Table
          </span>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2A1942] border border-[#F3CF65]/50 text-xs font-bold text-[#F3CF65] tabular-nums">
            <Coins className="w-4 h-4" />
            Pot: {roomSnapshot.potCoins.toLocaleString()}
          </div>
        </div>

        {/* Velvet Felt Poker Table */}
        <div className="p-4 rounded-3xl bg-gradient-to-b from-[#2B124C] via-[#1C0D33] to-[#120922] border-4 border-[#D4AF37]/50 shadow-2xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {roomSnapshot.players.map((p, idx) => {
              const cards = onlineState.hands?.[p.userId] || [null, null, null];
              const isPacked = Boolean(onlineState.packedMap?.[p.userId]);
              const isTurn = roomSnapshot.status === 'playing' && idx === onlineState.turnIndex;
              const isWinner = roomSnapshot.winnerId === p.userId;
              return (
                <div
                  key={p.userId}
                  className={`p-3 rounded-2xl border transition-all ${
                    isWinner
                      ? 'border-[#F3CF65] bg-[#36225B]'
                      : isTurn
                        ? 'border-emerald-400 bg-[#23153D]'
                        : 'border-white/10 bg-black/25'
                  } ${isPacked ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold text-white truncate">
                      {p.displayName} {p.userId === currentUserId ? '(You)' : ''}
                    </span>
                    <span className="text-[11px] font-semibold text-[#F3CF65]">
                      {isWinner ? '🏆 WINNER' : isPacked ? 'PACKED' : onlineState.seenMap?.[p.userId] ? 'SEEN' : 'BLIND'}
                    </span>
                  </div>
                  <div className="flex gap-1.5 justify-center">
                    {cards.map((c, ci) => (
                      <MiniCard key={ci} card={c} size="sm" />
                    ))}
                  </div>
                  {(roomSnapshot.status === 'finished' || onlineState.phase === 'showdown') && onlineState.evaluations?.[p.userId] && (
                    <div className="text-center text-[11px] font-bold text-[#F3CF65] mt-2">
                      {onlineState.evaluations[p.userId].label}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-center text-xs text-[#E6DDF7] font-medium">
            {roomSnapshot.winnerName
              ? `🏆 ${roomSnapshot.lastActionText}`
              : `${activeTurnPlayer?.displayName || 'Player'}'s Turn · ${roomSnapshot.lastActionText}`}
          </div>
        </div>

        {/* Action Bar */}
        {roomSnapshot.status === 'playing' && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              disabled={onlineState.iSeen}
              onClick={() => onSendRoomAction?.({ kind: 'see' })}
              className={`min-h-[44px] rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 border ${
                onlineState.iSeen
                  ? 'bg-white/5 text-[#6E6486] border-white/5'
                  : 'bg-[#2A1F46] text-[#F3CF65] border-[#D4AF37]/50'
              }`}
            >
              <Eye className="w-4 h-4" />
              {onlineState.iSeen ? 'Seen' : 'See Cards'}
            </button>
            <button
              type="button"
              disabled={!onlineState.isMyTurn}
              onClick={() => {
                playChipStackSfx();
                onSendRoomAction?.({ kind: 'chaal' });
              }}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-bold text-xs disabled:opacity-40"
            >
              Chaal ({myCost.toLocaleString()})
            </button>
            <button
              type="button"
              disabled={!onlineState.isMyTurn}
              onClick={() => {
                playChipStackSfx();
                onSendRoomAction?.({ kind: 'raise' });
              }}
              className="min-h-[44px] rounded-xl bg-[#7C3AED] text-white font-bold text-xs disabled:opacity-40"
            >
              Raise 2x
            </button>
            <button
              type="button"
              disabled={!onlineState.isMyTurn}
              onClick={() => onSendRoomAction?.({ kind: 'show' })}
              className="min-h-[44px] rounded-xl bg-emerald-600 text-white font-bold text-xs disabled:opacity-40"
            >
              Show
            </button>
            <button
              type="button"
              disabled={!onlineState.isMyTurn}
              onClick={() => onSendRoomAction?.({ kind: 'pack' })}
              className="min-h-[44px] rounded-xl bg-rose-600 text-white font-bold text-xs disabled:opacity-40 col-span-2 sm:col-span-1"
            >
              Pack
            </button>
          </div>
        )}
      </div>
    );
  }

  // Solo vs 2 AI Challengers Mode
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
          <Bot className="w-3.5 h-3.5" />
          Teen Patti HD · 3-Seat Table
        </span>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2A1942] border border-[#F3CF65]/50 text-xs font-bold text-[#F3CF65] tabular-nums">
          <Coins className="w-4 h-4" />
          Pot: {pot.toLocaleString()}
        </div>
      </div>

      {/* Velvet Felt Table */}
      <div className="p-4 rounded-3xl bg-gradient-to-b from-[#2B124C] via-[#1C0D33] to-[#120922] border-4 border-[#D4AF37]/55 shadow-2xl space-y-5">
        {/* Opponents */}
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((aiIdx) => (
            <div key={aiIdx} className={`p-3 rounded-2xl bg-black/30 border border-white/10 ${aiPacked[aiIdx] ? 'opacity-45' : ''}`}>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-[#E6DDF7]">Royal AI {aiIdx + 1}</span>
                <span className="text-[10px] font-bold text-[#F3CF65]">{aiPacked[aiIdx] ? 'PACKED' : 'ACTIVE'}</span>
              </div>
              <div className="flex gap-1.5 justify-center">
                {(aiHands[aiIdx].length > 0 ? aiHands[aiIdx] : [null, null, null]).map((c, ci) => (
                  <MiniCard key={ci} card={phase === 'showdown' ? c : null} size="sm" />
                ))}
              </div>
              {phase === 'showdown' && aiHands[aiIdx].length === 3 && (
                <p className="text-center text-[11px] font-bold text-[#C4B5FD] mt-1.5">{evaluateTp(aiHands[aiIdx]).label}</p>
              )}
            </div>
          ))}
        </div>

        {/* Center Status */}
        <div className="text-center px-3 py-2 rounded-xl bg-black/35 border border-[#D4AF37]/30 text-xs font-medium text-[#FFE69A]">
          {statusMsg}
        </div>

        {/* Player Hand */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex gap-2">
            {(playerHand.length > 0 ? playerHand : [null, null, null]).map((c, ci) => (
              <MiniCard key={ci} card={seen || phase === 'showdown' ? c : null} />
            ))}
          </div>
          {playerHand.length === 3 && (seen || phase === 'showdown') && (
            <span className="text-xs font-bold text-[#F3CF65]">{evaluateTp(playerHand).label}</span>
          )}
        </div>
      </div>

      {/* Boot / Action Controls */}
      {phase !== 'betting' ? (
        <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[1000, 10000, 50000, 100000].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setBootChip(chip)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border ${
                  bootChip === chip
                    ? 'bg-[#D4AF37] text-[#0B0912] border-[#F3CF65]'
                    : 'bg-[#1D1630] text-[#C4B5FD] border-white/10'
                }`}
              >
                {chip >= 1000 ? `${chip / 1000}K` : chip}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={dealSolo}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Deal Hand ({bootChip >= 1000 ? `${bootChip / 1000}K` : bootChip})
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            disabled={seen}
            onClick={() => setSeen(true)}
            className={`min-h-[44px] rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 border ${
              seen ? 'bg-white/5 text-[#6E6486] border-white/5' : 'bg-[#2A1F46] text-[#F3CF65] border-[#D4AF37]/50'
            }`}
          >
            <Eye className="w-4 h-4" />
            {seen ? 'Seen' : 'See Cards'}
          </button>
          <button
            type="button"
            onClick={() => handleSoloChaal(false)}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-bold text-xs"
          >
            Chaal ({((seen ? 2 : 1) * currentStake).toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => handleSoloChaal(true)}
            className="min-h-[44px] rounded-xl bg-[#7C3AED] text-white font-bold text-xs"
          >
            Raise 2x
          </button>
          <button
            type="button"
            onClick={handleSoloShow}
            className="min-h-[44px] rounded-xl bg-emerald-600 text-white font-bold text-xs"
          >
            Show
          </button>
          <button
            type="button"
            onClick={handleSoloPack}
            className="min-h-[44px] rounded-xl bg-rose-600 text-white font-bold text-xs col-span-2 sm:col-span-1"
          >
            Pack
          </button>
        </div>
      )}
    </div>
  );
};
