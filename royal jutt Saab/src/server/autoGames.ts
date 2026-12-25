import crypto from 'crypto';
import { GAME_CATALOG } from '../shared/gameCatalog.ts';
import {
  AVATAR_OPTIONS,
  type AutoGameBetRecord,
  type AutoGameChoiceOption,
  type AutoGameHistoryRecord,
  type AutoGamePublicState,
  type AutoGameResultPayload,
  type AutoGameRoundStatus,
  type FruitWheelSymbol,
  type JackpotFruitSymbol,
} from '../shared/types.ts';
import {
  awardUserCoins,
  COLOR_CROWN_OPTIONS,
  computeGameRoundXp,
  db,
  getFruitWheelSettings,
  getGameControlConfig,
  getJackpotSlotSettings,
  getUserById,
  GREEDY_KING_SECTORS,
  saveJackpotSlotSettings,
} from './db.ts';

export const AUTO_BETTING_MS = 10_000;
export const AUTO_RESULT_MS = 4_000;
const DEFAULT_CHIPS = [1000, 5000, 10000, 50000, 100000];

interface GameSchemaConfig {
  gameId: string;
  gameName: string;
  allowMultiChoice: boolean;
  choices: AutoGameChoiceOption[];
  chipOptions: number[];
}

const GAME_NAME_MAP: Record<string, string> = {
  ...Object.fromEntries(GAME_CATALOG.map((g) => [g.id, g.name])),
  ludo: 'Ludo Blitz',
  tictactoe: 'Crown Tic-Tac-Toe',
  dice: 'Royal Gold Dice',
};

const WATERMELON_SEGMENTS = [1, 3, 6, 8];
const PLUM_SEGMENTS = [2, 4, 7, 9];
const SEVEN_SEGMENTS = [0, 5];
const SLOT_SYMBOLS: JackpotFruitSymbol[] = [
  'strawberry',
  'banana',
  'watermelon',
  'cherry',
  'grapes',
  'orange',
  'plum',
  'lemon',
];
const PAYLINES: Array<{ label: string; cells: [number, number, number] }> = [
  { label: 'Top Row', cells: [0, 1, 2] },
  { label: 'Middle Row', cells: [3, 4, 5] },
  { label: 'Bottom Row', cells: [6, 7, 8] },
  { label: 'Diagonal ↘', cells: [0, 4, 8] },
  { label: 'Diagonal ↗', cells: [2, 4, 6] },
];

const BIG_EATER_ITEMS = [
  { id: 'chicken', label: 'Chicken', emoji: '🍗', multiplier: 10, weight: 10 },
  { id: 'steak', label: 'Steak', emoji: '🥩', multiplier: 15, weight: 6 },
  { id: 'shrimp', label: 'Shrimp', emoji: '🦐', multiplier: 25, weight: 4 },
  { id: 'fish', label: 'Fish', emoji: '🐟', multiplier: 45, weight: 2 },
  { id: 'tomato', label: 'Tomato', emoji: '🍅', multiplier: 5, weight: 20 },
  { id: 'radish', label: 'Radish', emoji: '🥕', multiplier: 5, weight: 19 },
  { id: 'mushroom', label: 'Mushroom', emoji: '🍄', multiplier: 5, weight: 19 },
  { id: 'corn', label: 'Corn', emoji: '🌽', multiplier: 5, weight: 20 },
] as const;

export function getAutoGameSchema(rawGameId: string): GameSchemaConfig {
  const gameId = rawGameId.trim();
  const gameName = GAME_NAME_MAP[gameId] || gameId;
  const ctrl = getGameControlConfig();
  const perGame = ctrl.games[gameId];

  if (gameId === 'dragontiger') {
    const sideMult = perGame?.sideMultiplier ?? 2;
    const tieMult = perGame?.tieMultiplier ?? 45;
    return {
      gameId,
      gameName: 'Dragon and Tiger Slot',
      allowMultiChoice: true,
      chipOptions: [50000, 300000, 900000, 3000000, 15000000],
      choices: [
        { id: 'dragon', label: 'Dragon', emoji: '🐉', multiplierLabel: `${sideMult.toFixed(1)}×` },
        { id: 'tie', label: 'Tie', emoji: '⚡', multiplierLabel: `${tieMult.toFixed(1)}×` },
        { id: 'tiger', label: 'Tiger', emoji: '🐯', multiplierLabel: `${sideMult.toFixed(1)}×` },
      ],
    };
  }

  if (gameId === 'fruitwheel') {
    const fw = getFruitWheelSettings();
    return {
      gameId,
      gameName: 'LUCK 77',
      allowMultiChoice: true,
      chipOptions: [10000, 100000, 1000000, 5000000],
      choices: [
        { id: 'watermelon', label: 'Watermelon', emoji: '🍉', multiplierLabel: `${fw.watermelonMultiplier}×` },
        { id: '777', label: '77', emoji: '7️⃣', multiplierLabel: `${fw.sevenMultiplier}×` },
        { id: 'plum', label: 'Plum', emoji: '🍇', multiplierLabel: `${fw.plumMultiplier}×` },
      ],
    };
  }

  if (gameId === 'bigeater') {
    return {
      gameId,
      gameName: 'Big Eater',
      allowMultiChoice: true,
      chipOptions: [10000, 50000, 100000, 500000],
      choices: BIG_EATER_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
        emoji: item.emoji,
        multiplierLabel: `${item.multiplier}×`,
      })),
    };
  }

  if (gameId === 'jackpotslot') {
    return {
      gameId,
      gameName,
      allowMultiChoice: false,
      chipOptions: [20000, 100000, 1000000, 5000000],
      choices: [
        { id: 'spin', label: 'Auto Spin Pool', emoji: '🎰', multiplierLabel: 'Up to 40× + Jackpot' },
      ],
    };
  }

  if (gameId === 'lucky_77') {
    return {
      gameId,
      gameName,
      allowMultiChoice: true,
      chipOptions: [1000, 10000, 50000, 250000],
      choices: [
        { id: 'under', label: 'Under 7 (2–6)', emoji: '🎲', multiplierLabel: '2×' },
        { id: 'lucky7', label: 'Lucky 7', emoji: '7️⃣', multiplierLabel: '5×' },
        { id: 'over', label: 'Over 7 (8–12)', emoji: '👑', multiplierLabel: '2×' },
        { id: 'doubles', label: 'Doubles (6-6=15×)', emoji: '✨', multiplierLabel: '5×–15×' },
      ],
    };
  }

  if (gameId === 'greedy_king') {
    return {
      gameId,
      gameName,
      allowMultiChoice: true,
      chipOptions: [1000, 10000, 50000, 250000],
      choices: GREEDY_KING_SECTORS.map((s) => ({
        id: s.id,
        label: s.label,
        emoji: s.emoji,
        multiplierLabel: `${s.multiplier}×`,
      })),
    };
  }

  if (gameId === 'color_crown') {
    const meta: Record<string, { label: string; emoji: string }> = {
      gold: { label: 'Royal Gold', emoji: '🪙' },
      amethyst: { label: 'Amethyst', emoji: '🔮' },
      ruby: { label: 'Crimson Ruby', emoji: '♦️' },
      emerald: { label: 'Emerald', emoji: '💚' },
      sapphire: { label: 'Sapphire', emoji: '🔷' },
      pearl: { label: 'Ivory Pearl', emoji: '🤍' },
    };
    return {
      gameId,
      gameName,
      allowMultiChoice: true,
      chipOptions: [1000, 10000, 50000, 250000],
      choices: COLOR_CROWN_OPTIONS.map((c) => ({
        id: c,
        label: meta[c].label,
        emoji: meta[c].emoji,
        multiplierLabel: '2× / 4× / 10×',
      })),
    };
  }

  if (gameId === 'royal_crash') {
    return {
      gameId,
      gameName,
      allowMultiChoice: false,
      chipOptions: [1000, 10000, 50000, 250000],
      choices: [
        { id: 'flight', label: 'Falcon Flight', emoji: '🦅', multiplierLabel: 'Live / Auto Cashout' },
      ],
    };
  }

  if (gameId === 'dice') {
    return {
      gameId,
      gameName,
      allowMultiChoice: true,
      chipOptions: [100, 1000, 10000, 50000],
      choices: [
        { id: 'under', label: 'Under 7', emoji: '⬇️', multiplierLabel: '2×' },
        { id: 'seven', label: 'Lucky 7', emoji: '7️⃣', multiplierLabel: '4×' },
        { id: 'over', label: 'Over 7', emoji: '⬆️', multiplierLabel: '2×' },
      ],
    };
  }

  if (gameId === 'teenpatti') {
    return {
      gameId,
      gameName: 'TEEN PATTI',
      allowMultiChoice: true,
      chipOptions: [3000, 30000, 300000, 3000000, 6000000, 15000000],
      choices: [
        { id: 'wolf', label: 'Wolf', emoji: '🐺', multiplierLabel: '2.9×' },
        { id: 'lion', label: 'Lion', emoji: '🦁', multiplierLabel: '2.9×' },
        { id: 'dolphin', label: 'Dolphin', emoji: '🐬', multiplierLabel: '2.9×' },
      ],
    };
  }

  if (gameId === 'baccarat' || gameId === 'highcard') {
    return {
      gameId,
      gameName,
      allowMultiChoice: true,
      chipOptions: DEFAULT_CHIPS,
      choices: [
        { id: 'player', label: 'Royal Player', emoji: '👑', multiplierLabel: '2×' },
        { id: 'tie', label: 'Imperial Tie', emoji: '🤝', multiplierLabel: '8×' },
        { id: 'banker', label: 'House Banker', emoji: '🏛️', multiplierLabel: '2×' },
      ],
    };
  }

  if (gameId === 'hilo' || gameId === 'blackjack' || gameId === 'videopoker') {
    return {
      gameId,
      gameName,
      allowMultiChoice: false,
      chipOptions: DEFAULT_CHIPS,
      choices: [
        { id: 'hand_win', label: 'Royal Hand', emoji: '🃏', multiplierLabel: '2× (Blackjack/High 3×)' },
      ],
    };
  }

  if (gameId === 'rps') {
    return {
      gameId,
      gameName,
      allowMultiChoice: false,
      chipOptions: DEFAULT_CHIPS,
      choices: [
        { id: 'rock', label: 'Rock', emoji: '🪨', multiplierLabel: '2× (Tie 1×)' },
        { id: 'paper', label: 'Paper', emoji: '📜', multiplierLabel: '2× (Tie 1×)' },
        { id: 'scissors', label: 'Scissors', emoji: '✂️', multiplierLabel: '2× (Tie 1×)' },
      ],
    };
  }

  return {
    gameId,
    gameName,
    allowMultiChoice: false,
    chipOptions: DEFAULT_CHIPS,
    choices: [
      { id: 'champion', label: 'Gold Champion', emoji: '🏆', multiplierLabel: '2×' },
      { id: 'draw', label: 'Royal Draw', emoji: '⚖️', multiplierLabel: '4×' },
      { id: 'challenger', label: 'Amethyst AI', emoji: '⚔️', multiplierLabel: '2×' },
    ],
  };
}

