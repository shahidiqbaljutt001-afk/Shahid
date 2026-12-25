import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardList,
  HelpCircle,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import luck77StageBg from '../../assets/images/luck77_temple_stage_1797643242095.jpg';
import {
  fetchAutoGameHistoryApi,
  fetchAutoGameState,
  fetchFruitWheelState,
  fetchServerAuthMe,
  placeAutoGameBetApi,
} from '../../services/api';
import { emitWinBanner } from '../../services/winTicker';
import {
  isSfxMuted,
  playChipStackSfx,
  playLoseSfx,
  playMoveSfx,
  playWheelTickSfx,
  playWinSfx,
  setSfxMuted,
} from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import {
  AVATAR_OPTIONS,
  type AutoGameHistoryRecord,
  type AutoGamePublicState,
  type FruitWheelSettings,
  type FruitWheelSymbol,
  type UserProfile,
} from '../../shared/types';

interface FruitWheelGameProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
  onBack?: () => void;
  onOpenWallet?: () => void;
  inRoomMode?: boolean;
}

interface ChipConfig {
  value: number;
  label: string;
  baseHex: string;
  darkHex: string;
  lightHex: string;
  innerHex: string;
  glowRgba: string;
}

const CHIPS: readonly ChipConfig[] = [
  {
    value: 10_000,
    label: '10K',
    baseHex: '#0EA5E9',
    darkHex: '#0369A1',
    lightHex: '#7DD3FC',
    innerHex: '#0284C7',
    glowRgba: 'rgba(14, 165, 233, 0.7)',
  },
  {
    value: 100_000,
    label: '100K',
    baseHex: '#22C55E',
    darkHex: '#15803D',
    lightHex: '#86EFAC',
    innerHex: '#16A34A',
    glowRgba: 'rgba(132, 204, 22, 0.85)',
  },
  {
    value: 300_000,
    label: '300K',
    baseHex: '#6366F1',
    darkHex: '#3730A3',
    lightHex: '#C4B5FD',
    innerHex: '#4F46E5',
    glowRgba: 'rgba(99, 102, 241, 0.75)',
  },
  {
    value: 500_000,
    label: '500K',
    baseHex: '#F97316',
    darkHex: '#C2410C',
    lightHex: '#FED7AA',
    innerHex: '#EA580C',
    glowRgba: 'rgba(249, 115, 22, 0.75)',
  },
  {
    value: 1_000_000,
    label: '1M',
    baseHex: '#EF4444',
    darkHex: '#991B1B',
    lightHex: '#FCA5A5',
    innerHex: '#DC2626',
    glowRgba: 'rgba(239, 68, 68, 0.75)',
  },
] as const;

interface WheelSegment {
  index: number;
  symbol: FruitWheelSymbol;
  fill: string;
}

const WHEEL_SEGMENTS: WheelSegment[] = Array.from({ length: 10 }, (_, idx) => {
  if (idx === 0 || idx === 5) {
    return { index: idx, symbol: '777', fill: 'url(#luck77PinkGrad)' };
  }
  if (idx === 1 || idx === 3 || idx === 6 || idx === 8) {
    return { index: idx, symbol: 'watermelon', fill: 'url(#luck77TealGrad)' };
  }
  return { index: idx, symbol: 'plum', fill: 'url(#luck77RoyalBlueGrad)' };
});

const SEG_COUNT = WHEEL_SEGMENTS.length;
const SEG_DEG = 360 / SEG_COUNT;
const FALLBACK_AVATAR = AVATAR_OPTIONS[0].url;

