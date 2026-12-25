import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Clock, Coins, History, Lock, Repeat, Sparkles, Trophy, Users } from 'lucide-react';
import {
  fetchAutoGameHistoryApi,
  fetchAutoGameState,
  fetchSession,
  placeAutoGameBetApi,
} from '../../services/api';
import { playChipStackSfx, playWinSfx } from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import { emitWinBanner } from '../../services/winTicker';
import type { AutoGameHistoryRecord, AutoGamePublicState, UserProfile } from '../../shared/types';

interface AutoGameRoundHudProps {
  gameId: string;
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export const AutoGameRoundHud: React.FC<AutoGameRoundHudProps> = ({
  gameId,
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
}) => {
  const [state, setState] = useState<AutoGamePublicState | null>(null);
  const [selectedChip, setSelectedChip] = useState<number>(10000);
  const [placingChoice, setPlacingChoice] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [historyTab, setHistoryTab] = useState<'none' | 'rounds' | 'my' | 'all'>('none');
  const [myHistory, setMyHistory] = useState<AutoGameHistoryRecord[]>([]);
  const [allBetsHistory, setAllBetsHistory] = useState<AutoGameHistoryRecord[]>([]);
  const [autoBetEnabled, setAutoBetEnabled] = useState<boolean>(false);
  const [autoBetChoice, setAutoBetChoice] = useState<string | null>(null);

  const lastSettledRoundRef = useRef<string | null>(null);
  const autoPlacedRoundRef = useRef<string | null>(null);
  const userIdRef = useRef(user.id);
  userIdRef.current = user.id;
  const userCoinsRef = useRef(user.coins);
  userCoinsRef.current = user.coins;

  const applyServerState = useCallback((next: AutoGamePublicState) => {
    setClockOffsetMs(next.serverNow - Date.now());
    setState((prev) => {
      // Preserve viewer myBets if broadcast came from global WS without per-user filtering
      const nextMyBets =
        Array.isArray(next.myBets) && next.myBets.length > 0
          ? next.myBets
          : next.recentBets.filter((b) => b.userId === userIdRef.current);

      const enriched: AutoGamePublicState = { ...next, myBets: nextMyBets };
      if (!prev && next.chipOptions.length > 0) {
        setSelectedChip(next.chipOptions[0]);
      }
      return enriched;
    });
  }, []);

  const loadFullStateAndHistory = useCallback(async () => {
    try {
      const [{ state: s }, hist] = await Promise.all([
        fetchAutoGameState(gameId),
        fetchAutoGameHistoryApi(gameId),
      ]);
      applyServerState(s);
      setMyHistory(hist.myHistory);
      setAllBetsHistory(hist.allBetsHistory);
    } catch {
      // ignore transient error
    }
  }, [gameId, applyServerState]);

  useEffect(() => {
    lastSettledRoundRef.current = null;
    void loadFullStateAndHistory();
    wsClient.send({ type: 'autogame:subscribe', gameId });

    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'autogame:state' && msg.gameId === gameId && msg.state) {
        applyServerState(msg.state as AutoGamePublicState);
      }
    });

    // Safe periodic sync fallback in case mobile connection missed a frame
    const pollId = window.setInterval(() => {
      void loadFullStateAndHistory();
    }, 4000);