interface RawRoundRow {
  id: string;
  game_id: string;
  round_number: number;
  status: AutoGameRoundStatus;
  started_at: number;
  betting_ends_at: number;
  result_ends_at: number;
  result_json: string | null;
  total_pot: number;
  total_payout: number;
  settled: number;
  created_at: string;
}

interface RawBetRow {
  id: string;
  round_id: string;
  game_id: string;
  round_number: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  choice: string;
  amount: number;
  auto_cashout: number | null;
  cashed_out_at: number | null;
  payout: number;
  multiplier: number;
  settled: number;
  created_at: string;
}

const COMPUTER_BOTS = [
  { id: 'cpu_bot_royal', username: 'royal_cpu', displayName: '🤖 Royal CPU' },
  { id: 'cpu_bot_crown', username: 'crown_bot', displayName: '🤖 Crown Bot' },
  { id: 'cpu_bot_velvet', username: 'velvet_ai', displayName: '🤖 Velvet AI' },
  { id: 'cpu_bot_lucky', username: 'lucky_bot', displayName: '🤖 Lucky Bot' },
  { id: 'cpu_bot_falcon', username: 'falcon_cpu', displayName: '🤖 Falcon CPU' },
  { id: 'cpu_bot_sultan', username: 'sultan_ai', displayName: '🤖 Sultan AI' },
  { id: 'cpu_bot_dragon', username: 'dragon_bot', displayName: '🐉 Dragon Bot' },
  { id: 'cpu_bot_tiger', username: 'tiger_ai', displayName: '🐯 Tiger AI' },
] as const;

function isComputerBotUserId(userId: string): boolean {
  return userId.startsWith('cpu_bot_');
}

function mapBetRow(r: RawBetRow): AutoGameBetRecord {
  return {
    id: r.id,
    roundId: r.round_id,
    gameId: r.game_id,
    roundNumber: r.round_number,
    userId: r.user_id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: r.avatar_url || AVATAR_OPTIONS[0].url,
    isComputer: isComputerBotUserId(r.user_id),
    choice: r.choice,
    amount: r.amount,
    autoCashout: r.auto_cashout,
    cashed_out_at: r.cashed_out_at,
    payout: r.payout,
    multiplier: r.multiplier,
    settled: Boolean(r.settled),
    createdAt: r.created_at,
  } as AutoGameBetRecord;
}

type AutoGameListener = (gameId: string, state: AutoGamePublicState) => void;
const listeners = new Set<AutoGameListener>();
const trackedGameIds = new Set<string>([
  'dragontiger',
  'fruitwheel',
  'bigeater',
  'jackpotslot',
  'lucky_77',
  'greedy_king',
  'color_crown',
  'royal_crash',
  'dice',
]);

