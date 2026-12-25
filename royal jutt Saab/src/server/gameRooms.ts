import crypto from 'crypto';
import type { WebSocket } from 'ws';
import {
  COLOR_CROWN_OPTIONS,
  GREEDY_KING_SECTORS,
  awardUserCoins,
  db,
  getUserById,
} from './db.ts';
import { GAME_CATALOG } from '../shared/gameCatalog.ts';
import type {
  GameRoomChatMessage,
  GameRoomPlayer,
  GameRoomSnapshot,
  GameRoomSummary,
  HdGameId,
} from '../shared/types.ts';

interface GameRoomSession {
  id: string;
  title: string;
  gameId: HdGameId;
  stakeCoins: number;
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  hostName: string;
  isPrivate: boolean;
  potCoins: number;
  players: GameRoomPlayer[];
  chat: GameRoomChatMessage[];
  state: Record<string, unknown>;
  winnerId: string | null;
  winnerName: string | null;
  lastActionText: string;
  autoStartAt?: number | null;
  createdAt: string;
  botTimer?: NodeJS.Timeout;
  settled?: boolean;
}

const gameRooms = new Map<string, GameRoomSession>();
const userActiveGameRoom = new Map<string, string>(); // userId -> roomId

type SendToUserFn = (userId: string, payload: unknown) => void;
type PushProfileFn = (userId: string) => void;

let sendToUserHook: SendToUserFn = () => {};
let pushProfileHook: PushProfileFn = () => {};

export function registerGameRoomHooks(hooks: {
  sendToUser: SendToUserFn;
  pushProfile: PushProfileFn;
}) {
  sendToUserHook = hooks.sendToUser;
  pushProfileHook = hooks.pushProfile;
}

const VALID_HD_GAMES: HdGameId[] = [
  'ludo_hd',
  'carrom_hd',
  'pool_8ball',
  'chess_hd',
  'dominoes_hd',
  'teenpatti',
  'lucky_77',
  'greedy_king',
  'snakes_ladders',
  'royal_crash',
  'color_crown',
];

const DEFAULT_MAX_PLAYERS: Record<HdGameId, number> = {
  ludo_hd: 4,
  carrom_hd: 2,
  pool_8ball: 2,
  chess_hd: 2,
  dominoes_hd: 4,
  teenpatti: 4,
  lucky_77: 6,
  greedy_king: 6,
  snakes_ladders: 4,
  royal_crash: 6,
  color_crown: 6,
};

function defaultAvatarForBot(idx: number) {
  const list = [
    '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
    '/src/assets/images/avatar_emperor_1797175835998.jpg',
    '/src/assets/images/avatar_empress_1797175836031.jpg',
    '/src/assets/images/gift_imperial_crown_1797175836934.jpg',
  ];
  return list[idx % list.length];
}

// =========================================================================
// Helper: Sanitize private state (e.g., Teen Patti hidden hole cards, Domino hands)
// =========================================================================
function sanitizeStateForViewer(room: GameRoomSession, viewerId: string): Record<string, unknown> {
  if (room.gameId === 'teenpatti') {
    const s = room.state as {
      phase?: string;
      hands?: Record<string, Array<{ suit: string; rank: string; value: number }>>;
      seenMap?: Record<string, boolean>;
      packedMap?: Record<string, boolean>;
      betsMap?: Record<string, number>;
      evaluations?: Record<string, { label: string; score: number }>;
      turnIndex?: number;
      currentStake?: number;
      roundPot?: number;
      dealerIndex?: number;
    };
    const isShowdown = s.phase === 'showdown' || room.status === 'finished';
    const rawHands = s.hands || {};
    const sanitizedHands: Record<string, Array<{ suit: string; rank: string; value: number } | null>> = {};
    for (const [uid, cards] of Object.entries(rawHands)) {
      const revealToViewer =
        isShowdown || (uid === viewerId && Boolean(s.seenMap?.[uid]));
      sanitizedHands[uid] = revealToViewer ? cards : cards.map(() => null);
    }
    return {
      ...s,
      hands: sanitizedHands,
    };
  }

  if (room.gameId === 'dominoes_hd' && room.status !== 'finished') {
    const s = room.state as {
      hands?: Record<string, Array<[number, number]>>;
      boneyard?: Array<[number, number]>;
      chain?: Array<[number, number]>;
      turnIndex?: number;
      passesInRow?: number;
    };
    const rawHands = s.hands || {};
    const handCounts: Record<string, number> = {};
    const visibleHands: Record<string, Array<[number, number]>> = {};
    for (const [uid, tiles] of Object.entries(rawHands)) {
      handCounts[uid] = tiles.length;
      if (uid === viewerId) visibleHands[uid] = tiles;
    }
    return {
      turnIndex: s.turnIndex ?? 0,
      chain: s.chain ?? [],
      boneyardCount: s.boneyard?.length ?? 0,
      handCounts,
      myHand: visibleHands[viewerId] ?? [],
      passesInRow: s.passesInRow ?? 0,
    };
  }

  return room.state;
}

function buildSnapshot(room: GameRoomSession, viewerId: string): GameRoomSnapshot {
  return {
    id: room.id,
    title: room.title,
    gameId: room.gameId,
    stakeCoins: room.stakeCoins,
    maxPlayers: room.maxPlayers,
    status: room.status,
    hostId: room.hostId,
    hostName: room.hostName,
    isPrivate: room.isPrivate,
    potCoins: room.potCoins,
    players: room.players,
    chat: room.chat.slice(-40),
    state: sanitizeStateForViewer(room, viewerId),
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    lastActionText: room.lastActionText,
    autoStartAt: room.status === 'waiting' ? room.autoStartAt ?? null : null,
    serverNow: Date.now(),
    createdAt: room.createdAt,
  };
}

function broadcastGameRoom(room: GameRoomSession) {
  for (const p of room.players) {
    if (!p.isBot && p.connected) {
      sendToUserHook(p.userId, {
        type: 'gameroom:state',
        room: buildSnapshot(room, p.userId),
      });
    }
  }
}