const DEFAULT_SETTINGS: FruitWheelSettings = {
  enabled: true,
  minBet: 10_000,
  maxBet: 5_000_000,
  watermelonMultiplier: 2,
  plumMultiplier: 2,
  sevenMultiplier: 8,
  watermelonWeight: 45,
  plumWeight: 45,
  sevenWeight: 10,
};

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeWedge(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function PlumIcon({ className = 'w-6 h-6', svgSize }: { className?: string; svgSize?: number }) {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 48 48"
      width={svgSize}
      height={svgSize}
      className={`${className} drop-shadow-[0_3px_4px_rgba(12,4,32,0.7)]`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`plumBody-${uid}`} cx="34%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#E9D5FF" />
          <stop offset="22%" stopColor="#9333EA" />
          <stop offset="68%" stopColor="#581C87" />
          <stop offset="100%" stopColor="#240548" />
        </radialGradient>
        <linearGradient id={`plumLeaf-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A3E635" />
          <stop offset="50%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
      </defs>
      {/* Woody stem */}
      <path d="M23 13 C23 8, 25 5, 29 4.5" stroke="#92400E" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <path d="M23.5 12 C23.5 8, 25.2 5.6, 28.5 5" stroke="#D97706" strokeWidth="1" fill="none" strokeLinecap="round" />
      {/* Glossy veined leaf */}
      <path d="M23.5 10.5 C28 5.5, 36.5 6.5, 39 12.5 C34 15.5, 27 14.5, 23.5 10.5 Z" fill={`url(#plumLeaf-${uid})`} stroke="#14532D" strokeWidth="0.9" />
      <path d="M24.5 10.8 C29 10.5, 34 11.2, 37.5 12.3" stroke="#DCFCE7" strokeWidth="0.9" fill="none" opacity="0.7" />
      {/* 3D plum body */}
      <path
        d="M24 12 C14.5 12, 9 20.5, 9.5 29.5 C10 38.5, 17 44, 24 44 C31 44, 38 38.5, 38.5 29.5 C39 20.5, 33.5 12, 24 12 Z"
        fill={`url(#plumBody-${uid})`}
        stroke="#3B0764"
        strokeWidth="1.2"
      />
      {/* Cleft crease */}
      <path d="M24 13.5 C20.5 21, 20.5 34, 23.8 43" stroke="#1E053D" strokeWidth="1.9" fill="none" opacity="0.65" strokeLinecap="round" />
      <path d="M25.2 14 C22.3 21.5, 22.3 33.5, 25 42" stroke="#C084FC" strokeWidth="1" fill="none" opacity="0.28" strokeLinecap="round" />
      {/* Specular shine */}
      <ellipse cx="16.8" cy="21" rx="3.2" ry="5.5" fill="#FFFFFF" opacity="0.46" transform="rotate(-18 16.8 21)" />
      <circle cx="15" cy="28" r="1.4" fill="#FFFFFF" opacity="0.32" />
    </svg>
  );
}

function WatermelonIcon({ className = 'w-6 h-6', svgSize }: { className?: string; svgSize?: number }) {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 48 48"
      width={svgSize}
      height={svgSize}
      className={`${className} drop-shadow-[0_3px_4px_rgba(12,4,32,0.7)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`melonRind-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="45%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>
        <radialGradient id={`melonFlesh-${uid}`} cx="42%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FF6B81" />
          <stop offset="45%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#B91C1C" />
        </radialGradient>
      </defs>
      <g transform="rotate(14 24 24)">
        {/* Outer green 3D rind */}
        <path d="M5 17 A19 19 0 0 0 43 17 Q24 20 5 17 Z" fill={`url(#melonRind-${uid})`} stroke="#052E16" strokeWidth="1" />
        {/* Dark green curved rind stripes */}
        <path d="M12 31 Q14 35 16 36.8" stroke="#14532D" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.85" />
        <path d="M24 35 L24 38.5" stroke="#14532D" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.85" />
        <path d="M35.5 31 Q33.5 35 31.5 36.8" stroke="#14532D" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.85" />
        {/* Inner cream-lime pith */}
        <path d="M7.8 17.3 A16.2 16.2 0 0 0 40.2 17.3 Z" fill="#DCFCE7" />
        {/* Juicy crimson flesh */}
        <path d="M10 17.6 A14 14 0 0 0 38 17.6 Z" fill={`url(#melonFlesh-${uid})`} />
        {/* Top slice specular bevel */}
        <path d="M10.5 18 L37.5 18" stroke="#FECDD3" strokeWidth="1.4" opacity="0.65" strokeLinecap="round" />
        {/* Glossy dark seeds */}
        <ellipse cx="16.5" cy="22.5" rx="1.2" ry="2" fill="#1E1B4B" transform="rotate(16 16.5 22.5)" />
        <ellipse cx="22" cy="26.5" rx="1.2" ry="2" fill="#1E1B4B" transform="rotate(4 22 26.5)" />
        <ellipse cx="27.5" cy="25.5" rx="1.2" ry="2" fill="#1E1B4B" transform="rotate(-10 27.5 25.5)" />
        <ellipse cx="31.5" cy="21.8" rx="1.1" ry="1.8" fill="#1E1B4B" transform="rotate(-22 31.5 21.8)" />
        <ellipse cx="21" cy="21" rx="1" ry="1.6" fill="#1E1B4B" transform="rotate(8 21 21)" />
      </g>
    </svg>
  );
}

function SevenEmblemSvg({ className = 'w-12 h-8' }: { className?: string }) {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 88 52" className={`${className} drop-shadow-[0_3px_6px_rgba(46,4,68,0.85)]`} aria-hidden="true">
      <defs>
        <linearGradient id={`sevenGold-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="35%" stopColor="#FACC15" />
          <stop offset="75%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <linearGradient id={`sevenPink-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FBCFE8" />
          <stop offset="30%" stopColor="#EC4899" />
          <stop offset="75%" stopColor="#DB2777" />
          <stop offset="100%" stopColor="#831843" />
        </linearGradient>
      </defs>
      {/* 3D dark extrusion shadow */}
      <text
        x="45"
        y="43"
        textAnchor="middle"
        fontSize="44"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-3"
        fontFamily="system-ui, -apple-system, sans-serif"
        fill="#4A044E"
        stroke="#4A044E"
        strokeWidth="9"
        strokeLinejoin="round"
      >
        77
      </text>
      {/* Thick metallic gold bevel rim */}
      <text
        x="43"
        y="40"
        textAnchor="middle"
        fontSize="44"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-3"
        fontFamily="system-ui, -apple-system, sans-serif"
        fill={`url(#sevenGold-${uid})`}
        stroke={`url(#sevenGold-${uid})`}
        strokeWidth="7"
        strokeLinejoin="round"
      >
        77
      </text>
      {/* Glossy neon magenta face */}
      <text
        x="43"
        y="40"
        textAnchor="middle"
        fontSize="44"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-3"
        fontFamily="system-ui, -apple-system, sans-serif"
        fill={`url(#sevenPink-${uid})`}
      >
        77
      </text>
      {/* Top highlight sheen */}
      <path d="M16 11 H42 M49 11 H76" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

function CasinoChipButton({
  chip,
  active,
  compact,
  onClick,
}: {
  chip: ChipConfig;
  active: boolean;
  compact: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Select ${chip.label} chip`}
      className={`relative rounded-full shrink-0 transition-transform duration-150 focus:outline-none ${
        compact ? 'w-9 h-9 sm:w-10 sm:h-10' : 'w-11 h-11 sm:w-12 sm:h-12'
      } ${active ? '-translate-y-1 scale-110 z-10' : 'opacity-90 hover:opacity-100 hover:scale-105'}`}
      style={{
        boxShadow: active
          ? `0 0 0 2.5px #FEF08A, 0 0 16px ${chip.glowRgba}, 0 6px 10px rgba(0,0,0,0.6)`
          : '0 4px 8px rgba(0,0,0,0.6)',
      }}
    >
      {/* White + Saturated Striped Poker Rim */}
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: `conic-gradient(
            ${chip.baseHex} 0deg 26deg,
            #FFFFFF 26deg 45deg,
            ${chip.baseHex} 45deg 71deg,
            #FFFFFF 71deg 90deg,
            ${chip.baseHex} 90deg 116deg,
            #FFFFFF 116deg 135deg,
            ${chip.baseHex} 135deg 161deg,
            #FFFFFF 161deg 180deg,
            ${chip.baseHex} 180deg 206deg,
            #FFFFFF 206deg 225deg,
            ${chip.baseHex} 225deg 251deg,
            #FFFFFF 251deg 270deg,
            ${chip.baseHex} 270deg 296deg,
            #FFFFFF 296deg 315deg,
            ${chip.baseHex} 315deg 341deg,
            #FFFFFF 341deg 360deg
          )`,
        }}
      />
      {/* Metallic Rim Bevel */}
      <span
        className="absolute inset-[1px] rounded-full border border-white/65 pointer-events-none"
        style={{ boxShadow: `inset 0 -2px 3px ${chip.darkHex}` }}
      />
      {/* Inner Glossy Medallion Face */}
      <span
        className="absolute inset-[4.5px] rounded-full border border-white/85 flex items-center justify-center overflow-hidden"
        style={{
          background: `radial-gradient(circle at 32% 24%, ${chip.lightHex} 0%, ${chip.innerHex} 52%, ${chip.darkHex} 100%)`,
          boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.45), 0 1px 3px rgba(0,0,0,0.55)',
        }}
      >
        <span className="absolute top-0 inset-x-1 h-1/2 rounded-full bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
        <span
          className={`relative font-mono-num font-black tracking-tight text-white leading-none ${
            compact ? 'text-[9px] sm:text-[10px]' : 'text-[10px] sm:text-[11px]'
          }`}
          style={{ textShadow: '0 1.5px 2px rgba(0,0,0,0.85)' }}
        >
          {chip.label}
        </span>
      </span>
    </button>
  );
}