export function registerAutoGameListener(fn: AutoGameListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function trackActiveAutoGame(gameId: string) {
  if (gameId && GAME_NAME_MAP[gameId]) {
    trackedGameIds.add(gameId);
  }
}

let onUserCoinsUpdatedHook: ((userId: string) => void) | null = null;
export function setAutoGameUserUpdateHook(hook: (userId: string) => void) {
  onUserCoinsUpdatedHook = hook;
}

export interface AutoGameBigWinEvent {
  gameId: string;
  gameName: string;
  roundId?: string;
  roundNumber: number;
  winnerName: string;
  winnerAvatar: string;
  payout: number;
  winners?: Array<{ displayName: string; avatarUrl: string; payout: number }>;
}

let onBigWinHook: ((event: AutoGameBigWinEvent) => void) | null = null;
export function setAutoGameBigWinHook(hook: (event: AutoGameBigWinEvent) => void) {
  onBigWinHook = hook;
}

function emitStateUpdate(gameId: string) {
  if (listeners.size === 0) return;
  const state = getAutoGameState(gameId);
  for (const fn of listeners) {
    try {
      fn(gameId, state);
    } catch {
      // ignore listener errors
    }
  }
}

function getLatestRoundRow(gameId: string): RawRoundRow | undefined {
  return db
    .prepare('SELECT * FROM auto_game_rounds WHERE game_id = ? ORDER BY round_number DESC LIMIT 1')
    .get(gameId) as RawRoundRow | undefined;
}

let cpuUsersEnsured = false;
function ensureComputerBotUsers() {
  if (cpuUsersEnsured) return;
  const nowIso = new Date().toISOString();
  const botAvatar = AVATAR_OPTIONS[0].url;
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, username, display_name, email, password_hash, avatar_url, bio,
      role, vip_tier, coins, xp, wins, gifts_sent_value, gifts_received_value,
      is_banned, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'Automated Royal Jutt Computer AI Player', 'user', 'none', 0, 0, 0, 0, 0, 1, ?)
  `);
  const impossibleHash = `cpu_locked_${crypto.randomBytes(16).toString('hex')}`;
  for (const bot of COMPUTER_BOTS) {
    stmt.run(bot.id, bot.username, bot.displayName, `${bot.username}@cpu.royaljutt.local`, impossibleHash, botAvatar, nowIso);
  }
  db.prepare("UPDATE users SET avatar_url = ? WHERE id LIKE 'cpu_bot_%' AND (avatar_url IS NULL OR trim(avatar_url) = '')").run(
    botAvatar
  );
  cpuUsersEnsured = true;
}

const roundBotWaveState = new Map<string, { lastSeedAt: number; waves: number }>();

function seedComputerBetsForRound(round: RawRoundRow): boolean {
  if (round.status !== 'betting') return false;
  const ctrl = getGameControlConfig();
  if (!ctrl.computerBotsEnabled) return false;
  const perGame = ctrl.games[round.game_id];
  if (perGame && perGame.enabled === false) return false;

  const nowMs = Date.now();
  const tracker = roundBotWaveState.get(round.id);
  if (tracker) {
    if (tracker.waves >= 3 || nowMs - tracker.lastSeedAt < 2200 || round.betting_ends_at - nowMs < 1200) {
      return false;
    }
  }

  ensureComputerBotUsers();
  const schema = getAutoGameSchema(round.game_id);
  if (schema.choices.length === 0 || schema.chipOptions.length === 0) return false;

  const maxBots = Math.min(COMPUTER_BOTS.length, Math.max(2, ctrl.botsPerRoundMax || 6));
  const botCount = tracker ? crypto.randomInt(2, Math.min(4, maxBots) + 1) : crypto.randomInt(3, maxBots + 1);
  const shuffledBots = [...COMPUTER_BOTS].sort(() => crypto.randomInt(-1, 2)).slice(0, botCount);
  let potDelta = 0;

  const upsertStmt = db.prepare(`
    INSERT INTO auto_game_bets (
      id, round_id, game_id, round_number, user_id, username, display_name,
      choice, amount, auto_cashout, cashed_out_at, payout, multiplier, settled, client_request_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, 0, NULL, ?)
    ON CONFLICT(round_id, user_id, choice) DO UPDATE SET amount = amount + excluded.amount
  `);

  const nowIso = new Date().toISOString();
  for (const bot of shuffledBots) {
    const choice =
      round.game_id === 'dragontiger'
        ? crypto.randomInt(0, 100) < 47
          ? 'dragon'
          : crypto.randomInt(0, 100) < 92
            ? 'tiger'
            : 'tie'
        : schema.choices[crypto.randomInt(0, schema.choices.length)].id;
    const chipIdx = crypto.randomInt(0, Math.min(4, schema.chipOptions.length));
    const amount = schema.chipOptions[chipIdx];
    const autoCashout = round.game_id === 'royal_crash' ? Number((1.4 + crypto.randomInt(1, 25) * 0.1).toFixed(2)) : null;
    upsertStmt.run(
      `agb_${crypto.randomUUID().slice(0, 12)}`,
      round.id,
      round.game_id,
      round.round_number,
      bot.id,
      bot.username,
      bot.displayName,
      choice,
      amount,
      autoCashout,
      nowIso
    );
    potDelta += amount;
  }

  if (potDelta > 0) {
    db.prepare('UPDATE auto_game_rounds SET total_pot = total_pot + ? WHERE id = ?').run(potDelta, round.id);
  }
  roundBotWaveState.set(round.id, {
    lastSeedAt: nowMs,
    waves: (tracker?.waves ?? 0) + 1,
  });
  return potDelta > 0;
}

function createNextRound(gameId: string, now = Date.now()): RawRoundRow {
  const prev = getLatestRoundRow(gameId);
  const roundNumber = prev ? prev.round_number + 1 : 1;
  const id = `agr_${gameId}_${roundNumber}_${crypto.randomUUID().slice(0, 6)}`;
  const startedAt = now;
  const ctrl = getGameControlConfig();
  const configuredDur = ctrl.games[gameId]?.bettingDurationSec;
  const durSec =
    gameId === 'teenpatti' && !configuredDur
      ? 11
      : (configuredDur ?? ctrl.globalBettingDurationSec ?? 10);
  const bettingMs = Math.max(5, Math.min(60, durSec)) * 1000;
  const resultMs = gameId === 'teenpatti' ? 7_000 : AUTO_RESULT_MS;
  const bettingEndsAt = now + bettingMs;
  const resultEndsAt = bettingEndsAt + resultMs;
  const createdAt = new Date(now).toISOString();

  db.prepare(`
    INSERT INTO auto_game_rounds (
      id, game_id, round_number, status, started_at, betting_ends_at, result_ends_at,
      result_json, total_pot, total_payout, settled, created_at
    ) VALUES (?, ?, ?, 'betting', ?, ?, ?, NULL, 0, 0, 0, ?)
  `).run(id, gameId, roundNumber, startedAt, bettingEndsAt, resultEndsAt, createdAt);

  const created = db.prepare('SELECT * FROM auto_game_rounds WHERE id = ?').get(id) as RawRoundRow;
  seedComputerBetsForRound(created);
  if (roundNumber % 20 === 0) {
    try {
      db.prepare(`
        DELETE FROM auto_game_bets
        WHERE round_id IN (
          SELECT id FROM auto_game_rounds
          WHERE game_id = ?
          ORDER BY round_number DESC
          LIMIT -1 OFFSET 30
        )
      `).run(gameId);
      db.prepare(`
        DELETE FROM auto_game_rounds
        WHERE game_id = ?
          AND id NOT IN (
            SELECT id FROM auto_game_rounds
            WHERE game_id = ?
            ORDER BY round_number DESC
            LIMIT 30
          )
      `).run(gameId, gameId);
    } catch {
      // non-fatal retention cleanup
    }
  }
  return db.prepare('SELECT * FROM auto_game_rounds WHERE id = ?').get(id) as RawRoundRow;
}

const CARD_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const CARD_SUITS = ['♠', '♥', '♣', '♦'] as const;

function computeGameOutcome(gameId: string, roundNumber: number): {
  summary: string;
  winningChoices: string[];
  detail: Record<string, unknown>;
  computePayout: (bet: RawBetRow) => { payout: number; multiplier: number };
} {
  if (gameId === 'dragontiger') {
    const ctrl = getGameControlConfig();
    const perGame = ctrl.games['dragontiger'];
    const sideMult = perGame?.sideMultiplier ?? 2;
    const tieMult = perGame?.tieMultiplier ?? 45;

    const dRank = crypto.randomInt(1, 14);
    const tRank = crypto.randomInt(1, 14);
    const dSuit = CARD_SUITS[crypto.randomInt(0, CARD_SUITS.length)];
    const tSuit = CARD_SUITS[crypto.randomInt(0, CARD_SUITS.length)];
    const winner: 'dragon' | 'tiger' | 'tie' = dRank > tRank ? 'dragon' : tRank > dRank ? 'tiger' : 'tie';
    const dLabel = CARD_RANKS[dRank - 1];
    const tLabel = CARD_RANKS[tRank - 1];

    return {
      summary:
        winner === 'tie'
          ? `Round #${roundNumber}: TIE (${dLabel}${dSuit} = ${tLabel}${tSuit}) · ${tieMult}×!`
          : `Round #${roundNumber}: ${winner === 'dragon' ? 'DRAGON' : 'TIGER'} Wins (${dLabel}${dSuit} vs ${tLabel}${tSuit})`,
      winningChoices: [winner],
      detail: {
        dragonCard: { rank: dRank, suit: dSuit, label: dLabel },
        tigerCard: { rank: tRank, suit: tSuit, label: tLabel },
        winner,
        sideMultiplier: sideMult,
        tieMultiplier: tieMult,
      },
      computePayout: (bet) => {
        if (bet.choice === winner) {
          const mult = winner === 'tie' ? tieMult : sideMult;
          return { payout: Math.floor(bet.amount * mult), multiplier: mult };
        }
        return { payout: 0, multiplier: 0 };
      },
    };
  }
  if (gameId === 'fruitwheel') {
    const settings = getFruitWheelSettings();
    const totalWeight = settings.watermelonWeight + settings.plumWeight + settings.sevenWeight;
    const roll = crypto.randomInt(0, totalWeight);
    let winningSymbol: FruitWheelSymbol;
    let winningSegment: number;
    let multiplier: number;
    if (roll < settings.watermelonWeight) {
      winningSymbol = 'watermelon';
      winningSegment = WATERMELON_SEGMENTS[crypto.randomInt(0, WATERMELON_SEGMENTS.length)];
      multiplier = settings.watermelonMultiplier;
    } else if (roll < settings.watermelonWeight + settings.plumWeight) {
      winningSymbol = 'plum';
      winningSegment = PLUM_SEGMENTS[crypto.randomInt(0, PLUM_SEGMENTS.length)];
      multiplier = settings.plumMultiplier;
    } else {
      winningSymbol = '777';
      winningSegment = SEVEN_SEGMENTS[crypto.randomInt(0, SEVEN_SEGMENTS.length)];
      multiplier = settings.sevenMultiplier;
    }
    return {
      summary: `Wheel #${roundNumber} landed on ${winningSymbol.toUpperCase()} (${multiplier}×)`,
      winningChoices: [winningSymbol],
      detail: { winningSymbol, winningSegment, multiplier },
      computePayout: (bet) =>
        bet.choice === winningSymbol ? { payout: bet.amount * multiplier, multiplier } : { payout: 0, multiplier: 0 },
    };
  }

  if (gameId === 'bigeater') {
    const totalWeight = BIG_EATER_ITEMS.reduce((acc, s) => acc + s.weight, 0);
    let roll = crypto.randomInt(0, totalWeight);
    let winIdx = 0;
    for (let i = 0; i < BIG_EATER_ITEMS.length; i++) {
      roll -= BIG_EATER_ITEMS[i].weight;
      if (roll < 0) {
        winIdx = i;
        break;
      }
    }
    const winItem = BIG_EATER_ITEMS[winIdx];
    return {
      summary: `Big Eater #${roundNumber}: ${winItem.emoji} ${winItem.label} (${winItem.multiplier}×)`,
      winningChoices: [winItem.id],
      detail: {
        winningItemId: winItem.id,
        winningLabel: winItem.label,
        winningMultiplier: winItem.multiplier,
        winningIndex: winIdx,
      },
      computePayout: (bet) =>
        bet.choice === winItem.id
          ? { payout: bet.amount * winItem.multiplier, multiplier: winItem.multiplier }
          : { payout: 0, multiplier: 0 },
    };
  }

  if (gameId === 'jackpotslot') {
    const settings = getJackpotSlotSettings();
    const weightEntries = SLOT_SYMBOLS.map((sym) => ({ sym, weight: Math.max(1, settings.weights[sym] ?? 10) }));
    const totalWeight = weightEntries.reduce((acc, w) => acc + w.weight, 0);
    const pickSym = (): JackpotFruitSymbol => {
      let r = crypto.randomInt(0, totalWeight);
      for (const entry of weightEntries) {
        r -= entry.weight;
        if (r < 0) return entry.sym;
      }
      return 'strawberry';
    };
    const grid: JackpotFruitSymbol[] = Array.from({ length: 9 }, () => pickSym());
    let totalLineMult = 0;
    const winningLines: Array<{ lineIndex: number; lineLabel: string; symbol: JackpotFruitSymbol; multiplier: number; cells: [number, number, number] }> = [];
    PAYLINES.forEach((pl, idx) => {
      const [a, b, c] = pl.cells;
      const sym = grid[a];
      if (grid[b] === sym && grid[c] === sym) {
        const mult = settings.multipliers[sym] ?? 5;
        totalLineMult += mult;
        winningLines.push({ lineIndex: idx, lineLabel: pl.label, symbol: sym, multiplier: mult, cells: pl.cells });
      }
    });
    const isJackpot = settings.jackpotEnabled && grid.every((s) => s === 'cherry');
    const jackpotPool = isJackpot ? settings.jackpotPool : 0;
    if (isJackpot) {
      saveJackpotSlotSettings({ ...settings, jackpotPool: settings.jackpotBase });
    }
    return {
      summary: isJackpot
        ? `MEGA JACKPOT #${roundNumber}! All 9 Cherries (+${jackpotPool.toLocaleString()})`
        : winningLines.length > 0
          ? `Slot #${roundNumber}: ${winningLines.map((l) => `${l.symbol} ${l.multiplier}×`).join(', ')}`
          : `Slot #${roundNumber}: No payline match`,
      winningChoices: winningLines.length > 0 || isJackpot ? ['spin'] : [],
      detail: { grid, winningLines, isJackpot, jackpotPool },
      computePayout: (bet) => {
        const linePay = bet.amount * totalLineMult;
        const jBonus = isJackpot ? Math.floor(jackpotPool) : 0;
        const payout = linePay + jBonus;
        const mult = bet.amount > 0 ? Number((payout / bet.amount).toFixed(2)) : 0;
        return { payout, multiplier: mult };
      },
    };
  }

  if (gameId === 'lucky_77') {
    const d1 = crypto.randomInt(1, 7);
    const d2 = crypto.randomInt(1, 7);
    const total = d1 + d2;
    const winningChoices: string[] = [];
    if (total < 7) winningChoices.push('under');
    else if (total === 7) winningChoices.push('lucky7');
    else winningChoices.push('over');
    if (d1 === d2) winningChoices.push('doubles');
    const doublesMult = d1 === 6 && d2 === 6 ? 15 : 5;
    return {
      summary: `Dice rolled ${d1} + ${d2} = ${total}${d1 === d2 ? ' (DOUBLES!)' : ''}`,
      winningChoices,
      detail: { dice: [d1, d2], total },
      computePayout: (bet) => {
        if (bet.choice === 'under' && total < 7) return { payout: bet.amount * 2, multiplier: 2 };
        if (bet.choice === 'lucky7' && total === 7) return { payout: bet.amount * 5, multiplier: 5 };
        if (bet.choice === 'over' && total > 7) return { payout: bet.amount * 2, multiplier: 2 };
        if (bet.choice === 'doubles' && d1 === d2) return { payout: bet.amount * doublesMult, multiplier: doublesMult };
        return { payout: 0, multiplier: 0 };
      },
    };
  }

  if (gameId === 'greedy_king') {
    const totalWeight = GREEDY_KING_SECTORS.reduce((acc, s) => acc + s.weight, 0);
    let roll = crypto.randomInt(0, totalWeight);
    let winIdx = 0;
    for (let i = 0; i < GREEDY_KING_SECTORS.length; i++) {
      roll -= GREEDY_KING_SECTORS[i].weight;
      if (roll < 0) {
        winIdx = i;
        break;
      }
    }
    const sec = GREEDY_KING_SECTORS[winIdx];
    return {
      summary: `Greedy King #${roundNumber}: ${sec.emoji} ${sec.label} (${sec.multiplier}×)`,
      winningChoices: [sec.id],
      detail: { winningSectorIndex: winIdx, winningSectorId: sec.id, winningMultiplier: sec.multiplier },
      computePayout: (bet) =>
        bet.choice === sec.id ? { payout: bet.amount * sec.multiplier, multiplier: sec.multiplier } : { payout: 0, multiplier: 0 },
    };
  }

  if (gameId === 'color_crown') {
    const rolledColors: [string, string, string] = [
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
    ];
    return {
      summary: `Color Crown #${roundNumber}: ${rolledColors.join(' · ').toUpperCase()}`,
      winningChoices: Array.from(new Set(rolledColors)),
      detail: { rolledColors },
      computePayout: (bet) => {
        const matches = rolledColors.filter((c) => c === bet.choice).length;
        const mult = matches === 1 ? 2 : matches === 2 ? 4 : matches === 3 ? 10 : 0;
        return { payout: bet.amount * mult, multiplier: mult };
      },
    };
  }

  if (gameId === 'royal_crash') {
    const r = Math.random();
    const raw = r < 0.06 ? 1.0 : 0.96 / Math.max(0.02, 1 - r);
    const crashAt = Number(Math.min(50, Math.max(1.05, raw)).toFixed(2));
    return {
      summary: `Falcon Crash #${roundNumber}: Flew to ${crashAt.toFixed(2)}×`,
      winningChoices: crashAt >= 1.5 ? ['flight'] : [],
      detail: { crashAt },
      computePayout: (bet) => {
        if (bet.cashed_out_at && bet.cashed_out_at <= crashAt) {
          return { payout: Math.floor(bet.amount * bet.cashed_out_at), multiplier: bet.cashed_out_at };
        }
        const target = bet.auto_cashout && bet.auto_cashout >= 1.1 ? bet.auto_cashout : 1.5;
        if (crashAt >= target) {
          return { payout: Math.floor(bet.amount * target), multiplier: target };
        }
        return { payout: 0, multiplier: 0 };
      },
    };
  }

  if (gameId === 'dice') {
    const d1 = crypto.randomInt(1, 7);
    const d2 = crypto.randomInt(1, 7);
    const total = d1 + d2;
    const win = total < 7 ? 'under' : total === 7 ? 'seven' : 'over';
    return {
      summary: `Royal Dice #${roundNumber}: ${d1} + ${d2} = ${total}`,
      winningChoices: [win],
      detail: { dice: [d1, d2], total },
      computePayout: (bet) => {
        if (bet.choice !== win) return { payout: 0, multiplier: 0 };
        const mult = win === 'seven' ? 4 : 2;
        return { payout: bet.amount * mult, multiplier: mult };
      },
    };
  }

  if (gameId === 'teenpatti') {
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const suits = ['♠', '♥', '♦', '♣'];
    const deck: Array<{ rank: string; suit: string; value: number }> = [];
    for (let s = 0; s < suits.length; s += 1) {
      for (let r = 0; r < ranks.length; r += 1) {
        deck.push({ rank: ranks[r], suit: suits[s], value: r + 2 });
      }
    }
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    const evalHand = (cards: Array<{ rank: string; suit: string; value: number }>) => {
      const vals = cards.map((c) => c.value).sort((a, b) => b - a);
      const isFlush = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
      const isNormalSeq = vals[0] === vals[1] + 1 && vals[1] === vals[2] + 1;
      const isA23 = vals[0] === 14 && vals[1] === 3 && vals[2] === 2;
      const isSeq = isNormalSeq || isA23;
      const seqHigh = isA23 ? 13.5 : vals[0];
      const tie = vals[0] * 400 + vals[1] * 20 + vals[2];

      if (vals[0] === vals[1] && vals[1] === vals[2]) {
        return { label: 'Trail', score: 6_000_000 + vals[0] * 1000 };
      }
      if (isFlush && isSeq) {
        return { label: 'Pure Sequence', score: 5_000_000 + Math.round(seqHigh * 1000) };
      }
      if (isSeq) {
        return { label: 'Sequence', score: 4_000_000 + Math.round(seqHigh * 1000) };
      }
      if (isFlush) {
        return { label: 'Color', score: 3_000_000 + tie };
      }
      if (vals[0] === vals[1] || vals[1] === vals[2] || vals[0] === vals[2]) {
        const pairVal = vals[0] === vals[1] ? vals[0] : vals[1] === vals[2] ? vals[1] : vals[0];
        const kicker = vals.find((v) => v !== pairVal) ?? 0;
        return { label: 'Pair', score: 2_000_000 + pairVal * 500 + kicker };
      }
      return { label: 'High Card', score: 1_000_000 + tie };
    };

    const hands = {
      wolf: deck.slice(0, 3),
      lion: deck.slice(3, 6),
      dolphin: deck.slice(6, 9),
    };
    const evals = {
      wolf: evalHand(hands.wolf),
      lion: evalHand(hands.lion),
      dolphin: evalHand(hands.dolphin),
    };

    const candidates: Array<{ id: 'wolf' | 'lion' | 'dolphin'; score: number }> = [
      { id: 'wolf' as const, score: evals.wolf.score },
      { id: 'lion' as const, score: evals.lion.score },
      { id: 'dolphin' as const, score: evals.dolphin.score },
    ].sort((a, b) => b.score - a.score);

    const winner = candidates[0].id;
    const winRank = evals[winner].label;
    const winCards = hands[winner].map((c) => `${c.rank}${c.suit}`).join(' ');
    const payoutMultiplier = 2.9;

    return {
      summary: `TEEN PATTI #${roundNumber}: ${winner.toUpperCase()} won with ${winRank} (${winCards})`,
      winningChoices: [winner],
      detail: {
        winner,
        hands,
        ranks: {
          wolf: evals.wolf.label,
          lion: evals.lion.label,
          dolphin: evals.dolphin.label,
        },
        payoutMultiplier,
      },
      computePayout: (bet) => {
        if (bet.choice !== winner) return { payout: 0, multiplier: 0 };
        return {
          payout: Math.floor(bet.amount * payoutMultiplier),
          multiplier: payoutMultiplier,
        };
      },
    };
  }

  if (gameId === 'baccarat' || gameId === 'highcard') {
    const playerVal = crypto.randomInt(1, 10);
    const bankerVal = crypto.randomInt(1, 10);
    const win = playerVal > bankerVal ? 'player' : bankerVal > playerVal ? 'banker' : 'tie';
    return {
      summary: `${GAME_NAME_MAP[gameId] || gameId} #${roundNumber}: Player ${playerVal} vs Banker ${bankerVal} (${win.toUpperCase()})`,
      winningChoices: [win],
      detail: { playerVal, bankerVal, winner: win },
      computePayout: (bet) => {
        if (bet.choice === win) {
          const mult = win === 'tie' ? 8 : 2;
          return { payout: bet.amount * mult, multiplier: mult };
        }
        if (win === 'tie') return { payout: bet.amount, multiplier: 1 };
        return { payout: 0, multiplier: 0 };
      },
    };
  }

  if (gameId === 'hilo' || gameId === 'blackjack' || gameId === 'videopoker') {
    const playerScore = crypto.randomInt(15, 22);
    const dealerScore = crypto.randomInt(16, 23);
    const playerWon = dealerScore > 21 || playerScore > dealerScore;
    const isPush = playerScore === dealerScore && dealerScore <= 21;
    const mult = playerScore === 21 && playerWon ? 2.5 : playerWon ? 2 : isPush ? 1 : 0;
    return {
      summary: `${GAME_NAME_MAP[gameId]} #${roundNumber}: Hand ${playerScore} vs House ${dealerScore > 21 ? 'Bust' : dealerScore}`,
      winningChoices: playerWon ? ['hand_win'] : [],
      detail: { playerScore, dealerScore, mult },
      computePayout: (bet) => ({ payout: Math.floor(bet.amount * mult), multiplier: mult }),
    };
  }

  if (gameId === 'rps') {
    const opts = ['rock', 'paper', 'scissors'] as const;
    const house = opts[crypto.randomInt(0, 3)];
    const beats: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const winChoice = Object.keys(beats).find((k) => beats[k] === house)!;
    return {
      summary: `RPS #${roundNumber}: Royal AI threw ${house.toUpperCase()}`,
      winningChoices: [winChoice],
      detail: { house },
      computePayout: (bet) => {
        if (bet.choice === house) return { payout: bet.amount, multiplier: 1 };
        if (beats[bet.choice] === house) return { payout: bet.amount * 2, multiplier: 2 };
        return { payout: 0, multiplier: 0 };
      },
    };
  }

  // Unified Arena Match Auto-Resolution for Strategy / Board / Arcade / Puzzle / Word games
  const roll = crypto.randomInt(0, 100);
  const winner = roll < 46 ? 'champion' : roll < 90 ? 'challenger' : 'draw';
  const champScore = winner === 'champion' ? crypto.randomInt(75, 100) : crypto.randomInt(40, 72);
  const aiScore = winner === 'challenger' ? crypto.randomInt(75, 100) : winner === 'draw' ? champScore : crypto.randomInt(40, 72);
  return {
    summary: `${GAME_NAME_MAP[gameId] || gameId} #${roundNumber}: ${
      winner === 'champion' ? 'Gold Champion Won' : winner === 'challenger' ? 'Amethyst AI Won' : 'Royal Draw'
    } (${champScore}–${aiScore})`,
    winningChoices: [winner],
    detail: { winner, champScore, aiScore },
    computePayout: (bet) => {
      if (bet.choice !== winner) return { payout: 0, multiplier: 0 };
      const mult = winner === 'draw' ? 4 : 2;
      return { payout: bet.amount * mult, multiplier: mult };
    },
  };
}