export function getLiveGameRooms(gameFilter?: string): GameRoomSummary[] {
  const list: GameRoomSummary[] = [];
  for (const r of gameRooms.values()) {
    if (gameFilter && gameFilter !== 'all' && r.gameId !== gameFilter) continue;
    list.push({
      id: r.id,
      title: r.title,
      gameId: r.gameId,
      stakeCoins: r.stakeCoins,
      maxPlayers: r.maxPlayers,
      playerCount: r.players.filter((p) => !p.isBot).length,
      botCount: r.players.filter((p) => p.isBot).length,
      status: r.status,
      hostId: r.hostId,
      hostName: r.hostName,
      isPrivate: r.isPrivate,
      potCoins: r.potCoins,
      createdAt: r.createdAt,
    });
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function settleMatchWinner(room: GameRoomSession, winnerId: string | null, winnerName: string | null, summary: string) {
  if (room.settled) return;
  room.settled = true;
  room.status = 'finished';
  room.winnerId = winnerId;
  room.winnerName = winnerName;
  room.lastActionText = summary;
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = undefined;
  }

  const catalogItem = GAME_CATALOG.find((g) => g.id === room.gameId);
  const practiceReward = catalogItem?.rewardCoins ? Math.min(50000, catalogItem.rewardCoins) : 10000;
  let rewardCoins = 0;

  if (winnerId) {
    const winnerPlayer = room.players.find((p) => p.userId === winnerId);
    if (winnerPlayer && !winnerPlayer.isBot) {
      rewardCoins = room.potCoins > 0 ? room.potCoins : practiceReward;
      awardUserCoins(winnerId, rewardCoins, `Won ${catalogItem?.name || room.gameId} Online`, {
        xp: 50,
        wins: 1,
      });
      pushProfileHook(winnerId);
    }
    // Grant participation XP to human losers
    for (const p of room.players) {
      if (!p.isBot && p.userId !== winnerId) {
        awardUserCoins(p.userId, 0, `Played ${catalogItem?.name || room.gameId}`, { xp: 10 });
        pushProfileHook(p.userId);
      }
    }
  } else {
    // Draw: refund stakes to real players
    for (const p of room.players) {
      if (!p.isBot && p.paidStake > 0) {
        awardUserCoins(p.userId, p.paidStake, `Draw refund (${catalogItem?.name || room.gameId})`, { xp: 10 });
        pushProfileHook(p.userId);
      }
    }
  }

  db.prepare(
    'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    room.id,
    room.gameId,
    winnerId && !winnerId.startsWith('bot-') ? winnerId : null,
    rewardCoins,
    summary.slice(0, 140),
    new Date().toISOString()
  );
}

// =========================================================================
// LUDO HD ENGINE (15x15 classic 4-token per player)
// =========================================================================
const LUDO_HD_SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const LUDO_HD_COLORS = ['gold', 'violet', 'emerald', 'crimson'] as const;

function initLudoHdState(players: GameRoomPlayer[]) {
  const tokens: Record<string, [number, number, number, number]> = {};
  const colors: Record<string, string> = {};
  players.forEach((p, idx) => {
    tokens[p.userId] = [-1, -1, -1, -1];
    colors[p.userId] = LUDO_HD_COLORS[idx % 4];
  });
  return {
    turnIndex: 0,
    tokens,
    colors,
    lastRoll: null as number | null,
    canRoll: true,
    mustMove: false,
    consecutiveSixes: 0,
  };
}

function ludoGlobalPos(relPos: number, playerIndex: number, totalPlayers: number): number | null {
  if (relPos < 0 || relPos >= 51) return null;
  const offset = totalPlayers === 2 ? playerIndex * 26 : playerIndex * 13;
  return (relPos + offset) % 52;
}

function ludoMovableTokens(tokens: number[], roll: number): number[] {
  const list: number[] = [];
  tokens.forEach((pos, idx) => {
    if (pos === 56) return;
    if (pos === -1) {
      if (roll === 6) list.push(idx);
    } else if (pos + roll <= 56) {
      list.push(idx);
    }
  });
  return list;
}

function handleLudoHdAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  const s = room.state as ReturnType<typeof initLudoHdState>;
  const currentPlayer = room.players[s.turnIndex];
  if (!currentPlayer || currentPlayer.userId !== userId) return 'Not your turn.';

  if (action.kind === 'roll') {
    if (!s.canRoll) return 'Select a token to move first.';
    const roll = crypto.randomInt(1, 7);
    s.lastRoll = roll;
    if (roll === 6) {
      s.consecutiveSixes += 1;
      if (s.consecutiveSixes >= 3) {
        s.consecutiveSixes = 0;
        s.canRoll = true;
        s.mustMove = false;
        s.turnIndex = (s.turnIndex + 1) % room.players.length;
        room.lastActionText = `${currentPlayer.displayName} rolled three 6s in a row — turn skipped!`;
        return null;
      }
    } else {
      s.consecutiveSixes = 0;
    }

    const movable = ludoMovableTokens(s.tokens[userId], roll);
    if (movable.length === 0) {
      s.canRoll = true;
      s.mustMove = false;
      s.turnIndex = (s.turnIndex + 1) % room.players.length;
      room.lastActionText = `${currentPlayer.displayName} rolled ${roll} — no legal moves.`;
      return null;
    }
    s.canRoll = false;
    s.mustMove = true;
    room.lastActionText = `${currentPlayer.displayName} rolled a ${roll}! Select a token.`;
    return null;
  }

  if (action.kind === 'move') {
    if (!s.mustMove || s.lastRoll === null) return 'Roll the dice first.';
    const tokIdx = Math.floor(Number(action.tokenIndex ?? -1));
    if (tokIdx < 0 || tokIdx > 3) return 'Invalid token.';
    const playerTokens = s.tokens[userId];
    const movable = ludoMovableTokens(playerTokens, s.lastRoll);
    if (!movable.includes(tokIdx)) return 'This token cannot move with that roll.';

    const oldPos = playerTokens[tokIdx];
    const nextPos = oldPos === -1 ? 0 : oldPos + s.lastRoll;
    playerTokens[tokIdx] = nextPos;

    let capturedName: string | null = null;
    const gPos = ludoGlobalPos(nextPos, s.turnIndex, room.players.length);
    if (gPos !== null && !LUDO_HD_SAFE_TRACK.has(gPos)) {
      room.players.forEach((opp, oIdx) => {
        if (opp.userId === userId) return;
        const oppToks = s.tokens[opp.userId];
        oppToks.forEach((opPos, otIdx) => {
          const og = ludoGlobalPos(opPos, oIdx, room.players.length);
          if (og !== null && og === gPos) {
            oppToks[otIdx] = -1;
            capturedName = opp.displayName;
          }
        });
      });
    }

    if (playerTokens.every((p) => p === 56)) {
      settleMatchWinner(room, currentPlayer.userId, currentPlayer.displayName, `${currentPlayer.displayName} brought all 4 tokens home & won Ludo HD!`);
      return null;
    }

    const bonusTurn = s.lastRoll === 6 || nextPos === 56 || capturedName !== null;
    if (!bonusTurn) {
      s.turnIndex = (s.turnIndex + 1) % room.players.length;
      s.consecutiveSixes = 0;
    }
    s.canRoll = true;
    s.mustMove = false;
    room.lastActionText = capturedName
      ? `${currentPlayer.displayName} captured ${capturedName}'s token and earned a bonus roll!`
      : nextPos === 56
        ? `${currentPlayer.displayName} reached Home! Bonus roll!`
        : bonusTurn
          ? `${currentPlayer.displayName} rolled 6 — roll again!`
          : `${currentPlayer.displayName} moved token #${tokIdx + 1}.`;
    return null;
  }

  return 'Unknown Ludo action.';
}

function chooseLudoBotToken(room: GameRoomSession, userId: string): number {
  const s = room.state as ReturnType<typeof initLudoHdState>;
  const roll = s.lastRoll || 1;
  const pIdx = s.turnIndex;
  const toks = s.tokens[userId];
  const movable = ludoMovableTokens(toks, roll);
  let bestIdx = movable[0] ?? 0;
  let bestScore = -999;

  for (const idx of movable) {
    const cur = toks[idx];
    const nxt = cur === -1 ? 0 : cur + roll;
    let score = nxt;
    if (cur === -1) score += 80;
    if (nxt === 56) score += 160;
    const gPos = ludoGlobalPos(nxt, pIdx, room.players.length);
    if (gPos !== null) {
      if (LUDO_HD_SAFE_TRACK.has(gPos)) score += 35;
      else {
        room.players.forEach((opp, oIdx) => {
          if (opp.userId === userId) return;
          s.tokens[opp.userId].forEach((opPos) => {
            if (ludoGlobalPos(opPos, oIdx, room.players.length) === gPos) score += 140;
          });
        });
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

// =========================================================================
// SNAKES & LADDERS HD ENGINE (1..100)
// =========================================================================
const SL_LADDERS: Record<number, number> = {
  3: 22,
  8: 26,
  20: 29,
  27: 56,
  36: 44,
  51: 67,
  71: 92,
  80: 99,
};
const SL_SNAKES: Record<number, number> = {
  17: 4,
  19: 7,
  21: 9,
  43: 34,
  54: 31,
  62: 18,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 79,
};

function initSnakesLaddersState(players: GameRoomPlayer[]) {
  const positions: Record<string, number> = {};
  players.forEach((p) => {
    positions[p.userId] = 1;
  });
  return {
    positions,
    turnIndex: 0,
    lastRoll: null as number | null,
    lastJump: null as { from: number; to: number; kind: 'ladder' | 'snake' } | null,
  };
}

function handleSnakesLaddersAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  if (action.kind !== 'roll') return 'Invalid action.';
  const s = room.state as ReturnType<typeof initSnakesLaddersState>;
  const cur = room.players[s.turnIndex];
  if (!cur || cur.userId !== userId) return 'Wait for your turn.';

  const roll = crypto.randomInt(1, 7);
  s.lastRoll = roll;
  s.lastJump = null;
  const start = s.positions[userId] ?? 1;
  let pos = start + roll;
  if (pos > 100) {
    pos = 100 - (pos - 100);
  }
  let note = `${cur.displayName} rolled ${roll} (${start} → ${pos})`;
  if (SL_LADDERS[pos]) {
    const dest = SL_LADDERS[pos];
    s.lastJump = { from: pos, to: dest, kind: 'ladder' };
    pos = dest;
    note = `${cur.displayName} rolled ${roll} & climbed the Golden Ladder to ${pos}!`;
  } else if (SL_SNAKES[pos]) {
    const dest = SL_SNAKES[pos];
    s.lastJump = { from: pos, to: dest, kind: 'snake' };
    pos = dest;
    note = `${cur.displayName} rolled ${roll} & slid down a Cobra to ${pos}!`;
  }
  s.positions[userId] = pos;

  if (pos === 100) {
    settleMatchWinner(room, cur.userId, cur.displayName, `${cur.displayName} reached tile 100 and won Snakes & Ladders HD!`);
    return null;
  }

  if (roll !== 6) {
    s.turnIndex = (s.turnIndex + 1) % room.players.length;
  } else {
    note += ' (Bonus roll on 6!)';
  }
  room.lastActionText = note;
  return null;
}

// =========================================================================
// CHESS ENGINE (Server FIDE legal move validator + Bot AI)
// =========================================================================
type PieceColor = 'w' | 'b';
type ChessBoard = (string | null)[][]; // 8x8: e.g. 'wK', 'bP'

interface ChessState {
  board: ChessBoard;
  turn: PieceColor;
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean };
  enPassant: [number, number] | null;
  halfmoveClock: number;
  inCheck: PieceColor | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  history: string[];
}

function createInitialChessBoard(): ChessBoard {
  return [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'],
  ];
}

function initChessState(): ChessState {
  return {
    board: createInitialChessBoard(),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfmoveClock: 0,
    inCheck: null,
    lastMove: null,
    history: [],
  };
}

function cloneBoard(b: ChessBoard): ChessBoard {
  return b.map((row) => [...row]);
}

function isSquareAttacked(board: ChessBoard, r: number, c: number, byColor: PieceColor): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (pr >= 0 && pr < 8 && pc >= 0 && pc < 8 && board[pr][pc] === `${byColor}P`) return true;
  }
  const knightD = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of knightD) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === `${byColor}N`) return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === `${byColor}K`) return true;
    }
  }
  const ortho = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dr, dc] of ortho) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p[0] === byColor && (p[1] === 'R' || p[1] === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [dr, dc] of diag) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p[0] === byColor && (p[1] === 'B' || p[1] === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return false;
}

