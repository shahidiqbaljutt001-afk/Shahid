import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  fetchAutoGameHistoryApi,
  fetchAutoGameState,
  fetchSession,
  placeAutoGameBetApi,
} from '../../services/api';
import {
  isSfxMuted,
  playCardDealSfx,
  playChipStackSfx,
  playLoseSfx,
  playWinSfx,
  setSfxMuted,
} from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import { emitWinBanner } from '../../services/winTicker';
import {
  AVATAR_OPTIONS,
  type AutoGamePublicState,
  type AutoGameRoundStatus,
  type UserProfile,
} from '../../shared/types';

type HouseId = 'wolf' | 'lion' | 'dolphin';

interface TpCard {
  rank: string;
  suit: string;
  value: number;
}

interface TpRoundDetail {
  winner?: HouseId;
  hands?: Record<HouseId, TpCard[]>;
  ranks?: Record<HouseId, string>;
  payoutMultiplier?: number;
}

interface TeenPattiLiveGameProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
  onBack?: () => void;
  onOpenWallet?: () => void;
  inRoomMode?: boolean;
}

const CHIPS = [
  { value: 3_000, label: '3K', ring: '#C7D238', fill: '#545B12', rim: '#F7FF7A', text: '#FFFCE0' },
  { value: 30_000, label: '30K', ring: '#2DD4BF', fill: '#0F5C52', rim: '#99F6E4', text: '#ECFEFF' },
  { value: 300_000, label: '300K', ring: '#60A5FA', fill: '#1E3A8A', rim: '#BFDBFE', text: '#EFF6FF' },
  { value: 3_000_000, label: '3M', ring: '#F472B6', fill: '#831843', rim: '#FBCFE8', text: '#FDF2F8' },
  { value: 6_000_000, label: '6M', ring: '#FB7185', fill: '#7F1D1D', rim: '#FECDD3', text: '#FFF1F2' },
  { value: 15_000_000, label: '15M', ring: '#FBBF24', fill: '#78350F', rim: '#FEF08A', text: '#FFFBEB' },
] as const;

const HOUSES: Array<{
  id: HouseId;
  name: string;
  bannerTop: string;
  bannerBot: string;
  border: string;
  glow: string;
  trim: string;
}> = [
  {
    id: 'wolf',
    name: 'Wolf',
    bannerTop: '#CBD5E1',
    bannerBot: '#64748B',
    border: '#93C5FD',
    glow: 'rgba(147,197,253,0.65)',
    trim: '#1E3A8A',
  },
  {
    id: 'lion',
    name: 'Lion',
    bannerTop: '#DC2626',
    bannerBot: '#7F1D1D',
    border: '#FCD34D',
    glow: 'rgba(252,211,77,0.7)',
    trim: '#92400E',
  },
  {
    id: 'dolphin',
    name: 'Dolphin',
    bannerTop: '#22C55E',
    bannerBot: '#14532D',
    border: '#86EFAC',
    glow: 'rgba(134,239,172,0.65)',
    trim: '#065F46',
  },
];

function formatCompactWin(n: number): string {
  if (n >= 1_000_000) return `${Math.round(n / 1_000)}k`;
  if (n >= 10_000) return `${Math.round(n / 1_000)}k`;
  return n.toLocaleString();
}