function lockAndResolveRound(round: RawRoundRow) {
  const tx = db.transaction(() => {
    // Atomic idempotency guard: prevent duplicate resolution or duplicate rewards!
    const lockRes = db
      .prepare("UPDATE auto_game_rounds SET status = 'result', settled = 1 WHERE id = ? AND settled = 0")
      .run(round.id);
    if (lockRes.changes !== 1) return false;

    const bets = db.prepare('SELECT * FROM auto_game_bets WHERE round_id = ?').all(round.id) as RawBetRow[];
    const outcome = computeGameOutcome(round.game_id, round.round_number);

    let totalPot = 0;
    let totalPayout = 0;
    let winnersCount = 0;
    let realPlayerBetsCount = 0;
    let realPlayerPayout = 0;
    const settledUserIds = new Set<string>();
    const nowIso = new Date().toISOString();

    const winnerTotals = new Map<string, { userId: string; displayName: string; isBot: boolean; payout: number }>();
    let topWinner: { userId: string; displayName: string; payout: number } | null = null;
    for (const bet of bets) {
      totalPot += bet.amount;
      const isBot = isComputerBotUserId(bet.user_id);
      if (!isBot) realPlayerBetsCount++;

      const { payout, multiplier } = outcome.computePayout(bet);
      // Atomic per-bet guard so a bet can NEVER be rewarded twice
      const betUpdate = db
        .prepare('UPDATE auto_game_bets SET payout = ?, multiplier = ?, settled = 1 WHERE id = ? AND settled = 0')
        .run(payout, multiplier, bet.id);

      if (betUpdate.changes === 1 && payout > 0) {
        totalPayout += payout;
        winnersCount++;
        const existingW = winnerTotals.get(bet.user_id);
        winnerTotals.set(bet.user_id, {
          userId: bet.user_id,
          displayName: bet.display_name,
          isBot,
          payout: (existingW?.payout ?? 0) + payout,
        });
        if (!topWinner || (!isBot && isComputerBotUserId(topWinner.userId)) || payout > topWinner.payout) {
          topWinner = { userId: bet.user_id, displayName: bet.display_name, payout };
        }
        if (!isBot) {
          realPlayerPayout += payout;
          const isProfit = payout > bet.amount;
          const rxp = computeGameRoundXp({ won: isProfit, payout });
          awardUserCoins(
            bet.user_id,
            payout,
            `${GAME_NAME_MAP[round.game_id] || round.game_id} #${round.round_number} Reward (${multiplier}×)`,
            { xp: rxp.idXp, gameXp: rxp.gameXp, wins: isProfit ? 1 : 0 },
            { category: 'games' }
          );
          settledUserIds.add(bet.user_id);
        }
      }
    }

    const topWinners = Array.from(winnerTotals.values())
      .sort((a, b) => Number(a.isBot) - Number(b.isBot) || b.payout - a.payout)
      .slice(0, 3)
      .map((w) => {
        const u = getUserById(w.userId);
        return {
          userId: w.userId,
          displayName: w.displayName,
          avatarUrl: u?.avatar_url || AVATAR_OPTIONS[0].url,
          payout: w.payout,
        };
      });

    const resultPayload: AutoGameResultPayload = {
      summary: outcome.summary,
      winningChoices: outcome.winningChoices,
      detail: { ...outcome.detail, topWinners },
      winnersCount,
      totalPot,
      totalPayout,
    };

    db.prepare(
      'UPDATE auto_game_rounds SET result_json = ?, total_pot = ?, total_payout = ? WHERE id = ?'
    ).run(JSON.stringify(resultPayload), totalPot, totalPayout, round.id);

    if (realPlayerBetsCount > 0) {
      db.prepare(
        'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        crypto.randomUUID(),
        'auto_arena',
        round.game_id,
        null,
        realPlayerPayout,
        `${outcome.summary} · Pot ${totalPot.toLocaleString()} · Paid ${realPlayerPayout.toLocaleString()}`,
        nowIso
      );
    }

    return { userIds: Array.from(settledUserIds), topWinner, topWinners };
  });

  const res = tx();
  roundBotWaveState.delete(round.id);
  if (res && typeof res === 'object') {
    if (onUserCoinsUpdatedHook) {
      res.userIds.forEach(onUserCoinsUpdatedHook);
    }
    if (res.topWinner && res.topWinner.payout > 0 && onBigWinHook) {
      const winnerRow = getUserById(res.topWinner.userId);
      onBigWinHook({
        gameId: round.game_id,
        gameName: round.game_id === 'fruitwheel' ? 'LUCK 77' : GAME_NAME_MAP[round.game_id] || round.game_id,
        roundId: round.id,
        roundNumber: round.round_number,
        winnerName: res.topWinner.displayName,
        winnerAvatar: winnerRow?.avatar_url || AVATAR_OPTIONS[0].url,
        payout: res.topWinner.payout,
        winners: res.topWinners.map((w) => ({
          displayName: w.displayName,
          avatarUrl: w.avatarUrl,
          payout: w.payout,
        })),
      });
    }
  }
}

