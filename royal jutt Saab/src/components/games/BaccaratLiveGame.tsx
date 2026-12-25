import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronUp,
  Coins,
  HelpCircle,
  Menu,
  Plus,
  RotateCw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AVATAR_OPTIONS, type UserProfile } from '../../shared/types';
import { emitWinBanner } from '../../services/winTicker';

export type BaccaratBetKey =
  | 'tie'
  | 'player'
  | 'player_pair'
  | 'banker_pair'
  | 'pair'
  | 'banker';

type SuitKey = 'spades' | 'hearts' | 'diamonds' | 'clubs';
type RankKey = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface PlayingCard {
  rank: RankKey;
  suit: SuitKey;
  value: number;
}

interface ChipDot {
  id: string;
  chip: number;
  xPct: number;
  yPct: number;
  isMine: boolean;
}

interface RoundRecord {
  roundNumber: number;
  winner: 'player' | 'banker' | 'tie';
  playerPoints: number;
  bankerPoints: number;
  playerPair: boolean;
  bankerPair: boolean;
  payout: number;
  stake: number;
}

interface RoundWinnerItem {
  id: string;
  name: string;
  amount: number;
  isMe?: boolean;
  lost?: boolean;
}

interface BaccaratLiveGameProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify?: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
  onBack?: () => void;
  onOpenWallet?: () => void;
  inRoomMode?: boolean;
  showSplashInitially?: boolean;
}

const BET_CHIPS = [
  { value: 30_000, label: '30K', outer: 'from-[#22C55E] to-[#15803D]', ring: '#4ADE80', inner: 'bg-[#166534]' },
  { value: 150_000, label: '150K', outer: 'from-[#3B82F6] to-[#1D4ED8]', ring: '#60A5FA', inner: 'bg-[#1E3A8A]' },
  { value: 300_000, label: '300K', outer: 'from-[#A855F7] to-[#6B21A8]', ring: '#C084FC', inner: 'bg-[#581C87]' },
  { value: 1_500_000, label: '1.5M', outer: 'from-[#EF4444] to-[#991B1B]', ring: '#F87171', inner: 'bg-[#7F1D1D]' },
] as const;

const BET_PAYOUTS: Record<BaccaratBetKey, number> = {
  tie: 9,
  player: 2,
  player_pair: 11,
  banker_pair: 11,
  pair: 6,
  banker: 1.95,
};

const BET_LABELS: Record<BaccaratBetKey, string> = {
  tie: 'TIE',
  player: 'PLAYER',
  player_pair: 'PLAYER PAIR',
  banker_pair: 'BANKER PAIR',
  pair: 'PAIR',
  banker: 'BANKER',
};

const SUIT_META: Record<SuitKey, { symbol: string; red: boolean }> = {
  spades: { symbol: '♠', red: false },
  hearts: { symbol: '♥', red: true },
  diamonds: { symbol: '♦', red: true },
  clubs: { symbol: '♣', red: false },
};

const SUITS: SuitKey[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: RankKey[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const BETTING_SECONDS = 15;
const SETTLING_SECONDS = 6;
const EMPTY_BETS: Record<BaccaratBetKey, number> = {
  tie: 0,
  player: 0,
  player_pair: 0,
  banker_pair: 0,
  pair: 0,
  banker: 0,
};

function cardValue(rank: RankKey): number {
  if (rank === 'A') return 1;
  if (rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return 0;
  return Number(rank);
}

function createShoe(decks = 6): PlayingCard[] {
  const shoe: PlayingCard[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        shoe.push({ rank, suit, value: cardValue(rank) });
      }
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shoe[i];
    shoe[i] = shoe[j];
    shoe[j] = tmp;
  }
  return shoe;
}

function handPoints(cards: PlayingCard[]): number {
  return cards.reduce((sum, c) => sum + c.value, 0) % 10;
}

function dealBaccaratRound(shoe: PlayingCard[]): {
  playerCards: PlayingCard[];
  bankerCards: PlayingCard[];
  playerPoints: number;
  bankerPoints: number;
  winner: 'player' | 'banker' | 'tie';
  playerPair: boolean;
  bankerPair: boolean;
  remainingShoe: PlayingCard[];
} {
  let working = shoe.length < 20 ? createShoe(6) : [...shoe];
  const draw = (): PlayingCard => working.pop() || { rank: 'A', suit: 'spades', value: 1 };

  const playerCards = [draw(), draw()];
  const bankerCards = [draw(), draw()];

  const pInit = handPoints(playerCards);
  const bInit = handPoints(bankerCards);

  const natural = pInit >= 8 || bInit >= 8;
  if (!natural) {
    let playerThirdVal: number | null = null;
    if (pInit <= 5) {
      const p3 = draw();
      playerCards.push(p3);
      playerThirdVal = p3.value;
    }

    if (playerThirdVal === null) {
      if (bInit <= 5) bankerCards.push(draw());
    } else {
      const shouldBankerDraw =
        bInit <= 2 ||
        (bInit === 3 && playerThirdVal !== 8) ||
        (bInit === 4 && playerThirdVal >= 2 && playerThirdVal <= 7) ||
        (bInit === 5 && playerThirdVal >= 4 && playerThirdVal <= 7) ||
        (bInit === 6 && (playerThirdVal === 6 || playerThirdVal === 7));
      if (shouldBankerDraw) bankerCards.push(draw());
    }
  }

  const playerPoints = handPoints(playerCards);
  const bankerPoints = handPoints(bankerCards);
  const winner: 'player' | 'banker' | 'tie' =
    playerPoints > bankerPoints ? 'player' : bankerPoints > playerPoints ? 'banker' : 'tie';
  const playerPair = playerCards[0].rank === playerCards[1].rank;
  const bankerPair = bankerCards[0].rank === bankerCards[1].rank;

  return {
    playerCards,
    bankerCards,
    playerPoints,
    bankerPoints,
    winner,
    playerPair,
    bankerPair,
    remainingShoe: working,
  };
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${Number.isInteger(v) ? v : v.toFixed(1)}K`;
  }
  return n.toLocaleString();
}

function chipStyleForValue(value: number) {
  if (value >= 1_500_000) return BET_CHIPS[3];
  if (value >= 300_000) return BET_CHIPS[2];
  if (value >= 150_000) return BET_CHIPS[1];
  return BET_CHIPS[0];
}

function initialBeads(): RoundRecord[] {
  const sample: Array<'player' | 'banker' | 'tie'> = [
    'banker', 'banker', 'player', 'banker', 'player', 'player',
    'player', 'player', 'player', 'tie', 'player', 'player', 'player',
  ];
  return sample.map((winner, i) => ({
    roundNumber: i + 1,
    winner,
    playerPoints: winner === 'player' ? 8 : winner === 'tie' ? 8 : 5,
    bankerPoints: winner === 'banker' ? 9 : winner === 'tie' ? 8 : 6,
    playerPair: false,
    bankerPair: false,
    payout: 0,
    stake: 0,
  }));
}

const CasinoCardFace: React.FC<{ card: PlayingCard; compact?: boolean; sideways?: boolean }> = ({
  card,
  compact = false,
  sideways = false,
}) => {
  const meta = SUIT_META[card.suit];
  return (
    <div
      className={`relative rounded-[4px] bg-gradient-to-b from-white via-[#FFFDF7] to-[#EAEAEA] border border-black/25 shadow-[0_2px_6px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between leading-none select-none shrink-0 ${
        compact ? 'w-[28px] h-[40px] sm:w-[34px] sm:h-[48px] p-[2px]' : 'w-[34px] h-[48px] p-1'
      } ${sideways ? '-rotate-90 mx-1' : ''}`}
    >
      <span className={`self-start font-black text-[9px] sm:text-[10px] ${meta.red ? 'text-[#DC2626]' : 'text-[#111827]'}`}>
        {card.rank}
      </span>
      <span className={`text-sm sm:text-base ${meta.red ? 'text-[#DC2626]' : 'text-[#111827]'}`}>
        {meta.symbol}
      </span>
      <span className="h-[6px]" />
    </div>
  );
};

const CasinoCardBack: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`rounded-[4px] bg-gradient-to-br from-[#F3E9C0] via-[#C6A24B] to-[#6E561C] border border-[#FFF5C3] p-[2px] shadow-[0_2px_6px_rgba(0,0,0,0.5)] shrink-0 ${
      compact ? 'w-[28px] h-[40px] sm:w-[34px] sm:h-[48px]' : 'w-[34px] h-[48px]'
    }`}
  >
    <div
      className="w-full h-full rounded-[2px]"
      style={{
        backgroundImage:
          'repeating-linear-gradient(45deg, #2D5A27 0px, #2D5A27 3px, #C7B26B 3px, #C7B26B 5px)',
      }}
    />
  </div>
);

const ScatteredChip: React.FC<{ dot: ChipDot }> = ({ dot }) => {
  const palette = chipStyleForValue(dot.chip);
  return (
    <span
      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] rounded-full bg-gradient-to-b ${palette.outer} border-[2px] border-dashed border-white shadow-[0_2px_5px_rgba(0,0,0,0.55)] flex items-center justify-center z-10`}
      style={{ left: `${dot.xPct}%`, top: `${dot.yPct}%` }}
    >
      <span className={`w-[10px] h-[10px] sm:w-[11px] sm:h-[11px] rounded-full ${palette.inner} border border-white/70`} />
    </span>
  );
};

