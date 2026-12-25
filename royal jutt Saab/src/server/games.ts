import crypto from 'crypto';
import { awardUserCoins, db, getUserById } from './db.ts';
import type {
  DiceBet,
  DiceGameState,
  LudoGameState,
  LudoPlayer,
  RoomGameState,
  TicTacToeGameState,
} from '../shared/types.ts';

const LUDO_COLORS: Array<'gold' | 'violet' | 'emerald' | 'crimson'> = ['gold', 'violet', 'emerald', 'crimson'];
const SAFE_GLOBAL_TILES = new Set([0, 4, 7, 11, 14, 18, 21, 25]);
const BOT_AVATAR = '/src/assets/images/royal_jutt_crest_1797175834249.jpg';

export function globalLudoTile(playerIndex: number, relativeStep: number): number {
  return (playerIndex * 7 + relativeStep) % 28;
}

export function createInitialGame(type: 'ludo' | 'tictactoe' | 'dice', mode?: '3x3' | '5x5'): RoomGameState {
  if (type === 'ludo') {
    const state: LudoGameState = {
      type: 'ludo',
      status: 'lobby',
      players: [],
      turnIndex: 0,
      lastRoll: null,
      canRoll: true,
      mustMove: false,
      winnerId: null,
      winnerName: null,
      rewardCoins: 150,
      lastActionText: 'Join a seat to start Royal Ludo Blitz.',
    };
    return state;
  }
  if (type === 'tictactoe') {
    const boardMode = mode === '5x5' ? '5x5' : '3x3';
    const size = boardMode === '5x5' ? 25 : 9;
    const state: TicTacToeGameState = {
      type: 'tictactoe',
      mode: boardMode,
      status: 'lobby',
      players: [],
      board: Array(size).fill(null),
      turnIndex: 0,
      winningLine: null,
      winnerId: null,
      winnerName: null,
      isDraw: false,
      rewardCoins: boardMode === '5x5' ? 120 : 80,
    };
    return state;
  }
  const state: DiceGameState = {
    type: 'dice',
    status: 'betting',
    roundNumber: 1,
    bets: [],
    dice: null,
    total: null,
    lastSummary: 'Place a coin wager on Under 7, Lucky 7, or Over 7.',
  };
  return state;
}

export function getValidLudoTokenIndices(player: LudoPlayer, roll: number): number[] {
  const valid: number[] = [];
  const bothInBase = player.tokens[0] === -1 && player.tokens[1] === -1;
  player.tokens.forEach((step, idx) => {
    if (step === 32) return;
    if (step === -1) {
      if (roll === 6 || (bothInBase && roll === 1)) {
        valid.push(idx);
      }
      return;
    }
    if (step + roll <= 32) {
      valid.push(idx);
    }
  });
  return valid;
}

export function applyLudoMove(
  state: LudoGameState,
  playerIndex: number,
  tokenIndex: number,
  roomId: string
): { state: LudoGameState; coinsUpdatedUserIds: string[] } {
  const coinsUpdatedUserIds: string[] = [];
  const roll = state.lastRoll;
  if (!roll || state.status !== 'playing' || state.turnIndex !== playerIndex) {
    return { state, coinsUpdatedUserIds };
  }
  const player = state.players[playerIndex];
  const valid = getValidLudoTokenIndices(player, roll);
  if (!valid.includes(tokenIndex)) {
    return { state, coinsUpdatedUserIds };
  }

  const currentStep = player.tokens[tokenIndex];
  let nextStep = currentStep === -1 ? 0 : currentStep + roll;
  player.tokens[tokenIndex] = nextStep;

  let capturedSomeone = false;
  let actionText = `${player.displayName} moved token ${tokenIndex + 1}`;

  if (currentStep === -1) {
    actionText = `${player.displayName} launched token ${tokenIndex + 1} onto the board`;
  } else if (nextStep === 32) {
    actionText = `${player.displayName}'s token ${tokenIndex + 1} reached the Crown Finish!`;
  }

  if (nextStep >= 0 && nextStep <= 27) {
    const targetGlobal = globalLudoTile(playerIndex, nextStep);
    if (!SAFE_GLOBAL_TILES.has(targetGlobal)) {
      state.players.forEach((other, otherIdx) => {
        if (otherIdx === playerIndex) return;
        other.tokens.forEach((otherStep, oTokIdx) => {
          if (otherStep >= 0 && otherStep <= 27) {
            if (globalLudoTile(otherIdx, otherStep) === targetGlobal) {
              other.tokens[oTokIdx] = -1;
              capturedSomeone = true;
              actionText = `${player.displayName} captured ${other.displayName}'s token!`;
            }
          }
        });
      });
    }
  }

  // Check victory
  if (player.tokens[0] === 32 && player.tokens[1] === 32) {
    state.status = 'finished';
    state.winnerId = player.userId;
    state.winnerName = player.displayName;
    state.canRoll = false;
    state.mustMove = false;
    state.lastActionText = `${player.displayName} won Royal Ludo Blitz (+${state.rewardCoins} coins)!`;

    if (!player.isBot) {
      try {
        awardUserCoins(player.userId, state.rewardCoins, `Won Royal Ludo Blitz`, { xp: 50, wins: 1 });
        coinsUpdatedUserIds.push(player.userId);
      } catch {
        // ignore if user deleted
      }
    }
    db.prepare('INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      roomId,
      'ludo',
      player.isBot ? null : player.userId,
      state.rewardCoins,
      state.lastActionText,
      new Date().toISOString()
    );
    return { state, coinsUpdatedUserIds };
  }

  const bonusTurn = roll === 6 || capturedSomeone || nextStep === 32;
  if (bonusTurn) {
    state.canRoll = true;
    state.mustMove = false;
    state.lastActionText = `${actionText} · Bonus roll!`;
  } else {
    state.turnIndex = (state.turnIndex + 1) % state.players.length;
    state.canRoll = true;
    state.mustMove = false;
    state.lastActionText = actionText;
  }

  return { state, coinsUpdatedUserIds };
}

