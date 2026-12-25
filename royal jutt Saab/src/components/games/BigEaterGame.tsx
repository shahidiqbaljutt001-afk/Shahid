import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, FileText, HelpCircle, Music, VolumeX, X } from 'lucide-react';
import {
  fetchAutoGameHistoryApi,
  fetchAutoGameState,
  fetchSession,
  placeAutoGameBetApi,
} from '../../services/api';
import {
  isSfxMuted,
  playChipStackSfx,
  playLoseSfx,
  playMoveSfx,
  playWinSfx,
  setSfxMuted,
} from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import { emitWinBanner } from '../../services/winTicker';
import {
  AVATAR_OPTIONS,
  type AutoGameHistoryRecord,
  type AutoGamePublicState,
  type UserProfile,
} from '../../shared/types';

interface BigEaterGameProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
  onBack?: () => void;
  onOpenWallet?: () => void;
  inRoomMode?: boolean;
}

type BigEaterDishId = 'chicken' | 'steak' | 'shrimp' | 'fish' | 'tomato' | 'radish' | 'mushroom' | 'corn';

const DISHES: Array<{
  id: BigEaterDishId;
  label: string;
  mult: number;
  multLabel: string;
  tier: 'high' | 'base';
}> = [
  { id: 'chicken', label: 'Chicken', mult: 10, multLabel: 'win 10X', tier: 'high' },
  { id: 'steak', label: 'Steak', mult: 15, multLabel: 'win 15X', tier: 'high' },
  { id: 'shrimp', label: 'Shrimp', mult: 25, multLabel: 'win 25X', tier: 'high' },
  { id: 'fish', label: 'Fish', mult: 45, multLabel: 'win 45X', tier: 'high' },
  { id: 'tomato', label: 'Tomato', mult: 5, multLabel: 'win 5X', tier: 'base' },
  { id: 'radish', label: 'Radish', mult: 5, multLabel: 'win 5X', tier: 'base' },
  { id: 'mushroom', label: 'Mushroom', mult: 5, multLabel: 'win 5X', tier: 'base' },
  { id: 'corn', label: 'Corn', mult: 5, multLabel: 'win 5X', tier: 'base' },
];

const CHIPS = [
  { value: 10_000, label: '10000' },
  { value: 50_000, label: '50000' },
  { value: 100_000, label: '100000' },
  { value: 500_000, label: '500000' },
] as const;

const FALLBACK_AVATAR = AVATAR_OPTIONS[0].url;