export function ensureAndAdvanceRound(gameId: string): { round: RawRoundRow; changed: boolean } {
  const now = Date.now();
  let round = getLatestRoundRow(gameId);
  let changed = false;

  if (!round) {
    round = createNextRound(gameId, now);
    changed = true;
    return { round, changed };
  }

  if (round.status === 'betting' && now >= round.betting_ends_at) {
    lockAndResolveRound(round);
    round = getLatestRoundRow(gameId)!;
    changed = true;
  } else if (round.status === 'betting') {
    if (seedComputerBetsForRound(round)) {
      changed = true;
    }
  }

  if (round.status === 'result' && now >= round.result_ends_at) {
    round = createNextRound(gameId, now);
    changed = true;
  }

  return { round, changed };
}

export function getAutoGameState(rawGameId: string, viewerUserId?: string): AutoGamePublicState {
  const gameId = rawGameId.trim();
  trackActiveAutoGame(gameId);
  const schema = getAutoGameSchema(gameId);
  const { round } = ensureAndAdvanceRound(gameId);
  const now = Date.now();

  const roundBets = db
    .prepare(
      `SELECT b.*, u.avatar_url as avatar_url
       FROM auto_game_bets b
       LEFT JOIN users u ON u.id = b.user_id
       WHERE b.round_id = ?
       ORDER BY b.created_at DESC LIMIT 40`
    )
    .all(round.id) as RawBetRow[];

  const myBets = viewerUserId
    ? (db
        .prepare(
          `SELECT b.*, u.avatar_url as avatar_url
           FROM auto_game_bets b
           LEFT JOIN users u ON u.id = b.user_id
           WHERE b.round_id = ? AND b.user_id = ?
           ORDER BY b.created_at DESC`
        )
        .all(round.id, viewerUserId) as RawBetRow[]).map(mapBetRow)
    : [];

  let parsedResult: AutoGameResultPayload | null = null;
  if (round.result_json) {
    try {
      parsedResult = JSON.parse(round.result_json) as AutoGameResultPayload;
    } catch {
      parsedResult = null;
    }
  }

  const prevRoundRows = db
    .prepare("SELECT id, round_number, result_json, total_pot, total_payout, created_at FROM auto_game_rounds WHERE game_id = ? AND status = 'result' AND result_json IS NOT NULL ORDER BY round_number DESC LIMIT 12")
    .all(gameId) as Array<{
      id: string;
      round_number: number;
      result_json: string;
      total_pot: number;
      total_payout: number;
      created_at: string;
    }>;

  const recentRounds = prevRoundRows.map((r) => {
    let parsed: Partial<AutoGameResultPayload> = {};
    try {
      parsed = JSON.parse(r.result_json) as Partial<AutoGameResultPayload>;
    } catch {
      parsed = {};
    }
    return {
      roundId: r.id,
      roundNumber: r.round_number,
      summary: parsed.summary || `Round #${r.round_number}`,
      winningChoices: Array.isArray(parsed.winningChoices) ? parsed.winningChoices : [],
      totalPot: r.total_pot,
      totalPayout: r.total_payout,
      createdAt: r.created_at,
    };
  });

  const potTotals = db
    .prepare('SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as pot FROM auto_game_bets WHERE round_id = ?')
    .get(round.id) as { cnt: number; pot: number };

  const ctrl = getGameControlConfig();
  const perGame = ctrl.games[gameId];
  const bettingDurationSec = perGame?.bettingDurationSec ?? ctrl.globalBettingDurationSec ?? 10;
  const unlimitedBets = perGame?.unlimitedBets ?? ctrl.unlimitedBets ?? true;
  const enabled = perGame ? perGame.enabled !== false : true;

  return {
    gameId,
    gameName: schema.gameName,
    roundId: round.id,
    roundNumber: round.round_number,
    status: round.status,
    startedAt: round.started_at,
    bettingEndsAt: round.betting_ends_at,
    resultEndsAt: round.result_ends_at,
    serverNow: now,
    bettingDurationSec,
    unlimitedBets,
    enabled,
    allowMultiChoice: schema.allowMultiChoice,
    choices: schema.choices,
    chipOptions: schema.chipOptions,
    totalPot: potTotals.pot,
    totalBetsCount: potTotals.cnt,
    myBets,
    recentBets: roundBets.map(mapBetRow),
    result: parsedResult,
    recentRounds,
  };
}