function findKing(board: ChessBoard, color: PieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) return [r, c];
    }
  }
  return null;
}

interface ChessMove {
  from: [number, number];
  to: [number, number];
  promo?: 'Q' | 'R' | 'B' | 'N';
}

function generateLegalChessMoves(state: ChessState): ChessMove[] {
  const { board, turn, castling, enPassant } = state;
  const opp: PieceColor = turn === 'w' ? 'b' : 'w';
  const pseudo: ChessMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== turn) continue;
      const kind = piece[1];

      if (kind === 'P') {
        const dir = turn === 'w' ? -1 : 1;
        const startRow = turn === 'w' ? 6 : 1;
        const promoRow = turn === 'w' ? 0 : 7;
        const r1 = r + dir;
        if (r1 >= 0 && r1 < 8 && !board[r1][c]) {
          if (r1 === promoRow) pseudo.push({ from: [r, c], to: [r1, c], promo: 'Q' });
          else pseudo.push({ from: [r, c], to: [r1, c] });
          const r2 = r + 2 * dir;
          if (r === startRow && !board[r2][c]) {
            pseudo.push({ from: [r, c], to: [r2, c] });
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (r1 >= 0 && r1 < 8 && nc >= 0 && nc < 8) {
            const target = board[r1][nc];
            if (target && target[0] === opp) {
              if (r1 === promoRow) pseudo.push({ from: [r, c], to: [r1, nc], promo: 'Q' });
              else pseudo.push({ from: [r, c], to: [r1, nc] });
            } else if (enPassant && enPassant[0] === r1 && enPassant[1] === nc) {
              pseudo.push({ from: [r, c], to: [r1, nc] });
            }
          }
        }
      } else if (kind === 'N') {
        for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc]?.[0] !== turn) {
            pseudo.push({ from: [r, c], to: [nr, nc] });
          }
        }
      } else if (kind === 'B' || kind === 'R' || kind === 'Q') {
        const dirs: number[][] = [];
        if (kind === 'B' || kind === 'Q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
        if (kind === 'R' || kind === 'Q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const t = board[nr][nc];
            if (!t) {
              pseudo.push({ from: [r, c], to: [nr, nc] });
            } else {
              if (t[0] === opp) pseudo.push({ from: [r, c], to: [nr, nc] });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (kind === 'K') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc]?.[0] !== turn) {
              pseudo.push({ from: [r, c], to: [nr, nc] });
            }
          }
        }
        const homeRow = turn === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, opp)) {
          if ((turn === 'w' ? castling.wK : castling.bK) && !board[homeRow][5] && !board[homeRow][6] && board[homeRow][7] === `${turn}R`) {
            if (!isSquareAttacked(board, homeRow, 5, opp) && !isSquareAttacked(board, homeRow, 6, opp)) {
              pseudo.push({ from: [homeRow, 4], to: [homeRow, 6] });
            }
          }
          if ((turn === 'w' ? castling.wQ : castling.bQ) && !board[homeRow][3] && !board[homeRow][2] && !board[homeRow][1] && board[homeRow][0] === `${turn}R`) {
            if (!isSquareAttacked(board, homeRow, 3, opp) && !isSquareAttacked(board, homeRow, 2, opp)) {
              pseudo.push({ from: [homeRow, 4], to: [homeRow, 2] });
            }
          }
        }
      }
    }
  }

  return pseudo.filter((mv) => {
    const next = applyChessMovePure(state, mv);
    const kp = findKing(next.board, turn);
    return kp ? !isSquareAttacked(next.board, kp[0], kp[1], opp) : false;
  });
}

function applyChessMovePure(state: ChessState, mv: ChessMove): ChessState {
  const board = cloneBoard(state.board);
  const [fr, fc] = mv.from;
  const [tr, tc] = mv.to;
  const piece = board[fr][fc]!;
  const color = piece[0] as PieceColor;
  const kind = piece[1];
  const captured = board[tr][tc];
  const castling = { ...state.castling };
  let enPassant: [number, number] | null = null;

  board[fr][fc] = null;
  if (kind === 'P' && state.enPassant && tr === state.enPassant[0] && tc === state.enPassant[1] && !captured) {
    board[fr][tc] = null;
  }
  if (kind === 'P' && Math.abs(tr - fr) === 2) {
    enPassant = [(fr + tr) / 2, fc];
  }
  if (kind === 'K' && Math.abs(tc - fc) === 2) {
    const homeRow = color === 'w' ? 7 : 0;
    if (tc === 6) {
      board[homeRow][5] = board[homeRow][7];
      board[homeRow][7] = null;
    } else if (tc === 2) {
      board[homeRow][3] = board[homeRow][0];
      board[homeRow][0] = null;
    }
  }

  const finalKind = kind === 'P' && (tr === 0 || tr === 7) ? (mv.promo || 'Q') : kind;
  board[tr][tc] = `${color}${finalKind}`;

  if (piece === 'wK') { castling.wK = false; castling.wQ = false; }
  if (piece === 'bK') { castling.bK = false; castling.bQ = false; }
  if (fr === 7 && fc === 0) castling.wQ = false;
  if (fr === 7 && fc === 7) castling.wK = false;
  if (fr === 0 && fc === 0) castling.bQ = false;
  if (fr === 0 && fc === 7) castling.bK = false;
  if (tr === 7 && tc === 0) castling.wQ = false;
  if (tr === 7 && tc === 7) castling.wK = false;
  if (tr === 0 && tc === 0) castling.bQ = false;
  if (tr === 0 && tc === 7) castling.bK = false;

  const nextTurn: PieceColor = color === 'w' ? 'b' : 'w';
  const oppKing = findKing(board, nextTurn);
  const inCheck = oppKing && isSquareAttacked(board, oppKing[0], oppKing[1], color) ? nextTurn : null;

  const files = 'abcdefgh';
  const nota = `${kind === 'P' ? '' : kind}${files[fc]}${8 - fr}${captured ? 'x' : '-'}${files[tc]}${8 - tr}`;
  return {
    board,
    turn: nextTurn,
    castling,
    enPassant,
    halfmoveClock: kind === 'P' || captured ? 0 : state.halfmoveClock + 1,
    inCheck,
    lastMove: { from: [fr, fc], to: [tr, tc] },
    history: [...state.history.slice(-39), nota],
  };
}

const PIECE_VALUES: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

function evaluateChessBoard(board: ChessBoard, pov: PieceColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p[1]] || 0;
      const centerBonus = (3.5 - Math.abs(r - 3.5)) + (3.5 - Math.abs(c - 3.5));
      const total = val + centerBonus * 4;
      score += p[0] === pov ? total : -total;
    }
  }
  return score;
}

function chooseBotChessMove(state: ChessState): ChessMove | null {
  const moves = generateLegalChessMoves(state);
  if (moves.length === 0) return null;
  const pov = state.turn;
  let best = moves[0];
  let bestScore = -Infinity;

  for (const mv of moves) {
    const s1 = applyChessMovePure(state, mv);
    const oppMoves = generateLegalChessMoves(s1);
    let worstReply = Infinity;
    if (oppMoves.length === 0) {
      worstReply = s1.inCheck ? 99999 : 0;
    } else {
      for (const omv of oppMoves.slice(0, 26)) {
        const s2 = applyChessMovePure(s1, omv);
        const sc = evaluateChessBoard(s2.board, pov);
        if (sc < worstReply) worstReply = sc;
      }
    }
    const jitter = Math.random() * 6;
    if (worstReply + jitter > bestScore) {
      bestScore = worstReply + jitter;
      best = mv;
    }
  }
  return best;
}

function handleChessAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  const s = room.state as unknown as ChessState;
  const activeSeat = s.turn === 'w' ? 0 : 1;
  const currentPlayer = room.players[activeSeat];
  if (!currentPlayer || currentPlayer.userId !== userId) return 'Wait for your turn.';

  const from = Array.isArray(action.from) ? action.from.map(Number) : [];
  const to = Array.isArray(action.to) ? action.to.map(Number) : [];
  const promo = action.promo === 'R' || action.promo === 'B' || action.promo === 'N' ? action.promo : 'Q';
  if (from.length !== 2 || to.length !== 2) return 'Invalid move coordinates.';

  const legal = generateLegalChessMoves(s);
  const found = legal.find(
    (m) => m.from[0] === from[0] && m.from[1] === from[1] && m.to[0] === to[0] && m.to[1] === to[1]
  );
  if (!found) return 'Illegal chess move.';

  const nextState = applyChessMovePure(s, { ...found, promo });
  room.state = nextState as unknown as Record<string, unknown>;

  const nextLegal = generateLegalChessMoves(nextState);
  if (nextLegal.length === 0) {
    if (nextState.inCheck) {
      settleMatchWinner(room, currentPlayer.userId, currentPlayer.displayName, `Checkmate! ${currentPlayer.displayName} wins the Chess match!`);
    } else {
      settleMatchWinner(room, null, null, 'Stalemate! Chess match ended in a draw.');
    }
    return null;
  }
  if (nextState.halfmoveClock >= 100) {
    settleMatchWinner(room, null, null, '50-move Draw!');
    return null;
  }

  room.lastActionText = `${currentPlayer.displayName} played ${nextState.history[nextState.history.length - 1]}${nextState.inCheck ? ' (CHECK!)' : ''}`;
  return null;
}

// =========================================================================
// DOMINOES HD ENGINE (28-tile Double-Six Draw Dominoes)
// =========================================================================
function initDominoesState(players: GameRoomPlayer[]) {
  const tiles: Array<[number, number]> = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) tiles.push([a, b]);
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const hands: Record<string, Array<[number, number]>> = {};
  players.forEach((p, idx) => {
    hands[p.userId] = tiles.slice(idx * 7, idx * 7 + 7);
  });
  const boneyard = tiles.slice(players.length * 7);
  return {
    hands,
    boneyard,
    chain: [] as Array<[number, number]>,
    turnIndex: 0,
    passesInRow: 0,
  };
}

function pipTotal(hand: Array<[number, number]>): number {
  return hand.reduce((acc, [a, b]) => acc + a + b, 0);
}

function handleDominoAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  const s = room.state as ReturnType<typeof initDominoesState>;
  const cur = room.players[s.turnIndex];
  if (!cur || cur.userId !== userId) return 'Not your turn.';

  const hand = s.hands[userId];
  if (action.kind === 'play') {
    const tileIndex = Math.floor(Number(action.tileIndex ?? -1));
    const side = action.side === 'left' ? 'left' : 'right';
    if (tileIndex < 0 || tileIndex >= hand.length) return 'Select a valid domino tile.';
    const tile = hand[tileIndex];

    if (s.chain.length === 0) {
      s.chain.push(tile);
      hand.splice(tileIndex, 1);
    } else if (side === 'left') {
      const leftOpen = s.chain[0][0];
      if (tile[1] === leftOpen) {
        s.chain.unshift([tile[0], tile[1]]);
      } else if (tile[0] === leftOpen) {
        s.chain.unshift([tile[1], tile[0]]);
      } else {
        return `Tile [${tile[0]}|${tile[1]}] does not match left end (${leftOpen}).`;
      }
      hand.splice(tileIndex, 1);
    } else {
      const rightOpen = s.chain[s.chain.length - 1][1];
      if (tile[0] === rightOpen) {
        s.chain.push([tile[0], tile[1]]);
      } else if (tile[1] === rightOpen) {
        s.chain.push([tile[1], tile[0]]);
      } else {
        return `Tile [${tile[0]}|${tile[1]}] does not match right end (${rightOpen}).`;
      }
      hand.splice(tileIndex, 1);
    }

    s.passesInRow = 0;
    if (hand.length === 0) {
      settleMatchWinner(room, cur.userId, cur.displayName, `${cur.displayName} dominoed with 0 tiles left!`);
      return null;
    }
    s.turnIndex = (s.turnIndex + 1) % room.players.length;
    room.lastActionText = `${cur.displayName} placed [${tile[0]}|${tile[1]}] on the ${side}.`;
    return null;
  }

  if (action.kind === 'draw') {
    if (s.boneyard.length === 0) return 'Boneyard is empty — Pass turn instead.';
    const drawn = s.boneyard.pop()!;
    hand.push(drawn);
    room.lastActionText = `${cur.displayName} drew a tile from the Boneyard (${s.boneyard.length} left).`;
    return null;
  }

  if (action.kind === 'pass') {
    if (s.boneyard.length > 0) return 'Draw from the Boneyard before passing.';
    s.passesInRow += 1;
    if (s.passesInRow >= room.players.length) {
      // Blocked board: lowest pip sum wins
      let bestP = room.players[0];
      let lowest = pipTotal(s.hands[bestP.userId]);
      for (const p of room.players.slice(1)) {
        const pt = pipTotal(s.hands[p.userId]);
        if (pt < lowest) {
          lowest = pt;
          bestP = p;
        }
      }
      settleMatchWinner(room, bestP.userId, bestP.displayName, `Board locked! ${bestP.displayName} wins with lowest pips (${lowest}).`);
      return null;
    }
    s.turnIndex = (s.turnIndex + 1) % room.players.length;
    room.lastActionText = `${cur.displayName} passed.`;
    return null;
  }

  return 'Invalid Domino action.';
}

// =========================================================================
// TEEN PATTI HD ENGINE (Blind / Seen / Chaal / Raise / Pack / Show)
// =========================================================================
interface TpCard { suit: '♠' | '♥' | '♦' | '♣'; rank: string; value: number; }

