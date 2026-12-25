import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  HelpCircle,
  History,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AutoGameHistoryRecord, AutoGamePublicState } from '../../shared/types';
import {
  fetchAutoGameHistoryApi,
  fetchAutoGameState,
  placeAutoGameBetApi,
} from '../../services/api';
import { emitWinBanner } from '../../services/winTicker';

interface DragonTigerGameProps {
  coins: number;
  onBalanceChange: (newCoins: number) => void;
  onExit?: () => void;
}

const DEFAULT_CHIPS = [50_000, 300_000, 900_000, 3_000_000, 15_000_000];

const SUIT_META: Record<string, { symbol: string; colorClass: string }> = {
  spades: { symbol: '♠', colorClass: 'text-[#0F172A]' },
  hearts: { symbol: '♥', colorClass: 'text-[#DC2626]' },
  diamonds: { symbol: '♦', colorClass: 'text-[#DC2626]' },
  clubs: { symbol: '♣', colorClass: 'text-[#0F172A]' },
};

function formatCompactCoins(n: number): string {
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}K`;
  }
  return n.toLocaleString();
}

export const DragonTigerGame: React.FC<DragonTigerGameProps> = ({
  coins,
  onBalanceChange,
  onExit,
}) => {
  const [autoState, setAutoState] = useState<AutoGamePublicState | null>(null);
  const [selectedChip, setSelectedChip] = useState<number>(50_000);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showLastStrip, setShowLastStrip] = useState(true);
  const [historyData, setHistoryData] = useState<{
    myHistory: AutoGameHistoryRecord[];
    allBetsHistory: AutoGameHistoryRecord[];
  } | null>(null);
  const [cardsFlipped, setCardsFlipped] = useState(false);
  const [dismissedRoundId, setDismissedRoundId] = useState<string | null>(null);

  const lastSettledRoundRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = (freq: number, dur = 0.08, type: OscillatorType = 'sine', gain = 0.06) => {
    if (!soundOn || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Ignore WebAudio restrictions
    }
  };

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetchAutoGameState('dragontiger');
        if (!active) return;
        setServerOffsetMs(res.state.serverNow - Date.now());
        setAutoState(res.state);
      } catch {
        // Ignore transient network poll error
      }
    };
    void poll();
    const interval = window.setInterval(poll, 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 120);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!autoState) return;
    if (autoState.status === 'betting') {
      setCardsFlipped(false);
    } else if (autoState.status === 'result') {
      const timer = window.setTimeout(() => setCardsFlipped(true), 220);
      if (lastSettledRoundRef.current !== autoState.roundId) {
        lastSettledRoundRef.current = autoState.roundId;
        const myPayout = autoState.myBets.reduce((s, b) => s + (b.payout || 0), 0);
        const dtWinners = Array.isArray(autoState.result?.detail?.topWinners)
          ? (autoState.result.detail.topWinners as Array<{ displayName?: string; avatarUrl?: string; payout?: number }>).filter(
              (w) => w && typeof w.displayName === 'string' && Number(w.payout) > 0
            )
          : [];
        if (dtWinners.length > 0) {
          emitWinBanner({
            id: `dragontiger:${autoState.roundId}`,
            gameId: 'dragontiger',
            gameName: 'Dragon Tiger',
            winnerName: String(dtWinners[0].displayName),
            winnerAvatar: dtWinners[0].avatarUrl,
            payout: Number(dtWinners[0].payout),
            winners: dtWinners.slice(0, 3).map((w) => ({
              displayName: String(w.displayName),
              avatarUrl: w.avatarUrl,
              payout: Number(w.payout),
            })),
          });
        }
        if (myPayout > 0) {
          playTone(740, 0.25, 'triangle', 0.08);
          window.setTimeout(() => playTone(987, 0.35, 'triangle', 0.09), 120);
        } else if (autoState.myBets.length > 0) {
          playTone(220, 0.2, 'sawtooth', 0.04);
        }
      }
      return () => window.clearTimeout(timer);
    }
  }, [autoState]);

  const syncedNow = nowMs + serverOffsetMs;
  const totalBettingSec = autoState?.bettingDurationSec || 10;
  const secondsLeft = useMemo(() => {
    if (!autoState) return totalBettingSec;
    if (autoState.status === 'betting') {
      return Math.max(0, Math.ceil((autoState.bettingEndsAt - syncedNow) / 1000));
    }
    if (autoState.status === 'result') {
      return Math.max(0, Math.ceil((autoState.resultEndsAt - syncedNow) / 1000));
    }
    return 0;
  }, [autoState, syncedNow, totalBettingSec]);

  const chipOptions = autoState?.chipOptions?.length ? autoState.chipOptions : DEFAULT_CHIPS;

  const potByChoice = useMemo(() => {
    const map: Record<string, number> = { dragon: 0, tie: 0, tiger: 0 };
    if (!autoState) return map;
    for (const bet of autoState.recentBets) {
      map[bet.choice] = (map[bet.choice] || 0) + bet.amount;
    }
    return map;
  }, [autoState]);

  const myBetByChoice = useMemo(() => {
    const map: Record<string, number> = { dragon: 0, tie: 0, tiger: 0 };
    if (!autoState) return map;
    for (const bet of autoState.myBets) {
      map[bet.choice] = (map[bet.choice] || 0) + bet.amount;
    }
    return map;
  }, [autoState]);

  const myTotalStake = (myBetByChoice.dragon || 0) + (myBetByChoice.tie || 0) + (myBetByChoice.tiger || 0);
  const myTotalPayout = useMemo(
    () => (autoState?.myBets ?? []).reduce((s, b) => s + (b.payout || 0), 0),
    [autoState]
  );
  const myNetProfit = myTotalPayout - myTotalStake;

  const handlePlaceBet = async (choice: 'dragon' | 'tie' | 'tiger', overrideAmount?: number) => {
    if (!autoState || autoState.status !== 'betting' || busy) return;
    const betAmt = overrideAmount ?? selectedChip;
    if (coins < betAmt) {
      setErrorMsg(`Not enough coins! Need ${formatCompactCoins(betAmt)} coins.`);
      window.setTimeout(() => setErrorMsg(null), 2600);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    playTone(540, 0.06, 'sine', 0.07);
    try {
      const res = await placeAutoGameBetApi('dragontiger', {
        choice,
        amount: betAmt,
        clientRequestId: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      });
      setAutoState(res.state);
      onBalanceChange(res.user.coins);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bet failed');
      window.setTimeout(() => setErrorMsg(null), 2600);
    } finally {
      setBusy(false);
    }
  };

  const handleDoubleAllBets = async () => {
    if (!autoState || autoState.status !== 'betting' || busy) return;
    const activeEntries = (['dragon', 'tie', 'tiger'] as const).filter(
      (c) => (myBetByChoice[c] || 0) > 0
    );
    if (activeEntries.length === 0) {
      // Double the selected chip on Dragon if no bet placed yet, or prompt user
      setErrorMsg('Place a bet on Dragon, Tie, or Tiger first, then tap Double (2x)!');
      window.setTimeout(() => setErrorMsg(null), 2400);
      return;
    }
    const needed = activeEntries.reduce((sum, c) => sum + (myBetByChoice[c] || 0), 0);
    if (coins < needed) {
      setErrorMsg(`Need ${formatCompactCoins(needed)} coins to Double (2x) all active bets.`);
      window.setTimeout(() => setErrorMsg(null), 2600);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    playTone(680, 0.09, 'triangle', 0.08);
    try {
      for (const c of activeEntries) {
        const res = await placeAutoGameBetApi('dragontiger', {
          choice: c,
          amount: myBetByChoice[c],
          clientRequestId: `dt-2x-${c}-${Date.now()}`,
        });
        setAutoState(res.state);
        onBalanceChange(res.user.coins);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Double bet failed');
      window.setTimeout(() => setErrorMsg(null), 2600);
    } finally {
      setBusy(false);
    }
  };

  const openHistoryModal = async () => {
    setShowHistoryModal(true);
    try {
      const h = await fetchAutoGameHistoryApi('dragontiger');
      setHistoryData({ myHistory: h.myHistory, allBetsHistory: h.allBetsHistory });
    } catch {
      // Ignore
    }
  };

  const detail = (autoState?.result?.detail ?? {}) as {
    winningChoice?: 'dragon' | 'tiger' | 'tie';
    dragonLabel?: string;
    dragonSuit?: string;
    tigerLabel?: string;
    tigerSuit?: string;
    topWinners?: Array<{ displayName: string; avatarUrl?: string; choice: string; payout: number; isComputer?: boolean }>;
  };

  const winnerChoice = detail.winningChoice;
  const isResultPhase = autoState?.status === 'result' && Boolean(autoState.result);
  const showVictoryPopup = isResultPhase && dismissedRoundId !== autoState?.roundId;

  const dragonMult =
    autoState?.choices?.find((c) => c.id === 'dragon')?.multiplierLabel || 'x2.0';
  const tieMult =
    autoState?.choices?.find((c) => c.id === 'tie')?.multiplierLabel || 'x45.0';
  const tigerMult =
    autoState?.choices?.find((c) => c.id === 'tiger')?.multiplierLabel || 'x2.0';

  return (
    <div className="relative flex flex-col h-full w-full rounded-[20px] overflow-x-hidden overflow-y-auto no-scrollbar border border-[#F3CF65]/40 bg-gradient-to-b from-[#170928] via-[#1C0B30] to-[#0D0619] text-white shadow-[0_16px_40px_rgba(0,0,0,0.65)] select-none">
      {/* Top Arena Header (Compact for small screens) */}
      <div className="shrink-0 px-2.5 sm:px-3.5 pt-2 pb-1.5 bg-gradient-to-b from-[#2A0E46]/95 to-transparent border-b border-white/10">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/55 border border-[#F3CF65]/40 text-[10px] font-bold text-[#FDE68A] whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-[#FDE047] shrink-0" />
              <span>#{autoState?.roundNumber ?? '—'}</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide border whitespace-nowrap ${
                autoState?.status === 'betting'
                  ? 'bg-[#10B981]/20 border-[#34D399]/60 text-[#6EE7B7]'
                  : 'bg-[#F59E0B]/20 border-[#FBBF24]/60 text-[#FDE68A]'
              }`}
            >
              {autoState?.status === 'betting'
                ? `Bet ${secondsLeft}s/${totalBettingSec}s`
                : isResultPhase
                  ? `Next ${secondsLeft}s`
                  : 'Drawing...'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? 'Mute sound' : 'Unmute sound'}
              className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-[#E9D5FF] transition"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => void openHistoryModal()}
              title="Round & Bet History"
              className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-[#E9D5FF] transition"
            >
              <History className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              title="Game Rules"
              className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-[#E9D5FF] transition"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                title="Close game"
                className="p-1 rounded-full bg-white/10 hover:bg-rose-500/30 text-white transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Win Pot Banner + Last Bead Strip */}
        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#78350F]/80 via-[#92400E]/80 to-[#451A03]/80 border border-[#F3CF65]/50 min-w-0">
            <Coins className="w-3 h-3 text-[#FDE047] shrink-0" />
            <span className="text-[10px] font-bold text-[#FEF3C7] whitespace-nowrap">
              Pot: {formatCompactCoins(autoState?.result?.totalPayout || autoState?.totalPot || 0)}
            </span>
            {autoState?.unlimitedBets !== false && (
              <span className="px-1 py-[0.5px] rounded bg-emerald-500/30 border border-emerald-300/40 text-[8px] font-black text-emerald-200 uppercase shrink-0">
                Max∞
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowLastStrip((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 border border-white/15 text-[10px] font-semibold text-[#E9D5FF] shrink-0"
          >
            <span>Last</span>
            <div className="flex items-center gap-0.5">
              {(autoState?.recentRounds ?? []).slice(0, 6).map((r) => {
                const win = r.winningChoices[0] || 'dragon';
                return (
                  <span
                    key={r.roundId}
                    title={`#${r.roundNumber}: ${r.summary}`}
                    className={`w-3.5 h-3.5 rounded-full text-[8px] font-black inline-flex items-center justify-center border ${
                      win === 'dragon'
                        ? 'bg-[#DC2626] border-[#FCA5A5] text-white'
                        : win === 'tiger'
                          ? 'bg-[#2563EB] border-[#93C5FD] text-white'
                          : 'bg-[#EAB308] border-[#FEF08A] text-[#0F172A]'
                    }`}
                  >
                    {win === 'dragon' ? 'D' : win === 'tiger' ? 'T' : 'E'}
                  </span>
                );
              })}
            </div>
            {showLastStrip ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
          </button>
        </div>

        {/* Countdown Progress Bar */}
        <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              autoState?.status === 'betting'
                ? secondsLeft <= 3
                  ? 'bg-gradient-to-r from-[#F97316] to-[#EF4444]'
                  : 'bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#10B981]'
                : 'bg-[#38BDF8]'
            }`}
            style={{
              width:
                autoState?.status === 'betting'
                  ? `${Math.min(100, Math.max(4, (secondsLeft / totalBettingSec) * 100))}%`
                  : '100%',
            }}
          />
        </div>
      </div>

      {/* Dragon vs Tiger Card Duel Stage */}
      <div className="relative flex-1 flex flex-col justify-center min-h-0 px-2.5 sm:px-4 py-2 bg-[radial-gradient(circle_at_22%_45%,rgba(220,38,38,0.28),transparent_48%),radial-gradient(circle_at_78%_45%,rgba(37,99,235,0.28),transparent_48%)]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          {/* Dragon Side */}
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-base sm:text-xl leading-none">🐉</span>
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-[#FCA5A5]">
                Dragon
              </span>
            </div>
            <div
              className={`w-[68px] h-[88px] sm:w-22 sm:h-28 rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center transition-all duration-300 shadow-[0_8px_20px_rgba(220,38,38,0.35)] ${
                cardsFlipped && detail.dragonLabel
                  ? 'bg-gradient-to-br from-[#FFFDF7] to-[#FEE2E2] border-[#FCA5A5] scale-105'
                  : 'bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#450A0A] border-[#F87171]/60'
              } ${isResultPhase && winnerChoice === 'dragon' ? 'ring-3 ring-[#FDE047]' : ''}`}
            >
              {cardsFlipped && detail.dragonLabel ? (
                <>
                  <span
                    className={`text-2xl sm:text-3xl font-black leading-none ${
                      SUIT_META[detail.dragonSuit || 'hearts']?.colorClass || 'text-[#DC2626]'
                    }`}
                  >
                    {detail.dragonLabel}
                  </span>
                  <span
                    className={`text-2xl sm:text-3xl mt-1 ${
                      SUIT_META[detail.dragonSuit || 'hearts']?.colorClass || 'text-[#DC2626]'
                    }`}
                  >
                    {SUIT_META[detail.dragonSuit || 'hearts']?.symbol || '♥'}
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center text-center px-1">
                  <span className="text-2xl leading-none">🐉</span>
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-[#FECACA]">
                    Dragon
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Center VS / Countdown Core */}
          <div className="flex flex-col items-center justify-center px-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-[#2E1065] to-[#0F0720] border-2 border-[#F3CF65] flex flex-col items-center justify-center shadow-[0_0_18px_rgba(243,207,101,0.45)]">
              {autoState?.status === 'betting' ? (
                <>
                  <span className="text-base sm:text-lg font-black text-[#FDE047] leading-none">
                    {secondsLeft}
                  </span>
                  <span className="text-[7px] font-bold text-[#E9D5FF] uppercase">SEC</span>
                </>
              ) : (
                <span className="text-[11px] font-black text-[#FDE047] tracking-wider">VS</span>
              )}
            </div>
            <span className="mt-1 text-[9px] sm:text-[10px] font-bold text-[#E9D5FF]/85 text-center whitespace-nowrap">
              {autoState?.totalBetsCount ?? 0} bets · {formatCompactCoins(autoState?.totalPot ?? 0)}
            </span>
          </div>

          {/* Tiger Side */}
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-[#93C5FD]">
                Tiger
              </span>
              <span className="text-base sm:text-xl leading-none">🐯</span>
            </div>
            <div
              className={`w-[68px] h-[88px] sm:w-22 sm:h-28 rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center transition-all duration-300 shadow-[0_8px_20px_rgba(37,99,235,0.35)] ${
                cardsFlipped && detail.tigerLabel
                  ? 'bg-gradient-to-br from-[#FFFDF7] to-[#DBEAFE] border-[#93C5FD] scale-105'
                  : 'bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0F172A] border-[#60A5FA]/60'
              } ${isResultPhase && winnerChoice === 'tiger' ? 'ring-3 ring-[#FDE047]' : ''}`}
            >
              {cardsFlipped && detail.tigerLabel ? (
                <>
                  <span
                    className={`text-xl sm:text-2xl font-black leading-none ${
                      SUIT_META[detail.tigerSuit || 'spades']?.colorClass || 'text-[#0F172A]'
                    }`}
                  >
                    {detail.tigerLabel}
                  </span>
                  <span
                    className={`text-xl sm:text-2xl mt-0.5 ${
                      SUIT_META[detail.tigerSuit || 'spades']?.colorClass || 'text-[#0F172A]'
                    }`}
                  >
                    {SUIT_META[detail.tigerSuit || 'spades']?.symbol || '♠'}
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center text-center px-1">
                  <span className="text-2xl leading-none">🐯</span>
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-[#BFDBFE]">
                    Tiger
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clear Personal Win / Loss Banner */}
        {isResultPhase && (
          <div className="mt-2 flex justify-center">
            {myTotalStake === 0 ? (
              <div className="px-3 py-1 rounded-full bg-black/55 border border-white/20 text-[10px] sm:text-[11px] font-semibold text-[#E9D5FF]">
                I didn&apos;t guess this round · Winner:{' '}
                <span className="text-[#FDE047] font-black uppercase">
                  {winnerChoice === 'dragon' ? 'Dragon' : winnerChoice === 'tiger' ? 'Tiger' : 'Tie'}
                </span>
              </div>
            ) : myTotalPayout > 0 ? (
              <div className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/70 text-[11px] font-black text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.4)]">
                🎉 WON +{formatCompactCoins(myTotalPayout)} (Net {myNetProfit >= 0 ? '+' : ''}
                {formatCompactCoins(myNetProfit)})
              </div>
            ) : (
              <div className="px-3 py-1 rounded-full bg-rose-500/25 border border-rose-300/70 text-[11px] font-black text-rose-200">
                ❌ LOST -{formatCompactCoins(myTotalStake)} Coins
              </div>
            )}
          </div>
        )}

        {/* 3 Betting Pads: Dragon (2.0x) | Tie (45.0x) | Tiger (2.0x) */}
        <div className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2.5">
          {/* Dragon Pad */}
          <button
            type="button"
            disabled={autoState?.status !== 'betting' || busy}
            onClick={() => void handlePlaceBet('dragon')}
            className={`relative flex flex-col items-center justify-between p-1.5 sm:p-2.5 rounded-xl border-2 transition-all active:scale-[0.98] min-w-0 ${
              isResultPhase && winnerChoice === 'dragon'
                ? 'bg-gradient-to-b from-[#DC2626] to-[#7F1D1D] border-[#FDE047] shadow-[0_0_18px_rgba(253,224,71,0.55)]'
                : 'bg-gradient-to-b from-[#991B1B]/90 to-[#450A0A]/95 border-[#F87171]/55 hover:border-[#FCA5A5]'
            } disabled:opacity-80`}
          >
            <div className="flex items-center justify-between gap-1 w-full min-w-0">
              <span className="text-[9px] sm:text-[10px] font-black text-[#FEE2E2] truncate">DRAGON</span>
              <span className="px-1 py-[1px] rounded bg-black/45 text-[9px] font-black text-[#FDE047] shrink-0">
                {dragonMult}
              </span>
            </div>
            <div className="my-1 text-xl sm:text-2xl leading-none">🐉</div>
            <div className="w-full space-y-0.5 text-left text-[9px] sm:text-[10px]">
              <div className="flex justify-between text-white/80">
                <span>Pot:</span>
                <span className="font-bold text-white">{formatCompactCoins(potByChoice.dragon || 0)}</span>
              </div>
              <div className="flex justify-between text-[#FDE68A]">
                <span>Me:</span>
                <span className="font-black">{formatCompactCoins(myBetByChoice.dragon || 0)}</span>
              </div>
            </div>
          </button>

          {/* Tie Pad */}
          <button
            type="button"
            disabled={autoState?.status !== 'betting' || busy}
            onClick={() => void handlePlaceBet('tie')}
            className={`relative flex flex-col items-center justify-between p-1.5 sm:p-2.5 rounded-xl border-2 transition-all active:scale-[0.98] min-w-0 ${
              isResultPhase && winnerChoice === 'tie'
                ? 'bg-gradient-to-b from-[#CA8A04] to-[#713F12] border-[#FEF08A] shadow-[0_0_18px_rgba(253,224,71,0.65)]'
                : 'bg-gradient-to-b from-[#92400E]/90 to-[#451A03]/95 border-[#FBBF24]/60 hover:border-[#FDE047]'
            } disabled:opacity-80`}
          >
            <div className="flex items-center justify-between gap-1 w-full min-w-0">
              <span className="text-[9px] sm:text-[10px] font-black text-[#FEF3C7] truncate">TIE</span>
              <span className="px-1 py-[1px] rounded bg-black/45 text-[9px] font-black text-[#FDE047] shrink-0">
                {tieMult}
              </span>
            </div>
            <div className="my-1 text-xl sm:text-2xl leading-none">⚖️</div>
            <div className="w-full space-y-0.5 text-left text-[9px] sm:text-[10px]">
              <div className="flex justify-between text-white/80">
                <span>Pot:</span>
                <span className="font-bold text-white">{formatCompactCoins(potByChoice.tie || 0)}</span>
              </div>
              <div className="flex justify-between text-[#FDE68A]">
                <span>Me:</span>
                <span className="font-black">{formatCompactCoins(myBetByChoice.tie || 0)}</span>
              </div>
            </div>
          </button>

          {/* Tiger Pad */}
          <button
            type="button"
            disabled={autoState?.status !== 'betting' || busy}
            onClick={() => void handlePlaceBet('tiger')}
            className={`relative flex flex-col items-center justify-between p-1.5 sm:p-2.5 rounded-xl border-2 transition-all active:scale-[0.98] min-w-0 ${
              isResultPhase && winnerChoice === 'tiger'
                ? 'bg-gradient-to-b from-[#2563EB] to-[#1E3A8A] border-[#FDE047] shadow-[0_0_18px_rgba(253,224,71,0.55)]'
                : 'bg-gradient-to-b from-[#1D4ED8]/90 to-[#0F172A]/95 border-[#60A5FA]/55 hover:border-[#93C5FD]'
            } disabled:opacity-80`}
          >
            <div className="flex items-center justify-between gap-1 w-full min-w-0">
              <span className="text-[9px] sm:text-[10px] font-black text-[#DBEAFE] truncate">TIGER</span>
              <span className="px-1 py-[1px] rounded bg-black/45 text-[9px] font-black text-[#FDE047] shrink-0">
                {tigerMult}
              </span>
            </div>
            <div className="my-1 text-xl sm:text-2xl leading-none">🐯</div>
            <div className="w-full space-y-0.5 text-left text-[9px] sm:text-[10px]">
              <div className="flex justify-between text-white/80">
                <span>Pot:</span>
                <span className="font-bold text-white">{formatCompactCoins(potByChoice.tiger || 0)}</span>
              </div>
              <div className="flex justify-between text-[#FDE68A]">
                <span>Me:</span>
                <span className="font-black">{formatCompactCoins(myBetByChoice.tiger || 0)}</span>
              </div>
            </div>
          </button>
        </div>

        {/* Live Computer & Player Bets Ticker */}
        {autoState && autoState.recentBets.length > 0 && (
          <div className="mt-2 px-2 py-1 rounded-lg bg-black/40 border border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#FDE047] shrink-0">
              Live:
            </span>
            {autoState.recentBets.slice(0, 8).map((b) => (
              <span
                key={b.id}
                className="shrink-0 inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-white/10 text-[9px] text-white/90"
              >
                <span className="font-semibold text-[#E9D5FF]">{b.displayName}:</span>
                <span
                  className={
                    b.choice === 'dragon'
                      ? 'text-[#FCA5A5] font-bold'
                      : b.choice === 'tiger'
                        ? 'text-[#93C5FD] font-bold'
                        : 'text-[#FDE047] font-bold'
                  }
                >
                  {b.choice.toUpperCase()} {formatCompactCoins(b.amount)}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="mx-2.5 mb-1.5 px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-400/60 text-[10px] font-semibold text-rose-100 text-center shrink-0">
          {errorMsg}
        </div>
      )}

      {/* Bottom Wallet + 50K / 300K / 900K / 3M / 15M Chips + Double 2x Tray */}
      <div className="shrink-0 px-2.5 sm:px-3.5 py-2 bg-[#10061E]/95 border-t border-[#F3CF65]/25 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-[#F3CF65]/50">
            <Coins className="w-3.5 h-3.5 text-[#FDE047]" />
            <span className="text-[11px] sm:text-xs font-black text-[#FDE047] font-mono-num">
              {coins.toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            disabled={autoState?.status !== 'betting' || busy}
            onClick={() => void handleDoubleAllBets()}
            className="px-3 py-1 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FDE047] to-[#D97706] text-[#140826] text-[11px] font-black tracking-wide shadow-[0_0_12px_rgba(253,224,71,0.4)] active:scale-95 disabled:opacity-50"
          >
            Double 2×
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {chipOptions.map((chip, idx) => {
            const active = selectedChip === chip;
            const palette = [
              'from-[#10B981] to-[#047857]',
              'from-[#3B82F6] to-[#1D4ED8]',
              'from-[#8B5CF6] to-[#6D28D9]',
              'from-[#F97316] to-[#C2410C]',
              'from-[#EC4899] to-[#BE185D]',
            ][idx % 5];
            return (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setSelectedChip(chip);
                  playTone(440 + idx * 55, 0.05, 'sine', 0.05);
                }}
                className={`relative py-1.5 rounded-full bg-gradient-to-b ${palette} border-2 transition-all font-black text-[10px] sm:text-xs text-white shadow-md ${
                  active
                    ? 'border-[#FDE047] -translate-y-0.5 shadow-[0_0_14px_rgba(253,224,71,0.65)] scale-[1.03]'
                    : 'border-white/40 opacity-85 hover:opacity-100'
                }`}
              >
                {formatCompactCoins(chip)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Victory Crest Overlay with Top 1-3 Winners (Matches video resolution card) */}
      {showVictoryPopup && autoState?.result && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#FDE047] bg-gradient-to-b from-[#2A0E46] via-[#1B0930] to-[#0E051B] p-4 text-center shadow-[0_0_45px_rgba(253,224,71,0.45)]">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDE047]/20 border border-[#FDE047]/60 text-[11px] font-black text-[#FDE047] uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5" />
              <span>
                {winnerChoice === 'dragon'
                  ? '🐉 Dragon Wins!'
                  : winnerChoice === 'tiger'
                    ? '🐯 Tiger Wins!'
                    : '⚖️ Imperial Tie (45×)!'}
              </span>
            </div>

            <p className="mt-2 text-xs text-[#E9D5FF]">
              {autoState.result.summary}
            </p>

            {/* Personal Settlement Callout */}
            <div className="mt-3 rounded-2xl p-2.5 bg-black/45 border border-white/10">
              {myTotalStake === 0 ? (
                <p className="text-xs font-semibold text-white/80">
                  I didn&apos;t guess this round
                </p>
              ) : myTotalPayout > 0 ? (
                <p className="text-sm font-black text-emerald-300">
                  WON +{formatCompactCoins(myTotalPayout)} Coins
                </p>
              ) : (
                <p className="text-sm font-black text-rose-300">
                  LOST -{formatCompactCoins(myTotalStake)} Coins
                </p>
              )}
            </div>

            {/* Top 1 / Top 2 / Top 3 Winners */}
            {detail.topWinners && detail.topWinners.length > 0 && (
              <div className="mt-3 space-y-1.5 text-left">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#FDE68A] text-center">
                  Top Winners This Round
                </p>
                {detail.topWinners.slice(0, 3).map((w, i) => (
                  <div
                    key={`${w.displayName}-${i}`}
                    className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/10 text-xs"
                  >
                    <span className="font-bold text-white truncate">
                      Top {i + 1} · {w.displayName}
                    </span>
                    <span className="font-black text-[#FDE047] shrink-0">
                      +{formatCompactCoins(w.payout)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setDismissedRoundId(autoState.roundId)}
              className="mt-4 w-full py-2 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#140826] text-xs font-black tracking-wide"
            >
              Continue ({secondsLeft}s)
            </button>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {showRulesModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#F3CF65]/50 bg-[#1A0B2E] p-4 space-y-2.5 text-xs text-[#E9D5FF]">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#FDE047]">Dragon &amp; Tiger Rules</h4>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1 rounded-full bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p>
              • Every round runs automatically for <strong>{totalBettingSec} seconds</strong>.
            </p>
            <p>
              • Pick <strong>Dragon ({dragonMult})</strong>, <strong>Tie ({tieMult})</strong>, or{' '}
              <strong>Tiger ({tigerMult})</strong> and tap chips (50K to 15M) or <strong>Double 2×</strong>{' '}
              as many times as you like.
            </p>
            <p>
              • One card is dealt to Dragon and one to Tiger (A = 1 lowest up to K = 13 highest).
              Higher card wins; identical rank pays Tie ({tieMult}).
            </p>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-2xl border border-[#F3CF65]/50 bg-[#1A0B2E] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#FDE047]">My Dragon &amp; Tiger Bets</h4>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1 rounded-full bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {!historyData || historyData.myHistory.length === 0 ? (
              <p className="text-[#E9D5FF]/70 py-4 text-center">No settled bets yet.</p>
            ) : (
              <div className="space-y-1.5">
                {historyData.myHistory.slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                  >
                    <div>
                      <span className="font-bold text-white uppercase">
                        #{item.roundNumber} · {item.choice}
                      </span>
                      <p className="text-[10px] text-[#E9D5FF]/70">
                        Bet {formatCompactCoins(item.amount)}
                      </p>
                    </div>
                    <span
                      className={`font-black ${
                        item.payout > 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {item.payout > 0
                        ? `WON +${formatCompactCoins(item.payout)}`
                        : `LOST -${formatCompactCoins(item.amount)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
