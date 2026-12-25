import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  CornerUpLeft,
  HelpCircle,
  Music,
  Plus,
  VolumeX,
  X,
} from 'lucide-react';
import splashImg from '../../assets/images/greedy_lion_splash_1798111668494.jpg';
import mascotImg from '../../assets/images/greedy_lion_mascot_1798111669779.jpg';
import { AVATAR_OPTIONS, type UserProfile } from '../../shared/types';
import { emitWinBanner } from '../../services/winTicker';

export type GreedyLionFoodId =
  | 'chicken'
  | 'octopus'
  | 'fish'
  | 'steak'
  | 'grapes'
  | 'lettuce'
  | 'corn'
  | 'strawberry';

interface FoodConfig {
  id: GreedyLionFoodId;
  label: string;
  emoji: string;
  multiplier: number;
  weight: number;
  group: 'pizza' | 'salad';
  // Clockwise position percentages around the Ferris wheel box
  leftPct: number;
  topPct: number;
}

interface RankEntry {
  id: string;
  name: string;
  avatarUrl: string;
  amount: number;
  isMe?: boolean;
}

interface HistoryRecord {
  roundNumber: number;
  winnerId: GreedyLionFoodId;
  stake: number;
  earnings: number;
}

interface GreedyLionGameProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify?: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
  onBack?: () => void;
  onOpenWallet?: () => void;
  inRoomMode?: boolean;
  showSplashInitially?: boolean;
}

// Clockwise starting at 12 o'clock (exact layout from user screenshots)
const WHEEL_FOODS: FoodConfig[] = [
  { id: 'chicken', label: 'Chicken', emoji: '🍗', multiplier: 45, weight: 2, group: 'pizza', leftPct: 50, topPct: 16 },
  { id: 'octopus', label: 'Octopus', emoji: '🐙', multiplier: 25, weight: 4, group: 'pizza', leftPct: 79, topPct: 26 },
  { id: 'fish', label: 'Fish', emoji: '🐟', multiplier: 15, weight: 6, group: 'pizza', leftPct: 86, topPct: 49.5 },
  { id: 'steak', label: 'Steak', emoji: '🥩', multiplier: 10, weight: 10, group: 'pizza', leftPct: 79, topPct: 72 },
  { id: 'grapes', label: 'Grapes', emoji: '🍇', multiplier: 5, weight: 19.5, group: 'salad', leftPct: 50, topPct: 83 },
  { id: 'lettuce', label: 'Lettuce', emoji: '🥬', multiplier: 5, weight: 19.5, group: 'salad', leftPct: 21, topPct: 72 },
  { id: 'corn', label: 'Corn', emoji: '🌽', multiplier: 5, weight: 19.5, group: 'salad', leftPct: 14, topPct: 49.5 },
  { id: 'strawberry', label: 'Strawberry', emoji: '🍓', multiplier: 5, weight: 19.5, group: 'salad', leftPct: 21, topPct: 26 },
];

const FOOD_BY_ID: Record<GreedyLionFoodId, FoodConfig> = WHEEL_FOODS.reduce(
  (acc, item) => ({ ...acc, [item.id]: item }),
  {} as Record<GreedyLionFoodId, FoodConfig>
);

const CHIP_OPTIONS = [
  { value: 30_000, label: '30K' },
  { value: 150_000, label: '150K' },
  { value: 300_000, label: '300K' },
  { value: 1_500_000, label: '1.5M' },
] as const;

const BETTING_SECONDS = 20;
const SPIN_DURATION_MS = 2800;
const RESULT_SECONDS = 4;

const EMPTY_BETS: Record<GreedyLionFoodId, number> = {
  chicken: 0,
  octopus: 0,
  fish: 0,
  steak: 0,
  grapes: 0,
  lettuce: 0,
  corn: 0,
  strawberry: 0,
};