function createShuffledTpDeck(): TpCard[] {
  const suits: TpCard['suit'][] = ['♠', '♥', '♦', '♣'];
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const deck: TpCard[] = [];
  for (const suit of suits) {
    ranks.forEach((rank, idx) => deck.push({ suit, rank, value: idx + 2 }));
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function evaluateTeenPattiHand(cards: TpCard[]): { label: string; score: number } {
  const vals = [...cards].map((c) => c.value).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits[0] === suits[1] && suits[1] === suits[2];
  const isSeqNormal = vals[0] === vals[1] + 1 && vals[1] === vals[2] + 1;
  const isAceLowSeq = vals[0] === 14 && vals[1] === 3 && vals[2] === 2;
  const isSeq = isSeqNormal || isAceLowSeq;
  const seqHigh = isAceLowSeq ? 3 : vals[0];
  const baseTie = vals[0] * 400 + vals[1] * 20 + vals[2];

  if (vals[0] === vals[1] && vals[1] === vals[2]) {
    return { label: `Trail (Three ${cards[0].rank}s)`, score: 600000 + vals[0] * 100 };
  }
  if (isFlush && isSeq) {
    return { label: 'Pure Sequence', score: 500000 + seqHigh * 100 };
  }
  if (isSeq) {
    return { label: 'Sequence (Run)', score: 400000 + seqHigh * 100 };
  }
  if (isFlush) {
    return { label: 'Color (Flush)', score: 300000 + baseTie };
  }
  if (vals[0] === vals[1] || vals[1] === vals[2] || vals[0] === vals[2]) {
    const pairVal = vals[0] === vals[1] ? vals[0] : vals[1] === vals[2] ? vals[1] : vals[0];
    const kicker = vals.find((v) => v !== pairVal) ?? vals[2];
    return { label: 'Pair', score: 200000 + pairVal * 500 + kicker };
  }
  return { label: 'High Card', score: 100000 + baseTie };
}

function initTeenPattiState(room: GameRoomSession) {
  const deck = createShuffledTpDeck();
  const hands: Record<string, TpCard[]> = {};
  const seenMap: Record<string, boolean> = {};
  const packedMap: Record<string, boolean> = {};
  const betsMap: Record<string, number> = {};
  const evaluations: Record<string, { label: string; score: number }> = {};

  room.players.forEach((p, idx) => {
    const hand = deck.slice(idx * 3, idx * 3 + 3);
    hands[p.userId] = hand;
    seenMap[p.userId] = false;
    packedMap[p.userId] = false;
    betsMap[p.userId] = room.stakeCoins;
    evaluations[p.userId] = evaluateTeenPattiHand(hand);
  });

  const boot = Math.max(1000, Math.round((room.stakeCoins || 1000) / 4));
  return {
    phase: 'betting' as 'betting' | 'showdown',
    hands,
    seenMap,
    packedMap,
    betsMap,
    evaluations,
    turnIndex: 0,
    currentStake: boot,
    roundPot: room.potCoins,
    turnCount: 0,
  };
}

function nextActiveTpIndex(room: GameRoomSession, packedMap: Record<string, boolean>, fromIndex: number): number {
  const n = room.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (!packedMap[room.players[idx].userId]) return idx;
  }
  return 0;
}

function handleTeenPattiAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  const s = room.state as ReturnType<typeof initTeenPattiState>;
  if (action.kind === 'see') {
    if (!s.seenMap[userId]) {
      s.seenMap[userId] = true;
      const p = room.players.find((pl) => pl.userId === userId);
      room.lastActionText = `${p?.displayName || 'Player'} looked at their cards (Seen).`;
    }
    return null;
  }

  const cur = room.players[s.turnIndex];
  if (!cur || cur.userId !== userId) return 'Wait for your turn.';

  if (action.kind === 'pack') {
    s.packedMap[userId] = true;
    const remaining = room.players.filter((p) => !s.packedMap[p.userId]);
    if (remaining.length === 1) {
      const winner = remaining[0];
      settleMatchWinner(room, winner.userId, winner.displayName, `${cur.displayName} packed! ${winner.displayName} sweeps the pot!`);
      return null;
    }
    s.turnIndex = nextActiveTpIndex(room, s.packedMap, s.turnIndex);
    room.lastActionText = `${cur.displayName} Packed.`;
    return null;
  }

  if (action.kind === 'chaal' || action.kind === 'raise') {
    const isSeen = Boolean(s.seenMap[userId]);
    const mult = isSeen ? 2 : 1;
    const baseStake = action.kind === 'raise' ? s.currentStake * 2 : s.currentStake;
    const cost = Math.min(250000, baseStake * mult);

    if (!cur.isBot && cost > 0) {
      const u = getUserById(userId);
      if (!u || u.coins < cost) {
        return `Need ${cost.toLocaleString()} coins to ${action.kind === 'raise' ? 'Raise' : 'Chaal'} (or Pack).`;
      }
      awardUserCoins(userId, -cost, `Teen Patti Online ${action.kind === 'raise' ? 'Raise' : 'Chaal'}`);
      pushProfileHook(userId);
    }

    if (action.kind === 'raise') s.currentStake = Math.min(125000, s.currentStake * 2);
    room.potCoins += cost;
    s.roundPot = room.potCoins;
    s.betsMap[userId] = (s.betsMap[userId] || 0) + cost;
    s.turnCount += 1;
    s.turnIndex = nextActiveTpIndex(room, s.packedMap, s.turnIndex);
    room.lastActionText = `${cur.displayName} played ${isSeen ? 'Seen' : 'Blind'} ${action.kind === 'raise' ? 'Raise' : 'Chaal'} (+${cost.toLocaleString()}).`;
    return null;
  }

  if (action.kind === 'show') {
    const active = room.players.filter((p) => !s.packedMap[p.userId]);
    if (active.length > 2 && s.turnCount < room.players.length) {
      return 'Showdown is available when 2 players remain or after full betting circle.';
    }
    const cost = (s.seenMap[userId] ? 2 : 1) * s.currentStake;
    if (!cur.isBot && cost > 0) {
      const u = getUserById(userId);
      if (!u || u.coins < cost) return `Need ${cost.toLocaleString()} coins for Showdown.`;
      awardUserCoins(userId, -cost, 'Teen Patti Showdown');
      pushProfileHook(userId);
    }
    room.potCoins += cost;
    s.roundPot = room.potCoins;
    s.phase = 'showdown';

    let winner = active[0];
    let bestScore = -1;
    for (const p of active) {
      const sc = s.evaluations[p.userId]?.score ?? 0;
      if (sc > bestScore) {
        bestScore = sc;
        winner = p;
      }
    }
    const winLabel = s.evaluations[winner.userId]?.label || 'Winning Hand';
    settleMatchWinner(room, winner.userId, winner.displayName, `Showdown! ${winner.displayName} wins with ${winLabel}!`);
    return null;
  }

  return 'Invalid Teen Patti action.';
}

// =========================================================================
// PARTY MULTIPLAYER ROOMS (Lucky 77 / Greedy King / Color Crown)
// =========================================================================
function handlePartyRoomAction(room: GameRoomSession, userId: string, action: Record<string, unknown>): string | null {
  const player = room.players.find((p) => p.userId === userId);
  if (!player) return 'Not seated in room.';
  const s = room.state as {
    roundNumber: number;
    phase: 'betting' | 'result';
    bets: Record<string, Record<string, number>>;
    lastResult: Record<string, unknown> | null;
    payouts: Record<string, number>;
  };

  if (action.kind === 'bet') {
    if (s.phase !== 'betting') {
      s.phase = 'betting';
      s.bets = {};
      s.lastResult = null;
      s.payouts = {};
    }
    const choice = typeof action.choice === 'string' ? action.choice : '';
    const amount = Math.floor(Number(action.amount ?? 0));
    if (!choice || !Number.isFinite(amount) || amount < 1000 || amount > 5000000) {
      return 'Invalid chip bet.';
    }
    const u = getUserById(userId);
    if (!u || u.coins < amount) return 'Insufficient Royal Coins.';
    awardUserCoins(userId, -amount, `Party Room Bet (${room.gameId})`);
    pushProfileHook(userId);
    if (!s.bets[userId]) s.bets[userId] = {};
    s.bets[userId][choice] = (s.bets[userId][choice] || 0) + amount;
    room.potCoins += amount;
    room.lastActionText = `${player.displayName} placed ${amount.toLocaleString()} on ${choice.toUpperCase()}.`;
    return null;
  }

  if (action.kind === 'spin') {
    const bettorIds = Object.keys(s.bets);
    if (bettorIds.length === 0) return 'At least one player must place a chip first.';
    s.roundNumber += 1;
    s.phase = 'result';
    const payouts: Record<string, number> = {};

    if (room.gameId === 'lucky_77') {
      const d1 = crypto.randomInt(1, 7);
      const d2 = crypto.randomInt(1, 7);
      const total = d1 + d2;
      for (const uid of bettorIds) {
        const b = s.bets[uid];
        let win = 0;
        if (total < 7) win += (b.under || 0) * 2;
        else if (total === 7) win += (b.lucky7 || 0) * 5;
        else win += (b.over || 0) * 2;
        if (d1 === d2) win += (b.doubles || 0) * (d1 === 6 ? 15 : 5);
        if (win > 0) {
          payouts[uid] = win;
          awardUserCoins(uid, win, `Won Party Lucky 77 (${d1}+${d2}=${total})`, { xp: 25, wins: 1 });
          pushProfileHook(uid);
        }
      }
      s.lastResult = { dice: [d1, d2], total };
      room.lastActionText = `Lucky 77 rolled ${d1} + ${d2} = ${total}!`;
    } else if (room.gameId === 'greedy_king') {
      const totalWeight = GREEDY_KING_SECTORS.reduce((a, x) => a + x.weight, 0);
      let r = crypto.randomInt(0, totalWeight);
      let idx = 0;
      for (let i = 0; i < GREEDY_KING_SECTORS.length; i++) {
        r -= GREEDY_KING_SECTORS[i].weight;
        if (r < 0) {
          idx = i;
          break;
        }
      }
      const sec = GREEDY_KING_SECTORS[idx];
      for (const uid of bettorIds) {
        const b = s.bets[uid];
        const win = (b[sec.id] || 0) * sec.multiplier;
        if (win > 0) {
          payouts[uid] = win;
          awardUserCoins(uid, win, `Won Party Greedy King (${sec.label} ${sec.multiplier}x)`, { xp: 30, wins: 1 });
          pushProfileHook(uid);
        }
      }
      s.lastResult = { winningSectorIndex: idx, winningSectorId: sec.id, multiplier: sec.multiplier };
      room.lastActionText = `Greedy King landed on ${sec.emoji} ${sec.label} (${sec.multiplier}x)!`;
    } else if (room.gameId === 'color_crown') {
      const rolled = [
        COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
        COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
        COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
      ];
      for (const uid of bettorIds) {
        const b = s.bets[uid];
        let win = 0;
        for (const col of COLOR_CROWN_OPTIONS) {
          const stake = b[col] || 0;
          if (!stake) continue;
          const cnt = rolled.filter((x) => x === col).length;
          if (cnt === 1) win += stake * 2;
          else if (cnt === 2) win += stake * 4;
          else if (cnt === 3) win += stake * 10;
        }
        if (win > 0) {
          payouts[uid] = win;
          awardUserCoins(uid, win, `Won Color Crown Party`, { xp: 25, wins: 1 });
          pushProfileHook(uid);
        }
      }
      s.lastResult = { rolledColors: rolled };
      room.lastActionText = `Color Crown spun [${rolled.join(', ')}]!`;
    }

    s.payouts = payouts;
    s.bets = {};
    room.potCoins = 0;
    return null;
  }

  return 'Invalid party action.';
}