function formatCompact(amount: number): string {
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(amount % 1_000_000 === 0 ? 0 : 1)}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(amount % 1_000 === 0 ? 0 : 1)}K`;
  return String(amount);
}

function DishIcon({ id, className = 'w-10 h-10' }: { id: BigEaterDishId; className?: string }) {
  switch (id) {
    case 'chicken':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="6" y="29" width="11" height="5" rx="2.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" transform="rotate(-32 12 31)" />
          <circle cx="8" cy="35" r="2.6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
          <circle cx="11" cy="37" r="2.6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
          <ellipse cx="27" cy="21" rx="13" ry="11" fill="#EA580C" stroke="#9A3412" strokeWidth="1.5" transform="rotate(-25 27 21)" />
          <ellipse cx="25" cy="18" rx="7" ry="4" fill="#FB923C" opacity="0.65" transform="rotate(-25 25 18)" />
        </svg>
      );
    case 'steak':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M9 26 C9 15, 22 10, 34 14 C41 16, 42 26, 36 33 C29 39, 10 36, 9 26 Z" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.5" />
          <path d="M12 25 C12 17, 22 13, 32 16 C37 18, 38 25, 33 30 C27 35, 13 33, 12 25 Z" fill="#EF4444" />
          <circle cx="29" cy="23" r="4.2" fill="#FEF2F2" />
          <path d="M16 23 Q20 19 23 23" stroke="#FCA5A5" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M18 28 Q22 25 25 29" stroke="#FCA5A5" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'shrimp':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M15 31 C8 25, 11 12, 23 11 C32 10, 37 17, 35 25 C34 29, 30 30, 27 28 C29 24, 28 19, 23 19 C18 19, 17 24, 20 28 Z" fill="#FB923C" stroke="#C2410C" strokeWidth="1.5" />
          <path d="M25 30 L21 36 L27 35 Z" fill="#F97316" stroke="#C2410C" strokeWidth="1.2" />
          <path d="M33 13 Q39 8 42 12" stroke="#EA580C" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <circle cx="30" cy="17" r="1.6" fill="#1E1B4B" />
        </svg>
      );
    case 'fish':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M35 24 L43 16 L41 24 L43 32 Z" fill="#0284C7" stroke="#0369A1" strokeWidth="1.3" />
          <ellipse cx="22" cy="24" rx="14" ry="9" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.5" />
          <path d="M12 24 Q20 18 32 23" stroke="#BAE6FD" strokeWidth="2" fill="none" />
          <circle cx="14" cy="22" r="1.8" fill="#0F172A" />
          <path d="M22 15 L26 10 L27 16 Z" fill="#0EA5E9" />
        </svg>
      );
    case 'tomato':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="27" r="13" fill="#EF4444" stroke="#B91C1C" strokeWidth="1.5" />
          <ellipse cx="19" cy="22" rx="3.2" ry="2" fill="#FCA5A5" opacity="0.7" transform="rotate(-25 19 22)" />
          <path d="M24 14 C21 10, 17 12, 16 15 C20 15, 22 16, 24 17 C26 16, 28 15, 32 15 C31 12, 27 10, 24 14 Z" fill="#16A34A" />
          <path d="M24 14 L24 9" stroke="#15803D" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'radish':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 14 C19 8, 15 9, 17 15 C12 12, 13 17, 19 18 C21 15, 26 15, 29 18 C35 17, 36 12, 31 15 C33 9, 29 8, 24 14 Z" fill="#22C55E" />
          <path d="M15 24 C15 17, 33 17, 33 24 C33 32, 26 38, 24 41 C22 38, 15 32, 15 24 Z" fill="#EC4899" stroke="#BE185D" strokeWidth="1.4" />
          <path d="M17 30 Q24 35 31 30 C29 36, 25 39, 24 41 C23 39, 19 36, 17 30 Z" fill="#FCE7F3" />
        </svg>
      );
    case 'mushroom':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="19" y="25" width="10" height="14" rx="4.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.3" />
          <path d="M9 26 C9 14, 39 14, 39 26 Z" fill="#D97706" stroke="#92400E" strokeWidth="1.5" />
          <circle cx="18" cy="20" r="2.3" fill="#FEF3C7" />
          <circle cx="26" cy="18" r="2" fill="#FEF3C7" />
          <circle cx="31" cy="22" r="2.2" fill="#FEF3C7" />
        </svg>
      );
    case 'corn':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="22" rx="7.5" ry="13" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.4" transform="rotate(-15 24 22)" />
          <path d="M16 26 C12 31, 15 39, 24 39 C20 35, 19 30, 16 26 Z" fill="#22C55E" stroke="#15803D" strokeWidth="1.2" />
          <path d="M32 24 C36 30, 33 38, 24 39 C28 35, 30 29, 32 24 Z" fill="#16A34A" stroke="#15803D" strokeWidth="1.2" />
          <circle cx="22" cy="18" r="1.1" fill="#EAB308" />
          <circle cx="25" cy="21" r="1.1" fill="#EAB308" />
          <circle cx="23" cy="25" r="1.1" fill="#EAB308" />
        </svg>
      );
  }
}

function MascotCharacter({ mood }: { mood: 'happy' | 'oops' }) {
  return (
    <svg viewBox="0 0 96 96" className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-md" aria-hidden="true">
      <circle cx="48" cy="52" r="34" fill="#FDE047" stroke="#EAB308" strokeWidth="2.5" />
      <ellipse cx="48" cy="22" rx="7" ry="10" fill="#FACC15" />
      <circle cx="34" cy="48" r="4.5" fill="#1E293B" />
      <circle cx="62" cy="48" r="4.5" fill="#1E293B" />
      <circle cx="35.5" cy="46.5" r="1.5" fill="#FFFFFF" />
      <circle cx="63.5" cy="46.5" r="1.5" fill="#FFFFFF" />
      <ellipse cx="26" cy="56" rx="5" ry="3" fill="#FB7185" opacity="0.55" />
      <ellipse cx="70" cy="56" rx="5" ry="3" fill="#FB7185" opacity="0.55" />
      {mood === 'happy' ? (
        <path d="M36 60 Q48 72 60 60" stroke="#9A3412" strokeWidth="3.2" fill="#FCA5A5" strokeLinecap="round" />
      ) : (
        <ellipse cx="48" cy="63" rx="5" ry="6" fill="#9A3412" />
      )}
      {mood === 'oops' && (
        <path d="M74 28 C74 22, 80 28, 76 34 C72 34, 72 30, 74 28 Z" fill="#38BDF8" />
      )}
    </svg>
  );
}

export const BigEaterGame: React.FC<BigEaterGameProps> = ({
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
  onBack,
  onOpenWallet,
  inRoomMode = false,
}) => {
  const [state, setState] = useState<AutoGamePublicState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [selectedChip, setSelectedChip] = useState<number>(10_000);
  const [placingDish, setPlacingDish] = useState<BigEaterDishId | null>(null);
  const [localMuted, setLocalMuted] = useState<boolean>(() => isSfxMuted());
  const [todaysProfit, setTodaysProfit] = useState<number>(0);

  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showRecordsModal, setShowRecordsModal] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<AutoGameHistoryRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const userIdRef = useRef(user.id);
  userIdRef.current = user.id;
  const processedRoundResultRef = useRef<string | null>(null);

  const applyServerState = useCallback((next: AutoGamePublicState) => {
    setClockOffsetMs(next.serverNow - Date.now());
    setState(() => {
      const nextMyBets =
        Array.isArray(next.myBets) && next.myBets.length > 0
          ? next.myBets
          : next.recentBets.filter((b) => b.userId === userIdRef.current);
      return { ...next, myBets: nextMyBets };
    });
  }, []);

  const loadSync = useCallback(async () => {
    try {
      const { state: s } = await fetchAutoGameState('bigeater');
      applyServerState(s);
    } catch {
      // ignore transient poll error
    }
  }, [applyServerState]);

  useEffect(() => {
    void loadSync();
    wsClient.send({ type: 'autogame:subscribe', gameId: 'bigeater' });

    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'autogame:state' && msg.gameId === 'bigeater' && msg.state) {
        applyServerState(msg.state as AutoGamePublicState);
      }
    });

    const pollId = window.setInterval(() => {
      void loadSync();
    }, 2500);

    return () => {
      unsub();
      window.clearInterval(pollId);
      wsClient.send({ type: 'autogame:unsubscribe', gameId: 'bigeater' });
    };
  }, [loadSync, applyServerState]);

  useEffect(() => {
    if (!state) return;
    const tick = () => {
      const nowEst = Date.now() + clockOffsetMs;
      const target = state.status === 'betting' ? state.bettingEndsAt : state.resultEndsAt;
      setSecondsLeft(Math.max(0, (target - nowEst) / 1000));
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [state, clockOffsetMs]);

  // Handle drawing result sound, Today's profits update, and balance refresh
  useEffect(() => {
    if (!state || state.status !== 'result' || !state.result) return;
    if (processedRoundResultRef.current === state.roundId) return;
    processedRoundResultRef.current = state.roundId;

    const myRoundBet = state.myBets.reduce((sum, b) => sum + b.amount, 0);
    const myRoundWin = state.myBets.reduce((sum, b) => sum + b.payout, 0);
    const netDelta = myRoundWin - myRoundBet;

    if (myRoundBet > 0) {
      setTodaysProfit((prev) => prev + netDelta);
    }

    const detailWinners = Array.isArray(state.result.detail?.topWinners)
      ? (state.result.detail.topWinners as Array<{ displayName?: string; avatarUrl?: string; payout?: number }>).filter(
          (w) => w && typeof w.displayName === 'string' && Number(w.payout) > 0
        )
      : [];
    if (detailWinners.length > 0) {
      emitWinBanner({
        id: `bigeater:${state.roundId}`,
        gameId: 'bigeater',
        gameName: 'Big Eater',
        winnerName: String(detailWinners[0].displayName),
        winnerAvatar: detailWinners[0].avatarUrl,
        payout: Number(detailWinners[0].payout),
        winners: detailWinners.slice(0, 3).map((w) => ({
          displayName: String(w.displayName),
          avatarUrl: w.avatarUrl,
          payout: Number(w.payout),
        })),
      });
    } else if (myRoundWin > 0) {
      emitWinBanner({
        id: `bigeater:${state.roundId}`,
        gameId: 'bigeater',
        gameName: 'Big Eater',
        winnerName: user.displayName,
        winnerAvatar: user.avatarUrl,
        payout: myRoundWin,
      });
    }

    if (myRoundWin > 0) {
      playWinSfx();
      onNotify(`Big Eater Won +${myRoundWin.toLocaleString()} coins!`);
      onAnnounceWin?.(`Big Eater #${state.roundNumber}: Won +${myRoundWin.toLocaleString()} Royal Coins!`);
    } else if (myRoundBet > 0) {
      playLoseSfx();
    }

    fetchSession()
      .then((sess) => {
        if (sess?.user) onUserUpdated(sess.user);
      })
      .catch(() => {});
  }, [state, onNotify, onAnnounceWin, onUserUpdated, user.displayName, user.avatarUrl]);

  const isBettingOpen = Boolean(state && state.status === 'betting' && secondsLeft > 0.15);
  const countdownSec = Math.max(0, Math.ceil(secondsLeft));

  const winningDish = useMemo(() => {
    if (!state || state.status !== 'result' || !state.result) return null;
    const winId = (state.result.detail?.winningItemId || state.result.winningChoices[0] || 'corn') as BigEaterDishId;
    return DISHES.find((d) => d.id === winId) || DISHES[7];
  }, [state]);

  const topWinner = useMemo(() => {
    if (!state || state.status !== 'result') return null;
    const winners = state.recentBets.filter((b) => b.payout > 0).sort((a, b) => b.payout - a.payout);
    if (winners.length === 0) return null;
    const top = winners[0];
    return {
      displayName: top.displayName,
      avatarUrl: top.avatarUrl && top.avatarUrl.trim() !== '' ? top.avatarUrl : FALLBACK_AVATAR,
      payout: top.payout,
    };
  }, [state]);

  const myRoundBet = state ? state.myBets.reduce((s, b) => s + b.amount, 0) : 0;
  const myRoundWin = state ? state.myBets.reduce((s, b) => s + b.payout, 0) : 0;

  const handlePlaceBet = async (dishId: BigEaterDishId) => {
    if (!state || !isBettingOpen || placingDish) return;
    if (user.coins < selectedChip) {
      onNotify('Not enough Royal Coins — tap Recharge to top up.');
      return;
    }

    setPlacingDish(dishId);
    playChipStackSfx();
    try {
      const cid =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await placeAutoGameBetApi('bigeater', {
        choice: dishId,
        amount: selectedChip,
        clientRequestId: cid,
      });
      applyServerState(res.state);
      onUserUpdated(res.user);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to place bet.');
    } finally {
      setPlacingDish(null);
    }
  };

  const openRecordsModal = async () => {
    setShowRecordsModal(true);
    setLoadingRecords(true);
    try {
      const res = await fetchAutoGameHistoryApi('bigeater');
      setHistoryRecords(res.myHistory || []);
    } catch {
      onNotify('Unable to load bet records.');
    } finally {
      setLoadingRecords(false);
    }
  };

  const toggleSound = () => {
    const next = !localMuted;
    setLocalMuted(next);
    setSfxMuted(next);
  };

  return (
    <div
      className={`relative overflow-hidden select-none text-[#14532D] flex flex-col justify-between ${
        inRoomMode
          ? 'w-full h-full bg-gradient-to-b from-[#D9F99D] via-[#ECFCCB] to-[#DCFCE7] px-3 py-2.5'
          : 'rounded-3xl bg-gradient-to-b from-[#D9F99D] via-[#ECFCCB] to-[#DCFCE7] border-2 border-[#4ADE80] p-4 shadow-2xl space-y-3'
      }`}
    >
      {/* Top Mint Header Bar (< Round XXXX | 30s / Drawing | Records, Music, Help) */}
      <div className="flex items-center justify-between gap-2 z-10">
        <button
          type="button"
          onClick={() => (onBack ? setConfirmExitOpen(true) : undefined)}
          className="h-8 px-2.5 rounded-full bg-white/85 border border-[#86EFAC] shadow-sm inline-flex items-center gap-1 text-xs font-extrabold text-[#166534]"
        >
          {onBack && <ChevronLeft className="w-4 h-4 -ml-0.5" />}
          <span>Round {state?.roundNumber ?? 1}</span>
        </button>

        <div className="px-4 py-1 rounded-full bg-gradient-to-b from-[#FFFFFF] to-[#ECFDF5] border-2 border-[#4ADE80] shadow-sm font-mono-num text-xs font-black text-[#15803D]">
          {state?.status === 'result' ? 'Drawing' : `${countdownSec}s`}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void openRecordsModal()}
            aria-label="Betting records"
            className="w-8 h-8 rounded-full bg-white/85 border border-[#86EFAC] flex items-center justify-center text-[#16A34A] shadow-sm"
          >
            <FileText className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={localMuted ? 'Unmute game sounds' : 'Mute game sounds'}
            className="w-8 h-8 rounded-full bg-white/85 border border-[#86EFAC] flex items-center justify-center text-[#16A34A] shadow-sm"
          >
            {localMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Music className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            aria-label="Big Eater rules"
            className="w-8 h-8 rounded-full bg-white/85 border border-[#86EFAC] flex items-center justify-center text-[#16A34A] shadow-sm"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Stage: Either Drawing Result Card OR 8-Dish 4×2 Circular Food Grid */}
      {state?.status === 'result' && winningDish ? (
        <div className="my-1.5 rounded-3xl bg-white/95 border-2 border-[#86EFAC] p-3.5 shadow-lg space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex flex-col items-center shrink-0">
              <span className="px-2 py-0.5 rounded-full bg-[#FDE047] border border-[#CA8A04]/40 text-[10px] font-mono-num font-black text-[#713F12] mb-0.5">
                {countdownSec}s
              </span>
              <MascotCharacter mood={myRoundWin > 0 ? 'happy' : 'oops'} />
            </div>

            <div className="flex-1 min-w-0 text-center space-y-1.5">
              <div className="text-xs font-bold text-[#15803D]">
                The {state.roundNumber} round&apos;s result:
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-2xl bg-[#F0FDF4] border border-[#86EFAC]">
                <DishIcon id={winningDish.id} className="w-9 h-9" />
                <span className="text-xs font-black text-[#166534]">
                  {winningDish.label} ×{winningDish.mult}
                </span>
              </div>
              <div
                className={`text-xs font-extrabold ${
                  myRoundWin > 0
                    ? 'text-emerald-600'
                    : myRoundBet > 0
                      ? 'text-rose-600'
                      : 'text-[#16A34A]'
                }`}
              >
                {myRoundWin > 0
                  ? `WON +${formatCompact(myRoundWin)}!`
                  : myRoundBet > 0
                    ? `LOST -${formatCompact(myRoundBet)} this round`
                    : 'No bet placed this round'}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#DCFCE7] flex flex-col items-center gap-1">
            <div className="text-[11px] font-black tracking-wider text-[#CA8A04] uppercase">
              NO.1
            </div>
            {topWinner ? (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#FEF9C3] border border-[#FACC15]">
                <img
                  src={topWinner.avatarUrl}
                  alt={topWinner.displayName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-[#CA8A04]"
                />
                <span className="text-xs font-bold text-[#713F12] truncate max-w-[130px]">
                  {topWinner.displayName}
                </span>
                <span className="font-mono-num text-xs font-black text-emerald-700">
                  +{formatCompact(topWinner.payout)}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-bold text-[#64748B]">
                <span className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 font-black">
                  ?
                </span>
                <span>NO BUDDY</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2 py-1">
          {DISHES.map((dish) => {
            const myStake =
              state?.myBets.filter((b) => b.choice === dish.id).reduce((s, b) => s + b.amount, 0) ?? 0;
            const totalPool =
              state?.recentBets.filter((b) => b.choice === dish.id).reduce((s, b) => s + b.amount, 0) ?? 0;

            return (
              <button
                key={dish.id}
                type="button"
                disabled={!isBettingOpen || placingDish !== null}
                onClick={() => void handlePlaceBet(dish.id)}
                className="relative flex flex-col items-center gap-1 group active:scale-95 transition-transform disabled:opacity-80"
              >
                <div
                  className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-white border-2 shadow-sm flex items-center justify-center transition-colors ${
                    myStake > 0
                      ? 'border-[#16A34A] ring-2 ring-[#4ADE80]/70'
                      : dish.tier === 'high'
                        ? 'border-[#86EFAC] group-hover:border-[#22C55E]'
                        : 'border-[#BBF7D0] group-hover:border-[#22C55E]'
                  }`}
                >
                  <DishIcon id={dish.id} className="w-10 h-10 sm:w-11 sm:h-11" />
                  {myStake > 0 && (
                    <span className="absolute -top-1.5 -right-1 px-1.5 py-0.5 rounded-full bg-[#16A34A] text-white font-mono-num text-[9px] font-black shadow">
                      {formatCompact(myStake)}
                    </span>
                  )}
                  {totalPool > 0 && myStake === 0 && (
                    <span className="absolute -bottom-1 px-1.5 py-0.2 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[#166534] font-mono-num text-[8px] font-bold">
                      {formatCompact(totalPool)}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-extrabold text-[#16A34A] leading-none">
                  {dish.multLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4 Green Pill Chips: 10000 | 50000 | 100000 | 500000 */}
      <div className="grid grid-cols-4 gap-2 py-0.5">
        {CHIPS.map((chip) => {
          const active = selectedChip === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => {
                playMoveSfx();
                setSelectedChip(chip.value);
              }}
              className={`min-h-[38px] rounded-full font-mono-num text-xs sm:text-sm font-black shadow-md transition-all ${
                active
                  ? 'bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white ring-2 ring-[#FDE047] -translate-y-0.5'
                  : 'bg-gradient-to-b from-[#86EFAC] to-[#4ADE80] text-[#064E3B] opacity-90 hover:opacity-100'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Balance, Recharge Button & Today's Profits Row */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 border border-[#86EFAC] font-mono-num text-xs font-black text-[#14532D]">
            <span className="text-sky-500">💎</span>
            <span className="truncate">{formatCompact(user.coins)}</span>
          </div>
          <button
            type="button"
            onClick={() => (onOpenWallet ? onOpenWallet() : onNotify(`Balance: ${user.coins.toLocaleString()} coins`))}
            className="px-3 py-1 rounded-full bg-gradient-to-b from-[#7DD3FC] to-[#38BDF8] text-[#0C4A6E] text-[11px] font-black shadow-sm hover:opacity-95"
          >
            Recharge
          </button>
        </div>

        <div className="px-2.5 py-1 rounded-full bg-[#FEF3C7] border border-[#FACC15] text-[11px] font-bold text-[#854D0E] flex items-center gap-1.5 shrink-0">
          <span>Today&apos;s profits</span>
          <strong
            className={`font-mono-num font-black ${
              todaysProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {todaysProfit >= 0 ? `+${formatCompact(todaysProfit)}` : formatCompact(todaysProfit)}
          </strong>
        </div>
      </div>

      {/* Bottom Result History Strip */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/85 border border-[#86EFAC] overflow-x-auto no-scrollbar">
        <span className="text-[11px] font-black text-[#15803D] shrink-0">Result</span>
        <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-[#F97316] to-[#EF4444] text-[8px] font-black uppercase text-white shrink-0">
          NEW
        </span>
        {!state || state.recentRounds.length === 0 ? (
          <span className="text-[11px] text-[#16A34A]">Waiting for rounds...</span>
        ) : (
          <div className="flex items-center gap-1.5">
            {state.recentRounds.slice(0, 12).map((r, i) => {
              const dishId = (r.winningChoices[0] || 'corn') as BigEaterDishId;
              return (
                <div
                  key={r.roundId}
                  title={r.summary}
                  className={`w-6 h-6 rounded-full bg-[#F0FDF4] border flex items-center justify-center shrink-0 ${
                    i === 0 ? 'ring-2 ring-[#FACC15] border-[#16A34A]' : 'border-[#BBF7D0]'
                  }`}
                >
                  <DishIcon id={dishId} className="w-4 h-4" />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm Exit Game Modal (Exact match to video 00:00) */}
      {confirmExitOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          onClick={() => setConfirmExitOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl bg-white p-5 shadow-2xl space-y-5 text-center text-[#1E293B]"
          >
            <h4 className="text-base font-bold">Confirm to exit the game?</h4>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="min-h-[42px] rounded-full bg-slate-100 hover:bg-slate-200 text-sm font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  onBack?.();
                }}
                className="min-h-[42px] rounded-full bg-gradient-to-r from-[#581C87] to-[#7C3AED] text-white text-sm font-bold shadow"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelpModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-white p-4 shadow-2xl space-y-2.5 text-xs text-[#14532D]"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#166534]">Big Eater Rules</h4>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="w-7 h-7 rounded-full bg-[#DCFCE7] flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>Pick a chip (10000, 50000, 100000, or 500000) and tap dishes during the {state?.bettingDurationSec || 10}s round.</li>
              <li>Veggies (Tomato, Radish, Mushroom, Corn) pay 5X. Chicken pays 10X, Steak 15X, Shrimp 25X, and Fish 45X!</li>
              <li>Tap any dish unlimited times to stack your chips before Drawing starts.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Records Modal */}
      {showRecordsModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          onClick={() => setShowRecordsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-white p-4 shadow-2xl space-y-3 text-[#14532D]"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#166534]">My Big Eater Records</h4>
              <button
                type="button"
                onClick={() => setShowRecordsModal(false)}
                className="w-7 h-7 rounded-full bg-[#DCFCE7] flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {loadingRecords ? (
              <div className="py-6 text-center text-xs text-[#16A34A]">Loading...</div>
            ) : historyRecords.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">No bets placed yet.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {historyRecords.slice(0, 15).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[11px]"
                  >
                    <span className="font-bold">
                      #{r.roundNumber} · <span className="uppercase">{r.choice}</span>
                    </span>
                    <span className="font-mono-num">
                      -{formatCompact(r.amount)}{' '}
                      {r.payout > 0 && (
                        <strong className="text-emerald-600">+{formatCompact(r.payout)}</strong>
                      )}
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