function formatCompact(n: number): string {
  if (n >= 1_000_000_000_000_000) return `${(n / 1_000_000_000_000_000).toFixed(2).replace(/\.?0+$/, '')}Q`;
  if (n >= 1_000_000_000_000) return `${(n / 1_000_000_000_000).toFixed(2).replace(/\.?0+$/, '')}T`;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

function pickWeightedWinner(): GreedyLionFoodId {
  const totalWeight = WHEEL_FOODS.reduce((sum, f) => sum + f.weight, 0);
  let r = Math.random() * totalWeight;
  for (const food of WHEEL_FOODS) {
    r -= food.weight;
    if (r <= 0) return food.id;
  }
  return 'strawberry';
}

function initialResults(): GreedyLionFoodId[] {
  return ['strawberry', 'grapes', 'grapes', 'octopus', 'steak', 'steak', 'fish', 'corn'];
}

const PEER_NAMES = ['mdhussain Kh...', 'Rakib', 'Noor', 'Yara', 'Arman', 'Zara', 'Leo'];

export const GreedyLionGame: React.FC<GreedyLionGameProps> = ({
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
  onBack,
  onOpenWallet,
  inRoomMode = true,
  showSplashInitially = true,
}) => {
  const [phase, setPhase] = useState<'splash' | 'betting' | 'spinning' | 'result'>(
    showSplashInitially ? 'splash' : 'betting'
  );
  const [loadPct, setLoadPct] = useState(14);
  const [secondsLeft, setSecondsLeft] = useState(BETTING_SECONDS);
  const [roundNumber, setRoundNumber] = useState(2155);
  const [selectedChip, setSelectedChip] = useState<number>(CHIP_OPTIONS[0].value);
  const [myBets, setMyBets] = useState<Record<GreedyLionFoodId, number>>({ ...EMPTY_BETS });
  const [lastBets, setLastBets] = useState<Record<GreedyLionFoodId, number>>({ ...EMPTY_BETS });
  const [hotFoodId, setHotFoodId] = useState<GreedyLionFoodId>('strawberry');
  const [highlightIdx, setHighlightIdx] = useState<number>(0);
  const [winnerId, setWinnerId] = useState<GreedyLionFoodId>('lettuce');
  const [results, setResults] = useState<GreedyLionFoodId[]>(() => initialResults());
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [totalWinToday, setTotalWinToday] = useState(0);
  const [roundEarnings, setRoundEarnings] = useState(0);
  const [roundStake, setRoundStake] = useState(0);
  const [roundRanking, setRoundRanking] = useState<RankEntry[]>([]);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);

  const userRef = useRef(user);
  userRef.current = user;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const myBetsRef = useRef(myBets);
  myBetsRef.current = myBets;
  const lastBetsRef = useRef(lastBets);
  lastBetsRef.current = lastBets;
  const roundNumRef = useRef(roundNumber);
  roundNumRef.current = roundNumber;
  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onAnnounceWinRef = useRef(onAnnounceWin);
  onAnnounceWinRef.current = onAnnounceWin;
  const audioCtxRef = useRef<AudioContext | null>(null);
  const autoBetTimerRef = useRef<number | null>(null);
  const spinWinnerRef = useRef<GreedyLionFoodId>('lettuce');
  const peerRoster = useMemo(() => {
    const avatars = AVATAR_OPTIONS.filter((a) => a.url !== user.avatarUrl);
    return PEER_NAMES.map((name, i) => ({
      id: `peer_${i}`,
      name,
      avatarUrl: avatars[i % Math.max(1, avatars.length)]?.url || user.avatarUrl,
    }));
  }, [user.avatarUrl]);
  const peerRosterRef = useRef(peerRoster);
  peerRosterRef.current = peerRoster;

  const [topChamp, setTopChamp] = useState<RankEntry>(() => ({
    id: 'champ_init',
    name: 'Noor',
    avatarUrl: AVATAR_OPTIONS[1]?.url || user.avatarUrl,
    amount: 3_795_000_000,
  }));

  useEffect(() => {
    return () => {
      if (autoBetTimerRef.current !== null) {
        window.clearTimeout(autoBetTimerRef.current);
      }
    };
  }, []);

  const playTone = useCallback(
    (freq: number, dur = 0.055, type: OscillatorType = 'sine', gain = 0.045) => {
      if (!soundOnRef.current || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        // Ignore audio restrictions
      }
    },
    []
  );

  // Splash loading bar -> betting
  useEffect(() => {
    if (phase !== 'splash') return;
    setLoadPct(20);
    const step = window.setInterval(() => {
      setLoadPct((prev) => {
        if (prev >= 100) {
          window.clearInterval(step);
          return 100;
        }
        return Math.min(100, prev + 16);
      });
    }, 180);
    const done = window.setTimeout(() => {
      setPhase('betting');
      setSecondsLeft(BETTING_SECONDS);
    }, 1350);
    return () => {
      window.clearInterval(step);
      window.clearTimeout(done);
    };
  }, [phase]);

  const placeSingleBet = useCallback(
    (foodId: GreedyLionFoodId, amount = selectedChip) => {
      if (phaseRef.current !== 'betting') return;
      if (userRef.current.coins < amount) {
        onNotifyRef.current?.(`Need ${formatCompact(amount)} coins to bet on ${FOOD_BY_ID[foodId].label}.`);
        return;
      }
      const nextUser = { ...userRef.current, coins: userRef.current.coins - amount };
      userRef.current = nextUser;
      onUserUpdatedRef.current(nextUser);
      setMyBets((prev) => ({ ...prev, [foodId]: prev[foodId] + amount }));
      playTone(540 + WHEEL_FOODS.findIndex((f) => f.id === foodId) * 35, 0.05, 'triangle', 0.05);
    },
    [playTone, selectedChip]
  );

  const placeGroupBet = useCallback(
    (group: 'salad' | 'pizza') => {
      if (phaseRef.current !== 'betting') return;
      const targets = WHEEL_FOODS.filter((f) => f.group === group);
      const totalNeeded = selectedChip * targets.length;
      if (userRef.current.coins < totalNeeded) {
        onNotifyRef.current?.(
          `Need ${formatCompact(totalNeeded)} coins to bet on ${group === 'salad' ? 'Salad (4 veggies)' : 'Pizza (4 feasts)'}.`
        );
        return;
      }
      const nextUser = { ...userRef.current, coins: userRef.current.coins - totalNeeded };
      userRef.current = nextUser;
      onUserUpdatedRef.current(nextUser);
      setMyBets((prev) => {
        const next = { ...prev };
        for (const item of targets) next[item.id] += selectedChip;
        return next;
      });
      playTone(group === 'salad' ? 640 : 480, 0.09, 'triangle', 0.06);
      onNotifyRef.current?.(
        `Placed ${formatCompact(selectedChip)} on each ${group === 'salad' ? 'Salad' : 'Pizza'} item!`
      );
    },
    [playTone, selectedChip]
  );

  const settleWinner = useCallback(
    (winningFoodId: GreedyLionFoodId) => {
      const cfg = FOOD_BY_ID[winningFoodId];
      const betsSnap = myBetsRef.current;
      const stake = (Object.values(betsSnap) as number[]).reduce((sum, v) => sum + v, 0);
      const earnings = betsSnap[winningFoodId] > 0 ? betsSnap[winningFoodId] * cfg.multiplier : 0;

      if (stake > 0) {
        setLastBets({ ...betsSnap });
      }
      if (earnings > 0) {
        const nextUser = { ...userRef.current, coins: userRef.current.coins + earnings };
        userRef.current = nextUser;
        onUserUpdatedRef.current(nextUser);
        setTotalWinToday((prev) => prev + earnings);
        playTone(784, 0.14, 'triangle', 0.08);
        window.setTimeout(() => playTone(1046, 0.22, 'triangle', 0.09), 110);
        onAnnounceWinRef.current?.(
          `${userRef.current.displayName} won +${formatCompact(earnings)} in Greedy Lion (${cfg.emoji} ${cfg.multiplier}×)!`
        );
      } else if (stake > 0) {
        playTone(230, 0.14, 'sawtooth', 0.04);
      }

      // Build top-3 round ranking (real user included if won coins)
      const mult = cfg.multiplier;
      const basePool = [8_250_000, 3_000_000, 2_400_000];
      const shuffledPeers = [...peerRosterRef.current].sort(() => Math.random() - 0.5);
      const ranks: RankEntry[] = shuffledPeers.slice(0, 3).map((p, idx) => ({
        id: p.id,
        name: p.name,
        avatarUrl: p.avatarUrl,
        amount: Math.round((basePool[idx] * (0.75 + Math.random() * 0.55) * Math.min(mult, 15)) / 50_000) * 50_000,
      }));
      if (earnings > 0) {
        ranks.push({
          id: userRef.current.id,
          name: userRef.current.displayName,
          avatarUrl: userRef.current.avatarUrl,
          amount: earnings,
          isMe: true,
        });
      }
      ranks.sort((a, b) => b.amount - a.amount);
      const top3 = ranks.slice(0, 3);
      if (top3.length > 0 && top3[0].amount > 0) {
        emitWinBanner({
          id: `greedylion:${roundNumRef.current}`,
          gameId: 'greedylion',
          gameName: 'Greedy Lion',
          winnerName: top3[0].name,
          winnerAvatar: top3[0].avatarUrl,
          payout: top3[0].amount,
          winners: top3.map((w) => ({
            displayName: w.name,
            avatarUrl: w.avatarUrl,
            payout: w.amount,
          })),
        });
      }
      if (top3[0]) {
        setTopChamp((prev) => (top3[0].amount >= prev.amount ? top3[0] : prev));
      }

      setWinnerId(winningFoodId);
      setRoundEarnings(earnings);
      setRoundStake(stake);
      setRoundRanking(top3);
      setResults((prev) => [winningFoodId, ...prev.slice(0, 7)]);
      setHistory((prev) => [
        { roundNumber: roundNumRef.current, winnerId: winningFoodId, stake, earnings },
        ...prev.slice(0, 29),
      ]);
      setPhase('result');
      setSecondsLeft(RESULT_SECONDS);
    },
    [playTone]
  );

  // Strict [phase]-only countdown & spinning loop so bets/room updates never stall timer
  useEffect(() => {
    if (phase === 'splash') return;

    if (phase === 'betting') {
      const endAt = Date.now() + BETTING_SECONDS * 1000;
      let handled = false;
      setSecondsLeft(BETTING_SECONDS);

      const timer = window.setInterval(() => {
        if (handled) return;
        const msLeft = endAt - Date.now();
        const nextSec = Math.max(0, Math.ceil(msLeft / 1000));
        setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));
        if (msLeft > 0) return;
        handled = true;
        window.clearInterval(timer);
        spinWinnerRef.current = pickWeightedWinner();
        setPhase('spinning');
      }, 250);
      return () => window.clearInterval(timer);
    }

    if (phase === 'spinning') {
      const targetId = spinWinnerRef.current;
      const targetIdx = Math.max(0, WHEEL_FOODS.findIndex((f) => f.id === targetId));
      const totalSteps = WHEEL_FOODS.length * 3 + ((targetIdx - highlightIdx + WHEEL_FOODS.length) % WHEEL_FOODS.length);
      let currentStep = 0;
      let active = true;
      let timeoutId: number | null = null;
      setSecondsLeft(0);

      const stepWheel = () => {
        if (!active) return;
        currentStep += 1;
        setHighlightIdx((prev) => (prev + 1) % WHEEL_FOODS.length);
        playTone(420 + (currentStep % 8) * 40, 0.035, 'square', 0.025);

        if (currentStep >= totalSteps) {
          setHighlightIdx(targetIdx);
          timeoutId = window.setTimeout(() => {
            if (active) settleWinner(targetId);
          }, 340);
          return;
        }
        const progress = currentStep / totalSteps;
        const delay = Math.round(55 + progress * progress * (SPIN_DURATION_MS / Math.max(8, totalSteps) + 95));
        timeoutId = window.setTimeout(stepWheel, delay);
      };

      timeoutId = window.setTimeout(stepWheel, 60);
      return () => {
        active = false;
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      };
    }

    if (phase === 'result') {
      const endAt = Date.now() + RESULT_SECONDS * 1000;
      let handled = false;
      setSecondsLeft(RESULT_SECONDS);

      const timer = window.setInterval(() => {
        if (handled) return;
        const msLeft = endAt - Date.now();
        const nextSec = Math.max(0, Math.ceil(msLeft / 1000));
        setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));
        if (msLeft > 0) return;
        handled = true;
        window.clearInterval(timer);

        // Next round setup
        setRoundNumber((r) => r + 1);
        setMyBets({ ...EMPTY_BETS });
        setRoundEarnings(0);
        setRoundStake(0);
        const randomHot = WHEEL_FOODS[Math.floor(Math.random() * WHEEL_FOODS.length)].id;
        setHotFoodId(randomHot);
        setPhase('betting');
        setSecondsLeft(BETTING_SECONDS);

        if (autoPlayRef.current) {
          if (autoBetTimerRef.current !== null) window.clearTimeout(autoBetTimerRef.current);
          autoBetTimerRef.current = window.setTimeout(() => {
            autoBetTimerRef.current = null;
            if (phaseRef.current !== 'betting') return;
            const saved = lastBetsRef.current;
            const entries = (Object.keys(saved) as GreedyLionFoodId[]).filter((k) => saved[k] > 0);
            const needed = entries.reduce((sum, k) => sum + saved[k], 0);
            if (needed > 0 && userRef.current.coins >= needed) {
              const nextUser = { ...userRef.current, coins: userRef.current.coins - needed };
              userRef.current = nextUser;
              onUserUpdatedRef.current(nextUser);
              setMyBets({ ...saved });
            }
          }, 90);
        }
      }, 250);
      return () => window.clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Splash Screen (Matching Screenshot 1)
  if (phase === 'splash') {
    return (
      <div
        onClick={() => {
          setPhase('betting');
          setSecondsLeft(BETTING_SECONDS);
        }}
        className={`relative w-full ${
          inRoomMode ? 'h-full' : 'min-h-[540px]'
        } rounded-[18px] overflow-hidden select-none cursor-pointer bg-[#23A3D9]`}
      >
        <img
          src={splashImg}
          alt="Greedy Lion"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/35" />

        {onBack && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full bg-black/45 border border-white/30 text-[11px] font-bold text-white"
          >
            Back
          </button>
        )}

        <div className="relative z-10 h-full flex flex-col items-center justify-end pb-9 px-6">
          <div className="flex flex-col items-center mb-5 -rotate-1">
            <span
              className="font-display text-5xl sm:text-6xl font-black tracking-wide leading-[0.88]"
              style={{
                background: 'linear-gradient(180deg, #FFF066 0%, #FFB703 65%, #E85D04 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 3px 0 #5A189A) drop-shadow(0 8px 16px rgba(0,0,0,0.55))',
              }}
            >
              Greedy
            </span>
            <span
              className="font-display text-4xl sm:text-5xl font-black tracking-wide leading-[0.95] mt-0.5"
              style={{
                background: 'linear-gradient(180deg, #FFFFFF 0%, #FFF3B0 85%, #F59E0B 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 3px 0 #6B21A8) drop-shadow(0 8px 14px rgba(0,0,0,0.55))',
              }}
            >
              Lion
            </span>
          </div>

          <div className="w-full max-w-[260px] h-3 rounded-full bg-black/45 border border-white/35 overflow-hidden p-[1px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#7DD3FC] transition-all duration-150"
              style={{ width: `${Math.max(10, loadPct)}%` }}
            />
          </div>
          <span className="mt-1.5 text-[10px] font-bold text-white drop-shadow">
            Tap to play · {loadPct}%
          </span>
        </div>
      </div>
    );
  }

  const totalCurrentStake = (Object.values(myBets) as number[]).reduce((a, b) => a + b, 0);
  const winningFood = FOOD_BY_ID[winnerId];
  const rank2 = roundRanking[1];
  const rank1 = roundRanking[0];
  const rank3 = roundRanking[2];

  return (
    <div
      className={`relative flex flex-col w-full ${
        inRoomMode ? 'h-full' : 'min-h-[580px]'
      } rounded-[18px] overflow-hidden select-none text-white`}
      style={{
        background: 'linear-gradient(180deg, #189AD3 0%, #48BCE6 58%, #85DAF4 100%)',
      }}
    >
      {/* Ferris Wheel Arena (Top controls float in open sky corners for max wheel height) */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-1 pt-1 pb-0.5 overflow-hidden">
        {/* Top Sky Controls (Back · round:2155 · Music · Help) */}
        <div className="pointer-events-none absolute top-1.5 inset-x-2 z-30 flex items-start justify-between">
          <div className="pointer-events-auto flex flex-col items-start gap-0.5">
            <button
              type="button"
              onClick={() => onBack?.()}
              aria-label="Back to games"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/45 flex items-center justify-center shadow"
            >
              <CornerUpLeft className="w-4 h-4 text-white" />
            </button>
            <span className="text-[10px] font-mono-num font-bold text-[#0D2B3E] drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
              round:{roundNumber}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              aria-label="Toggle music"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/45 flex items-center justify-center shadow"
            >
              {soundOn ? <Music className="w-3.5 h-3.5 text-white" /> : <VolumeX className="w-3.5 h-3.5 text-rose-200" />}
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Game rules"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/35 hover:bg-black/50 border border-white/45 flex items-center justify-center shadow"
            >
              <HelpCircle className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        {/* Soft puffy sky clouds */}
        <div className="pointer-events-none absolute top-7 left-6 w-20 h-6 rounded-full bg-white/40 blur-[2px]" />
        <div className="pointer-events-none absolute top-11 right-4 w-24 h-7 rounded-full bg-white/35 blur-[2px]" />

        <div className="relative h-full max-h-[410px] aspect-[1/1.02] max-w-full flex items-center justify-center">
          {/* Golden Ferris wheel ring & spokes + A-frame legs */}
          <svg
            viewBox="0 0 320 320"
            className="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            {/* A-frame golden legs reaching down to red stage */}
            <polygon points="140,160 156,160 98,318 70,318" fill="#E39D28" stroke="#9B5B0B" strokeWidth="3" />
            <polygon points="164,160 180,160 250,318 222,318" fill="#E39D28" stroke="#9B5B0B" strokeWidth="3" />
            {/* Main Wheel Ring */}
            <circle cx="160" cy="160" r="106" fill="none" stroke="#F4C44E" strokeWidth="10" />
            <circle cx="160" cy="160" r="106" fill="none" stroke="#9B5B0B" strokeWidth="2" />
            {/* 8 Golden Spokes */}
            {WHEEL_FOODS.map((_, i) => {
              const angle = ((i * 45 - 90) * Math.PI) / 180;
              const x2 = 160 + Math.cos(angle) * 106;
              const y2 = 160 + Math.sin(angle) * 106;
              return <line key={i} x1="160" y1="160" x2={x2} y2={y2} stroke="#DF9F2B" strokeWidth="5.5" />;
            })}
          </svg>

          {/* Center Lion Hub + Golden Timer */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-[88px] h-[88px] sm:w-[100px] sm:h-[100px] rounded-full bg-gradient-to-b from-[#FDE68A] to-[#D97706] p-[4px] shadow-[0_6px_18px_rgba(0,0,0,0.38)]">
              <img
                src={mascotImg}
                alt="Greedy Lion"
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover object-top border-2 border-white/75"
              />
            </div>
            <div className="-mt-4 relative z-20 min-w-[38px] h-[29px] px-2.5 rounded-lg bg-gradient-to-b from-[#FFF3A1] via-[#FACC15] to-[#D97706] border-2 border-[#7C2D12] shadow-[0_3px_8px_rgba(0,0,0,0.45)] flex items-center justify-center">
              <span className="font-mono-num text-base font-black text-[#451A03] leading-none">
                {phase === 'spinning' ? '•' : secondsLeft}
              </span>
            </div>
          </div>

          {/* 8 Interactive Ferris Gondola Pods */}
          {WHEEL_FOODS.map((food, idx) => {
            const betAmt = myBets[food.id];
            const isHighlighted = phase === 'spinning' && highlightIdx === idx;
            const isWinnerPod = phase === 'result' && winnerId === food.id;
            const isHot = hotFoodId === food.id;
            const showHandHint = phase === 'betting' && totalCurrentStake === 0 && food.id === 'chicken';

            return (
              <button
                key={food.id}
                type="button"
                disabled={phase !== 'betting'}
                onClick={() => placeSingleBet(food.id)}
                style={{ left: `${food.leftPct}%`, top: `${food.topPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[78px] sm:w-[88px] flex flex-col items-center transition-transform active:scale-95 ${
                  isHighlighted || isWinnerPod ? 'scale-110 z-30' : ''
                }`}
              >
                {/* Floating Food + Multiplier */}
                <div className="relative flex items-center justify-center -mb-2 z-10 pointer-events-none">
                  <span className="text-[33px] sm:text-[38px] leading-none drop-shadow-[0_3px_5px_rgba(0,0,0,0.48)]">
                    {food.emoji}
                  </span>
                  <span
                    className="ml-0.5 font-display text-[12px] sm:text-[13px] font-black italic text-[#FDE047]"
                    style={{
                      WebkitTextStroke: '0.9px #451A03',
                      textShadow: '0 1px 3px rgba(0,0,0,0.75)',
                    }}
                  >
                    ×{food.multiplier}
                  </span>
                  {isHot && (
                    <span className="absolute -top-2 -right-3 px-1 py-[0.5px] rounded bg-gradient-to-b from-[#FF5A36] to-[#C81E1E] border border-[#FEF08A] text-[7.5px] font-black text-white leading-none shadow">
                      HOT
                    </span>
                  )}
                </div>

                {/* Arabian Gondola Dome Base + Readable Bet Bar */}
                <div
                  className={`relative w-full rounded-t-[14px] rounded-b-[6px] border-2 px-1 pt-1.5 pb-[3px] flex flex-col items-center shadow-[0_3px_7px_rgba(0,0,0,0.38)] ${
                    isHighlighted || isWinnerPod
                      ? 'bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] border-white shadow-[0_0_16px_rgba(254,240,138,0.95)]'
                      : betAmt > 0
                        ? 'bg-gradient-to-b from-[#FB7185] to-[#E11D48] border-[#FFE4E6]'
                        : 'bg-gradient-to-b from-[#FFF7DB] to-[#F1D599] border-[#9A5B13]'
                  }`}
                >
                  <div
                    className={`w-full h-[17px] rounded-sm border flex items-center justify-center gap-1 px-1 ${
                      betAmt > 0
                        ? 'bg-[#450A0A] border-[#FDE047]'
                        : 'bg-[#5A2D0F] border-[#E0AC48]'
                    }`}
                  >
                    {betAmt > 0 ? (
                      <span className="text-[10.5px] sm:text-[11px] font-mono-num font-black text-[#FEF08A] leading-none tracking-tight whitespace-nowrap drop-shadow">
                        {formatCompact(betAmt)}
                      </span>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FACC15]/85 shrink-0" />
                        <span className="text-[9.5px] font-mono-num font-bold text-[#FDE68A]/90 leading-none">
                          0
                        </span>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FACC15]/85 shrink-0" />
                      </>
                    )}
                  </div>
                </div>

                {showHandHint && (
                  <span className="pointer-events-none absolute -bottom-3 -right-1 text-base animate-bounce drop-shadow">
                    👆
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Salad & Pizza Combo Buttons flanking bottom corners (always unclipped) */}
        <button
          type="button"
          disabled={phase !== 'betting'}
          onClick={() => placeGroupBet('salad')}
          title="Bet on all 4 Salad items (Strawberry, Corn, Lettuce, Grapes)"
          className="absolute bottom-1 left-2 z-30 flex flex-col items-center active:scale-95 disabled:opacity-60"
        >
          <span className="text-[31px] sm:text-[34px] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">🥗</span>
          <span className="-mt-1 px-2.5 py-[1px] rounded-md bg-[#7F1D1D] border border-[#FDE047]/90 text-[10px] font-black text-[#FEF08A] shadow">
            salad
          </span>
        </button>

        <button
          type="button"
          disabled={phase !== 'betting'}
          onClick={() => placeGroupBet('pizza')}
          title="Bet on all 4 Pizza items (Chicken, Octopus, Fish, Steak)"
          className="absolute bottom-1 right-2 z-30 flex flex-col items-center active:scale-95 disabled:opacity-60"
        >
          <span className="text-[31px] sm:text-[34px] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">🍕</span>
          <span className="-mt-1 px-2.5 py-[1px] rounded-md bg-[#7F1D1D] border border-[#FDE047]/90 text-[10px] font-black text-[#FEF08A] shadow">
            pizza
          </span>
        </button>
      </div>

      {/* Red Arcade Stage Panel (compact so Ferris wheel gets max screen height) */}
      <div className="shrink-0 relative z-20 px-2 pb-1.5 pt-1 bg-gradient-to-b from-[#E8523A] to-[#D43326] border-t-2 border-[#FDE68A]/80 space-y-1">
        {/* Top Winner + MyHistory Cream Bar */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setRankingOpen(true)}
            className="flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-xl bg-gradient-to-b from-[#FFF9E6] to-[#F7E6BC] border border-[#D49B3B] shadow-inner text-left active:scale-[0.98]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <img
                src={topChamp.avatarUrl}
                alt={topChamp.name}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-md object-cover border border-[#B45309] shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-[9px] font-bold text-[#78350F] truncate">👑 {topChamp.name}</div>
                <div className="text-[10px] font-mono-num font-black text-[#451A03] truncate">
                  ⭐ {topChamp.amount.toLocaleString()}
                </div>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#92400E] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="flex items-center justify-between gap-1.5 px-2.5 py-0.5 rounded-xl bg-gradient-to-b from-[#FFF9E6] to-[#F7E6BC] border border-[#D49B3B] shadow-inner active:scale-[0.98]"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-base leading-none">📝</span>
              <span className="text-xs font-extrabold text-[#5C2B0E]">MyHistory</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#92400E] shrink-0" />
          </button>
        </div>

        {/* Result History Ribbon (Chocolate-brown bar with NEW label) */}
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-xl bg-[#4E2318] border border-[#8C4527]">
          <span className="text-[10px] font-extrabold text-[#FCD34D] shrink-0">result</span>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {results.slice(0, 8).map((foodId, idx) => {
              const f = FOOD_BY_ID[foodId];
              return (
                <div key={`${roundNumber}_${idx}_${foodId}`} className="relative shrink-0 pt-1">
                  {idx === 0 && (
                    <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 px-1 rounded bg-[#22C55E] text-[6px] font-black text-white leading-tight z-10">
                      NEW
                    </span>
                  )}
                  <span className="w-6 h-6 rounded-full bg-[#FFF7E6] border border-[#D99B38] flex items-center justify-center text-[13px] shadow">
                    {f.emoji}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4 Arabian Arch Chip Selector Buttons */}
        <div className="grid grid-cols-4 gap-1.5 px-0.5">
          {CHIP_OPTIONS.map((chip) => {
            const active = selectedChip === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setSelectedChip(chip.value);
                  playTone(460, 0.04, 'sine', 0.04);
                }}
                className={`relative h-[34px] rounded-t-[16px] rounded-b-md border-2 flex flex-col items-center justify-center transition-all active:scale-95 ${
                  active
                    ? 'bg-gradient-to-b from-[#FDE68A] via-[#D99B26] to-[#9A5B13] border-[#FFFBEB] shadow-[0_0_12px_rgba(253,224,71,0.7)] -translate-y-0.5'
                    : 'bg-gradient-to-b from-[#BE6373] to-[#8B3347] border-[#F2A6B3]/65 opacity-90'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-[#FACC15] border border-[#78350F] flex items-center justify-center text-[6.5px] font-black text-[#451A03] leading-none">
                  ★
                </span>
                <span className="font-mono-num text-[10px] font-black text-white drop-shadow leading-none mt-0.5">
                  {chip.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom Player Wallet · Total Win Today · Auto Play (strictly single-line) */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={user.avatarUrl}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-cover border border-[#FDE047] shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <div className="text-[9.5px] font-bold text-white truncate max-w-[92px]">{user.displayName}</div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-black/45 border border-[#FDE047]/60 text-[10px] font-mono-num font-black text-[#FEF08A] whitespace-nowrap">
                  ★ {formatCompact(user.coins)}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenWallet?.()}
                  aria-label="Add coins"
                  className="w-4 h-4 rounded-full bg-gradient-to-b from-[#4ADE80] to-[#15803D] border border-white/80 flex items-center justify-center shrink-0"
                >
                  <Plus className="w-3 h-3 text-white stroke-[3]" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center leading-tight shrink-0">
            <span className="text-[8px] font-bold text-[#FEF08A]">Total win today:</span>
            <span className="mt-0.5 min-w-[60px] px-2 py-[1px] rounded-full bg-[#FFF7E6] border border-[#C98A2E] text-center font-mono-num text-[10px] font-black text-[#5C2B0E] whitespace-nowrap">
              ★ {formatCompact(totalWinToday)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !autoPlay;
              setAutoPlay(next);
              onNotifyRef.current?.(next ? 'Auto Play ON' : 'Auto Play OFF');
            }}
            className={`shrink-0 px-3 py-1.5 rounded-full border-2 font-display text-xs font-black tracking-wide shadow-[0_3px_0_#14532D] active:translate-y-[1px] transition whitespace-nowrap ${
              autoPlay
                ? 'bg-gradient-to-b from-[#FEF08A] to-[#EAB308] border-white text-[#451A03]'
                : 'bg-gradient-to-b from-[#A3E635] via-[#65A30D] to-[#3F6212] border-[#ECFCCB] text-white drop-shadow'
            }`}
          >
            {autoPlay ? 'Auto ON' : 'Auto Play'}
          </button>
        </div>
      </div>

      {/* Round Result Curtain Stage Overlay (Exact Match to Screenshot 4 — 4s) */}
      {phase === 'result' && (
        <div className="absolute inset-x-0 bottom-[52px] z-40 rounded-t-3xl overflow-hidden border-t-2 border-[#FDE047] shadow-[0_-10px_30px_rgba(0,0,0,0.65)]">
          {/* Curtain Backdrop + Sunburst */}
          <div
            className="relative px-3 pt-2.5 pb-3 flex flex-col items-center"
            style={{
              background:
                'radial-gradient(circle at 50% 24%, #FDE047 0%, #F59E0B 16%, #991B1B 48%, #450A0A 100%)',
            }}
          >
            <span className="absolute top-2 right-3 text-xs font-mono-num font-black text-[#FEF08A]">
              ({secondsLeft}s)
            </span>

            {/* Spotlight winning icon + Lion mascot */}
            <div className="w-full flex items-end justify-center gap-2 relative">
              <img
                src={mascotImg}
                alt="Greedy Lion"
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full object-cover object-top border-2 border-[#FDE047] shadow-lg shrink-0"
              />
              <div className="flex-1 flex flex-col items-center text-center">
                <span className="text-[44px] sm:text-[52px] leading-none drop-shadow-[0_4px_14px_rgba(253,224,71,0.9)]">
                  {winningFood.emoji}
                </span>
                <div className="mt-1 px-2.5 py-1 rounded-xl bg-[#4C1D95]/80 border border-[#FDE047]/70 text-[10.5px] font-bold text-white leading-snug shadow">
                  <div className="text-[#FEF08A] font-black">Round {roundNumber}&apos;s Result: {winningFood.label} (×{winningFood.multiplier})</div>
                  <div>This Round Earnings: <span className="font-mono-num text-[#86EFAC] font-black">★ {roundEarnings.toLocaleString()}</span></div>
                  <div>This Round Bets: <span className="font-mono-num text-[#FDE047] font-black">★ {roundStake.toLocaleString()}</span></div>
                </div>
              </div>
            </div>

            {/* Marquee divider */}
            <div className="w-full h-2 mt-2 rounded-full bg-[#7C2D12] border border-[#FDE047] flex items-center justify-around px-1">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#FEF9C3]" />
              ))}
            </div>

            {/* This Round Ranking Top 3 Podium */}
            <div className="mt-1.5 text-[10px] font-bold text-[#FEF08A]">This Round Ranking:</div>
            <div className="mt-1 w-full flex items-end justify-center gap-3 px-2">
              {rank2 && (
                <div className="flex flex-col items-center w-[76px]">
                  <span className="text-[11px]">🥈</span>
                  <img src={rank2.avatarUrl} alt={rank2.name} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover border-2 border-[#CBD5E1]" />
                  <span className="mt-0.5 px-1.5 py-[0.5px] rounded bg-[#CBD5E1] text-[8px] font-black text-[#0F172A] truncate max-w-full">
                    {rank2.name}
                  </span>
                  <span className="text-[9px] font-mono-num font-black text-[#FEF08A]">★ {formatCompact(rank2.amount)}</span>
                </div>
              )}
              {rank1 && (
                <div className="flex flex-col items-center w-[86px] -mt-2">
                  <span className="text-sm">👑</span>
                  <img src={rank1.avatarUrl} alt={rank1.name} referrerPolicy="no-referrer" className="w-11 h-11 rounded-full object-cover border-2 border-[#FDE047] shadow-[0_0_12px_rgba(253,224,71,0.85)]" />
                  <span className="mt-0.5 px-1.5 py-[0.5px] rounded bg-[#FDE047] text-[8.5px] font-black text-[#451A03] truncate max-w-full">
                    {rank1.name}
                  </span>
                  <span className="text-[9.5px] font-mono-num font-black text-[#FEF08A]">★ {formatCompact(rank1.amount)}</span>
                </div>
              )}
              {rank3 && (
                <div className="flex flex-col items-center w-[76px]">
                  <span className="text-[11px]">🥉</span>
                  <img src={rank3.avatarUrl} alt={rank3.name} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover border-2 border-[#FDBA74]" />
                  <span className="mt-0.5 px-1.5 py-[0.5px] rounded bg-[#FDBA74] text-[8px] font-black text-[#451A03] truncate max-w-full">
                    {rank3.name}
                  </span>
                  <span className="text-[9px] font-mono-num font-black text-[#FEF08A]">★ {formatCompact(rank3.amount)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[310px] rounded-2xl bg-[#FFF8E6] border-2 border-[#D97706] p-4 text-[#451A03] space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black">Greedy Lion Rules</span>
              <button type="button" onClick={() => setRulesOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[11px] leading-snug">
              Pick any food gondola during the 20s countdown. Tap <strong>salad</strong> to bet all 4 fruits/veggies at once, or <strong>pizza</strong> for all 4 meat/seafood items.
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {WHEEL_FOODS.map((f) => (
                <div key={f.id} className="flex items-center justify-between px-2 py-1 rounded bg-[#FDE68A]/60 border border-[#D97706]/30">
                  <span>{f.emoji} {f.label}</span>
                  <span className="font-mono-num font-black text-[#B45309]">×{f.multiplier}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MyHistory Modal */}
      {historyOpen && (
        <div
          className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[310px] rounded-2xl bg-[#FFF8E6] border-2 border-[#D97706] p-4 text-[#451A03] space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black">MyHistory</span>
              <button type="button" onClick={() => setHistoryOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 text-[11px]">
              {history.length === 0 ? (
                <div className="text-center py-6 text-[#92400E]">Play a round to see your history.</div>
              ) : (
                history.map((h) => (
                  <div
                    key={h.roundNumber}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#D97706]/30"
                  >
                    <span className="font-bold">#{h.roundNumber}</span>
                    <span>{FOOD_BY_ID[h.winnerId].emoji} ×{FOOD_BY_ID[h.winnerId].multiplier}</span>
                    <span className={`font-mono-num font-black ${h.earnings > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {h.stake === 0 ? '—' : h.earnings > 0 ? `+${formatCompact(h.earnings)}` : `-${formatCompact(h.stake)}`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Winner Ranking Modal */}
      {rankingOpen && (
        <div
          className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setRankingOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl bg-[#FFF8E6] border-2 border-[#D97706] p-4 text-[#451A03] space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black">Top Round Winners</span>
              <button type="button" onClick={() => setRankingOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-1.5 text-xs">
              {(roundRanking.length > 0 ? roundRanking : [topChamp]).map((entry, idx) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#D97706]/30"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-black text-[#B45309]">#{idx + 1}</span>
                    <img src={entry.avatarUrl} alt={entry.name} referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover border border-[#D97706]" />
                    <span className="font-bold truncate">{entry.name}</span>
                  </div>
                  <span className="font-mono-num font-black text-[#15803D]">★ {formatCompact(entry.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