export const BaccaratLiveGame: React.FC<BaccaratLiveGameProps> = ({
  user,
  onUserUpdated,
  onNotify,
  onAnnounceWin,
  onBack,
  onOpenWallet,
  inRoomMode = false,
  showSplashInitially = true,
}) => {
  const [phase, setPhase] = useState<'splash' | 'betting' | 'settling'>(
    showSplashInitially ? 'splash' : 'betting'
  );
  const [loadPct, setLoadPct] = useState(12);
  const [secondsLeft, setSecondsLeft] = useState(BETTING_SECONDS);
  const [selectedChip, setSelectedChip] = useState<number>(BET_CHIPS[0].value);
  const [autoBet, setAutoBet] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [shoeCards, setShoeCards] = useState<PlayingCard[]>(() => createShoe(6).slice(0, 219));
  const [roundNumber, setRoundNumber] = useState(14);
  const [myBets, setMyBets] = useState<Record<BaccaratBetKey, number>>({ ...EMPTY_BETS });
  const [lastBets, setLastBets] = useState<Record<BaccaratBetKey, number>>({ ...EMPTY_BETS });
  const [chipsOnPad, setChipsOnPad] = useState<Record<BaccaratBetKey, ChipDot[]>>({
    tie: [],
    player: [],
    player_pair: [],
    banker_pair: [],
    pair: [],
    banker: [],
  });
  const [playerCards, setPlayerCards] = useState<PlayingCard[]>([]);
  const [bankerCards, setBankerCards] = useState<PlayingCard[]>([]);
  const [playerPoints, setPlayerPoints] = useState<number | null>(null);
  const [bankerPoints, setBankerPoints] = useState<number | null>(null);
  const [lastWinner, setLastWinner] = useState<'player' | 'banker' | 'tie' | null>(null);
  const [winningPads, setWinningPads] = useState<Set<BaccaratBetKey>>(new Set());
  const [lastPayout, setLastPayout] = useState<number>(0);
  const [lastStake, setLastStake] = useState<number>(0);
  const [lastPairHit, setLastPairHit] = useState<{ playerPair: boolean; bankerPair: boolean }>({
    playerPair: false,
    bankerPair: false,
  });
  const [roundWinners, setRoundWinners] = useState<RoundWinnerItem[]>([]);
  const [seatPayouts, setSeatPayouts] = useState<Record<string, number>>({});
  const [beads, setBeads] = useState<RoundRecord[]>(() => initialBeads());

  // Table peer avatars (real user first, then 5 table seats)
  const peerAvatars = useMemo(() => {
    const others = AVATAR_OPTIONS.filter((a) => a.url !== user.avatarUrl).slice(0, 5);
    return [
      { id: user.id, name: user.displayName, url: user.avatarUrl, isMe: true },
      ...others.map((o, i) => ({ id: `seat_${i}`, name: o.label, url: o.url, isMe: false })),
    ];
  }, [user.id, user.displayName, user.avatarUrl]);

  const userRef = useRef(user);
  userRef.current = user;
  const myBetsRef = useRef(myBets);
  myBetsRef.current = myBets;
  const lastBetsRef = useRef(lastBets);
  lastBetsRef.current = lastBets;
  const shoeRef = useRef(shoeCards);
  shoeRef.current = shoeCards;
  const autoBetRef = useRef(autoBet);
  autoBetRef.current = autoBet;
  const roundNumRef = useRef(roundNumber);
  roundNumRef.current = roundNumber;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onAnnounceWinRef = useRef(onAnnounceWin);
  onAnnounceWinRef.current = onAnnounceWin;
  const peerAvatarsRef = useRef(peerAvatars);
  peerAvatarsRef.current = peerAvatars;
  const seatBetsRef = useRef<Record<string, Record<BaccaratBetKey, number>>>({});
  const audioCtxRef = useRef<AudioContext | null>(null);
  const autoBetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoBetTimerRef.current !== null) {
        window.clearTimeout(autoBetTimerRef.current);
      }
    };
  }, []);

  const playTone = useCallback(
    (freq: number, dur = 0.06, type: OscillatorType = 'sine', gain = 0.05) => {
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

  // Splash loading progress (0 -> 100% smoothly)
  useEffect(() => {
    if (phase !== 'splash') return;
    setLoadPct(18);
    const step = window.setInterval(() => {
      setLoadPct((prev) => {
        if (prev >= 100) {
          window.clearInterval(step);
          return 100;
        }
        return Math.min(100, prev + 16);
      });
    }, 170);
    const done = window.setTimeout(() => {
      setPhase('betting');
      setSecondsLeft(BETTING_SECONDS);
    }, 1250);
    return () => {
      window.clearInterval(step);
      window.clearTimeout(done);
    };
  }, [phase]);

  const scatterChip = useCallback(
    (pad: BaccaratBetKey, chip: number, isMine: boolean, seatId?: string) => {
      const xPct = 18 + Math.random() * 64;
      const yPct = 24 + Math.random() * 52;
      setChipsOnPad((prev) => {
        const current = prev[pad];
        const next = [
          ...current.slice(-5),
          { id: `${Date.now()}_${Math.random()}`, chip, xPct, yPct, isMine },
        ];
        return { ...prev, [pad]: next };
      });
      if (!isMine && seatId) {
        const existing = seatBetsRef.current[seatId] || { ...EMPTY_BETS };
        existing[pad] = (existing[pad] || 0) + chip;
        seatBetsRef.current[seatId] = existing;
      }
    },
    []
  );

  const placeBet = useCallback(
    (pad: BaccaratBetKey, amount = selectedChip) => {
      if (phaseRef.current !== 'betting') return;
      const currentCoins = userRef.current.coins;
      if (currentCoins < amount) {
        onNotifyRef.current?.(`Need ${formatCompact(amount)} coins to bet on ${BET_LABELS[pad]}.`);
        return;
      }
      const updatedUser = { ...userRef.current, coins: currentCoins - amount };
      userRef.current = updatedUser;
      onUserUpdatedRef.current(updatedUser);
      setMyBets((prev) => ({ ...prev, [pad]: prev[pad] + amount }));
      scatterChip(pad, amount, true);
      playTone(540, 0.05, 'triangle', 0.05);
    },
    [playTone, scatterChip, selectedChip]
  );

  const repeatLastBets = useCallback(() => {
    if (phaseRef.current !== 'betting') return;
    const prev = lastBetsRef.current;
    const entries = (Object.keys(prev) as BaccaratBetKey[]).filter((k) => prev[k] > 0);
    if (entries.length === 0) {
      onNotifyRef.current?.('Place a bet first to repeat.');
      return;
    }
    const needed = entries.reduce((sum, k) => sum + prev[k], 0);
    if (userRef.current.coins < needed) {
      onNotifyRef.current?.(`Need ${formatCompact(needed)} coins to repeat your last bet.`);
      return;
    }
    const updatedUser = { ...userRef.current, coins: userRef.current.coins - needed };
    userRef.current = updatedUser;
    onUserUpdatedRef.current(updatedUser);
    setMyBets((curr) => {
      const next = { ...curr };
      for (const k of entries) next[k] += prev[k];
      return next;
    });
    for (const k of entries) {
      scatterChip(k, prev[k], true);
    }
    playTone(620, 0.07, 'sine', 0.05);
  }, [playTone, scatterChip]);

  // Ambient live peer chips during betting (matching screenshot atmosphere)
  useEffect(() => {
    if (phase !== 'betting') return;
    const pads: BaccaratBetKey[] = ['player', 'banker', 'tie', 'player_pair', 'banker_pair', 'pair'];
    const botChips = [30_000, 150_000, 300_000, 1_500_000];
    const t = window.setInterval(() => {
      const pad = pads[Math.floor(Math.random() * pads.length)];
      const chip = botChips[Math.floor(Math.random() * botChips.length)];
      const peers = peerAvatarsRef.current.filter((p) => !p.isMe);
      const seat = peers.length > 0 ? peers[Math.floor(Math.random() * peers.length)] : null;
      scatterChip(pad, chip, false, seat?.id);
    }, 1150);
    return () => window.clearInterval(t);
  }, [phase, scatterChip]);

  const computePayoutForBets = (
    bets: Record<BaccaratBetKey, number>,
    deal: ReturnType<typeof dealBaccaratRound>
  ): number => {
    let payout = 0;
    if (deal.winner === 'player') payout += Math.round(bets.player * BET_PAYOUTS.player);
    if (deal.winner === 'banker') payout += Math.round(bets.banker * BET_PAYOUTS.banker);
    if (deal.winner === 'tie') {
      payout += Math.round(bets.tie * BET_PAYOUTS.tie);
      payout += bets.player + bets.banker;
    }
    if (deal.playerPair) payout += Math.round(bets.player_pair * BET_PAYOUTS.player_pair);
    if (deal.bankerPair) payout += Math.round(bets.banker_pair * BET_PAYOUTS.banker_pair);
    if (deal.playerPair || deal.bankerPair) payout += Math.round(bets.pair * BET_PAYOUTS.pair);
    return payout;
  };

  const settleCurrentRound = useCallback(() => {
    const deal = dealBaccaratRound(shoeRef.current);
    setShoeCards(deal.remainingShoe);
    setPlayerCards(deal.playerCards);
    setBankerCards(deal.bankerCards);
    setPlayerPoints(deal.playerPoints);
    setBankerPoints(deal.bankerPoints);
    setLastWinner(deal.winner);
    setLastPairHit({ playerPair: deal.playerPair, bankerPair: deal.bankerPair });

    const winners = new Set<BaccaratBetKey>();
    winners.add(deal.winner);
    if (deal.playerPair) winners.add('player_pair');
    if (deal.bankerPair) winners.add('banker_pair');
    if (deal.playerPair || deal.bankerPair) winners.add('pair');
    setWinningPads(winners);

    const betsSnapshot = myBetsRef.current;
    const totalStake = (Object.values(betsSnapshot) as number[]).reduce((a, b) => a + b, 0);
    let totalPayout = 0;
    const payoutBySeat: Record<string, number> = {};
    const roundWinnerList: RoundWinnerItem[] = [];

    if (totalStake > 0) {
      setLastBets({ ...betsSnapshot });
      totalPayout = computePayoutForBets(betsSnapshot, deal);

      if (totalPayout > 0) {
        const updatedUser = { ...userRef.current, coins: userRef.current.coins + totalPayout };
        userRef.current = updatedUser;
        onUserUpdatedRef.current(updatedUser);
        payoutBySeat[userRef.current.id] = totalPayout;
        roundWinnerList.push({
          id: userRef.current.id,
          name: 'You',
          amount: totalPayout,
          isMe: true,
        });
        playTone(760, 0.14, 'triangle', 0.08);
        if (totalPayout > totalStake) {
          onAnnounceWinRef.current?.(
            `${userRef.current.displayName} won +${formatCompact(totalPayout)} in Baccarat (${deal.winner.toUpperCase()})!`
          );
        }
      } else {
        payoutBySeat[userRef.current.id] = -totalStake;
        roundWinnerList.push({
          id: userRef.current.id,
          name: 'You',
          amount: totalStake,
          isMe: true,
          lost: true,
        });
        playTone(260, 0.12, 'sawtooth', 0.04);
      }
    }

    // Calculate payouts for table seats that placed chips this round
    const peerWinners: RoundWinnerItem[] = [];
    for (const peer of peerAvatarsRef.current) {
      if (peer.isMe) continue;
      const pBets = seatBetsRef.current[peer.id];
      if (!pBets) continue;
      const pPayout = computePayoutForBets(pBets, deal);
      if (pPayout > 0) {
        payoutBySeat[peer.id] = pPayout;
        peerWinners.push({ id: peer.id, name: peer.name, amount: pPayout });
      }
    }
    peerWinners.sort((a, b) => b.amount - a.amount);
    roundWinnerList.push(...peerWinners.slice(0, 4));

    const actualWinners = roundWinnerList
      .filter((w) => !w.lost && w.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);
    if (actualWinners.length > 0) {
      emitWinBanner({
        id: `baccarat:${roundNumRef.current}`,
        gameId: 'baccarat',
        gameName: 'Baccarat',
        winnerName: actualWinners[0].isMe ? userRef.current.displayName : actualWinners[0].name,
        winnerAvatar: actualWinners[0].isMe ? userRef.current.avatarUrl : undefined,
        payout: actualWinners[0].amount,
        winners: actualWinners.map((w) => ({
          displayName: w.isMe ? userRef.current.displayName : w.name,
          avatarUrl: w.isMe ? userRef.current.avatarUrl : undefined,
          payout: w.amount,
        })),
      });
    }

    setSeatPayouts(payoutBySeat);
    setRoundWinners(roundWinnerList);
    setLastStake(totalStake);
    setLastPayout(totalPayout);

    const nextNum = roundNumRef.current;
    setBeads((prev) => [
      ...prev.slice(-24),
      {
        roundNumber: nextNum,
        winner: deal.winner,
        playerPoints: deal.playerPoints,
        bankerPoints: deal.bankerPoints,
        playerPair: deal.playerPair,
        bankerPair: deal.bankerPair,
        payout: totalPayout,
        stake: totalStake,
      },
    ]);
    setPhase('settling');
    setSecondsLeft(SETTLING_SECONDS);
  }, [playTone]);

  // Countdown loop for Betting -> Settling -> Next Betting Round.
  // Depends strictly on [phase] with a wall-clock deadline so room updates,
  // bets, gifts, or sound toggles never freeze or reset the timer.
  useEffect(() => {
    if (phase === 'splash') return;
    const durationSec = phase === 'betting' ? BETTING_SECONDS : SETTLING_SECONDS;
    const endAt = Date.now() + durationSec * 1000;
    let handled = false;
    setSecondsLeft(durationSec);

    const timer = window.setInterval(() => {
      if (handled) return;
      const msLeft = endAt - Date.now();
      const nextSec = Math.max(0, Math.ceil(msLeft / 1000));
      setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));

      if (msLeft > 0) return;
      handled = true;
      window.clearInterval(timer);

      if (phase === 'betting') {
        settleCurrentRound();
        return;
      }

      // Start next Betting round
      seatBetsRef.current = {};
      setRoundNumber((r) => r + 1);
      setPlayerCards([]);
      setBankerCards([]);
      setPlayerPoints(null);
      setBankerPoints(null);
      setLastWinner(null);
      setLastPairHit({ playerPair: false, bankerPair: false });
      setWinningPads(new Set());
      setRoundWinners([]);
      setSeatPayouts({});
      setLastPayout(0);
      setLastStake(0);
      setMyBets({ ...EMPTY_BETS });
      setChipsOnPad({
        tie: [],
        player: [],
        player_pair: [],
        banker_pair: [],
        pair: [],
        banker: [],
      });
      setPhase('betting');
      setSecondsLeft(BETTING_SECONDS);

      if (autoBetRef.current) {
        if (autoBetTimerRef.current !== null) {
          window.clearTimeout(autoBetTimerRef.current);
        }
        autoBetTimerRef.current = window.setTimeout(() => {
          autoBetTimerRef.current = null;
          if (phaseRef.current !== 'betting') return;
          const saved = lastBetsRef.current;
          const entries = (Object.keys(saved) as BaccaratBetKey[]).filter((k) => saved[k] > 0);
          const needed = entries.reduce((sum, k) => sum + saved[k], 0);
          if (needed > 0 && userRef.current.coins >= needed) {
            const updatedUser = { ...userRef.current, coins: userRef.current.coins - needed };
            userRef.current = updatedUser;
            onUserUpdatedRef.current(updatedUser);
            setMyBets({ ...saved });
            for (const k of entries) scatterChip(k, saved[k], true);
          }
        }, 80);
      }
    }, 250);
    return () => window.clearInterval(timer);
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
          inRoomMode ? 'h-full' : 'min-h-[500px]'
        } flex flex-col items-center justify-between overflow-hidden rounded-[20px] select-none cursor-pointer`}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #229954 0%, #146B38 42%, #08331B 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.22) 1.5px, transparent 1.5px), radial-gradient(rgba(0,0,0,0.25) 1.5px, transparent 1.5px)',
            backgroundSize: '36px 36px',
            backgroundPosition: '0 0, 18px 18px',
          }}
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-10 text-8xl tracking-widest text-white">
          <span>♠ ♥ ♦ ♣</span>
        </div>

        <div className="relative z-10 w-full flex justify-between items-center px-3 pt-2.5">
          {onBack ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              className="px-2.5 py-1 rounded-full bg-black/35 border border-white/25 text-[11px] font-bold text-white"
            >
              Back
            </button>
          ) : (
            <span />
          )}
          <span className="px-2 py-0.5 rounded-full bg-black/30 text-[10px] font-semibold text-[#A7F3D0]">
            Tap to play
          </span>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center px-4">
          <div className="flex items-center gap-2 mb-1 text-2xl sm:text-3xl drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]">
            <span className="text-[#EF4444]">♦</span>
            <span className="text-[#0F172A] [text-shadow:0_0_4px_#FDE047]">♣</span>
            <span className="text-[#EF4444]">♥</span>
            <span className="text-[#0F172A] [text-shadow:0_0_4px_#FDE047]">♠</span>
          </div>
          <h1
            className="font-display text-5xl sm:text-6xl font-black italic tracking-wide leading-none"
            style={{
              background: 'linear-gradient(180deg, #FFF7B2 0%, #F59E0B 48%, #92400E 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 4px 0 #451A03) drop-shadow(0 10px 20px rgba(0,0,0,0.65))',
            }}
          >
            Baccarat
          </h1>
          <div className="mt-3 flex items-center gap-2 text-xs font-bold text-[#FEF08A] drop-shadow">
            <span>Loading... ({loadPct}%)</span>
          </div>
        </div>

        <div className="relative z-10 w-full px-6 pb-7">
          <div className="relative h-2.5 w-full rounded-full bg-black/55 border border-[#FACC15]/55 overflow-visible">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#CA8A04] via-[#FDE047] to-[#FEF9C3] transition-all duration-150"
              style={{ width: `${Math.max(8, loadPct)}%` }}
            />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-gradient-to-b from-[#22C55E] to-[#15803D] border-2 border-dashed border-white shadow-[0_0_12px_rgba(74,222,128,0.85)]"
              style={{ left: `${Math.max(8, loadPct)}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  const totalCurrentStake = (Object.values(myBets) as number[]).reduce((a, b) => a + b, 0);
  const padClass = (key: BaccaratBetKey, extra = '') =>
    `relative flex flex-col items-center justify-between rounded-md transition-all active:scale-[0.98] overflow-hidden cursor-pointer ${
      winningPads.has(key)
        ? 'bg-[#2C9347] ring-2 ring-[#FEF08A] shadow-[0_0_16px_rgba(254,240,138,0.75)]'
        : 'bg-[#21773C]/85 hover:bg-[#268443]'
    } ${extra}`;

  return (
    <div
      className={`relative flex flex-col w-full ${
        inRoomMode ? 'h-full' : 'min-h-[540px]'
      } rounded-[18px] overflow-hidden text-white select-none`}
      style={{
        background: 'linear-gradient(180deg, #1E6D3B 0%, #15592F 62%, #0B2E19 100%)',
      }}
    >
      {/* Top HUD Bar (Menu, Trophy, Coin Balance +) */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 pt-1.5 pb-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Game menu"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#6B3E26] to-[#3B1E0E] border-[1.5px] border-[#FACC15] flex items-center justify-center shadow"
          >
            <Menu className="w-3.5 h-3.5 text-[#FEF08A]" />
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            aria-label="Round history"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#6B3E26] to-[#3B1E0E] border-[1.5px] border-[#FACC15] flex items-center justify-center shadow"
          >
            <Trophy className="w-3.5 h-3.5 text-[#FDE047]" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/55 border border-[#FACC15]/60">
          <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#FDE047] to-[#D97706] flex items-center justify-center text-[9px] font-black text-[#451A03] shrink-0">
            ★
          </span>
          <span className="font-mono-num text-[11px] sm:text-xs font-extrabold text-[#FEF08A]">
            {user.coins.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => onOpenWallet?.()}
            aria-label="Open wallet"
            className="ml-0.5 w-4 h-4 rounded-full bg-gradient-to-b from-[#FACC15] to-[#B45309] text-[#1F0F00] flex items-center justify-center"
          >
            <Plus className="w-3 h-3 stroke-[3]" />
          </button>
        </div>
      </div>

      {/* Dealing / Card Zone (Discard tray · Timer · Shoe · PLAYER | BANKER cards) */}
      <div className="shrink-0 relative px-2.5 pb-1.5">
        <div className="flex items-start justify-between gap-1">
          {/* Left Discard Tray */}
          <div className="pt-1 hidden sm:flex items-center">
            <div className="w-10 h-6 rounded bg-black/30 border border-white/20 flex items-center justify-center">
              <div className="w-8 h-4 rounded-[2px] bg-[#C7B26B]/80 border border-white/60" />
            </div>
          </div>

          {/* Center Timer Orb + Status */}
          <div className="flex-1 flex flex-col items-center">
            <div className="flex items-center gap-1.5">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#6D3F1C] to-[#3B1E08] border-2 border-[#FDE047] shadow-[0_0_12px_rgba(253,224,71,0.5)] flex items-center justify-center">
                <span className="font-mono-num text-xs sm:text-sm font-black text-[#FEF08A] leading-none">
                  {secondsLeft}
                </span>
              </div>
              <div className="text-left leading-tight">
                <div className="text-[11px] sm:text-xs font-extrabold text-[#FDE047] drop-shadow">
                  {phase === 'betting' ? 'Betting..' : 'Settling..'}
                </div>
                {phase === 'settling' && lastStake > 0 && (
                  <div
                    className={`text-[9px] font-black ${
                      lastPayout > lastStake ? 'text-[#86EFAC]' : lastPayout === lastStake ? 'text-[#FEF08A]' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {lastPayout > 0 ? `+${formatCompact(lastPayout)}` : `-${formatCompact(lastStake)}`}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Shoe Count */}
          <div className="flex flex-col items-end shrink-0">
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 border border-white/20">
              <span className="text-[10px] font-mono-num font-bold text-[#FEF08A]">
                🃏 {shoeCards.length}
              </span>
            </div>
          </div>
        </div>

        {/* PLAYER vs BANKER Card Hands Row */}
        <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
          {/* Player Cards */}
          <div className="relative flex flex-col items-center">
            <div className="flex items-center justify-center gap-0.5 min-h-[42px] sm:min-h-[48px]">
              {phase === 'settling' && playerCards.length > 0 ? (
                playerCards.map((c, idx) => (
                  <CasinoCardFace key={idx} card={c} compact sideways={idx === 2} />
                ))
              ) : (
                <>
                  <CasinoCardBack compact />
                  <CasinoCardBack compact />
                </>
              )}
            </div>
            {phase === 'settling' && (lastWinner === 'player' || lastWinner === 'tie') && (
              <span
                className="pointer-events-none absolute top-2.5 px-1.5 py-[1px] rounded bg-black/75 border border-[#FDE047] font-black text-[10px] sm:text-xs italic tracking-wide text-[#FDE047] shadow"
              >
                WIN
              </span>
            )}
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="text-[10px] sm:text-xs font-black tracking-wide text-[#22D3EE] drop-shadow">
                PLAYER
              </span>
              {playerPoints !== null && (
                <span className="px-1.5 py-[0.5px] rounded bg-black/70 border border-white/25 text-[9px] font-black text-white">
                  {playerPoints}Point
                </span>
              )}
            </div>
          </div>

          <span className="h-5 w-[1px] bg-white/30" />

          {/* Banker Cards */}
          <div className="relative flex flex-col items-center">
            <div className="flex items-center justify-center gap-0.5 min-h-[42px] sm:min-h-[48px]">
              {phase === 'settling' && bankerCards.length > 0 ? (
                bankerCards.map((c, idx) => (
                  <CasinoCardFace key={idx} card={c} compact sideways={idx === 2} />
                ))
              ) : (
                <>
                  <CasinoCardBack compact />
                  <CasinoCardBack compact />
                </>
              )}
            </div>
            {phase === 'settling' && (lastWinner === 'banker' || lastWinner === 'tie') && (
              <span
                className="pointer-events-none absolute top-2.5 px-1.5 py-[1px] rounded bg-black/75 border border-[#FDE047] font-black text-[10px] sm:text-xs italic tracking-wide text-[#FDE047] shadow"
              >
                WIN
              </span>
            )}
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="text-[10px] sm:text-xs font-black tracking-wide text-[#FB7185] drop-shadow">
                BANKER
              </span>
              {bankerPoints !== null && (
                <span className="px-1.5 py-[0.5px] rounded bg-black/70 border border-white/25 text-[9px] font-black text-white">
                  {bankerPoints}Point
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Compact In-Game Winner & Payout Strip (small, single-line, zero layout jump) */}
        <div className="mt-1 h-[22px] flex items-center gap-1 px-1.5 rounded-full bg-black/45 border border-white/15 overflow-x-auto no-scrollbar whitespace-nowrap">
          {phase === 'settling' && lastWinner ? (
            <>
              <span
                className={`px-1.5 py-[1px] rounded-full text-[9px] font-black uppercase shrink-0 ${
                  lastWinner === 'player'
                    ? 'bg-[#0E7490]/90 text-[#A5F3FC] border border-[#22D3EE]/60'
                    : lastWinner === 'banker'
                      ? 'bg-[#9F1239]/90 text-[#FECDD3] border border-[#FB7185]/60'
                      : 'bg-[#166534]/90 text-[#BBF7D0] border border-[#4ADE80]/60'
                }`}
              >
                🏆 {lastWinner === 'tie' ? 'TIE' : `${lastWinner} won`}{' '}
                {playerPoints ?? 0}-{bankerPoints ?? 0}
              </span>
              {(lastPairHit.playerPair || lastPairHit.bankerPair) && (
                <span className="px-1.5 py-[1px] rounded-full bg-[#FACC15]/20 border border-[#FACC15]/50 text-[8.5px] font-black text-[#FEF08A] shrink-0">
                  {lastPairHit.playerPair && lastPairHit.bankerPair
                    ? 'BOTH PAIR'
                    : lastPairHit.playerPair
                      ? 'P.PAIR'
                      : 'B.PAIR'}
                </span>
              )}
              {roundWinners.length > 0 ? (
                roundWinners.map((w) => (
                  <span
                    key={w.id}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full text-[9px] font-bold shrink-0 ${
                      w.isMe
                        ? w.lost
                          ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                          : 'bg-[#FACC15]/25 border border-[#FDE047]/70 text-[#FEF08A]'
                        : 'bg-white/10 text-emerald-100'
                    }`}
                  >
                    <span className="max-w-[54px] truncate">{w.name}</span>
                    <span className="font-mono-num font-black">
                      {w.lost ? `-${formatCompact(w.amount)}` : `+${formatCompact(w.amount)}`}
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-[9px] text-white/65">No winners this round</span>
              )}
            </>
          ) : (
            <span className="text-[9px] font-semibold text-[#BBF7D0]/85 mx-auto">
              Round #{roundNumber} · Place your bets
            </span>
          )}
        </div>
      </div>

      {/* Exact 6-Pad Green Felt Betting Grid (Matches Screenshots 2 & 3) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1 px-2 pb-1">
        {/* Top Wide TIE Pad */}
        <button
          type="button"
          onClick={() => placeBet('tie')}
          className={padClass('tie', 'w-full min-h-[50px] sm:min-h-[58px] pt-1')}
        >
          {chipsOnPad.tie.map((d) => <ScatteredChip key={d.id} dot={d} />)}
          <span className="relative z-20 text-xs sm:text-sm font-black tracking-wider text-[#86EFAC] drop-shadow">
            TIE
          </span>
          <span className="relative z-20 text-sm sm:text-base font-extrabold text-[#A3E635] drop-shadow leading-none">
            1:9
          </span>
          <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[10px] font-mono-num font-black text-[#FDE047] py-[1px]">
            {myBets.tie > 0 ? formatCompact(myBets.tie) : '0'}
          </div>
        </button>

        {/* Bottom 4-Column Asymmetric Grid */}
        <div className="flex-1 min-h-0 grid grid-cols-4 grid-rows-2 gap-1">
          {/* Left Tall PLAYER */}
          <button
            type="button"
            onClick={() => placeBet('player')}
            className={padClass('player', 'row-span-2 pt-2')}
          >
            {chipsOnPad.player.map((d) => <ScatteredChip key={d.id} dot={d} />)}
            <span className="relative z-20 text-[11px] sm:text-xs font-black tracking-wide text-[#22D3EE] drop-shadow">
              PLAYER
            </span>
            <span className="relative z-20 text-sm sm:text-base font-extrabold text-[#A3E635] drop-shadow leading-none">
              1:2
            </span>
            <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[10px] font-mono-num font-black text-[#FDE047] py-[1px]">
              {myBets.player > 0 ? formatCompact(myBets.player) : '0'}
            </div>
          </button>

          {/* Center Top-Left PLAYER PAIR */}
          <button
            type="button"
            onClick={() => placeBet('player_pair')}
            className={padClass('player_pair', 'pt-1')}
          >
            {chipsOnPad.player_pair.map((d) => <ScatteredChip key={d.id} dot={d} />)}
            <span className="relative z-20 text-[9px] sm:text-[10px] font-black leading-tight text-center text-[#22D3EE] px-0.5 drop-shadow">
              PLAYER PAIR
            </span>
            <span className="relative z-20 text-xs sm:text-sm font-extrabold text-[#A3E635] leading-none">
              1:11
            </span>
            <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[9px] font-mono-num font-black text-[#FDE047] py-[1px]">
              {myBets.player_pair > 0 ? formatCompact(myBets.player_pair) : '0'}
            </div>
          </button>

          {/* Center Top-Right BANKER PAIR */}
          <button
            type="button"
            onClick={() => placeBet('banker_pair')}
            className={padClass('banker_pair', 'pt-1')}
          >
            {chipsOnPad.banker_pair.map((d) => <ScatteredChip key={d.id} dot={d} />)}
            <span className="relative z-20 text-[9px] sm:text-[10px] font-black leading-tight text-center text-[#FB7185] px-0.5 drop-shadow">
              BANKER PAIR
            </span>
            <span className="relative z-20 text-xs sm:text-sm font-extrabold text-[#A3E635] leading-none">
              1:11
            </span>
            <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[9px] font-mono-num font-black text-[#FDE047] py-[1px]">
              {myBets.banker_pair > 0 ? formatCompact(myBets.banker_pair) : '0'}
            </div>
          </button>

          {/* Right Tall BANKER */}
          <button
            type="button"
            onClick={() => placeBet('banker')}
            className={padClass('banker', 'row-span-2 pt-2')}
          >
            {chipsOnPad.banker.map((d) => <ScatteredChip key={d.id} dot={d} />)}
            <span className="relative z-20 text-[11px] sm:text-xs font-black tracking-wide text-[#FB7185] drop-shadow">
              BANKER
            </span>
            <span className="relative z-20 text-sm sm:text-base font-extrabold text-[#A3E635] drop-shadow leading-none">
              1:1.95
            </span>
            <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[10px] font-mono-num font-black text-[#FDE047] py-[1px]">
              {myBets.banker > 0 ? formatCompact(myBets.banker) : '0'}
            </div>
          </button>

          {/* Center Bottom PAIR (Span 2) */}
          <button
            type="button"
            onClick={() => placeBet('pair')}
            className={padClass('pair', 'col-span-2 pt-1')}
          >
            {chipsOnPad.pair.map((d) => <ScatteredChip key={d.id} dot={d} />)}
            <span className="relative z-20 text-[11px] sm:text-xs font-black tracking-wider text-[#BEF264] drop-shadow">
              PAIR
            </span>
            <span className="relative z-20 text-sm sm:text-base font-extrabold text-[#A3E635] leading-none">
              1:6
            </span>
            <div className="relative z-20 w-full bg-[#369C4E]/80 text-center text-[10px] font-mono-num font-black text-[#FDE047] py-[1px]">
              {myBets.pair > 0 ? formatCompact(myBets.pair) : '0'}
            </div>
          </button>
        </div>
      </div>

      {/* Table Avatar Seats Row + Player Count */}
      <div className="shrink-0 flex items-center justify-between gap-1 px-2 py-1">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-1">
          {peerAvatars.map((seat) => {
            const delta = phase === 'settling' ? seatPayouts[seat.id] : undefined;
            return (
              <div key={seat.id} className="relative shrink-0">
                <img
                  src={seat.url}
                  alt={seat.name}
                  title={seat.name}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md object-cover ${
                    seat.isMe
                      ? 'border-2 border-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.75)]'
                      : delta && delta > 0
                        ? 'border-2 border-[#FDE047]'
                        : 'border border-[#D6D3D1]/70'
                  }`}
                />
                {delta !== undefined && delta !== 0 && (
                  <span
                    className={`pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 px-1 py-[0.5px] rounded-full text-[7.5px] font-mono-num font-black leading-none shadow whitespace-nowrap ${
                      delta > 0
                        ? 'bg-[#16A34A] text-white border border-[#BBF7D0]'
                        : 'bg-[#BE123C] text-white border border-[#FECDD3]'
                    }`}
                  >
                    {delta > 0 ? `+${formatCompact(delta)}` : `-${formatCompact(Math.abs(delta))}`}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="shrink-0 flex flex-col items-center leading-none px-1">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#86EFAC]">
            <Users className="w-3 h-3" /> 9
          </span>
          <span className="text-[9px] font-mono-num font-bold text-[#FDE047] mt-0.5">
            {totalCurrentStake > 0 ? formatCompact(totalCurrentStake) : '0'}
          </span>
        </div>
      </div>

      {/* Bottom Chips (30K / 150K / 300K / 1.5M) + Auto-Bet (A) + Repeat */}
      <div className="shrink-0 flex items-center justify-between gap-1.5 px-2 py-1 bg-[#082414]/90 border-t border-white/10">
        <div className="flex items-center gap-1.5">
          {BET_CHIPS.map((c) => {
            const active = selectedChip === c.value;
            return (
              <button
                key={c.value}
                type="button"
                onClick={() => {
                  setSelectedChip(c.value);
                  playTone(460, 0.04, 'sine', 0.04);
                }}
                className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b ${c.outer} border-[3px] border-dashed border-white flex items-center justify-center transition-transform ${
                  active ? '-translate-y-0.5 scale-105 ring-2 ring-[#FEF08A] shadow-[0_0_12px_rgba(254,240,138,0.75)]' : 'opacity-85 hover:opacity-100'
                }`}
              >
                <span className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full ${c.inner} border border-white/60 flex items-center justify-center text-[9px] sm:text-[10px] font-black text-white`}>
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !autoBet;
              setAutoBet(next);
              onNotify?.(next ? 'Auto-bet ON' : 'Auto-bet OFF');
            }}
            title="Auto-repeat last bet each round"
            aria-label="Toggle auto bet"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center font-black text-xs shadow transition ${
              autoBet
                ? 'bg-gradient-to-b from-[#FACC15] to-[#B45309] border-[#FEF9C3] text-[#1C0F00]'
                : 'bg-gradient-to-b from-[#5E3A1C] to-[#2E1807] border-[#FACC15]/80 text-[#FEF08A]'
            }`}
          >
            A
          </button>
          <button
            type="button"
            disabled={phase !== 'betting'}
            onClick={repeatLastBets}
            title="Repeat last round bets"
            aria-label="Repeat last round bets"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#5E3A1C] to-[#2E1807] border-2 border-[#FACC15]/80 text-[#FEF08A] flex items-center justify-center shadow active:scale-95 disabled:opacity-50"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Bead Road Strip (Red=Banker, Blue=Player, Green=Tie) */}
      <div className="shrink-0 flex items-center justify-between gap-1 px-2 py-1 bg-[#061C0F]">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {beads.slice(-15).map((b) => (
            <span
              key={`${b.roundNumber}_${b.winner}`}
              title={`#${b.roundNumber}: ${b.winner.toUpperCase()} (${b.playerPoints}-${b.bankerPoints})`}
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-full shrink-0 border border-white/40 shadow-inner ${
                b.winner === 'banker'
                  ? 'bg-gradient-to-b from-[#FCA5A5] via-[#DC2626] to-[#7F1D1D]'
                  : b.winner === 'player'
                    ? 'bg-gradient-to-b from-[#93C5FD] via-[#2563EB] to-[#1E3A8A]'
                    : 'bg-gradient-to-b from-[#86EFAC] via-[#16A34A] to-[#14532D]'
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          aria-label="Open bead road history"
          className="w-5 h-5 rounded-full bg-[#3F2A14] border border-[#FACC15]/75 text-[#FEF08A] flex items-center justify-center shrink-0"
        >
          <ChevronUp className="w-3 h-3" />
        </button>
      </div>

      {/* Menu Overlay */}
      {menuOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[260px] rounded-2xl bg-[#0F3D22] border-2 border-[#FACC15] p-4 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black text-[#FDE047]">Baccarat Menu</span>
              <button type="button" onClick={() => setMenuOpen(false)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="w-full py-2 px-3 rounded-xl bg-black/35 border border-white/15 text-xs font-bold text-white flex items-center justify-between"
            >
              <span>Sound Effects</span>
              {soundOn ? <Volume2 className="w-4 h-4 text-[#86EFAC]" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setRulesOpen(true);
              }}
              className="w-full py-2 px-3 rounded-xl bg-black/35 border border-white/15 text-xs font-bold text-white flex items-center justify-between"
            >
              <span>Game Rules &amp; Payouts</span>
              <HelpCircle className="w-4 h-4 text-[#FDE047]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setHistoryOpen(true);
              }}
              className="w-full py-2 px-3 rounded-xl bg-black/35 border border-white/15 text-xs font-bold text-white flex items-center justify-between"
            >
              <span>Recent Rounds</span>
              <Trophy className="w-4 h-4 text-[#FDE047]" />
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-full py-2 px-3 rounded-xl bg-rose-600/85 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Leave Table
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rules Overlay */}
      {rulesOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl bg-[#0F3D22] border-2 border-[#FACC15] p-4 space-y-2 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black text-[#FDE047]">Baccarat Payouts</span>
              <button type="button" onClick={() => setRulesOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[11px] text-[#DCFCE7]">
              Closest hand total to <strong>9</strong> wins. A=1, 2–9=face, 10/J/Q/K=0. Third card drawn using standard Punto Banco rules.
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1">
              <div className="p-1.5 rounded bg-black/35 flex justify-between"><span className="text-[#22D3EE] font-bold">PLAYER</span><span className="text-[#A3E635] font-bold">1:2</span></div>
              <div className="p-1.5 rounded bg-black/35 flex justify-between"><span className="text-[#FB7185] font-bold">BANKER</span><span className="text-[#A3E635] font-bold">1:1.95</span></div>
              <div className="p-1.5 rounded bg-black/35 flex justify-between"><span className="text-[#86EFAC] font-bold">TIE</span><span className="text-[#A3E635] font-bold">1:9</span></div>
              <div className="p-1.5 rounded bg-black/35 flex justify-between"><span className="text-[#BEF264] font-bold">PAIR</span><span className="text-[#A3E635] font-bold">1:6</span></div>
              <div className="p-1.5 rounded bg-black/35 flex justify-between col-span-2"><span className="text-[#22D3EE] font-bold">PLAYER PAIR / BANKER PAIR</span><span className="text-[#A3E635] font-bold">1:11</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Bead Road History Overlay */}
      {historyOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-2xl bg-[#0F3D22] border-2 border-[#FACC15] p-4 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black text-[#FDE047] inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4" /> Baccarat History
              </span>
              <button type="button" onClick={() => setHistoryOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 text-[11px]">
              {[...beads].reverse().map((r) => (
                <div
                  key={`${r.roundNumber}_${r.winner}_row`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/10"
                >
                  <span className="font-bold text-white">#{r.roundNumber}</span>
                  <span
                    className={`font-black uppercase ${
                      r.winner === 'banker'
                        ? 'text-[#FB7185]'
                        : r.winner === 'player'
                          ? 'text-[#22D3EE]'
                          : 'text-[#86EFAC]'
                    }`}
                  >
                    {r.winner} ({r.playerPoints}-{r.bankerPoints})
                  </span>
                  <span className="font-mono-num text-[#FDE047]">
                    {r.stake > 0 ? (r.payout > 0 ? `+${formatCompact(r.payout)}` : `-${formatCompact(r.stake)}`) : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