    return () => {
      unsub();
      window.clearInterval(pollId);
      wsClient.send({ type: 'autogame:unsubscribe', gameId });
    };
  }, [gameId, loadFullStateAndHistory, applyServerState]);

  // Synchronized 100ms live countdown timer
  useEffect(() => {
    if (!state) return;
    const updateTick = () => {
      const serverNowEst = Date.now() + clockOffsetMs;
      const target = state.status === 'betting' ? state.bettingEndsAt : state.resultEndsAt;
      const rem = Math.max(0, (target - serverNowEst) / 1000);
      setSecondsLeft(rem);
    };
    updateTick();
    const id = window.setInterval(updateTick, 100);
    return () => window.clearInterval(id);
  }, [state, clockOffsetMs]);

  // React automatically when round resolves (auto-refresh user balance, play win SFX, update history)
  useEffect(() => {
    if (!state || state.status !== 'result' || !state.result) return;
    if (lastSettledRoundRef.current === state.roundId) return;
    lastSettledRoundRef.current = state.roundId;

    const myWinTotal = state.myBets.reduce((acc, b) => acc + (b.payout || 0), 0);
    const detailWinners = Array.isArray(state.result.detail?.topWinners)
      ? (state.result.detail.topWinners as Array<{ displayName?: string; avatarUrl?: string; payout?: number }>).filter(
          (w) => w && typeof w.displayName === 'string' && Number(w.payout) > 0
        )
      : [];
    if (detailWinners.length > 0) {
      emitWinBanner({
        id: `${gameId}:${state.roundId}`,
        gameId,
        gameName: state.gameName,
        winnerName: String(detailWinners[0].displayName),
        winnerAvatar: detailWinners[0].avatarUrl,
        payout: Number(detailWinners[0].payout),
        winners: detailWinners.slice(0, 3).map((w) => ({
          displayName: String(w.displayName),
          avatarUrl: w.avatarUrl,
          payout: Number(w.payout),
        })),
      });
    } else if (myWinTotal > 0) {
      emitWinBanner({
        id: `${gameId}:${state.roundId}`,
        gameId,
        gameName: state.gameName,
        winnerName: user.displayName,
        winnerAvatar: user.avatarUrl,
        payout: myWinTotal,
      });
    }
    if (myWinTotal > 0) {
      playWinSfx();
      onNotify(`Round #${state.roundNumber} Won +${myWinTotal.toLocaleString()} Royal Coins!`);
      onAnnounceWin?.(`${state.gameName} Round #${state.roundNumber}: Won +${myWinTotal.toLocaleString()} coins`);
    }

    // Refresh user coin balance & complete history logs automatically
    fetchSession().then((sess) => {
      if (sess?.user) onUserUpdated(sess.user);
    }).catch(() => {});
    fetchAutoGameHistoryApi(gameId).then((hist) => {
      setMyHistory(hist.myHistory);
      setAllBetsHistory(hist.allBetsHistory);
    }).catch(() => {});
  }, [state, gameId, onNotify, onAnnounceWin, onUserUpdated, user.displayName, user.avatarUrl]);

  // Auto Bet 20s executor: automatically places saved choice + chip each new round
  useEffect(() => {
    if (!autoBetEnabled || !state || state.status !== 'betting' || placingChoice) return;
    if (autoPlacedRoundRef.current === state.roundId) return;
    if (state.myBets.length > 0) {
      autoPlacedRoundRef.current = state.roundId;
      return;
    }

    const targetChoice =
      autoBetChoice && state.choices.some((c) => c.id === autoBetChoice)
        ? autoBetChoice
        : state.choices[0]?.id;
    if (!targetChoice) return;

    if (userCoinsRef.current < selectedChip) {
      setAutoBetEnabled(false);
      onNotify(`Auto Bet ${state.bettingDurationSec || 10}s stopped — balance below selected chip.`);
      return;
    }

    autoPlacedRoundRef.current = state.roundId;
    (async () => {
      try {
        const res = await placeAutoGameBetApi(gameId, {
          choice: targetChoice,
          amount: selectedChip,
          clientRequestId: `ag_auto_${gameId}_${state.roundId}_${Date.now()}`,
        });
        applyServerState(res.state);
        onUserUpdated(res.user);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Auto Bet could not place bet.');
      }
    })();
  }, [
    autoBetEnabled,
    autoBetChoice,
    state,
    placingChoice,
    selectedChip,
    gameId,
    applyServerState,
    onUserUpdated,
    onNotify,
  ]);

  const computerCount = useMemo(
    () => (state ? new Set(state.recentBets.filter((b) => b.isComputer).map((b) => b.userId)).size : 0),
    [state]
  );

  if (!state) {
    return (
      <div className="p-3 rounded-2xl bg-[#140E24] border border-[#D4AF37]/30 text-xs text-[#C4B5FD] animate-pulse">
        Syncing 10s Auto-Game round timer...
      </div>
    );
  }

  const totalDurationSec = state.bettingDurationSec || 10;
  const isUnlimited = state.unlimitedBets !== false;
  const isBettingOpen = state.status === 'betting' && secondsLeft > 0.05;
  const progressPct =
    state.status === 'betting'
      ? Math.min(100, Math.max(0, (secondsLeft / totalDurationSec) * 100))
      : Math.min(100, Math.max(0, (secondsLeft / 4) * 100));

  const myTotalBet = state.myBets.reduce((acc, b) => acc + b.amount, 0);
  const myTotalWin = state.myBets.reduce((acc, b) => acc + b.payout, 0);

  const handlePlaceAutoBet = async (choiceId: string) => {
    if (!isBettingOpen || placingChoice) return;
    if (user.coins < selectedChip) {
      onNotify('Insufficient Royal Coins for this chip.');
      return;
    }
    setPlacingChoice(choiceId);
    setAutoBetChoice(choiceId);
    playChipStackSfx();
    try {
      const clientRequestId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await placeAutoGameBetApi(gameId, {
        choice: choiceId,
        amount: selectedChip,
        clientRequestId,
      });
      applyServerState(res.state);
      onUserUpdated(res.user);
      onNotify(`Bet ${formatCompact(selectedChip)} placed on ${choiceId.toUpperCase()} (Round #${res.state.roundNumber})`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to place bet.');
    } finally {
      setPlacingChoice(null);
    }
  };

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#19102E] via-[#120C21] to-[#1D120A] border border-[#D4AF37]/40 p-3.5 space-y-3 shadow-xl">
      {/* Live Synchronized 20s Header & Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-display font-bold text-[#F3CF65] truncate">
              {totalDurationSec}s Auto Round #{state.roundNumber} · {state.gameName}
            </div>
            <div className="text-[11px] text-[#C4B5FD] flex items-center gap-2 flex-wrap">
              <span>
                {isBettingOpen
                  ? isUnlimited
                    ? 'Unlimited bets open · Resolves at 0.0s'
                    : 'Betting open · Auto-locks & plays at 0.0s'
                  : 'Bets locked · Settling winners & starting next round'}
              </span>
              <span className="inline-flex items-center gap-1 text-cyan-300 font-semibold">
                <Bot className="w-3 h-3" /> {computerCount} Computer AI
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`min-h-[34px] px-3 rounded-xl border flex items-center gap-1.5 text-xs font-mono-num font-extrabold ${
              isBettingOpen
                ? secondsLeft <= 5
                  ? 'bg-rose-950/70 border-rose-400/70 text-rose-200 animate-pulse'
                  : 'bg-[#09080D] border-[#D4AF37]/60 text-[#F3CF65]'
                : 'bg-[#2B124C] border-purple-400/60 text-purple-100'
            }`}
          >
            {isBettingOpen ? <Clock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{isBettingOpen ? `${secondsLeft.toFixed(1)}s` : `NEXT ${secondsLeft.toFixed(1)}s`}</span>
          </div>
          <div className="px-2.5 py-1.5 rounded-xl bg-[#09080D]/80 border border-white/10 text-[11px] font-mono-num text-[#E6DDF7]">
            Pot: <strong className="text-[#F3CF65]">{formatCompact(state.totalPot)}</strong>
          </div>
        </div>
      </div>

      {/* Countdown Progress Bar */}
      <div className="h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
        <div
          className={`h-full transition-all duration-100 ${
            isBettingOpen
              ? secondsLeft <= 5
                ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                : 'bg-gradient-to-r from-[#7C3AED] via-[#D4AF37] to-[#F3CF65]'
              : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Auto-Resolved Result Banner */}
      {state.status === 'result' && state.result && (
        <div className="p-2.5 rounded-xl bg-gradient-to-r from-[#2D1754] via-[#20103D] to-[#342107] border border-[#F3CF65]/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#F3CF65] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F3CF65] truncate">{state.result.summary}</div>
              <div className="text-[11px] text-[#E6DDF7] font-mono-num">
                Total Pot: {state.totalPot.toLocaleString()} · Paid Out: {state.result.totalPayout.toLocaleString()}
              </div>
            </div>
          </div>
          {myTotalBet > 0 ? (
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold ${
                myTotalWin > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-400/50'
              }`}
            >
              {myTotalWin > 0
                ? `WON +${myTotalWin.toLocaleString()}`
                : `LOST -${myTotalBet.toLocaleString()}`}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg text-xs bg-white/10 text-[#C4B5FD]">
              No Bet This Round
            </span>
          )}
        </div>
      )}

      {/* Chip Selector & One-Tap Synchronized Bet Buttons */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-[#A89EC0]">Auto Bet Chip:</span>
            {state.chipOptions.map((chipVal) => (
              <button
                key={chipVal}
                type="button"
                onClick={() => setSelectedChip(chipVal)}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-mono-num font-bold border transition-colors ${
                  selectedChip === chipVal
                    ? 'bg-[#D4AF37] border-[#FFF2B2] text-[#09080D]'
                    : 'bg-[#0B0815] border-white/15 text-[#F3CF65] hover:border-[#D4AF37]/50'
                }`}
              >
                {formatCompact(chipVal)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {isBettingOpen && myTotalBet > 0 && isUnlimited && (
              <button
                type="button"
                disabled={placingChoice !== null || user.coins < myTotalBet}
                onClick={async () => {
                  const first = state.myBets[0]?.choice;
                  if (!first) return;
                  setPlacingChoice(first);
                  try {
                    for (const leg of state.myBets) {
                      const res = await placeAutoGameBetApi(gameId, {
                        choice: leg.choice,
                        amount: leg.amount,
                        clientRequestId: `ag_2x_${leg.choice}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      });
                      applyServerState(res.state);
                      onUserUpdated(res.user);
                    }
                    onNotify(`Doubled active bets (+${formatCompact(myTotalBet)})!`);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to double bet.');
                  } finally {
                    setPlacingChoice(null);
                  }
                }}
                className="min-h-[32px] px-2.5 rounded-lg bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#140826] text-[11px] font-black disabled:opacity-50"
              >
                2×
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !autoBetEnabled;
                setAutoBetEnabled(next);
                onNotify(
                  next
                    ? `Auto Bet ${totalDurationSec}s ON — repeats your bet every ${totalDurationSec} seconds!`
                    : `Auto Bet ${totalDurationSec}s turned OFF.`
                );
              }}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors ${
                autoBetEnabled
                  ? 'bg-[#7C3AED] border-[#F3CF65] text-white'
                  : 'bg-[#0B0815] border-[#7C3AED]/50 text-[#D6CEE8] hover:text-white'
              }`}
            >
              <Repeat className={`w-3 h-3 ${autoBetEnabled ? 'animate-spin' : ''}`} />
              {autoBetEnabled ? `Auto ${totalDurationSec}s: ON` : `Auto ${totalDurationSec}s`}
            </button>
            <div className="text-[11px] font-mono-num text-[#C4B5FD]">
              My Bet: <strong className="text-white">{myTotalBet.toLocaleString()}</strong>
            </div>
          </div>
        </div>

        <div className={`grid gap-2 ${state.choices.length === 1 ? 'grid-cols-1' : state.choices.length === 2 ? 'grid-cols-2' : state.choices.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'}`}>
          {state.choices.map((ch) => {
            const myPlaced = state.myBets.filter((b) => b.choice === ch.id).reduce((acc, b) => acc + b.amount, 0);
            const poolPlaced = state.recentBets.filter((b) => b.choice === ch.id).reduce((acc, b) => acc + b.amount, 0);
            const lockedSingle = !isUnlimited && !state.allowMultiChoice && state.myBets.length > 0 && myPlaced === 0;
            const disabled = !isBettingOpen || (!isUnlimited && myPlaced > 0) || lockedSingle || placingChoice !== null;
            const isWinning = state.status === 'result' && state.result?.winningChoices.includes(ch.id);

            return (
              <button
                key={ch.id}
                type="button"
                disabled={disabled}
                onClick={() => handlePlaceAutoBet(ch.id)}
                className={`min-h-[48px] p-2 rounded-xl border text-left transition-all flex flex-col justify-between ${
                  isWinning
                    ? 'bg-emerald-950/60 border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.35)]'
                    : myPlaced > 0
                      ? 'bg-[#2A174B] border-[#D4AF37] text-white'
                      : 'bg-[#0B0815] border-white/10 hover:border-[#D4AF37]/60'
                } disabled:opacity-75`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span className="text-xs font-bold text-white truncate">
                    {ch.emoji} {ch.label}
                  </span>
                  <span className="text-[10px] font-mono-num font-bold text-[#F3CF65] shrink-0">
                    {ch.multiplierLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 text-[10px] font-mono-num mt-1">
                  <span className="text-[#A89EC0]">Pool {formatCompact(poolPlaced)}</span>
                  {myPlaced > 0 ? (
                    <span className="text-emerald-300 font-bold">
                      {isUnlimited ? `Bet ${formatCompact(myPlaced)} (+)` : `Placed ${formatCompact(myPlaced)}`}
                    </span>
                  ) : isBettingOpen ? (
                    <span className="text-[#C4B5FD]">{placingChoice === ch.id ? '...' : `Tap +${formatCompact(selectedChip)}`}</span>
                  ) : (
                    <span className="text-rose-300">Locked</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {state.recentBets.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1">
            <span className="text-[10px] font-semibold text-cyan-300 inline-flex items-center gap-1 shrink-0">
              <Bot className="w-3 h-3" /> Live:
            </span>
            {state.recentBets.slice(0, 8).map((b) => (
              <span
                key={b.id}
                className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-mono-num ${
                  b.payout > 0
                    ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                    : b.isComputer
                      ? 'bg-[#16102A] border-cyan-500/30 text-cyan-100'
                      : 'bg-[#251540] border-[#D4AF37]/40 text-[#F3CF65]'
                }`}
              >
                {b.displayName}: {b.choice} ({formatCompact(b.amount)})
                {b.payout > 0 ? ` +${formatCompact(b.payout)}` : ''}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Live Round Recent Results Strip + Expandable Complete History */}
      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          <span className="text-[10px] uppercase tracking-wider text-[#9C92B6] shrink-0">Recent:</span>
          {state.recentRounds.length === 0 ? (
            <span className="text-[10px] text-[#685F80]">First auto-round live</span>
          ) : (
            state.recentRounds.slice(0, 6).map((r) => (
              <span
                key={r.roundId}
                title={r.summary}
                className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] font-mono-num text-[#E6DDF7] whitespace-nowrap"
              >
                #{r.roundNumber}: {r.winningChoices.join(',') || 'Done'}
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: 'rounds', label: 'Results', icon: Trophy },
              { id: 'my', label: 'My Bets', icon: Coins },
              { id: 'all', label: 'All Winners', icon: Users },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = historyTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setHistoryTab(active ? 'none' : t.id)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border ${
                  active
                    ? 'bg-[#7C3AED] border-[#A78BFA] text-white'
                    : 'bg-white/5 border-white/10 text-[#C4B5FD] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {historyTab !== 'none' && (
        <div className="p-2.5 rounded-xl bg-[#09080D] border border-white/10 max-h-52 overflow-y-auto space-y-1.5 text-xs">
          {historyTab === 'rounds' &&
            (state.recentRounds.length === 0 ? (
              <p className="text-[11px] text-[#8E83A8] text-center py-3">Completed auto-rounds will appear here.</p>
            ) : (
              state.recentRounds.map((r) => (
                <div key={r.roundId} className="flex items-center justify-between gap-2 py-1 border-b border-white/5 last:border-0">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">#{r.roundNumber} · {r.summary}</div>
                    <div className="text-[10px] text-[#8E83A8]">{new Date(r.createdAt).toLocaleTimeString()}</div>
                  </div>
                  <div className="text-right font-mono-num shrink-0 text-[11px]">
                    <div className="text-[#F3CF65]">Pot {r.totalPot.toLocaleString()}</div>
                    <div className="text-emerald-400">Paid {r.totalPayout.toLocaleString()}</div>
                  </div>
                </div>
              ))
            ))}

          {(historyTab === 'my' || historyTab === 'all') &&
            ((historyTab === 'my' ? myHistory : allBetsHistory).length === 0 ? (
              <p className="text-[11px] text-[#8E83A8] text-center py-3 flex items-center justify-center gap-1.5">
                <History className="w-3.5 h-3.5" /> No auto-bets recorded yet.
              </p>
            ) : (
              (historyTab === 'my' ? myHistory : allBetsHistory).map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 py-1 border-b border-white/5 last:border-0">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {b.displayName} · Round #{b.roundNumber} · <span className="text-[#C4B5FD] uppercase">{b.choice}</span>
                    </div>
                    <div className="text-[10px] text-[#8E83A8] truncate">
                      {b.resultSummary || (b.settled ? 'Settled' : 'Active round')}
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0 text-[11px]">
                    <div className="text-[#F3CF65]">Bet {b.amount.toLocaleString()}</div>
                    <div className={b.payout > 0 ? 'text-emerald-400 font-bold' : 'text-[#8E83A8]'}>
                      {b.settled ? (b.payout > 0 ? `+${b.payout.toLocaleString()}` : 'Lost') : 'Pending'}
                    </div>
                  </div>
                </div>
              ))
            ))}
        </div>
      )}
    </div>
  );
};