function formatChipCompact(amount: number): string {
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(amount % 1_000_000 === 0 ? 0 : 1)}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(amount % 1_000 === 0 ? 0 : 1)}K`;
  return String(amount);
}

type WheelBetChoice = 'watermelon' | '777' | 'plum';

export const FruitWheelGame: React.FC<FruitWheelGameProps> = ({
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
  onBack,
  onOpenWallet,
  inRoomMode = false,
}) => {
  const [settings, setSettings] = useState<FruitWheelSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<AutoGamePublicState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [latencyMs, setLatencyMs] = useState<number>(42);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [selectedChip, setSelectedChip] = useState<number>(10_000);
  const [placingChoice, setPlacingChoice] = useState<WheelBetChoice | null>(null);
  const [localMuted, setLocalMuted] = useState<boolean>(() => isSfxMuted());

  const [autoBetEnabled, setAutoBetEnabled] = useState<boolean>(false);
  const [rememberedPlan, setRememberedPlan] = useState<Array<{ choice: WheelBetChoice; amount: number }>>([]);
  const [lastRoundPlan, setLastRoundPlan] = useState<Array<{ choice: WheelBetChoice; amount: number }>>([]);

  const [wheelAngle, setWheelAngle] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);

  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyData, setHistoryData] = useState<{
    roundHistory: AutoGamePublicState['recentRounds'];
    myHistory: AutoGameHistoryRecord[];
  } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [settledModal, setSettledModal] = useState<{
    roundId: string;
    roundNumber: number;
    winningSymbol: FruitWheelSymbol;
    winningSegment: number;
    multiplier: number;
    myBet: number;
    myPayout: number;
    winners: Array<{ userId: string; displayName: string; avatarUrl: string; payout: number; choice: string }>;
  } | null>(null);

  const timersRef = useRef<number[]>([]);
  const wheelAngleRef = useRef<number>(0);
  wheelAngleRef.current = wheelAngle;
  const userRef = useRef(user);
  userRef.current = user;
  const userIdRef = useRef(user.id);
  userIdRef.current = user.id;
  const userCoinsRef = useRef(user.coins);
  userCoinsRef.current = user.coins;
  const animatedRoundRef = useRef<string | null>(null);
  const autoBetPlacedRoundRef = useRef<string | null>(null);

  const syncUserCoinsFromServer = useCallback(
    (serverUser: UserProfile) => {
      const base = userRef.current;
      onUserUpdated({
        ...base,
        coins: typeof serverUser.coins === 'number' ? serverUser.coins : base.coins,
        xp: serverUser.xp ?? base.xp,
        gameXp: serverUser.gameXp ?? base.gameXp,
        gameLevel: serverUser.gameLevel ?? base.gameLevel,
        wins: serverUser.wins ?? base.wins,
      });
    },
    [onUserUpdated]
  );

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    timersRef.current = [];
  }, []);

  const applyServerState = useCallback((next: AutoGamePublicState) => {
    setClockOffsetMs(next.serverNow - Date.now());
    setSyncError(null);
    setState(() => {
      const nextMyBets = Array.isArray(next.myBets)
        ? next.myBets
        : next.recentBets.filter((b) => b.userId === userIdRef.current);
      return { ...next, myBets: nextMyBets };
    });
  }, []);

  const loadSync = useCallback(async () => {
    const t0 = performance.now();
    try {
      const [{ state: s }, fw] = await Promise.all([
        fetchAutoGameState('fruitwheel'),
        fetchFruitWheelState().catch(() => null),
      ]);
      const rtt = Math.max(12, Math.min(299, Math.round(performance.now() - t0)));
      setLatencyMs(rtt);
      applyServerState(s);
      if (fw?.settings) setSettings(fw.settings);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to connect to Lucky 77 round.');
    }
  }, [applyServerState]);

  useEffect(() => {
    void loadSync();
    wsClient.send({ type: 'autogame:subscribe', gameId: 'fruitwheel' });

    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'autogame:state' && msg.gameId === 'fruitwheel' && msg.state) {
        applyServerState(msg.state as AutoGamePublicState);
      }
    });

    const pollId = window.setInterval(() => {
      void loadSync();
    }, 3000);

    return () => {
      unsub();
      window.clearInterval(pollId);
      clearTimers();
      wsClient.send({ type: 'autogame:unsubscribe', gameId: 'fruitwheel' });
    };
  }, [loadSync, applyServerState, clearTimers]);

  // Synchronized countdown timer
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

  // Auto-dismiss Good Luck result modal when a fresh betting round starts
  useEffect(() => {
    if (state?.status === 'betting') {
      setSettledModal(null);
      if (rememberedPlan.length > 0) {
        setLastRoundPlan(rememberedPlan);
      }
    }
  }, [state?.roundId, state?.status, rememberedPlan]);

  // Synchronized wheel spin & Good Luck settlement overlay
  useEffect(() => {
    if (!state || state.status !== 'result' || !state.result) return;
    if (animatedRoundRef.current === state.roundId) return;
    animatedRoundRef.current = state.roundId;

    const detail = state.result.detail as {
      winningSymbol?: FruitWheelSymbol;
      winningSegment?: number;
      multiplier?: number;
    };
    const winningSymbol: FruitWheelSymbol = detail.winningSymbol || 'watermelon';
    const rawSeg = typeof detail.winningSegment === 'number' ? detail.winningSegment : 1;
    const winningSegment = ((rawSeg % SEG_COUNT) + SEG_COUNT) % SEG_COUNT;
    const multiplier = typeof detail.multiplier === 'number' ? detail.multiplier : 2;

    const myRoundBet = state.myBets.reduce((sum, b) => sum + b.amount, 0);
    const myRoundWin = state.myBets.reduce((sum, b) => sum + b.payout, 0);

    const winnerMap = new Map<
      string,
      { userId: string; displayName: string; avatarUrl: string; payout: number; choice: string }
    >();
    for (const bet of state.recentBets) {
      if (bet.payout > 0) {
        const prev = winnerMap.get(bet.userId);
        if (prev) {
          prev.payout += bet.payout;
        } else {
          winnerMap.set(bet.userId, {
            userId: bet.userId,
            displayName: bet.displayName,
            avatarUrl: bet.avatarUrl && bet.avatarUrl.trim() !== '' ? bet.avatarUrl : FALLBACK_AVATAR,
            payout: bet.payout,
            choice: bet.choice,
          });
        }
      }
    }
    const sortedWinners = Array.from(winnerMap.values())
      .sort((a, b) => b.payout - a.payout)
      .slice(0, 6);

    clearTimers();
    setIsSpinning(true);
    setSettledModal(null);

    const targetMod = (360 - ((winningSegment * SEG_DEG) % 360)) % 360;
    const currentMod = ((wheelAngleRef.current % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const nextAngle = wheelAngleRef.current + 5 * 360 + deltaMod;
    setWheelAngle(nextAngle);

    let tickStep = 0;
    const tickInterval = window.setInterval(() => {
      tickStep++;
      if (tickStep % 2 === 0) playWheelTickSfx();
    }, 125);
    timersRef.current.push(tickInterval);

    const settleTimer = window.setTimeout(() => {
      window.clearInterval(tickInterval);
      setIsSpinning(false);
      setSettledModal({
        roundId: state.roundId,
        roundNumber: state.roundNumber,
        winningSymbol,
        winningSegment,
        multiplier,
        myBet: myRoundBet,
        myPayout: myRoundWin,
        winners: sortedWinners,
      });

      if (sortedWinners.length > 0 && sortedWinners[0].payout > 0) {
        emitWinBanner({
          id: `fruitwheel:${state.roundId}`,
          gameId: 'fruitwheel',
          gameName: 'LUCK 77',
          winnerName: sortedWinners[0].displayName,
          winnerAvatar: sortedWinners[0].avatarUrl,
          payout: sortedWinners[0].payout,
          winners: sortedWinners.slice(0, 3).map((w) => ({
            displayName: w.displayName,
            avatarUrl: w.avatarUrl,
            payout: w.payout,
          })),
        });
      }

      if (myRoundWin > 0) {
        playWinSfx();
        onNotify(`LUCK 77 Won +${myRoundWin.toLocaleString()} coins!`);
        onAnnounceWin?.(
          `LUCK 77 #${state.roundNumber}: Won +${myRoundWin.toLocaleString()} on ${winningSymbol === '777' ? '77' : winningSymbol.toUpperCase()}!`
        );
      } else if (myRoundBet > 0) {
        playLoseSfx();
      }

      fetchServerAuthMe()
        .then((sess) => {
          if (sess?.user) syncUserCoinsFromServer(sess.user);
        })
        .catch(() => {});
    }, 2800);
    timersRef.current.push(settleTimer);
  }, [state, clearTimers, onNotify, onAnnounceWin, syncUserCoinsFromServer]);

  // Auto-Bet executor
  useEffect(() => {
    if (!autoBetEnabled || !state || state.status !== 'betting' || isSpinning) return;
    if (autoBetPlacedRoundRef.current === state.roundId) return;
    if (state.myBets.length > 0) {
      autoBetPlacedRoundRef.current = state.roundId;
      return;
    }

    const planToUse =
      rememberedPlan.length > 0
        ? rememberedPlan
        : lastRoundPlan.length > 0
          ? lastRoundPlan
          : [{ choice: 'watermelon' as WheelBetChoice, amount: selectedChip }];
    const needed = planToUse.reduce((sum, p) => sum + p.amount, 0);
    if (userCoinsRef.current < needed) {
      setAutoBetEnabled(false);
      onNotify('Auto Bet paused — insufficient Royal Coins.');
      return;
    }

    autoBetPlacedRoundRef.current = state.roundId;
    (async () => {
      try {
        for (const leg of planToUse) {
          const cid = `fw_auto_${state.roundId}_${leg.choice}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const res = await placeAutoGameBetApi('fruitwheel', {
            choice: leg.choice,
            amount: leg.amount,
            clientRequestId: cid,
          });
          applyServerState(res.state);
          syncUserCoinsFromServer(res.user);
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Auto Bet skipped this round.');
      }
    })();
  }, [autoBetEnabled, state, isSpinning, rememberedPlan, lastRoundPlan, selectedChip, applyServerState, syncUserCoinsFromServer, onNotify]);

  const isBettingOpen = Boolean(state && state.status === 'betting' && secondsLeft > 0.15 && !isSpinning);

  const uniqueRoundPlayers = useMemo(() => {
    if (!state) return [];
    const map = new Map<
      string,
      { userId: string; displayName: string; avatarUrl: string; totalBet: number; isComputer?: boolean }
    >();
    for (const b of state.recentBets) {
      const existing = map.get(b.userId);
      if (existing) {
        existing.totalBet += b.amount;
      } else {
        map.set(b.userId, {
          userId: b.userId,
          displayName: b.displayName,
          avatarUrl: b.avatarUrl && b.avatarUrl.trim() !== '' ? b.avatarUrl : FALLBACK_AVATAR,
          totalBet: b.amount,
          isComputer: b.isComputer,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalBet - a.totalBet);
  }, [state]);

  const handlePlaceBet = async (section: WheelBetChoice) => {
    if (placingChoice) return;
    if (!state) {
      onNotify(syncError || 'Connecting to Lucky 77 round, please tap again...');
      void loadSync();
      return;
    }
    if (!isBettingOpen) {
      onNotify(isSpinning ? 'Wheel is spinning! Place your bet on the next round.' : 'Round settling — next round starts in a moment.');
      return;
    }
    if (!settings.enabled) {
      onNotify('LUCK 77 is currently paused by the Admin.');
      return;
    }
    if (user.coins < selectedChip) {
      onNotify(`Need ${formatChipCompact(selectedChip)} coins. Select a smaller chip or tap + to add coins.`);
      return;
    }

    setPlacingChoice(section);
    playChipStackSfx();
    try {
      const cid =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await placeAutoGameBetApi('fruitwheel', {
        choice: section,
        amount: selectedChip,
        clientRequestId: cid,
      });
      applyServerState(res.state);
      syncUserCoinsFromServer(res.user);
      const nextPlan = res.state.myBets.map((b) => ({
        choice: b.choice as WheelBetChoice,
        amount: b.amount,
      }));
      setRememberedPlan(nextPlan);
      setLastRoundPlan(nextPlan);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to place bet.');
    } finally {
      setPlacingChoice(null);
    }
  };

  const handleRepeatLast = async () => {
    if (placingChoice) return;
    if (!state) {
      onNotify(syncError || 'Connecting to Lucky 77 round...');
      void loadSync();
      return;
    }
    if (!isBettingOpen) {
      onNotify('Wait for the betting countdown to repeat your bet.');
      return;
    }
    const plan = lastRoundPlan.length > 0 ? lastRoundPlan : rememberedPlan;
    if (plan.length === 0) {
      onNotify('Place a chip on Watermelon, 77, or Plum first, then tap Repeat Bet next round.');
      return;
    }
    const needed = plan.reduce((s, p) => s + p.amount, 0);
    if (user.coins < needed) {
      onNotify(`Need ${needed.toLocaleString()} Royal Coins to repeat last bet.`);
      return;
    }
    setPlacingChoice(plan[0].choice);
    playChipStackSfx();
    try {
      for (const leg of plan) {
        const res = await placeAutoGameBetApi('fruitwheel', {
          choice: leg.choice,
          amount: leg.amount,
          clientRequestId: `fw_rep_${state.roundId}_${leg.choice}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        });
        applyServerState(res.state);
        syncUserCoinsFromServer(res.user);
      }
      onNotify(`Repeated ${formatChipCompact(needed)} bet!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to repeat bet.');
    } finally {
      setPlacingChoice(null);
    }
  };

  const openHistoryModal = async () => {
    setShowHistoryModal(true);
    setLoadingHistory(true);
    try {
      const res = await fetchAutoGameHistoryApi('fruitwheel');
      setHistoryData({
        roundHistory: res.roundHistory,
        myHistory: res.myHistory,
      });
    } catch {
      onNotify('Unable to load LUCK 77 history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const toggleSound = () => {
    const next = !localMuted;
    setLocalMuted(next);
    setSfxMuted(next);
  };

  const safeUserAvatar = user.avatarUrl && user.avatarUrl.trim() !== '' ? user.avatarUrl : FALLBACK_AVATAR;
  const countdownNum = Math.max(0, Math.ceil(secondsLeft));
  const wingAngles = [-26, -13, 0, 13, 26];

  return (
    <div
      className={`relative overflow-hidden select-none text-white flex flex-col justify-between ${
        inRoomMode
          ? 'w-full min-h-full px-2.5 py-2 gap-1.5'
          : 'rounded-3xl border-2 border-[#FACC15]/70 p-3.5 sm:p-5 shadow-[0_18px_55px_rgba(42,8,84,0.85)] gap-2.5'
      }`}
      style={{
        background: 'linear-gradient(180deg, #2A0854 0%, #3E127A 45%, #4C1D95 76%, #230647 100%)',
      }}
    >
      {/* Royal Temple Colosseum Backdrop + Luminous Purple Light Rays & Classical Pillars */}
      <img
        src={luck77StageBg}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-35 mix-blend-screen"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(168,85,247,0.42) 0%, rgba(76,29,149,0.22) 44%, rgba(30,6,66,0.75) 100%)',
        }}
      />
      {/* Ambient Diagonal Purple Stage Rays */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          background:
            'conic-gradient(from 180deg at 50% 35%, transparent 0deg, rgba(192,132,252,0.28) 18deg, transparent 36deg, transparent 140deg, rgba(236,72,153,0.22) 158deg, transparent 178deg, transparent 300deg, rgba(168,85,247,0.25) 325deg, transparent 360deg)',
        }}
      />
      {/* Glowing Temple Pillar Silhouettes Left & Right */}
      <svg
        viewBox="0 0 400 520"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-75"
      >
        <defs>
          <linearGradient id="templePillarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1E0643" />
            <stop offset="45%" stopColor="#5B21B6" />
            <stop offset="75%" stopColor="#3B0764" />
            <stop offset="100%" stopColor="#170436" />
          </linearGradient>
          <linearGradient id="templeCanopy" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B0764" />
            <stop offset="100%" stopColor="#6D28D9" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Top Temple Canopy Drapes */}
        <path d="M0 0 H155 Q70 55 0 85 Z" fill="url(#templeCanopy)" />
        <path d="M400 0 H245 Q330 55 400 85 Z" fill="url(#templeCanopy)" />
        {/* Left Classical Column */}
        <g opacity="0.88">
          <rect x="8" y="88" width="44" height="330" rx="4" fill="url(#templePillarGrad)" />
          <line x1="18" y1="92" x2="18" y2="410" stroke="#7C3AED" strokeWidth="1.4" opacity="0.55" />
          <line x1="29" y1="92" x2="29" y2="410" stroke="#A78BFA" strokeWidth="1.2" opacity="0.45" />
          <line x1="40" y1="92" x2="40" y2="410" stroke="#4C1D95" strokeWidth="1.4" opacity="0.65" />
          <rect x="2" y="72" width="56" height="18" rx="6" fill="#4C1D95" stroke="#8B5CF6" strokeWidth="1.2" />
          <circle cx="8" cy="81" r="6" fill="#5B21B6" stroke="#A78BFA" strokeWidth="1" />
          <circle cx="52" cy="81" r="6" fill="#5B21B6" stroke="#A78BFA" strokeWidth="1" />
          <ellipse cx="30" cy="418" rx="34" ry="8" fill="#06B6D4" opacity="0.32" />
        </g>
        {/* Right Classical Column */}
        <g opacity="0.88">
          <rect x="348" y="88" width="44" height="330" rx="4" fill="url(#templePillarGrad)" />
          <line x1="358" y1="92" x2="358" y2="410" stroke="#4C1D95" strokeWidth="1.4" opacity="0.65" />
          <line x1="370" y1="92" x2="370" y2="410" stroke="#A78BFA" strokeWidth="1.2" opacity="0.45" />
          <line x1="382" y1="92" x2="382" y2="410" stroke="#7C3AED" strokeWidth="1.4" opacity="0.55" />
          <rect x="342" y="72" width="56" height="18" rx="6" fill="#4C1D95" stroke="#8B5CF6" strokeWidth="1.2" />
          <circle cx="348" cy="81" r="6" fill="#5B21B6" stroke="#A78BFA" strokeWidth="1" />
          <circle cx="392" cy="81" r="6" fill="#5B21B6" stroke="#A78BFA" strokeWidth="1" />
          <ellipse cx="370" cy="418" rx="34" ry="8" fill="#06B6D4" opacity="0.32" />
        </g>
      </svg>

      {/* Top Row: Glossy Back Orb + Round Readout */}
      <div className="relative z-20 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to room games"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F472B6] via-[#A855F7] to-[#6B21A8] border-2 border-[#F5D0FE] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform shrink-0"
            >
              <Undo2 className="w-4 h-4 stroke-[2.8] drop-shadow" />
            </button>
          )}
          <div
            title={`Ping: ${latencyMs}ms`}
            className="text-xs sm:text-sm font-extrabold tracking-tight text-white font-mono-num drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
          >
            Round:{state?.roundNumber ?? 1}
          </div>
        </div>
      </div>

      {/* Right Edge Vertical Stack of Glossy Purple-Magenta Action Buttons */}
      <div
        className={`absolute right-2 ${
          inRoomMode ? 'top-2 gap-1.5' : 'top-3.5 sm:top-5 sm:right-3.5 gap-2'
        } z-20 flex flex-col items-center`}
      >
        <button
          type="button"
          onClick={() => setShowPlayersModal(true)}
          aria-label={`Active players (${uniqueRoundPlayers.length})`}
          title={`${uniqueRoundPlayers.length} players in round`}
          className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F472B6] via-[#A855F7] to-[#6B21A8] border-2 border-[#F5D0FE] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform"
        >
          <Users className="w-4 h-4 stroke-[2.5] drop-shadow" />
          {uniqueRoundPlayers.length > 0 && (
            <span className="sr-only">{uniqueRoundPlayers.length}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowHelpModal(true)}
          aria-label="Game rules"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F472B6] via-[#A855F7] to-[#6B21A8] border-2 border-[#F5D0FE] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform"
        >
          <HelpCircle className="w-4 h-4 stroke-[2.6] drop-shadow" />
        </button>

        <button
          type="button"
          onClick={() => void openHistoryModal()}
          aria-label="Round history"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F472B6] via-[#A855F7] to-[#6B21A8] border-2 border-[#F5D0FE] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform"
        >
          <ClipboardList className="w-4 h-4 stroke-[2.5] drop-shadow" />
        </button>

        <button
          type="button"
          onClick={toggleSound}
          aria-label={localMuted ? 'Unmute game sounds' : 'Mute game sounds'}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F472B6] via-[#A855F7] to-[#6B21A8] border-2 border-[#F5D0FE] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_2px_3px_rgba(255,255,255,0.55)] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform"
        >
          {localMuted ? (
            <VolumeX className="w-4 h-4 stroke-[2.5] text-rose-200 drop-shadow" />
          ) : (
            <Volume2 className="w-4 h-4 stroke-[2.5] drop-shadow" />
          )}
        </button>
      </div>

      {/* Central 3D Metallic Gold Wheel Assembly + Fan Wings + Crown + Stand + Repeat Bet */}
      <div className={`relative z-10 flex flex-col items-center justify-center ${inRoomMode ? '-mt-5' : '-mt-4'}`}>
        <div
          className={`relative flex items-center justify-center ${
            inRoomMode
              ? 'w-[274px] h-[232px] sm:w-[306px] sm:h-[260px]'
              : 'w-[322px] h-[274px] sm:w-[366px] sm:h-[310px]'
          }`}
        >
          {/* Back Layer SVG: Golden Fan Wings, Ornate Pedestal Base, and 3D Metallic Gold Wheel Ring */}
          <svg
            viewBox="0 0 420 356"
            className="pointer-events-none absolute inset-0 w-full h-full drop-shadow-[0_8px_20px_rgba(0,0,0,0.7)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="goldMetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="28%" stopColor="#FDE047" />
                <stop offset="62%" stopColor="#F59E0B" />
                <stop offset="88%" stopColor="#B45309" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id="goldBezelVert" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="25%" stopColor="#FDE047" />
                <stop offset="55%" stopColor="#F59E0B" />
                <stop offset="85%" stopColor="#B45309" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id="wingPurpleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#7E22CE" />
                <stop offset="50%" stopColor="#4C1D95" />
                <stop offset="100%" stopColor="#240548" />
              </linearGradient>
            </defs>

            {/* Left & Right Symmetrical Golden Fan Wings */}
            <g>
              {wingAngles.map((deg) => (
                <g key={`wl-${deg}`} transform={`rotate(${deg} 210 178)`}>
                  <path
                    d="M 76 164 L 18 154 L 24 202 L 76 192 Z"
                    fill="url(#wingPurpleGrad)"
                    stroke="url(#goldMetalGrad)"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                  />
                  <line x1="25" y1="178" x2="72" y2="178" stroke="#A855F7" strokeWidth="1.2" opacity="0.55" />
                </g>
              ))}
              {wingAngles.map((deg) => (
                <g key={`wr-${deg}`} transform={`rotate(${deg} 210 178)`}>
                  <path
                    d="M 344 164 L 402 154 L 396 202 L 344 192 Z"
                    fill="url(#wingPurpleGrad)"
                    stroke="url(#goldMetalGrad)"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                  />
                  <line x1="348" y1="178" x2="395" y2="178" stroke="#A855F7" strokeWidth="1.2" opacity="0.55" />
                </g>
              ))}
            </g>

            {/* Ornate Golden Scrollwork Base / Pedestal */}
            <g>
              <path
                d="M 104 342 C 118 320, 146 314, 178 320 L 242 320 C 274 314, 302 320, 316 342 C 296 347, 272 341, 255 335 L 165 335 C 148 341, 124 347, 104 342 Z"
                fill="url(#goldBezelVert)"
                stroke="#78350F"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Left & Right Scroll Bracket Arms cradling wheel */}
              <path
                d="M 122 302 C 110 322, 134 338, 160 328 C 174 322, 182 315, 195 317"
                fill="none"
                stroke="url(#goldBezelVert)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 122 302 C 110 322, 134 338, 160 328 C 174 322, 182 315, 195 317"
                fill="none"
                stroke="#FEF08A"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.7"
              />
              <path
                d="M 298 302 C 310 322, 286 338, 260 328 C 246 322, 238 315, 225 317"
                fill="none"
                stroke="url(#goldBezelVert)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 298 302 C 310 322, 286 338, 260 328 C 246 322, 238 315, 225 317"
                fill="none"
                stroke="#FEF08A"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.7"
              />
            </g>

            {/* Outer Metallic Gold Frame Ring + Inner Dark Brown Shadow */}
            <circle cx="210" cy="178" r="154" fill="#451A03" />
            <circle cx="210" cy="178" r="151" fill="url(#goldBezelVert)" />
            <circle cx="210" cy="178" r="147" fill="none" stroke="#FEF9C3" strokeWidth="1.6" opacity="0.65" />
            <circle cx="210" cy="178" r="139" fill="#5B2108" stroke="#F59E0B" strokeWidth="2.5" />

            {/* Polished Gold Studs / Rivets around Frame */}
            {Array.from({ length: 16 }, (_, i) => {
              const p = polarToCartesian(210, 178, 145, i * 22.5 + 11.25);
              return (
                <g key={`stud-${i}`}>
                  <circle cx={p.x} cy={p.y} r="2.7" fill="#78350F" />
                  <circle cx={p.x - 0.3} cy={p.y - 0.4} r="1.9" fill="#FEF08A" />
                </g>
              );
            })}
          </svg>

          {/* Spinning 10-Wedge Glossy Wheel centered accurately inside Gold Ring */}
          <div
            className="absolute rounded-full overflow-hidden shadow-[inset_0_0_16px_rgba(0,0,0,0.8)]"
            style={{
              width: '64.762%',
              height: '76.404%',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
            }}
          >
            <svg
              viewBox="0 0 320 320"
              className="w-full h-full"
              style={{
                transform: `rotate(${wheelAngle}deg)`,
                transition: isSpinning
                  ? 'transform 2.75s cubic-bezier(0.12, 0.85, 0.18, 1)'
                  : 'transform 0.28s ease-out',
              }}
            >
              <defs>
                {/* Vivid Neon Magenta-Pink for 77 */}
                <radialGradient id="luck77PinkGrad" cx="50%" cy="50%" r="54%" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F9A8D4" />
                  <stop offset="45%" stopColor="#EC4899" />
                  <stop offset="88%" stopColor="#DB2777" />
                  <stop offset="100%" stopColor="#9D174D" />
                </radialGradient>
                {/* Deep Glossy Royal Blue */}
                <radialGradient id="luck77RoyalBlueGrad" cx="50%" cy="50%" r="54%" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="48%" stopColor="#1D4ED8" />
                  <stop offset="90%" stopColor="#1E3A8A" />
                  <stop offset="100%" stopColor="#172554" />
                </radialGradient>
                {/* Bright Turquoise-Teal */}
                <radialGradient id="luck77TealGrad" cx="50%" cy="50%" r="54%" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#67E8F9" />
                  <stop offset="45%" stopColor="#0EA5E9" />
                  <stop offset="90%" stopColor="#0284C7" />
                  <stop offset="100%" stopColor="#0369A1" />
                </radialGradient>
                <linearGradient id="spokeGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#92400E" />
                </linearGradient>
                {/* Wheel 77 Emblem Gradients */}
                <linearGradient id="wheel77Gold" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FEF9C3" />
                  <stop offset="45%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
                <linearGradient id="wheel77Pink" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FBCFE8" />
                  <stop offset="45%" stopColor="#EC4899" />
                  <stop offset="100%" stopColor="#BE185D" />
                </linearGradient>
              </defs>

              {WHEEL_SEGMENTS.map((seg) => {
                const startAngle = seg.index * SEG_DEG - SEG_DEG / 2;
                const endAngle = seg.index * SEG_DEG + SEG_DEG / 2;
                const midAngle = seg.index * SEG_DEG;
                const iconPos = polarToCartesian(160, 160, 110, midAngle);

                return (
                  <g key={seg.index}>
                    <path
                      d={describeWedge(160, 160, 159, startAngle, endAngle)}
                      fill={seg.fill}
                      stroke="url(#spokeGoldGrad)"
                      strokeWidth="2.8"
                    />
                    <g transform={`translate(${iconPos.x}, ${iconPos.y}) rotate(${midAngle})`}>
                      {seg.symbol === '777' ? (
                        <g transform="translate(0, 2) rotate(-6)">
                          <text
                            x="1.5"
                            y="10.5"
                            textAnchor="middle"
                            fill="#4A044E"
                            stroke="#4A044E"
                            strokeWidth="6"
                            strokeLinejoin="round"
                            fontSize="28"
                            fontWeight="900"
                            fontStyle="italic"
                            letterSpacing="-2"
                            fontFamily="system-ui, sans-serif"
                          >
                            77
                          </text>
                          <text
                            x="0"
                            y="9"
                            textAnchor="middle"
                            fill="url(#wheel77Gold)"
                            stroke="url(#wheel77Gold)"
                            strokeWidth="4.6"
                            strokeLinejoin="round"
                            fontSize="28"
                            fontWeight="900"
                            fontStyle="italic"
                            letterSpacing="-2"
                            fontFamily="system-ui, sans-serif"
                          >
                            77
                          </text>
                          <text
                            x="0"
                            y="9"
                            textAnchor="middle"
                            fill="url(#wheel77Pink)"
                            fontSize="28"
                            fontWeight="900"
                            fontStyle="italic"
                            letterSpacing="-2"
                            fontFamily="system-ui, sans-serif"
                          >
                            77
                          </text>
                        </g>
                      ) : seg.symbol === 'watermelon' ? (
                        <g transform="translate(-19, -19)">
                          <WatermelonIcon svgSize={38} className="w-[38px] h-[38px]" />
                        </g>
                      ) : (
                        <g transform="translate(-19, -20)">
                          <PlumIcon svgSize={38} className="w-[38px] h-[38px]" />
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}

              {/* Glossy Glassy Wheel Rim & Inner Dome Sheen */}
              <circle cx="160" cy="160" r="157" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
              <ellipse cx="160" cy="72" rx="108" ry="44" fill="rgba(255,255,255,0.09)" />
            </svg>
          </div>

          {/* Front Overlay SVG: Golden V-Pointer Beams + Top Crown & Faceted Purple Gem */}
          <svg
            viewBox="0 0 420 356"
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="pointerGoldBeam" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#B45309" />
                <stop offset="35%" stopColor="#FEF08A" />
                <stop offset="65%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id="spotlightCone" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#FACC15" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="crownPurpleGem" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDF4FF" />
                <stop offset="35%" stopColor="#E879F9" />
                <stop offset="72%" stopColor="#9333EA" />
                <stop offset="100%" stopColor="#4C1D95" />
              </linearGradient>
            </defs>

            {/* Winning 12-o'clock wedge subtle golden spotlight */}
            <path d="M 166 47 L 254 47 L 222 146 L 198 146 Z" fill="url(#spotlightCone)" />

            {/* Left & Right 3D Golden V-Pointer Needles framing winning slice */}
            <path
              d="M 162 43 L 198 148 L 204 146 L 170 40 Z"
              fill="url(#pointerGoldBeam)"
              stroke="#78350F"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M 258 43 L 222 148 L 216 146 L 250 40 Z"
              fill="url(#pointerGoldBeam)"
              stroke="#78350F"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />

            {/* Top Crown Crest Scrollwork */}
            <g>
              <path
                d="M 166 36 C 174 20, 188 18, 196 26 L 210 10 L 224 26 C 232 18, 246 20, 254 36 C 238 40, 224 38, 210 42 C 196 38, 182 40, 166 36 Z"
                fill="url(#goldBezelVert)"
                stroke="#78350F"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Left & right tiny gold wing tips on crown */}
              <circle cx="164" cy="34" r="4.5" fill="#FDE047" stroke="#92400E" strokeWidth="1.4" />
              <circle cx="256" cy="34" r="4.5" fill="#FDE047" stroke="#92400E" strokeWidth="1.4" />
              {/* Faceted Purple Diamond Gem */}
              <polygon
                points="210,14 221,26 210,38 199,26"
                fill="url(#crownPurpleGem)"
                stroke="#FEF08A"
                strokeWidth="1.8"
              />
              <polygon points="210,17 216,25 210,27 204,25" fill="#FFFFFF" opacity="0.55" />
            </g>
          </svg>

          {/* Center Dark Crimson Glossy Orb Hub with Glowing Purple Halo & Red-Orange Timer */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center">
            <div
              className={`${
                inRoomMode ? 'w-[74px] h-[74px] sm:w-[82px] sm:h-[82px]' : 'w-[88px] h-[88px] sm:w-[98px] sm:h-[98px]'
              } rounded-full flex items-center justify-center bg-[#6D28D9]/45 border border-[#C084FC]/45 shadow-[0_0_24px_rgba(147,51,234,0.85)]`}
            >
              <div
                className={`${
                  inRoomMode ? 'w-[46px] h-[46px] sm:w-[50px] sm:h-[50px]' : 'w-[54px] h-[54px] sm:w-[60px] sm:h-[60px]'
                } rounded-full p-[3px] bg-gradient-to-b from-[#FEF9C3] via-[#F59E0B] to-[#92400E] shadow-[0_4px_12px_rgba(0,0,0,0.8)] flex items-center justify-center`}
              >
                <div
                  className="relative w-full h-full rounded-full flex flex-col items-center justify-center overflow-hidden"
                  style={{
                    background: 'radial-gradient(circle at 38% 28%, #991B1B 0%, #450A0A 62%, #1C0303 100%)',
                    boxShadow: 'inset 0 -3px 6px rgba(0,0,0,0.8)',
                  }}
                >
                  <span className="absolute top-0.5 inset-x-2 h-1/3 rounded-full bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                  {isSpinning ? (
                    <span className="relative text-[11px] font-black tracking-wider text-[#FB923C] animate-pulse drop-shadow-[0_0_8px_rgba(255,69,0,0.95)]">
                      SPIN
                    </span>
                  ) : isBettingOpen ? (
                    <span
                      className={`relative font-mono-num ${
                        inRoomMode ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[26px]'
                      } font-black leading-none text-[#FF3B30] ${countdownNum <= 3 ? 'animate-pulse' : ''}`}
                      style={{
                        textShadow: '0 0 10px rgba(255, 59, 48, 0.95), 0 0 4px rgba(251, 146, 60, 0.9)',
                      }}
                    >
                      {countdownNum}
                    </span>
                  ) : (
                    <span
                      className={`relative font-mono-num ${
                        inRoomMode ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
                      } font-black leading-none text-[#FF3B30]`}
                      style={{
                        textShadow: '0 0 10px rgba(255, 59, 48, 0.95), 0 0 4px rgba(251, 146, 60, 0.9)',
                      }}
                    >
                      0
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Glossy Magenta-Violet "Repeat Bet" Pill floating bottom-right by the stand */}
          <button
            type="button"
            disabled={placingChoice !== null}
            onClick={() => void handleRepeatLast()}
            className="absolute right-[-16px] sm:right-[-24px] bottom-1 z-30 min-h-[42px] px-3 py-1 rounded-2xl bg-gradient-to-b from-[#F472B6] via-[#EC4899] to-[#9333EA] border-2 border-[#FDE047] shadow-[0_4px_14px_rgba(236,72,153,0.75),inset_0_2px_3px_rgba(255,255,255,0.5)] text-white text-[11px] font-black leading-[1.08] tracking-tight flex flex-col items-center justify-center hover:brightness-110 active:scale-95 disabled:opacity-65 transition-all"
          >
            <span className="inline-flex items-center gap-0.5 drop-shadow">
              <RotateCcw className="w-2.5 h-2.5 stroke-[3]" />
              Repeat
            </span>
            <span className="drop-shadow">Bet</span>
          </button>
        </div>
      </div>

      {/* Results Strip: Tilted Gold-Bordered "NEW" Badge + Glossy Recent Winning Symbols */}
      <div className="relative z-10 pt-1">
        <span className="absolute -top-1.5 left-1.5 z-20 -rotate-6 px-2 py-[1px] rounded-full bg-gradient-to-b from-[#F472B6] via-[#EC4899] to-[#9D174D] border-[1.5px] border-[#FACC15] shadow-[0_2px_8px_rgba(236,72,153,0.85)] text-[10px] font-black italic uppercase tracking-wider text-[#FEF08A]">
          NEW
        </span>

        <div className="flex items-center justify-between gap-1 px-3 py-1.5 rounded-full bg-gradient-to-b from-[#3B0764]/90 via-[#240648]/95 to-[#1A0436]/95 border border-[#A855F7]/50 shadow-[inset_0_2px_8px_rgba(0,0,0,0.65),0_2px_10px_rgba(168,85,247,0.3)] overflow-x-auto no-scrollbar">
          {!state || state.recentRounds.length === 0 ? (
            <span className="text-[11px] text-[#E9D5FF] pl-8">Waiting for round results...</span>
          ) : (
            <div className="flex items-center justify-between w-full gap-1.5 min-w-0">
              {state.recentRounds.slice(0, 10).map((r, i) => {
                const sym = (r.winningChoices[0] || 'watermelon') as FruitWheelSymbol;
                return (
                  <div
                    key={r.roundId}
                    title={r.summary}
                    className={`relative flex items-center justify-center shrink-0 rounded-full ${
                      i === 0
                        ? 'w-8 h-8 bg-[#6B21A8]/55 ring-2 ring-[#FACC15] shadow-[0_0_10px_rgba(250,204,21,0.75)]'
                        : 'w-7 h-7'
                    }`}
                  >
                    {sym === '777' ? (
                      <SevenEmblemSvg className="w-7 h-5" />
                    ) : sym === 'watermelon' ? (
                      <WatermelonIcon className="w-6 h-6" />
                    ) : (
                      <PlumIcon className="w-6 h-6" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Three Neon Magenta & Metallic Gold Betting Cards: Watermelon x2 | 77 x8 | Plum x2 */}
      <div className="relative z-10 grid grid-cols-3 gap-1.5 sm:gap-2.5">
        {(
          [
            {
              id: 'watermelon' as const,
              mult: settings.watermelonMultiplier,
              label: 'Watermelon',
            },
            {
              id: '777' as const,
              mult: settings.sevenMultiplier,
              label: '77',
            },
            {
              id: 'plum' as const,
              mult: settings.plumMultiplier,
              label: 'Plum',
            },
          ] as const
        ).map((card) => {
          const myStake = state?.myBets.filter((b) => b.choice === card.id).reduce((s, b) => s + b.amount, 0) ?? 0;
          const totalPool =
            state?.recentBets.filter((b) => b.choice === card.id).reduce((s, b) => s + b.amount, 0) ?? 0;
          const isWinner = settledModal && !isSpinning && settledModal.winningSymbol === card.id;

          return (
            <button
              key={card.id}
              type="button"
              disabled={placingChoice !== null}
              onClick={() => void handlePlaceBet(card.id)}
              aria-label={`Bet ${formatChipCompact(selectedChip)} on ${card.label} x${card.mult}`}
              className={`group relative rounded-2xl p-[2.5px] bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#92400E] shadow-[0_6px_16px_rgba(0,0,0,0.65)] transition-transform active:scale-[0.96] disabled:opacity-80 ${
                isWinner ? 'ring-2 ring-[#FEF08A] shadow-[0_0_24px_rgba(250,204,21,0.9)] scale-[1.02]' : ''
              } ${placingChoice === card.id ? 'brightness-110 scale-[0.98]' : ''}`}
            >
              {/* Glossy Dark-Magenta Faceted Card Interior */}
              <div
                className="relative rounded-[13px] border border-[#78350F] px-1.5 py-1.5 flex flex-col items-center justify-between gap-0.5 overflow-hidden"
                style={{
                  background: 'linear-gradient(180deg, #86198F 0%, #701A75 50%, #4A044E 100%)',
                  boxShadow: 'inset 0 2px 6px rgba(244,114,182,0.38), inset 0 -4px 10px rgba(20,2,28,0.65)',
                }}
              >
                {/* Subtle Diamond Facet Gloss */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 8px, transparent 8px, transparent 16px)',
                  }}
                />

                {/* Top Crisp White Total Pot */}
                <span
                  className="relative z-10 font-mono-num text-[12px] sm:text-sm font-black text-white leading-tight tracking-tight truncate max-w-full"
                  style={{ textShadow: '0 1.5px 3px rgba(0,0,0,0.85)' }}
                >
                  {totalPool.toLocaleString()}
                </span>

                {/* Middle Row: Silver Hex Medallion (Fruits) or 3D 77 + Glowing Gold Multiplier */}
                <div className="relative z-10 flex items-center justify-center gap-0.5 sm:gap-1 min-h-[38px] sm:min-h-[42px] w-full">
                  {card.id === '777' ? (
                    <SevenEmblemSvg className="w-11 h-8 sm:w-13 sm:h-9 shrink-0" />
                  ) : (
                    <div
                      className="relative w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center shrink-0"
                      style={{
                        clipPath: 'polygon(50% 3%, 95% 26%, 95% 74%, 50% 97%, 5% 74%, 5% 26%)',
                        background: 'linear-gradient(180deg, #F8FAFC 0%, #94A3B8 55%, #475569 100%)',
                        boxShadow: '0 3px 6px rgba(0,0,0,0.65)',
                      }}
                    >
                      <div
                        className="w-[84%] h-[84%] flex items-center justify-center"
                        style={{
                          clipPath: 'polygon(50% 3%, 95% 26%, 95% 74%, 50% 97%, 5% 74%, 5% 26%)',
                          background: 'linear-gradient(180deg, #64748B 0%, #334155 100%)',
                        }}
                      >
                        {card.id === 'watermelon' ? (
                          <WatermelonIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                        ) : (
                          <PlumIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                        )}
                      </div>
                    </div>
                  )}

                  <span
                    className="font-mono-num text-lg sm:text-xl font-black italic leading-none text-[#FACC15] shrink-0"
                    style={{
                      WebkitTextStroke: '0.8px #92400E',
                      textShadow: '0 2px 6px rgba(250, 204, 21, 0.75), 0 2px 2px rgba(69, 10, 10, 0.9)',
                    }}
                  >
                    x{card.mult}
                  </span>
                </div>

                {/* Bottom Yellow Personal Stake */}
                <span
                  className={`relative z-10 font-mono-num text-[12px] sm:text-sm font-black leading-tight ${
                    myStake > 0 ? 'text-[#FEF08A]' : 'text-[#FACC15]'
                  }`}
                  style={{ textShadow: '0 1.5px 2px rgba(0,0,0,0.9)' }}
                >
                  {myStake > 0 ? myStake.toLocaleString() : '0'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Bar: User Wallet Dock + 5 Saturated Glossy Striped Poker Chips + Auto Toggle */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 pt-0.5">
        {/* Left Player Avatar, Name, Gold Coin Balance & Glowing + Wallet Button */}
        <div className="flex items-center gap-1.5 px-1.5 py-1 rounded-xl bg-[#18073A]/90 border border-[#7C3AED]/50 shadow-[0_3px_10px_rgba(0,0,0,0.5)] shrink-0 max-w-[146px] sm:max-w-[175px]">
          <img
            src={safeUserAvatar}
            alt={user.displayName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border-[1.5px] border-[#FACC15] shrink-0"
          />
          <div className="min-w-0 flex flex-col justify-center">
            <span className="text-[10px] sm:text-[11px] font-bold text-white truncate leading-tight">
              {user.displayName}
            </span>
            <div className="flex items-center gap-1 mt-0.5">
              {/* Gold Star Coin Icon */}
              <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#B45309] border border-[#FEF9C3] flex items-center justify-center text-[8px] font-black text-[#78350F] shrink-0">
                ★
              </span>
              <span
                title={`${user.coins.toLocaleString()} Royal Coins`}
                className="font-mono-num text-[10px] sm:text-[11px] font-extrabold text-white truncate leading-none"
              >
                {user.coins.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => (onOpenWallet ? onOpenWallet() : onNotify(`Balance: ${user.coins.toLocaleString()} Royal Coins`))}
                aria-label="Open Royal Coins wallet"
                className="w-4 h-4 rounded-full bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#EA580C] border border-[#FEF08A] text-white flex items-center justify-center shadow-[0_0_8px_rgba(245,158,11,0.75)] hover:scale-110 transition-transform shrink-0"
              >
                <Plus className="w-2.5 h-2.5 stroke-[3.5]" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: 5 Glossy Striped Poker Chips + Compact Auto Pill */}
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-1 pl-0.5">
          {CHIPS.map((chip) => (
            <CasinoChipButton
              key={chip.value}
              chip={chip}
              compact={inRoomMode}
              active={selectedChip === chip.value}
              onClick={() => {
                playMoveSfx();
                setSelectedChip(chip.value);
              }}
            />
          ))}

          <button
            type="button"
            onClick={() => {
              const next = !autoBetEnabled;
              setAutoBetEnabled(next);
              onNotify(next ? `Auto ${state?.bettingDurationSec || 10}s bet enabled!` : 'Auto bet paused.');
            }}
            title={`Auto repeat bet every ${state?.bettingDurationSec || 10}s`}
            aria-label="Toggle auto repeat bet"
            className={`h-8 sm:h-9 px-2 rounded-full border text-[9px] sm:text-[10px] font-black inline-flex items-center gap-0.5 shrink-0 transition-all ${
              autoBetEnabled
                ? 'bg-gradient-to-b from-[#EC4899] to-[#7E22CE] border-[#FDE047] text-white shadow-[0_0_12px_rgba(236,72,153,0.75)]'
                : 'bg-[#18073A]/90 border-[#A855F7]/45 text-[#E9D5FF] hover:border-[#FACC15]'
            }`}
          >
            {autoBetEnabled ? <Sparkles className="w-2.5 h-2.5 animate-spin" /> : <Repeat className="w-2.5 h-2.5" />}
            <span>Auto</span>
          </button>
        </div>
      </div>

      {/* ================= "GOOD LUCK / CONGRATULATIONS" RESULT MODAL ================= */}
      {settledModal && !isSpinning && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-3"
          onClick={() => setSettledModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[315px] rounded-3xl bg-gradient-to-b from-[#581C87] via-[#3B0764] to-[#1E053D] border-2 border-[#FACC15] p-4 shadow-[0_0_45px_rgba(250,204,21,0.5)] space-y-3 text-center relative"
          >
            <button
              type="button"
              onClick={() => setSettledModal(null)}
              aria-label="Close round result"
              className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            <div className="space-y-0.5 pt-0.5">
              <div
                className={`font-display text-xl font-black tracking-wide drop-shadow ${
                  settledModal.myPayout > 0
                    ? 'text-emerald-300'
                    : settledModal.myBet > 0
                      ? 'text-rose-300'
                      : 'text-[#FDE047]'
                }`}
              >
                {settledModal.myPayout > 0
                  ? `WON +${formatChipCompact(settledModal.myPayout)}!`
                  : settledModal.myBet > 0
                    ? `LOST -${formatChipCompact(settledModal.myBet)}`
                    : 'Good Luck'}
              </div>
              <div className="text-[11px] font-semibold text-[#E9D5FF]">
                Congratulations to the following · Round #{settledModal.roundNumber}
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl bg-black/35 border border-[#FACC15]/50">
              {settledModal.winningSymbol === '777' ? (
                <SevenEmblemSvg className="w-10 h-6" />
              ) : settledModal.winningSymbol === 'watermelon' ? (
                <WatermelonIcon className="w-7 h-7" />
              ) : (
                <PlumIcon className="w-7 h-7" />
              )}
              <span className="text-xs font-bold text-white uppercase">
                {settledModal.winningSymbol === '777' ? 'Lucky 77' : settledModal.winningSymbol} x{settledModal.multiplier}
              </span>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1.5 text-left pr-0.5">
              {settledModal.winners.length === 0 ? (
                <div className="text-center text-xs text-[#C4B5FD] py-3">No winners on this spin. Next round starting!</div>
              ) : (
                settledModal.winners.map((w, idx) => (
                  <div
                    key={w.userId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/30 border border-white/10"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 text-[10px] font-mono-num font-black text-[#FDE047]">{idx + 1}.</span>
                      <img
                        src={w.avatarUrl || FALLBACK_AVATAR}
                        alt={w.displayName}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover border border-[#FACC15]/60 shrink-0"
                      />
                      <span className="text-xs font-semibold text-white truncate">{w.displayName}</span>
                    </div>
                    <span className="font-mono-num text-xs font-extrabold text-emerald-300 shrink-0">
                      +{formatChipCompact(w.payout)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10 text-xs">
              <div className="p-2 rounded-xl bg-black/35">
                <div className="text-[10px] text-[#C4B5FD]">Cost</div>
                <div className="font-mono-num font-bold text-white">{formatChipCompact(settledModal.myBet)}</div>
              </div>
              <div className="p-2 rounded-xl bg-black/35">
                <div className="text-[10px] text-[#C4B5FD]">Total Win</div>
                <div
                  className={`font-mono-num font-extrabold ${
                    settledModal.myPayout > 0 ? 'text-emerald-300' : 'text-[#FDE047]'
                  }`}
                >
                  {settledModal.myPayout > 0 ? `+${formatChipCompact(settledModal.myPayout)}` : '0'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= ACTIVE PLAYERS POPOVER ================= */}
      {showPlayersModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
          onClick={() => setShowPlayersModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-gradient-to-b from-[#4C1D95] to-[#230647] border-2 border-[#FACC15]/70 p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-[#FDE047]">
                Round #{state?.roundNumber ?? 1} Players ({uniqueRoundPlayers.length})
              </h4>
              <button
                type="button"
                onClick={() => setShowPlayersModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {uniqueRoundPlayers.map((p) => (
                <div
                  key={p.userId}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/35 border border-white/10"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={p.avatarUrl || FALLBACK_AVATAR}
                      alt={p.displayName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                    <span className="text-xs font-medium text-white truncate">{p.displayName}</span>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-[#FDE047] shrink-0">
                    {formatChipCompact(p.totalBet)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= HELP / RULES MODAL ================= */}
      {showHelpModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-gradient-to-b from-[#4C1D95] to-[#230647] border-2 border-[#FACC15]/70 p-4 space-y-3 shadow-2xl text-xs text-[#E9D5FF]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-[#FDE047]">LUCK 77 Rules</h4>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>Pick a chip (10K, 100K, 300K, 500K, or 1M) and tap Watermelon, 77, or Plum during the {state?.bettingDurationSec || 10}s betting window.</li>
              <li>Tap unlimited times to stack chips on one or more options, or tap Repeat Bet to replay your previous round stake.</li>
              <li>Wheel has 10 glossy wedges: 4 Watermelon (x{settings.watermelonMultiplier}), 4 Plum (x{settings.plumMultiplier}), and 2 Lucky 77 (x{settings.sevenMultiplier}).</li>
              <li>Spins automatically at 0s and settles payouts directly to your Royal Coins wallet.</li>
            </ul>
          </div>
        </div>
      )}

      {/* ================= HISTORY MODAL ================= */}
      {showHistoryModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-gradient-to-b from-[#4C1D95] to-[#230647] border-2 border-[#FACC15]/70 p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-[#FDE047]">LUCK 77 History</h4>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {loadingHistory ? (
              <div className="py-6 text-center text-xs text-[#C4B5FD]">Loading round records...</div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                <div>
                  <div className="text-[11px] font-bold text-[#C4B5FD] mb-1">My Recent Bets</div>
                  {!historyData || historyData.myHistory.length === 0 ? (
                    <div className="text-xs text-white/50 py-2">No personal bets recorded yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {historyData.myHistory.slice(0, 12).map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-black/35 text-[11px]"
                        >
                          <span className="text-white">
                            #{b.roundNumber} · <strong className="uppercase">{b.choice === '777' ? '77' : b.choice}</strong>
                          </span>
                          <span className="font-mono-num text-[#FDE047]">
                            -{formatChipCompact(b.amount)}{' '}
                            {b.payout > 0 && (
                              <strong className="text-emerald-300">+{formatChipCompact(b.payout)}</strong>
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
        </div>
      )}
    </div>
  );
};