export function performLudoRoll(state: LudoGameState, playerIndex: number): LudoGameState {
  if (state.status !== 'playing' || state.turnIndex !== playerIndex || !state.canRoll) {
    return state;
  }
  const roll = crypto.randomInt(1, 7);
  state.lastRoll = roll;
  const player = state.players[playerIndex];
  const valid = getValidLudoTokenIndices(player, roll);

  if (valid.length === 0) {
    state.lastActionText = `${player.displayName} rolled ${roll} — no legal moves.`;
    state.turnIndex = (state.turnIndex + 1) % state.players.length;
    state.canRoll = true;
    state.mustMove = false;
  } else {
    state.canRoll = false;
    state.mustMove = true;
    state.lastActionText = `${player.displayName} rolled ${roll}! Select a highlighted token.`;
  }
  return state;
}

export function chooseBotLudoToken(player: LudoPlayer, playerIndex: number, state: LudoGameState): number | null {
  if (!state.lastRoll) return null;
  const valid = getValidLudoTokenIndices(player, state.lastRoll);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  // Prefer finishing, then capturing, then launching, then furthest token
  for (const idx of valid) {
    const step = player.tokens[idx];
    const next = step === -1 ? 0 : step + state.lastRoll;
    if (next === 32) return idx;
  }
  for (const idx of valid) {
    const step = player.tokens[idx];
    const next = step === -1 ? 0 : step + state.lastRoll;
    if (next <= 27) {
      const g = globalLudoTile(playerIndex, next);
      if (!SAFE_GLOBAL_TILES.has(g)) {
        const hits = state.players.some(
          (other, oIdx) =>
            oIdx !== playerIndex &&
            other.tokens.some((os) => os >= 0 && os <= 27 && globalLudoTile(oIdx, os) === g)
        );
        if (hits) return idx;
      }
    }
  }
  for (const idx of valid) {
    if (player.tokens[idx] === -1) return idx;
  }
  return player.tokens[valid[0]] >= player.tokens[valid[1]] ? valid[0] : valid[1];
}

export function addLudoPlayer(state: LudoGameState, user: { userId: string; displayName: string; avatarUrl: string; isBot?: boolean }): LudoGameState {
  if (state.status !== 'lobby') return state;
  if (state.players.some((p) => p.userId === user.userId)) return state;
  if (state.players.length >= 4) return state;

  state.players.push({
    userId: user.userId,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || BOT_AVATAR,
    isBot: Boolean(user.isBot),
    color: LUDO_COLORS[state.players.length],
    tokens: [-1, -1],
  });
  state.lastActionText = `${user.displayName} joined the Ludo table (${state.players.length}/4).`;
  return state;
}

export function checkTicTacToeWinner(board: (number | null)[], mode: '3x3' | '5x5'): { winnerIdx: number | null; line: number[] | null; isDraw: boolean } {
  const n = mode === '5x5' ? 5 : 3;
  const need = mode === '5x5' ? 4 : 3;

  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = board[r * n + c];
      if (val === null) continue;
      for (const [dr, dc] of dirs) {
        const line = [r * n + c];
        for (let k = 1; k < need; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= n || nc < 0 || nc >= n) break;
          if (board[nr * n + nc] !== val) break;
          line.push(nr * n + nc);
        }
        if (line.length === need) {
          return { winnerIdx: val, line, isDraw: false };
        }
      }
    }
  }

  const isDraw = board.every((cell) => cell !== null);
  return { winnerIdx: null, line: null, isDraw };
}