// =========================================================================
// BOT TURN SCHEDULER
// =========================================================================
function scheduleGameRoomBot(room: GameRoomSession) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = undefined;
  }
  if (room.status !== 'playing') return;

  if (room.gameId === 'ludo_hd') {
    const s = room.state as ReturnType<typeof initLudoHdState>;
    const cur = room.players[s.turnIndex];
    if (!cur?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (room.status !== 'playing') return;
      if (s.canRoll) {
        handleLudoHdAction(room, cur.userId, { kind: 'roll' });
      } else if (s.mustMove) {
        const tok = chooseLudoBotToken(room, cur.userId);
        handleLudoHdAction(room, cur.userId, { kind: 'move', tokenIndex: tok });
      }
      broadcastGameRoom(room);
      scheduleGameRoomBot(room);
    }, 650);
  } else if (room.gameId === 'snakes_ladders') {
    const s = room.state as ReturnType<typeof initSnakesLaddersState>;
    const cur = room.players[s.turnIndex];
    if (!cur?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (room.status !== 'playing') return;
      handleSnakesLaddersAction(room, cur.userId, { kind: 'roll' });
      broadcastGameRoom(room);
      scheduleGameRoomBot(room);
    }, 650);
  } else if (room.gameId === 'chess_hd') {
    const s = room.state as unknown as ChessState;
    const cur = room.players[s.turn === 'w' ? 0 : 1];
    if (!cur?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (room.status !== 'playing') return;
      const mv = chooseBotChessMove(s);
      if (mv) {
        handleChessAction(room, cur.userId, { from: mv.from, to: mv.to, promo: mv.promo });
      }
      broadcastGameRoom(room);
      scheduleGameRoomBot(room);
    }, 550);
  } else if (room.gameId === 'dominoes_hd') {
    const s = room.state as ReturnType<typeof initDominoesState>;
    const cur = room.players[s.turnIndex];
    if (!cur?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (room.status !== 'playing') return;
      const hand = s.hands[cur.userId];
      let played = false;
      if (s.chain.length === 0 && hand.length > 0) {
        // Play highest double or highest pip
        let bestIdx = 0;
        let bestSum = -1;
        hand.forEach(([a, b], i) => {
          const score = a + b + (a === b ? 20 : 0);
          if (score > bestSum) {
            bestSum = score;
            bestIdx = i;
          }
        });
        handleDominoAction(room, cur.userId, { kind: 'play', tileIndex: bestIdx, side: 'right' });
        played = true;
      } else {
        const leftEnd = s.chain[0][0];
        const rightEnd = s.chain[s.chain.length - 1][1];
        for (let i = 0; i < hand.length; i++) {
          const [a, b] = hand[i];
          if (a === leftEnd || b === leftEnd) {
            handleDominoAction(room, cur.userId, { kind: 'play', tileIndex: i, side: 'left' });
            played = true;
            break;
          }
          if (a === rightEnd || b === rightEnd) {
            handleDominoAction(room, cur.userId, { kind: 'play', tileIndex: i, side: 'right' });
            played = true;
            break;
          }
        }
      }
      if (!played) {
        if (s.boneyard.length > 0) {
          handleDominoAction(room, cur.userId, { kind: 'draw' });
        } else {
          handleDominoAction(room, cur.userId, { kind: 'pass' });
        }
      }
      broadcastGameRoom(room);
      scheduleGameRoomBot(room);
    }, 600);
  } else if (room.gameId === 'teenpatti') {
    const s = room.state as ReturnType<typeof initTeenPattiState>;
    if (s.phase !== 'betting') return;
    const cur = room.players[s.turnIndex];
    if (!cur?.isBot) return;
    room.botTimer = setTimeout(() => {
      if (room.status !== 'playing' || s.phase !== 'betting') return;
      const evalScore = s.evaluations[cur.userId]?.score ?? 100000;
      const activeCount = room.players.filter((p) => !s.packedMap[p.userId]).length;
      if (activeCount <= 2 && s.turnCount >= 2 && evalScore >= 200000 && Math.random() < 0.45) {
        handleTeenPattiAction(room, cur.userId, { kind: 'show' });
      } else if (evalScore < 103000 && s.turnCount >= 2 && Math.random() < 0.35 && activeCount > 2) {
        handleTeenPattiAction(room, cur.userId, { kind: 'pack' });
      } else if (evalScore >= 300000 && Math.random() < 0.4) {
        handleTeenPattiAction(room, cur.userId, { kind: 'raise' });
      } else {
        handleTeenPattiAction(room, cur.userId, { kind: 'chaal' });
      }
      broadcastGameRoom(room);
      scheduleGameRoomBot(room);
    }, 700);
  }
}

// =========================================================================
// INITIALIZE / RESET MATCH STATE
// =========================================================================
function createInitialStateForGame(room: GameRoomSession): Record<string, unknown> {
  switch (room.gameId) {
    case 'ludo_hd':
      return initLudoHdState(room.players);
    case 'snakes_ladders':
      return initSnakesLaddersState(room.players);
    case 'chess_hd':
      return initChessState() as unknown as Record<string, unknown>;
    case 'dominoes_hd':
      return initDominoesState(room.players);
    case 'teenpatti':
      return initTeenPattiState(room);
    case 'carrom_hd':
      return {
        turnIndex: 0,
        scores: Object.fromEntries(room.players.map((p) => [p.userId, 0])),
        queenStatus: 'board', // 'board' | 'pending:<userId>' | 'covered:<userId>'
        boardState: null, // client physics initialized on first frame or synced
      };
    case 'pool_8ball':
      return {
        turnIndex: 0,
        assignments: {} as Record<string, 'solid' | 'stripe' | null>,
        ballInHand: false,
        boardState: null,
      };
    case 'lucky_77':
    case 'greedy_king':
    case 'color_crown':
    case 'royal_crash':
      return {
        roundNumber: 1,
        phase: 'betting',
        bets: {},
        lastResult: null,
        payouts: {},
      };
    default:
      return {};
  }
}

function startGameRoomMatch(room: GameRoomSession): string | null {
  if (room.players.length < 2 && !['lucky_77', 'greedy_king', 'color_crown', 'royal_crash'].includes(room.gameId)) {
    return 'Need at least 2 players (or tap + Add AI Bot) to start the match.';
  }
  room.status = 'playing';
  room.autoStartAt = null;
  room.winnerId = null;
  room.winnerName = null;
  room.settled = false;
  room.state = createInitialStateForGame(room);
  const first = room.players[0];
  room.lastActionText = `Match started! ${first ? `${first.displayName} moves first.` : 'Place your chips!'}`;
  broadcastGameRoom(room);
  scheduleGameRoomBot(room);
  return null;
}

// =========================================================================
// PUBLIC WS HANDLER ENTRYPOINT
// =========================================================================
export function leaveGameRoom(userId: string) {
  const roomId = userActiveGameRoom.get(userId);
  if (!roomId) return;
  userActiveGameRoom.delete(userId);
  const room = gameRooms.get(roomId);
  if (!room) return;

  const idx = room.players.findIndex((p) => p.userId === userId);
  if (idx === -1) return;
  const leaving = room.players[idx];

  // Refund stake if waiting in lobby
  if (room.status === 'waiting' && leaving.paidStake > 0 && !leaving.isBot) {
    awardUserCoins(userId, leaving.paidStake, `Refunded ${room.title} Room Stake`);
    room.potCoins = Math.max(0, room.potCoins - leaving.paidStake);
    pushProfileHook(userId);
  }

  // If leaving mid-game in 2-player head-to-head, award remaining human opponent
  if (room.status === 'playing' && !room.settled) {
    room.players.splice(idx, 1);
    const remainingHumans = room.players.filter((p) => !p.isBot);
    const remainingAll = room.players;
    if (remainingAll.length === 1 && remainingHumans.length === 1) {
      settleMatchWinner(
        room,
        remainingHumans[0].userId,
        remainingHumans[0].displayName,
        `${leaving.displayName} forfeited. ${remainingHumans[0].displayName} wins!`
      );
    } else if (remainingHumans.length === 0) {
      if (room.botTimer) clearTimeout(room.botTimer);
      gameRooms.delete(room.id);
      return;
    }
  } else {
    room.players.splice(idx, 1);
  }

  const realLeft = room.players.filter((p) => !p.isBot);
  if (realLeft.length === 0) {
    if (room.botTimer) clearTimeout(room.botTimer);
    gameRooms.delete(room.id);
    return;
  }

  if (room.hostId === userId) {
    room.hostId = realLeft[0].userId;
    room.hostName = realLeft[0].displayName;
  }
  broadcastGameRoom(room);
}