export function placeAutoGameBet(params: {
  userId: string;
  gameId: string;
  choice: string;
  amount: number;
  clientRequestId?: string;
  autoCashout?: number;
}): { state: AutoGamePublicState; bet: AutoGameBetRecord; userCoins: number } {
  const gameId = params.gameId.trim();
  trackActiveAutoGame(gameId);
  const schema = getAutoGameSchema(gameId);
  const ctrl = getGameControlConfig();
  const perGame = ctrl.games[gameId];

  if (perGame && perGame.enabled === false) {
    throw new Error(`${schema.gameName} is currently paused by the Admin.`);
  }

  const unlimitedBets = perGame?.unlimitedBets ?? ctrl.unlimitedBets ?? true;
  const minBet = perGame?.minBet ?? 100;
  const maxBet = unlimitedBets ? 100_000_000_000 : (perGame?.maxBet ?? 10_000_000);
  const bettingSec = perGame?.bettingDurationSec ?? ctrl.globalBettingDurationSec ?? 10;

  const cleanChoice = params.choice.trim();
  if (!schema.choices.some((c) => c.id === cleanChoice)) {
    throw new Error('Invalid bet option for this game.');
  }

  const amount = Math.floor(Number(params.amount));
  if (!Number.isFinite(amount) || amount < minBet || amount > maxBet) {
    throw new Error(
      unlimitedBets
        ? `Bet amount must be at least ${minBet.toLocaleString()} Royal Coins.`
        : `Bet amount must be between ${minBet.toLocaleString()} and ${maxBet.toLocaleString()} Royal Coins.`
    );
  }

  const tx = db.transaction(() => {
    const { round } = ensureAndAdvanceRound(gameId);
    const now = Date.now();
    if (round.status !== 'betting' || now >= round.betting_ends_at) {
      throw new Error(`Betting is locked for this round! Wait for the next ${bettingSec}s round.`);
    }

    // Prevent duplicate client submission (network retry / double tap)
    if (params.clientRequestId) {
      const dupReq = db
        .prepare('SELECT id FROM auto_game_bets WHERE client_request_id = ?')
        .get(params.clientRequestId);
      if (dupReq) {
        throw new Error('Duplicate bet request blocked.');
      }
    }

    // Support unlimited multi-tap & Double 2x stacking on multi-choice or unlimited games
    let existingBetToAccumulate: RawBetRow | undefined;
    if (!schema.allowMultiChoice && !unlimitedBets) {
      const existingAny = db
        .prepare('SELECT id FROM auto_game_bets WHERE round_id = ? AND user_id = ?')
        .get(round.id, params.userId);
      if (existingAny) {
        throw new Error(`You have already placed your bet for this ${bettingSec}s round.`);
      }
    } else {
      const existingChoice = db
        .prepare('SELECT * FROM auto_game_bets WHERE round_id = ? AND user_id = ? AND choice = ?')
        .get(round.id, params.userId, cleanChoice) as RawBetRow | undefined;
      if (existingChoice) {
        if (!unlimitedBets && existingChoice.amount + amount > maxBet) {
          throw new Error(`Maximum ${maxBet.toLocaleString()} coins per choice in a round.`);
        }
        existingBetToAccumulate = existingChoice;
      }
    }

    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < amount) throw new Error('Insufficient Royal Coins for this bet.');

    const autoCashout =
      gameId === 'royal_crash' && params.autoCashout && Number(params.autoCashout) >= 1.1
        ? Number(Math.min(50, Number(params.autoCashout)).toFixed(2))
        : null;

    const betId = existingBetToAccumulate ? existingBetToAccumulate.id : `agb_${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date(now).toISOString();

    const betXp = computeGameRoundXp({ won: false });
    const nextCoins = awardUserCoins(
      user.id,
      -amount,
      `${schema.gameName} Round #${round.round_number} Bet (${cleanChoice})`,
      { xp: betXp.idXp, gameXp: betXp.gameXp },
      { category: 'games' }
    );

    if (existingBetToAccumulate) {
      db.prepare('UPDATE auto_game_bets SET amount = amount + ?, client_request_id = COALESCE(?, client_request_id) WHERE id = ?').run(
        amount,
        params.clientRequestId || null,
        betId
      );
    } else {
      db.prepare(`
        INSERT INTO auto_game_bets (
          id, round_id, game_id, round_number, user_id, username, display_name,
          choice, amount, auto_cashout, cashed_out_at, payout, multiplier, settled, client_request_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, 0, ?, ?)
      `).run(
        betId,
        round.id,
        gameId,
        round.round_number,
        user.id,
        user.username,
        user.display_name,
        cleanChoice,
        amount,
        autoCashout,
        params.clientRequestId || null,
        nowIso
      );
    }

    db.prepare('UPDATE auto_game_rounds SET total_pot = total_pot + ? WHERE id = ?').run(amount, round.id);

    const betRow = db
      .prepare(
        `SELECT b.*, u.avatar_url FROM auto_game_bets b LEFT JOIN users u ON u.id = b.user_id WHERE b.id = ?`
      )
      .get(betId) as RawBetRow;
    return { bet: mapBetRow(betRow), userCoins: nextCoins };
  });

  const { bet, userCoins } = tx();
  if (onUserCoinsUpdatedHook) onUserCoinsUpdatedHook(params.userId);
  emitStateUpdate(gameId);
  return { state: getAutoGameState(gameId, params.userId), bet, userCoins };
}