export function applyTicTacToeMove(
  state: TicTacToeGameState,
  playerIndex: number,
  cellIndex: number,
  roomId: string
): { state: TicTacToeGameState; coinsUpdatedUserIds: string[] } {
  const coinsUpdatedUserIds: string[] = [];
  if (state.status !== 'playing' || state.turnIndex !== playerIndex) {
    return { state, coinsUpdatedUserIds };
  }
  if (cellIndex < 0 || cellIndex >= state.board.length || state.board[cellIndex] !== null) {
    return { state, coinsUpdatedUserIds };
  }

  state.board[cellIndex] = playerIndex;
  const result = checkTicTacToeWinner(state.board, state.mode);

  if (result.winnerIdx !== null) {
    const winner = state.players[result.winnerIdx];
    state.status = 'finished';
    state.winningLine = result.line;
    state.winnerId = winner.userId;
    state.winnerName = winner.displayName;
    if (!winner.isBot) {
      try {
        awardUserCoins(winner.userId, state.rewardCoins, `Won Crown Connect (${state.mode})`, { xp: 35, wins: 1 });
        coinsUpdatedUserIds.push(winner.userId);
      } catch {
        // ignore
      }
    }
    db.prepare('INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      roomId,
      `tictactoe-${state.mode}`,
      winner.isBot ? null : winner.userId,
      state.rewardCoins,
      `${winner.displayName} won Crown Connect (${state.mode})`,
      new Date().toISOString()
    );
    return { state, coinsUpdatedUserIds };
  }

  if (result.isDraw) {
    state.status = 'finished';
    state.isDraw = true;
    return { state, coinsUpdatedUserIds };
  }

  state.turnIndex = playerIndex === 0 ? 1 : 0;
  return { state, coinsUpdatedUserIds };
}

export function chooseBotTicTacToeCell(state: TicTacToeGameState, botIdx: number): number | null {
  const emptyIndices = state.board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (emptyIndices.length === 0) return null;
  const oppIdx = botIdx === 0 ? 1 : 0;

  // Check winning move
  for (const idx of emptyIndices) {
    const copy = [...state.board];
    copy[idx] = botIdx;
    if (checkTicTacToeWinner(copy, state.mode).winnerIdx === botIdx) return idx;
  }
  // Check block opponent winning move
  for (const idx of emptyIndices) {
    const copy = [...state.board];
    copy[idx] = oppIdx;
    if (checkTicTacToeWinner(copy, state.mode).winnerIdx === oppIdx) return idx;
  }
  // Prefer center
  const center = Math.floor(state.board.length / 2);
  if (state.board[center] === null) return center;

  return emptyIndices[crypto.randomInt(0, emptyIndices.length)];
}

export function placeDiceBet(
  state: DiceGameState,
  userId: string,
  displayName: string,
  choice: 'under' | 'seven' | 'over',
  wager: number
): { state: DiceGameState; error?: string } {
  if (state.status !== 'betting') {
    return { state, error: 'Start a new round before betting.' };
  }
  if (![25, 50, 100, 250].includes(wager)) {
    return { state, error: 'Invalid wager amount.' };
  }
  if (state.bets.some((b) => b.userId === userId)) {
    return { state, error: 'You already placed a wager this round.' };
  }
  const user = getUserById(userId);
  if (!user || user.coins < wager) {
    return { state, error: 'Insufficient Royal Coins for this wager.' };
  }

  awardUserCoins(userId, -wager, `Dice Arena wager (${choice})`);

  const bet: DiceBet = {
    userId,
    displayName,
    choice,
    wager,
    payout: null,
  };
  state.bets.push(bet);
  state.lastSummary = `${displayName} wagered ${wager} coins on ${choice.toUpperCase()}.`;
  return { state };
}

export function resolveDiceRound(state: DiceGameState, roomId: string): { state: DiceGameState; coinsUpdatedUserIds: string[] } {
  const coinsUpdatedUserIds: string[] = [];
  if (state.status !== 'betting' || state.bets.length === 0) {
    return { state, coinsUpdatedUserIds };
  }

  const d1 = crypto.randomInt(1, 7);
  const d2 = crypto.randomInt(1, 7);
  const total = d1 + d2;
  state.dice = [d1, d2];
  state.total = total;
  state.status = 'rolled';

  let winnersCount = 0;
  let totalPayout = 0;

  for (const bet of state.bets) {
    let mult = 0;
    if (bet.choice === 'under' && total < 7) mult = 2;
    if (bet.choice === 'over' && total > 7) mult = 2;
    if (bet.choice === 'seven' && total === 7) mult = 4;

    const payout = bet.wager * mult;
    bet.payout = payout;
    coinsUpdatedUserIds.push(bet.userId);
    if (payout > 0) {
      winnersCount++;
      totalPayout += payout;
      try {
        awardUserCoins(bet.userId, payout, `Won Dice Arena (${d1}+${d2}=${total})`, { xp: 20, wins: 1 });
      } catch {
        // ignore
      }
    }
  }

  state.lastSummary = `Rolled ${d1} + ${d2} = ${total}. ${winnersCount} winner(s) claimed ${totalPayout} coins!`;
  db.prepare('INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, NULL, ?, ?, ?)').run(
    crypto.randomUUID(),
    roomId,
    'dice',
    totalPayout,
    state.lastSummary,
    new Date().toISOString()
  );

  return { state, coinsUpdatedUserIds };
}