export function handleGameRoomWsMessage(
  ws: WebSocket,
  user: { id: string; username: string; display_name: string; avatar_url: string; coins: number },
  msg: Record<string, unknown>,
  sendJson: (sock: WebSocket, payload: unknown) => void
): boolean {
  const type = typeof msg.type === 'string' ? msg.type : '';
  if (!type.startsWith('gameroom:')) return false;

  if (type === 'gameroom:list') {
    const gameId = typeof msg.gameId === 'string' ? msg.gameId : 'all';
    sendJson(ws, { type: 'gameroom:list', rooms: getLiveGameRooms(gameId) });
    return true;
  }

  if (type === 'gameroom:create') {
    const gameId = msg.gameId as HdGameId;
    if (!VALID_HD_GAMES.includes(gameId)) {
      sendJson(ws, { type: 'error', message: 'Invalid HD game selected.' });
      return true;
    }
    const rawStake = Math.floor(Number(msg.stakeCoins ?? 0));
    const allowedStakes = [0, 1000, 10000, 50000, 100000];
    const stakeCoins = allowedStakes.includes(rawStake) ? rawStake : 0;
    const freshUser = getUserById(user.id);
    if (!freshUser || freshUser.coins < stakeCoins) {
      sendJson(ws, { type: 'error', message: `Need ${stakeCoins.toLocaleString()} Royal Coins to host this table.` });
      return true;
    }

    leaveGameRoom(user.id);
    if (stakeCoins > 0) {
      awardUserCoins(user.id, -stakeCoins, `Table Stake: ${gameId}`);
      pushProfileHook(user.id);
    }

    const catalogItem = GAME_CATALOG.find((g) => g.id === gameId);
    const title =
      typeof msg.title === 'string' && msg.title.trim().length >= 2
        ? msg.title.trim().slice(0, 40)
        : `${user.display_name}'s ${catalogItem?.name || gameId}`;
    const maxP = Math.min(
      DEFAULT_MAX_PLAYERS[gameId],
      Math.max(2, Math.floor(Number(msg.maxPlayers ?? DEFAULT_MAX_PLAYERS[gameId])))
    );

    const room: GameRoomSession = {
      id: `gr-${crypto.randomUUID().slice(0, 8)}`,
      title,
      gameId,
      stakeCoins,
      maxPlayers: maxP,
      status: 'waiting',
      hostId: user.id,
      hostName: user.display_name,
      isPrivate: Boolean(msg.isPrivate),
      potCoins: stakeCoins,
      players: [
        {
          userId: user.id,
          username: user.username,
          displayName: user.display_name,
          avatarUrl: user.avatar_url || '/src/assets/images/avatar_emperor_1797175835998.jpg',
          isBot: false,
          seatIndex: 0,
          paidStake: stakeCoins,
          connected: true,
        },
      ],
      chat: [
        {
          id: crypto.randomUUID(),
          userId: 'system',
          displayName: 'ROYAL ARENA',
          text: `${user.display_name} opened ${title} (${stakeCoins > 0 ? `${stakeCoins.toLocaleString()} stake` : 'Free Practice'}).`,
          createdAt: new Date().toISOString(),
        },
      ],
      state: {},
      winnerId: null,
      winnerName: null,
      lastActionText: 'Auto-starting in 20s (waiting for players or AI Bot)...',
      autoStartAt: Date.now() + 20_000,
      createdAt: new Date().toISOString(),
    };

    gameRooms.set(room.id, room);
    userActiveGameRoom.set(user.id, room.id);
    broadcastGameRoom(room);
    return true;
  }

  if (type === 'gameroom:join' || type === 'gameroom:quickmatch') {
    let targetRoom: GameRoomSession | undefined;
    if (type === 'gameroom:join') {
      const rid = typeof msg.roomId === 'string' ? msg.roomId : '';
      targetRoom = gameRooms.get(rid);
      if (!targetRoom) {
        sendJson(ws, { type: 'error', message: 'Game room no longer exists.' });
        return true;
      }
    } else {
      const gameId = msg.gameId as HdGameId;
      const stakeCoins = Number.isFinite(Number(msg.stakeCoins)) ? Number(msg.stakeCoins) : undefined;
      for (const r of gameRooms.values()) {
        if (
          r.gameId === gameId &&
          !r.isPrivate &&
          r.status === 'waiting' &&
          r.players.length < r.maxPlayers &&
          (stakeCoins === undefined || r.stakeCoins === stakeCoins)
        ) {
          targetRoom = r;
          break;
        }
      }
      if (!targetRoom) {
        // Create new public quickmatch table seamlessly
        return handleGameRoomWsMessage(
          ws,
          user,
          { type: 'gameroom:create', gameId: msg.gameId, stakeCoins: stakeCoins ?? 0, isPrivate: false },
          sendJson
        );
      }
    }

    if (targetRoom.players.some((p) => p.userId === user.id)) {
      broadcastGameRoom(targetRoom);
      return true;
    }
    if (targetRoom.status !== 'waiting') {
      sendJson(ws, { type: 'error', message: 'Match has already started.' });
      return true;
    }
    if (targetRoom.players.length >= targetRoom.maxPlayers) {
      sendJson(ws, { type: 'error', message: 'This game table is full.' });
      return true;
    }

    const freshUser = getUserById(user.id);
    if (!freshUser || freshUser.coins < targetRoom.stakeCoins) {
      sendJson(ws, { type: 'error', message: `Need ${targetRoom.stakeCoins.toLocaleString()} Royal Coins to join.` });
      return true;
    }

    leaveGameRoom(user.id);
    if (targetRoom.stakeCoins > 0) {
      awardUserCoins(user.id, -targetRoom.stakeCoins, `Table Stake: ${targetRoom.gameId}`);
      targetRoom.potCoins += targetRoom.stakeCoins;
      pushProfileHook(user.id);
    }

    targetRoom.players.push({
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      avatarUrl: user.avatar_url || '/src/assets/images/avatar_emperor_1797175835998.jpg',
      isBot: false,
      seatIndex: targetRoom.players.length,
      paidStake: targetRoom.stakeCoins,
      connected: true,
    });
    userActiveGameRoom.set(user.id, targetRoom.id);
    targetRoom.lastActionText = `${user.display_name} joined the table!`;
    broadcastGameRoom(targetRoom);
    return true;
  }

  const activeRoomId = userActiveGameRoom.get(user.id);
  const room = activeRoomId ? gameRooms.get(activeRoomId) : undefined;

  if (type === 'gameroom:leave') {
    leaveGameRoom(user.id);
    sendJson(ws, { type: 'gameroom:left' });
    return true;
  }

  if (!room) {
    sendJson(ws, { type: 'error', message: 'Join a game room first.' });
    return true;
  }

  if (type === 'gameroom:add-bot') {
    if (room.status !== 'waiting') return true;
    if (room.players.length >= room.maxPlayers) {
      sendJson(ws, { type: 'error', message: 'Table is already full.' });
      return true;
    }
    const botIdx = room.players.filter((p) => p.isBot).length + 1;
    room.players.push({
      userId: `bot-${room.id}-${botIdx}`,
      username: `royal_ai_${botIdx}`,
      displayName: `Royal AI ${botIdx}`,
      avatarUrl: defaultAvatarForBot(botIdx),
      isBot: true,
      seatIndex: room.players.length,
      paidStake: 0,
      connected: true,
    });
    room.lastActionText = `Royal AI ${botIdx} took seat #${room.players.length}.`;
    broadcastGameRoom(room);
    return true;
  }

  if (type === 'gameroom:start') {
    if (room.hostId !== user.id) {
      sendJson(ws, { type: 'error', message: 'Only the table host can start the match.' });
      return true;
    }
    if (room.status !== 'waiting') return true;
    const err = startGameRoomMatch(room);
    if (err) sendJson(ws, { type: 'error', message: err });
    return true;
  }

  if (type === 'gameroom:rematch') {
    if (room.status !== 'finished') return true;
    const stake = room.stakeCoins;
    // Deduct new stake for rematch from all real players if stake > 0
    if (stake > 0) {
      for (const p of room.players) {
        if (!p.isBot) {
          const u = getUserById(p.userId);
          if (!u || u.coins < stake) {
            sendJson(ws, { type: 'error', message: `${p.displayName} lacks ${stake.toLocaleString()} coins for rematch.` });
            return true;
          }
        }
      }
      room.potCoins = 0;
      for (const p of room.players) {
        if (!p.isBot) {
          awardUserCoins(p.userId, -stake, `Rematch Stake: ${room.gameId}`);
          p.paidStake = stake;
          room.potCoins += stake;
          pushProfileHook(p.userId);
        }
      }
    }
    startGameRoomMatch(room);
    return true;
  }

  if (type === 'gameroom:chat') {
    const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 220) : '';
    if (!text) return true;
    room.chat.push({
      id: crypto.randomUUID(),
      userId: user.id,
      displayName: user.display_name,
      text,
      createdAt: new Date().toISOString(),
    });
    if (room.chat.length > 50) room.chat.shift();
    broadcastGameRoom(room);
    return true;
  }

  if (type === 'gameroom:action') {
    if (room.status !== 'playing') {
      sendJson(ws, { type: 'error', message: 'Match is not active.' });
      return true;
    }
    const action = (msg.action && typeof msg.action === 'object' ? msg.action : {}) as Record<string, unknown>;
    let err: string | null = null;

    if (room.gameId === 'ludo_hd') {
      err = handleLudoHdAction(room, user.id, action);
    } else if (room.gameId === 'snakes_ladders') {
      err = handleSnakesLaddersAction(room, user.id, action);
    } else if (room.gameId === 'chess_hd') {
      err = handleChessAction(room, user.id, action);
    } else if (room.gameId === 'dominoes_hd') {
      err = handleDominoAction(room, user.id, action);
    } else if (room.gameId === 'teenpatti') {
      err = handleTeenPattiAction(room, user.id, action);
    } else if (room.gameId === 'lucky_77' || room.gameId === 'greedy_king' || room.gameId === 'color_crown') {
      err = handlePartyRoomAction(room, user.id, action);
    } else if (room.gameId === 'carrom_hd' || room.gameId === 'pool_8ball') {
      const s = room.state as {
        turnIndex: number;
        boardState: unknown;
        scores?: Record<string, number>;
        queenStatus?: string;
        assignments?: Record<string, string | null>;
        ballInHand?: boolean;
      };
      const cur = room.players[s.turnIndex];
      const allowedBotRelay = cur?.isBot && user.id === room.hostId;
      if (!cur || (cur.userId !== user.id && !allowedBotRelay)) {
        err = 'Wait for the current shooter to finish.';
      } else if (action.kind === 'shoot') {
        // Relay live shot vector so opponent watches the shot animate cleanly
        for (const p of room.players) {
          if (!p.isBot && p.userId !== user.id) {
            sendToUserHook(p.userId, {
              type: 'gameroom:shot',
              roomId: room.id,
              shooterId: cur.userId,
              shot: action.shot,
            });
          }
        }
        return true;
      } else if (action.kind === 'sync-turn') {
        s.boardState = action.boardState ?? s.boardState;
        if (action.scores && typeof action.scores === 'object') s.scores = action.scores as Record<string, number>;
        if (typeof action.queenStatus === 'string') s.queenStatus = action.queenStatus;
        if (action.assignments && typeof action.assignments === 'object') {
          s.assignments = action.assignments as Record<string, string | null>;
        }
        if (typeof action.ballInHand === 'boolean') s.ballInHand = action.ballInHand;

        const winnerId = typeof action.winnerId === 'string' ? action.winnerId : null;
        if (winnerId) {
          const wp = room.players.find((p) => p.userId === winnerId);
          settleMatchWinner(
            room,
            winnerId,
            wp?.displayName || 'Winner',
            typeof action.summary === 'string' ? action.summary : `${wp?.displayName || 'Player'} won ${room.title}!`
          );
        } else {
          if (typeof action.nextTurnIndex === 'number') {
            s.turnIndex = Math.max(0, Math.min(room.players.length - 1, Math.floor(action.nextTurnIndex)));
          }
          room.lastActionText = typeof action.summary === 'string' ? action.summary : `${cur.displayName} took a shot.`;
        }
      }
    }

    if (err) {
      sendJson(ws, { type: 'error', message: err });
      return true;
    }

    broadcastGameRoom(room);
    scheduleGameRoomBot(room);
    return true;
  }

  return true;
}