/* Inline SVG crest emblems matching the video's Wolf / Lion / Dolphin hanging banners */
const HouseBannerSvg: React.FC<{ house: HouseId; compact?: boolean }> = ({ house, compact }) => {
  const meta = HOUSES.find((h) => h.id === house) || HOUSES[0];
  return (
    <svg
      viewBox={compact ? '0 0 40 48' : '0 0 110 118'}
      className={compact ? 'w-6 h-7 shrink-0 drop-shadow' : 'w-[84px] h-[90px] sm:w-[96px] sm:h-[104px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`tp-bg-${house}-${compact ? 'c' : 'f'}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={meta.bannerTop} />
          <stop offset="100%" stopColor={meta.bannerBot} />
        </linearGradient>
      </defs>

      {!compact && (
        <>
          {/* Ornate top hanging bar */}
          <rect x="6" y="4" width="98" height="7" rx="3.5" fill="#D4AF37" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="8" cy="7.5" r="5" fill="#FDE047" stroke="#78350F" strokeWidth="1.2" />
          <circle cx="102" cy="7.5" r="5" fill="#FDE047" stroke="#78350F" strokeWidth="1.2" />
        </>
      )}

      {/* Pennant Flag Body */}
      <path
        d={
          compact
            ? 'M4 3 H36 V34 L20 45 L4 34 Z'
            : 'M14 11 H96 V84 L55 112 L14 84 Z'
        }
        fill={`url(#tp-bg-${house}-${compact ? 'c' : 'f'})`}
        stroke={meta.border}
        strokeWidth={compact ? '2' : '3'}
      />

      {!compact && (
        <path
          d="M21 17 H89 V80 L55 103 L21 80 Z"
          fill="none"
          stroke={house === 'wolf' ? 'rgba(255,255,255,0.45)' : 'rgba(254,240,138,0.45)'}
          strokeWidth="1.5"
        />
      )}

      {/* House Crest Artwork */}
      {house === 'wolf' && (
        <g transform={compact ? 'translate(8,9) scale(0.38)' : 'translate(22,22) scale(0.95)'}>
          <path
            d="M35 6 L45 18 L57 12 L55 26 L64 34 L56 44 L48 54 L36 62 L24 54 L16 44 L8 34 L17 26 L15 12 L27 18 Z"
            fill="#475569"
            stroke="#F8FAFC"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M22 30 L30 34 L22 37 Z" fill="#E2E8F0" />
          <path d="M50 30 L42 34 L50 37 Z" fill="#E2E8F0" />
          <path d="M36 40 L31 46 L36 51 L41 46 Z" fill="#1E293B" />
          <path d="M29 19 L36 32 L43 19" fill="none" stroke="#CBD5E1" strokeWidth="2" />
        </g>
      )}
      {house === 'lion' && (
        <g transform={compact ? 'translate(8,9) scale(0.38)' : 'translate(21,22) scale(0.98)'}>
          <path
            d="M36 4 C46 4 56 12 58 24 C63 29 63 40 55 47 C52 56 44 62 36 64 C28 62 20 56 17 47 C9 40 9 29 14 24 C16 12 26 4 36 4 Z"
            fill="#D97706"
            stroke="#FEF08A"
            strokeWidth="2.4"
          />
          <circle cx="36" cy="34" r="14" fill="#FDE047" stroke="#92400E" strokeWidth="2" />
          <circle cx="30" cy="31" r="2.2" fill="#78350F" />
          <circle cx="42" cy="31" r="2.2" fill="#78350F" />
          <path d="M32 38 L36 42 L40 38 Z" fill="#78350F" />
          <path d="M28 18 L36 11 L44 18" fill="#FEF08A" stroke="#92400E" strokeWidth="1.5" />
        </g>
      )}
      {house === 'dolphin' && (
        <g transform={compact ? 'translate(7,10) scale(0.38)' : 'translate(19,24) scale(1.0)'}>
          <path
            d="M10 42 C18 22 40 12 58 20 C62 22 66 26 65 29 C60 28 56 29 52 31 C45 36 38 45 27 47 C22 48 16 46 10 42 Z"
            fill="#86EFAC"
            stroke="#FEF08A"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M30 22 L38 12 L42 22 Z" fill="#BBF7D0" stroke="#14532D" strokeWidth="1.6" />
          <path d="M10 42 L4 34 L12 37 L15 30 L17 40 Z" fill="#4ADE80" stroke="#14532D" strokeWidth="1.4" />
          <circle cx="54" cy="24" r="2" fill="#064E3B" />
          <path d="M18 52 Q36 44 56 52" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

/* Purple swirl face-down card matching the video */
const CardBack: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`rounded-md border border-[#E9D5FF]/85 bg-gradient-to-br from-[#6D28D9] via-[#4C1D95] to-[#2E1065] shadow-[0_3px_8px_rgba(0,0,0,0.5)] flex items-center justify-center relative overflow-hidden ${className}`}
  >
    <div className="w-[72%] h-[78%] rounded-sm border border-[#DDD6FE]/50 flex items-center justify-center">
      <div className="w-5 h-5 rounded-full border-2 border-[#C4B5FD]/90 border-t-[#FDE047] rotate-45" />
    </div>
    <div className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-white/15 blur-sm" />
  </div>
);

/* Clean crisp face-up playing card matching the video (A 3 10, etc.) */
const CardFace: React.FC<{ card: TpCard; compact?: boolean }> = ({ card, compact }) => {
  const isRed = card.suit === '♥' || card.suit === '♦';
  return (
    <div
      className={`rounded-md bg-[#FFFDF9] border border-[#D4AF37]/80 shadow-[0_3px_8px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between p-0.5 font-black select-none ${
        compact ? 'w-[28px] h-[40px] text-[10px]' : 'w-[30px] h-[44px] sm:w-[34px] sm:h-[48px] text-[11px] sm:text-xs'
      } ${isRed ? 'text-[#E11D48]' : 'text-[#111827]'}`}
    >
      <span className="leading-none self-start pl-0.5">{card.rank}</span>
      <span className={`${compact ? 'text-[11px]' : 'text-sm'} leading-none`}>{card.suit}</span>
      <span className="leading-none self-end pr-0.5 rotate-180 text-[8px] opacity-80">{card.rank}</span>
    </div>
  );
};

export const TeenPattiLiveGame: React.FC<TeenPattiLiveGameProps> = ({
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
  onBack,
  onOpenWallet,
  inRoomMode = false,
}) => {
  const [state, setState] = useState<AutoGamePublicState | null>(null);
  const [selectedChip, setSelectedChip] = useState<number>(30_000);
  const [muted, setMuted] = useState(() => isSfxMuted());
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showHistory, setShowHistory] = useState(false);
  const [historyRows, setHistoryRows] = useState<AutoGamePublicState['recentRounds']>([]);
  const [optimisticMe, setOptimisticMe] = useState<Record<HouseId, number>>({ wolf: 0, lion: 0, dolphin: 0 });
  const [tapPulse, setTapPulse] = useState<HouseId | null>(null);
  const [revealStep, setRevealStep] = useState<number>(0); // 0=hidden, 1=wolf, 2=lion, 3=dolphin, 4=winner
  const [winPopup, setWinPopup] = useState<number>(0);

  const lastRoundIdRef = useRef<string>('');
  const lastPhaseRef = useRef<AutoGameRoundStatus | ''>('');
  const celebratedRoundRef = useRef<string>('');
  const revealTimersRef = useRef<number[]>([]);
  const userRef = useRef(user);
  userRef.current = user;

  const clearRevealTimers = useCallback(() => {
    revealTimersRef.current.forEach((id) => window.clearTimeout(id));
    revealTimersRef.current = [];
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const s = await fetchSession();
      if (s?.user) onUserUpdated(s.user);
    } catch {
      // ignore
    }
  }, [onUserUpdated]);

  const applyServerState = useCallback(
    (incoming: AutoGamePublicState) => {
      if (typeof incoming.serverNow === 'number') {
        setServerOffsetMs(incoming.serverNow - Date.now());
      }

      // Preserve viewer's own myBets if WS broadcast wasn't per-user filtered
      setState((prev) => {
        if (prev && prev.roundId === incoming.roundId && incoming.myBets.length === 0 && prev.myBets.length > 0) {
          return { ...incoming, myBets: prev.myBets };
        }
        return incoming;
      });

      if (lastRoundIdRef.current !== incoming.roundId) {
        lastRoundIdRef.current = incoming.roundId;
        setOptimisticMe({ wolf: 0, lion: 0, dolphin: 0 });
        setWinPopup(0);
      }

      const prevPhase = lastPhaseRef.current;
      lastPhaseRef.current = incoming.status;

      if (incoming.status === 'betting') {
        clearRevealTimers();
        setRevealStep(0);
      } else if (incoming.status === 'result' && (prevPhase !== 'result' || revealStep === 0)) {
        clearRevealTimers();
        setRevealStep(1);
        playCardDealSfx();
        const t1 = window.setTimeout(() => {
          setRevealStep(2);
          playCardDealSfx();
        }, 900);
        const t2 = window.setTimeout(() => {
          setRevealStep(3);
          playCardDealSfx();
        }, 1800);
        const t3 = window.setTimeout(() => {
          setRevealStep(4);
          if (celebratedRoundRef.current !== incoming.roundId) {
            celebratedRoundRef.current = incoming.roundId;
            const wonTotal = incoming.myBets.reduce((s, b) => s + (b.payout || 0), 0);
            const betTotal = incoming.myBets.reduce((s, b) => s + (b.amount || 0), 0);
            const tpWinners = Array.isArray(incoming.result?.detail?.topWinners)
              ? (incoming.result.detail.topWinners as Array<{ displayName?: string; avatarUrl?: string; payout?: number }>).filter(
                  (w) => w && typeof w.displayName === 'string' && Number(w.payout) > 0
                )
              : [];
            if (tpWinners.length > 0) {
              emitWinBanner({
                id: `teenpatti:${incoming.roundId}`,
                gameId: 'teenpatti',
                gameName: 'TEEN PATTI',
                winnerName: String(tpWinners[0].displayName),
                winnerAvatar: tpWinners[0].avatarUrl,
                payout: Number(tpWinners[0].payout),
                winners: tpWinners.slice(0, 3).map((w) => ({
                  displayName: String(w.displayName),
                  avatarUrl: w.avatarUrl,
                  payout: Number(w.payout),
                })),
              });
            } else if (wonTotal > 0) {
              emitWinBanner({
                id: `teenpatti:${incoming.roundId}`,
                gameId: 'teenpatti',
                gameName: 'TEEN PATTI',
                winnerName: user.displayName,
                winnerAvatar: user.avatarUrl,
                payout: wonTotal,
              });
            }
            if (wonTotal > 0) {
              setWinPopup(wonTotal);
              playWinSfx();
              onAnnounceWin?.(`Got lucky in TEEN PATTI and won ${wonTotal.toLocaleString()} coins!`);
              void refreshProfile();
            } else if (betTotal > 0) {
              playLoseSfx();
              void refreshProfile();
            }
          }
        }, 2700);
        revealTimersRef.current = [t1, t2, t3];
      }
    },
    [clearRevealTimers, onAnnounceWin, refreshProfile, revealStep, user.displayName, user.avatarUrl]
  );

  const loadSync = useCallback(async () => {
    try {
      const res = await fetchAutoGameState('teenpatti');
      applyServerState(res.state);
    } catch {
      // ignore transient errors
    }
  }, [applyServerState]);

  useEffect(() => {
    void loadSync();
    wsClient.send({ type: 'autogame:subscribe', gameId: 'teenpatti' });
    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'autogame:state' && msg.gameId === 'teenpatti' && msg.state) {
        applyServerState(msg.state as AutoGamePublicState);
      }
    });
    const poll = window.setInterval(() => {
      void loadSync();
    }, 3500);
    return () => {
      unsub();
      window.clearInterval(poll);
      clearRevealTimers();
      wsClient.send({ type: 'autogame:unsubscribe', gameId: 'teenpatti' });
    };
  }, [loadSync, applyServerState, clearRevealTimers]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);

  const serverNow = nowMs + serverOffsetMs;
  const countdownSec = useMemo(() => {
    if (!state) return 18;
    const remMs = Math.max(0, state.resultEndsAt - serverNow);
    return Math.ceil(remMs / 1000);
  }, [state, serverNow]);

  const isBettingOpen = Boolean(state && state.status === 'betting' && serverNow < state.bettingEndsAt);

  const detail = useMemo<TpRoundDetail>(() => {
    if (!state?.result?.detail) return {};
    return state.result.detail as TpRoundDetail;
  }, [state]);

  const winningHouse = detail.winner || (state?.result?.winningChoices?.[0] as HouseId | undefined);

  const potByHouse = useMemo<Record<HouseId, number>>(() => {
    const map: Record<HouseId, number> = { wolf: 0, lion: 0, dolphin: 0 };
    if (state?.recentBets) {
      for (const b of state.recentBets) {
        if (b.choice === 'wolf' || b.choice === 'lion' || b.choice === 'dolphin') {
          map[b.choice] += Number(b.amount || 0);
        }
      }
    }
    return {
      wolf: map.wolf + optimisticMe.wolf,
      lion: map.lion + optimisticMe.lion,
      dolphin: map.dolphin + optimisticMe.dolphin,
    };
  }, [state?.recentBets, optimisticMe]);

  const myByHouse = useMemo<Record<HouseId, number>>(() => {
    const map: Record<HouseId, number> = { wolf: 0, lion: 0, dolphin: 0 };
    if (state?.myBets) {
      for (const b of state.myBets) {
        if (b.choice === 'wolf' || b.choice === 'lion' || b.choice === 'dolphin') {
          map[b.choice] += Number(b.amount || 0);
        }
      }
    }
    return {
      wolf: Math.max(map.wolf, optimisticMe.wolf),
      lion: Math.max(map.lion, optimisticMe.lion),
      dolphin: Math.max(map.dolphin, optimisticMe.dolphin),
    };
  }, [state?.myBets, optimisticMe]);

  // Unique participants in this round for the avatar bar below the banners
  const roundPlayers = useMemo(() => {
    const seen = new Map<string, { userId: string; name: string; avatarUrl: string; payout: number }>();
    for (const b of state?.recentBets || []) {
      const prev = seen.get(b.userId);
      const p = Number(b.payout || 0);
      if (!prev) {
        seen.set(b.userId, {
          userId: b.userId,
          name: b.displayName || 'Player',
          avatarUrl: b.avatarUrl || AVATAR_OPTIONS[0].url,
          payout: p,
        });
      } else {
        prev.payout += p;
      }
    }
    return Array.from(seen.values());
  }, [state?.recentBets]);

  // History ribbon winners (most recent = Last)
  const historyBadges = useMemo<HouseId[]>(() => {
    const list: HouseId[] = [];
    for (const r of state?.recentRounds || []) {
      const c = r.winningChoices?.[0];
      if (c === 'wolf' || c === 'lion' || c === 'dolphin') list.push(c);
    }
    return list.slice(0, 12);
  }, [state?.recentRounds]);

  // Bottom ticker text from real recent winner
  const tickerText = useMemo(() => {
    const winner = roundPlayers.filter((p) => p.payout > 0).sort((a, b) => b.payout - a.payout)[0];
    if (winner) {
      return `${winner.name} Got lucky in teen patti and won ${winner.payout.toLocaleString()} coins! I will try it too>>`;
    }
    const last = state?.recentRounds?.[0];
    if (last) {
      return `${last.summary} · Pot ${last.totalPot.toLocaleString()} coins!`;
    }
    return 'Pick Wolf, Lion, or Dolphin before Countdown locks! Winning hand pays 2.9×!';
  }, [roundPlayers, state?.recentRounds]);

  const handleBet = async (house: HouseId) => {
    if (!state) return;
    if (!isBettingOpen) {
      onNotify('Betting is locked while cards reveal! Next round starts shortly.');
      return;
    }
    if (userRef.current.coins < selectedChip) {
      onNotify(`Need ${selectedChip.toLocaleString()} coins to place this chip.`);
      return;
    }

    playChipStackSfx();
    setTapPulse(house);
    window.setTimeout(() => setTapPulse((c) => (c === house ? null : c)), 220);

    // Optimistic local feedback
    setOptimisticMe((prev) => ({ ...prev, [house]: prev[house] + selectedChip }));
    onUserUpdated({ ...userRef.current, coins: Math.max(0, userRef.current.coins - selectedChip) });

    try {
      const res = await placeAutoGameBetApi('teenpatti', {
        choice: house,
        amount: selectedChip,
        clientRequestId: `tp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      });
      setState(res.state);
      setOptimisticMe({ wolf: 0, lion: 0, dolphin: 0 });
      onUserUpdated(res.user);
    } catch (err) {
      setOptimisticMe((prev) => ({ ...prev, [house]: Math.max(0, prev[house] - selectedChip) }));
      void refreshProfile();
      onNotify(err instanceof Error ? err.message : 'Unable to place bet.');
    }
  };

  const openHistoryModal = async () => {
    setShowHistory(true);
    try {
      const res = await fetchAutoGameHistoryApi('teenpatti');
      setHistoryRows(res.roundHistory || []);
    } catch {
      setHistoryRows([]);
    }
  };

  const toggleSound = () => {
    const next = !muted;
    setSfxMuted(next);
    setMuted(next);
  };

  return (
    <div
      className={`relative w-full overflow-hidden select-none text-white flex flex-col ${
        inRoomMode ? 'rounded-t-3xl' : 'rounded-3xl border border-[#C084FC]/45 shadow-2xl'
      }`}
      style={{
        background:
          'radial-gradient(110% 70% at 50% 8%, #B83BF5 0%, #6D1CC7 32%, #390D72 68%, #1C063B 100%)',
      }}
    >
      {/* Glowing Top Arch Highlight */}
      <div
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[125%] h-36 rounded-[100%] border-t-[4px] border-[#F0ABFC]/85"
        style={{ boxShadow: '0 -6px 32px rgba(232,121,249,0.75), inset 0 12px 30px rgba(217,70,239,0.3)' }}
      />

      {/* Top Controls (Back & Mute tucked cleanly) */}
      <div className="relative z-10 flex items-center justify-between px-3 pt-2.5">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-8 h-8 rounded-full bg-black/30 border border-white/20 flex items-center justify-center text-white hover:bg-black/45"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-8 h-8" />
        )}

        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="w-8 h-8 rounded-full bg-black/30 border border-white/20 flex items-center justify-center text-white hover:bg-black/45"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-[#FDE047]" />}
        </button>
      </div>

      {/* Floating 3D Gold TEEN PATTI Banner + Countdown Pill */}
      <div className="relative z-10 flex flex-col items-center -mt-6 px-3">
        <div className="flex items-center justify-center gap-1.5">
          {/* Decorative Left Mini Fanned Cards */}
          <div className="flex -space-x-3 -rotate-12 opacity-95">
            <span className="w-5 h-7 rounded-[3px] bg-white border border-[#D4AF37] text-[8px] font-black text-rose-600 flex items-center justify-center shadow">
              K♥
            </span>
            <span className="w-5 h-7 rounded-[3px] bg-white border border-[#D4AF37] text-[8px] font-black text-slate-900 flex items-center justify-center shadow translate-y-0.5">
              A♠
            </span>
          </div>

          <h2
            className="font-display font-black tracking-wider text-2xl sm:text-3xl leading-none uppercase px-1"
            style={{
              background: 'linear-gradient(180deg, #FFFBEB 0%, #FDE047 38%, #F59E0B 78%, #B45309 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 3px 0 #4C1D95) drop-shadow(0 5px 10px rgba(0,0,0,0.55))',
            }}
          >
            TEEN PATTI
          </h2>

          {/* Decorative Right Mini Fanned Cards */}
          <div className="flex -space-x-3 rotate-12 opacity-95">
            <span className="w-5 h-7 rounded-[3px] bg-white border border-[#D4AF37] text-[8px] font-black text-slate-900 flex items-center justify-center shadow translate-y-0.5">
              Q♣
            </span>
            <span className="w-5 h-7 rounded-[3px] bg-white border border-[#D4AF37] text-[8px] font-black text-rose-600 flex items-center justify-center shadow">
              J♦
            </span>
          </div>
        </div>

        {/* Countdown Pill */}
        <div
          className={`mt-1 px-4 py-0.5 rounded-full border-2 text-xs sm:text-sm font-extrabold tracking-wide tabular-nums shadow-lg ${
            isBettingOpen
              ? 'bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#581C87] border-[#FDE047] text-[#FEF9C3]'
              : 'bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#9D174D] border-[#FBCFE8] text-white'
          }`}
        >
          Countdown {countdownSec}s
        </div>
      </div>

      {/* History Ribbon (Last + Mini Banners + More >) */}
      <div className="relative z-10 mt-2 px-2.5 flex items-center gap-1.5">
        <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
          {historyBadges.length === 0 ? (
            <div className="text-[11px] text-white/75 px-2">First round starting...</div>
          ) : (
            historyBadges.map((h, i) => (
              <div
                key={`${h}-${i}`}
                className={`relative flex flex-col items-center justify-center shrink-0 rounded-md px-0.5 ${
                  i === 0 ? 'ring-2 ring-[#FEF08A] bg-white/15 pb-0.5 shadow-[0_0_10px_rgba(254,240,138,0.65)]' : ''
                }`}
              >
                <HouseBannerSvg house={h} compact />
                {i === 0 && (
                  <span className="absolute -bottom-1 px-1 rounded bg-[#1E103B] border border-[#FEF08A]/70 text-[8px] font-bold text-[#FEF08A] leading-tight">
                    Last
                  </span>
                )}
              </div>
            ))
          )}
        </div>
        <button
          type="button"
          onClick={openHistoryModal}
          className="shrink-0 h-7 px-2.5 rounded-full bg-gradient-to-r from-[#7E22CE] to-[#9333EA] border border-white/30 text-[11px] font-bold text-white inline-flex items-center gap-0.5 hover:brightness-110"
        >
          More
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3 Equal Betting Columns: Wolf | Lion | Dolphin */}
      <div className="relative z-10 mt-2.5 px-2 grid grid-cols-3 gap-1.5 sm:gap-2.5">
        {HOUSES.map((house, idx) => {
          const revealed = state?.status === 'result' && revealStep >= idx + 1;
          const isWinner = state?.status === 'result' && revealStep >= 4 && winningHouse === house.id;
          const cards = detail.hands?.[house.id] || [];
          const rankLabel = detail.ranks?.[house.id] || '';
          const potVal = potByHouse[house.id];
          const meVal = myByHouse[house.id];

          return (
            <button
              key={house.id}
              type="button"
              onClick={() => handleBet(house.id)}
              className={`group relative rounded-2xl p-1.5 pt-2 pb-2 flex flex-col items-center transition-all duration-150 ${
                tapPulse === house.id ? 'scale-[0.96]' : 'active:scale-[0.97]'
              } ${
                isWinner
                  ? 'bg-gradient-to-b from-[#FEF08A]/35 via-[#A855F7]/45 to-[#581C87]/75 ring-2 ring-[#FEF08A] shadow-[0_0_24px_rgba(253,224,71,0.75)]'
                  : 'bg-gradient-to-b from-[#A855F7]/45 via-[#6D28D9]/45 to-[#2E1065]/65 border border-[#E9D5FF]/35 hover:border-[#FDE047]/70'
              }`}
            >
              {/* 3-Card Display Area */}
              <div className="w-full h-[54px] sm:h-[60px] flex items-center justify-center relative">
                {revealed && cards.length === 3 ? (
                  <div className="flex items-center justify-center gap-[2px] sm:gap-1 animate-fade-in">
                    {cards.map((c, ci) => (
                      <CardFace key={`${c.rank}-${c.suit}-${ci}`} card={c} compact={inRoomMode} />
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    <CardBack className="w-[34px] h-[48px] -rotate-12 -mr-4" />
                    <CardBack className="w-[36px] h-[50px] z-10 -translate-y-0.5" />
                    <CardBack className="w-[34px] h-[48px] rotate-12 -ml-4" />
                  </div>
                )}

                {revealed && rankLabel && (
                  <div
                    className={`absolute -bottom-1.5 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black tracking-wide shadow ${
                      isWinner
                        ? 'bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-[#09080D]'
                        : 'bg-[#1E103B]/95 border border-white/25 text-[#F5D0FE]'
                    }`}
                  >
                    {rankLabel}
                  </div>
                )}
              </div>

              {/* Pot & Me Readouts */}
              <div className="mt-2.5 w-full text-center leading-tight space-y-0.5">
                <div className="text-[11px] sm:text-xs font-extrabold text-white tabular-nums drop-shadow">
                  Pot:{potVal.toLocaleString()}
                </div>
                <div
                  className={`text-[11px] sm:text-xs font-extrabold tabular-nums drop-shadow ${
                    meVal > 0 ? 'text-[#FDE047]' : 'text-white/90'
                  }`}
                >
                  Me:{meVal.toLocaleString()}
                </div>
              </div>

              {/* Hanging Crest Banner */}
              <div
                className={`mt-1.5 transition-transform duration-200 ${
                  isWinner ? 'scale-105 -translate-y-0.5' : 'group-hover:scale-[1.03]'
                }`}
              >
                <HouseBannerSvg house={house.id} />
              </div>

              {isWinner && (
                <div className="absolute -top-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-[#09080D] text-[9px] font-black uppercase shadow-lg">
                  WIN 2.9×
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Round Winner Pop Banner (when current user wins) */}
      {winPopup > 0 && (
        <div className="relative z-20 mx-auto mt-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#FEF08A] to-[#D4AF37] text-[#09080D] font-black text-xs shadow-lg animate-bounce tabular-nums">
          YOU WON +{winPopup.toLocaleString()} COINS!
        </div>
      )}

      {/* Participant Avatars Row + Floating Win Pops + Count */}
      <div className="relative z-10 mt-2 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 min-h-[38px]">
          {roundPlayers.slice(0, 6).map((p) => (
            <div key={p.userId} className="relative shrink-0 flex flex-col items-center">
              {revealStep >= 4 && p.payout > 0 && (
                <span className="absolute -top-3 px-1 rounded bg-black/75 text-[9px] font-black text-[#FDE047] tabular-nums whitespace-nowrap shadow">
                  +{formatCompactWin(p.payout)}
                </span>
              )}
              <img
                src={p.avatarUrl}
                alt={p.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border-2 border-[#E9D5FF]/70 bg-[#2E1065]"
              />
            </div>
          ))}
        </div>

        <div className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#3B0764]/85 border border-white/15 text-[11px] font-bold text-[#F5D0FE] tabular-nums">
          <Users className="w-3.5 h-3.5" />
          <span>{Math.max(roundPlayers.length, state?.totalBetsCount || 0)}</span>
        </div>
      </div>

      {/* Bottom Chip Dock (Coin Balance + Exact 6 Chips: 3K 30K 300K 3M 6M 15M) */}
      <div className="relative z-10 mt-1 px-2 py-2 bg-[#1A0536]/95 border-t border-white/15 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenWallet}
          className="shrink-0 min-h-[38px] px-2.5 rounded-full bg-[#2E1065] border border-[#FDE047]/50 inline-flex items-center gap-1 text-xs font-extrabold text-[#FDE047] tabular-nums"
        >
          <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#FEF08A] to-[#D97706] inline-flex items-center justify-center text-[9px] text-[#09080D] font-black">
            ¢
          </span>
          <span>{user.coins.toLocaleString()}</span>
          <ChevronRight className="w-3.5 h-3.5 text-[#FEF08A]/80" />
        </button>

        <div className="flex-1 min-w-0 flex items-center justify-between sm:justify-end gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {CHIPS.map((chip) => {
            const active = selectedChip === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => setSelectedChip(chip.value)}
                style={{
                  background: `radial-gradient(circle at 35% 30%, ${chip.ring}, ${chip.fill})`,
                  borderColor: active ? '#FEF08A' : chip.rim,
                  boxShadow: active ? '0 0 12px rgba(254,240,138,0.85)' : '0 2px 6px rgba(0,0,0,0.45)',
                }}
                className={`shrink-0 w-[40px] h-[40px] sm:w-[44px] sm:h-[44px] rounded-full border-[3px] border-dashed flex items-center justify-center transition-transform ${
                  active ? 'scale-110 -translate-y-0.5 ring-2 ring-white/80' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <span
                  style={{ color: chip.text }}
                  className="text-[10px] sm:text-[11px] font-black tracking-tight drop-shadow"
                >
                  {chip.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Live Lucky Ticker */}
      <div className="relative z-10 px-3 py-1.5 bg-[#0F0322] border-t border-white/10 text-[11px] text-[#F5D0FE] truncate">
        🎉 {tickerText}
      </div>

      {/* More > Round History Sheet */}
      {showHistory && (
        <div
          className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2"
          onClick={() => setShowHistory(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85%] rounded-2xl bg-[#1E093D] border border-[#D4AF37]/45 flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#FDE047]">Teen Patti Recent Rounds</h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {historyRows.length === 0 ? (
                <p className="text-center text-xs text-[#C4B5FD] py-6">No completed rounds yet.</p>
              ) : (
                historyRows.map((row) => {
                  const winId = (row.winningChoices?.[0] || 'wolf') as HouseId;
                  return (
                    <div
                      key={row.roundId}
                      className="rounded-xl bg-[#120526] border border-white/10 p-2.5 flex items-center gap-3"
                    >
                      <HouseBannerSvg house={winId} compact />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-white truncate">{row.summary}</div>
                        <div className="text-[10px] text-[#C4B5FD] tabular-nums">
                          Pot: {row.totalPot.toLocaleString()} · Paid: {row.totalPayout.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