export function getAutoGameHistory(rawGameId: string, userId?: string, limit = 30): {
  roundHistory: AutoGamePublicState['recentRounds'];
  myHistory: AutoGameHistoryRecord[];
  allBetsHistory: AutoGameHistoryRecord[];
} {
  const gameId = rawGameId.trim();
  const state = getAutoGameState(gameId, userId);

  const mapHist = (rows: Array<RawBetRow & { result_json?: string | null }>): AutoGameHistoryRecord[] =>
    rows.map((r) => {
      let summary: string | null = null;
      if (r.result_json) {
        try {
          summary = (JSON.parse(r.result_json) as Partial<AutoGameResultPayload>).summary || null;
        } catch {
          summary = null;
        }
      }
      return {
        id: r.id,
        roundId: r.round_id,
        gameId: r.game_id,
        roundNumber: r.round_number,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        isComputer: isComputerBotUserId(r.user_id),
        choice: r.choice,
        amount: r.amount,
        payout: r.payout,
        multiplier: r.multiplier,
        settled: Boolean(r.settled),
        resultSummary: summary,
        createdAt: r.created_at,
      };
    });

  const myRows = userId
    ? (db
        .prepare(
          `SELECT b.*, r.result_json FROM auto_game_bets b
           LEFT JOIN auto_game_rounds r ON r.id = b.round_id
           WHERE b.game_id = ? AND b.user_id = ?
           ORDER BY b.created_at DESC LIMIT ?`
        )
        .all(gameId, userId, limit) as Array<RawBetRow & { result_json?: string | null }>)
    : [];

  const allRows = db
    .prepare(
      `SELECT b.*, r.result_json FROM auto_game_bets b
       LEFT JOIN auto_game_rounds r ON r.id = b.round_id
       WHERE b.game_id = ?
       ORDER BY b.created_at DESC LIMIT ?`
    )
    .all(gameId, limit) as Array<RawBetRow & { result_json?: string | null }>;

  return {
    roundHistory: state.recentRounds,
    myHistory: mapHist(myRows),
    allBetsHistory: mapHist(allRows),
  };
}

let autoGameTicker: ReturnType<typeof setInterval> | null = null;

export function startAutoGameEngine() {
  if (autoGameTicker) return;
  for (const gameId of trackedGameIds) {
    ensureAndAdvanceRound(gameId);
  }
  autoGameTicker = setInterval(() => {
    for (const gameId of Array.from(trackedGameIds)) {
      try {
        const { changed } = ensureAndAdvanceRound(gameId);
        if (changed) {
          emitStateUpdate(gameId);
        }
      } catch (err) {
        console.error(`[AutoGame] tick error for ${gameId}:`, err);
      }
    }
  }, 450);
}