// =========================================================================
// ROYAL FALCON CRASH (Server-Authoritative Flight Multiplier)
// =========================================================================
interface CrashFlight {
  id: string;
  userId: string;
  betAmount: number;
  crashAt: number;
  startedAt: number;
  settled: boolean;
}

const activeCrashFlights = new Map<string, CrashFlight>();

export function startRoyalCrashFlight(params: { userId: string; betAmount: number }) {
  const betAmount = Math.floor(Number(params.betAmount));
  if (!Number.isFinite(betAmount) || betAmount < 10000 || betAmount > 5000000) {
    throw new Error('Bet must be between 10,000 and 5,000,000 Royal Coins.');
  }
  const user = getUserById(params.userId);
  if (!user) throw new Error('User not found.');
  if (user.is_banned) throw new Error('Account is suspended.');
  if (user.coins < betAmount) throw new Error('Insufficient Royal Coins.');

  // House-fair Pareto crash distribution capped at 50x
  const u = (crypto.randomInt(1, 10000) / 10000);
  const rawCrash = Math.min(50, Math.max(1.02, Math.floor((0.96 / (1 - u)) * 100) / 100));

  awardUserCoins(user.id, -betAmount, `Royal Falcon Crash Bet (${betAmount.toLocaleString()})`, { xp: 5 });

  const flightId = crypto.randomUUID();
  const flight: CrashFlight = {
    id: flightId,
    userId: user.id,
    betAmount,
    crashAt: rawCrash,
    startedAt: Date.now(),
    settled: false,
  };
  activeCrashFlights.set(flightId, flight);

  return {
    flightId,
    betAmount,
    crashAt: rawCrash,
    startedAt: flight.startedAt,
    updatedUser: getUserById(user.id)!,
  };
}

export function settleRoyalCrashFlight(params: {
  userId: string;
  flightId: string;
  cashoutMultiplier?: number;
  crashed?: boolean;
}) {
  const flight = activeCrashFlights.get(params.flightId);
  if (!flight || flight.userId !== params.userId) {
    throw new Error('Crash flight not found.');
  }
  if (flight.settled) {
    throw new Error('This flight is already settled.');
  }
  flight.settled = true;
  activeCrashFlights.delete(params.flightId);

  const elapsedSec = Math.max(0, (Date.now() - flight.startedAt) / 1000);
  const maxServerMult = Math.min(50, Math.exp(0.145 * elapsedSec));

  let payout = 0;
  let finalMult = 0;
  if (!params.crashed && typeof params.cashoutMultiplier === 'number') {
    const requested = Math.max(1.01, Math.min(flight.crashAt, Number(params.cashoutMultiplier)));
    // Allow small clock/frame tolerance (+0.35x) vs server elapsed curve
    if (requested <= maxServerMult + 0.35 && requested <= flight.crashAt) {
      finalMult = Math.round(requested * 100) / 100;
      payout = Math.round(flight.betAmount * finalMult);
    }
  }

  if (payout > 0) {
    awardUserCoins(params.userId, payout, `Royal Falcon Crash Cashout (${finalMult.toFixed(2)}x)`, {
      xp: 30,
      wins: 1,
    });
  }

  const user = getUserById(params.userId)!;
  db.prepare(
    'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    'arena',
    'royal_crash',
    payout > 0 ? user.id : null,
    payout,
    payout > 0
      ? `${user.display_name} cashed out at ${finalMult.toFixed(2)}x (+${payout.toLocaleString()} coins)`
      : `${user.display_name} crashed at ${flight.crashAt.toFixed(2)}x`,
    new Date().toISOString()
  );

  return {
    payout,
    finalMultiplier: finalMult,
    crashAt: flight.crashAt,
    updatedUser: user,
  };
}

let gameRoomTickerStarted = false;
export function startGameRoomAutoTicker() {
  if (gameRoomTickerStarted) return;
  gameRoomTickerStarted = true;
  setInterval(() => {
    const now = Date.now();
    for (const room of gameRooms.values()) {
      if (room.status === 'waiting' && room.autoStartAt && now >= room.autoStartAt) {
        if (room.players.length < 2 && !['lucky_77', 'greedy_king', 'color_crown', 'royal_crash'].includes(room.gameId)) {
          const botIdx = room.players.filter((p) => p.isBot).length + 1;
          room.players.push({
            userId: `bot-${room.id}-${botIdx}`,
            username: `royal_ai_${botIdx}`,
            displayName: `Royal AI ${botIdx}`,
            avatarUrl: defaultAvatarForBot(botIdx),
            isBot: true,
            seatIndex: room.players.length,
            paidStake: 0,
            connected: true,
          });
        }
        startGameRoomMatch(room);
      }
    }
  }, 500);
}

