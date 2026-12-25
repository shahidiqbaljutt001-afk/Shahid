import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { resolveUserFromAuthToken } from './auth.ts';
import {
  computeLevelProgress,
  getComboMilestoneHit,
  type ProgressionSettings,
} from '../shared/levels.ts';
import {
  db,
  getProgressionSettings,
  getResolvedGiftById,
  getUserById,
  getActiveRoomPkBattle,
  getLatestRoomPkBattle,
  listRoomLuckyBags,
  mapUserProfile,
  normalizeRoomChatPermission,
  normalizeRoomMicPermission,
  normalizeRoomMode,
  normalizeRoomThemeId,
  parseJsonStringArray,
  parseUnlockedDecorations,
  parseUserDecorations,
  recordRoomKick,
  resolveCustomFrameVisual,
  saveRoomPkBattle,
  transferGiftCoins,
  tryAwardChatIdXp,
  updateRoomDetails,
  updateRoomMaxSeats,
  updateRoomTheme,
  type DbRoomRow,
} from './db.ts';
import {
  DECORATION_CATALOG,
  isDecorationUnlockedForUser,
  makeDecorationKey,
} from '../shared/decorations.ts';
import {
  addLudoPlayer,
  applyLudoMove,
  applyTicTacToeMove,
  chooseBotLudoToken,
  chooseBotTicTacToeCell,
  createInitialGame,
  performLudoRoll,
  placeDiceBet,
  resolveDiceRound,
} from './games.ts';
import {
  handleGameRoomWsMessage,
  leaveGameRoom,
  registerGameRoomHooks,
  startGameRoomAutoTicker,
} from './gameRooms.ts';
import {
  AUTO_BETTING_MS,
  AUTO_RESULT_MS,
  getAutoGameState,
  placeAutoGameBet,
  registerAutoGameListener,
  setAutoGameBigWinHook,
  setAutoGameUserUpdateHook,
  startAutoGameEngine,
} from './autoGames.ts';
import {
  canActorManageRoom,
  checkUserRoomEntryAllowed,
  hasPermission,
} from './rbacAdmin.ts';
import {
  GIFT_CATALOG,
  MUSIC_TRACKS,
  type DiceGameState,
  type LudoGameState,
  type RoomChatPermission,
  type RoomGameState,
  type RoomLuckyBagState,
  type RoomMember,
  type RoomMessage,
  type RoomMicPermission,
  type RoomMode,
  type RoomMusicState,
  type RoomPkBattleState,
  type RoomThemeId,
  type TicTacToeGameState,
} from '../shared/types.ts';

interface ConnectedMember extends RoomMember {
  ws: WebSocket;
}

interface RoomRuntime {
  roomId: string;
  roomNumber: string;
  roomName: string;
  roomTopic: string;
  announcement: string;
  roomMode: RoomMode;
  chatPermission: RoomChatPermission;
  micPermission: RoomMicPermission;
  superMicEnabled: boolean;
  roomAdminIds: Set<string>;
  blacklistIds: Set<string>;
  maxSeats: number;
  roomTheme: RoomThemeId;
  customBgUrl: string | null;
  coverUrl: string | null;
  stageLocked: boolean;
  lockedSeats: Set<number>;
  members: Map<string, ConnectedMember>;
  music: RoomMusicState;
  messages: RoomMessage[];
  game: RoomGameState;
  pkBattle: RoomPkBattleState | null;
  botTimer?: NodeJS.Timeout;
}

const roomsRuntime = new Map<string, RoomRuntime>();
const clientRoomMap = new Map<WebSocket, { roomId: string; userId: string }>();
const userSockets = new Map<string, Set<WebSocket>>();
const SEAT_DISCONNECT_GRACE_MS = 5 * 60 * 1000; // 5 minutes grace for backgrounding, screen off, navigation
const pendingSeatReleaseTimers = new Map<string, NodeJS.Timeout>();

function cancelPendingSeatRelease(roomId: string, userId: string) {
  const key = `${roomId}:${userId}`;
  const timer = pendingSeatReleaseTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    pendingSeatReleaseTimers.delete(key);
  }
}

function scheduleSeatReleaseOnDisconnect(ws: WebSocket) {
  const membership = clientRoomMap.get(ws);
  if (!membership) return;
  clientRoomMap.delete(ws);

  const rt = roomsRuntime.get(membership.roomId);
  if (!rt) return;

  const existing = rt.members.get(membership.userId);
  if (!existing || existing.ws !== ws) return;

  // Keep user & seat occupied during grace period so navigation, Wallet/Profile,
  // screen lock, or brief network drops NEVER release the seat.
  const key = `${membership.roomId}:${membership.userId}`;
  cancelPendingSeatRelease(membership.roomId, membership.userId);
  const timer = setTimeout(() => {
    pendingSeatReleaseTimers.delete(key);
    const liveRt = roomsRuntime.get(membership.roomId);
    if (!liveRt) return;
    const current = liveRt.members.get(membership.userId);
    if (current && current.ws === ws) {
      liveRt.members.delete(membership.userId);
      broadcastToRoom(liveRt, { type: 'rtc:peer-left', userId: membership.userId });
      broadcastRoomState(liveRt);
    }
  }, SEAT_DISCONNECT_GRACE_MS);
  pendingSeatReleaseTimers.set(key, timer);
}

function getOrCreateRuntime(roomRow: DbRoomRow): RoomRuntime {
  let rt = roomsRuntime.get(roomRow.id);
  if (!rt) {
    rt = {
      roomId: roomRow.id,
      roomNumber: roomRow.room_number || '10251974',
      roomName: roomRow.name,
      roomTopic: roomRow.topic,
      announcement: roomRow.announcement || "Welcome everyone! Let's chat and have fun together.",
      roomMode: normalizeRoomMode(roomRow.room_mode),
      chatPermission: normalizeRoomChatPermission(roomRow.chat_permission),
      micPermission: normalizeRoomMicPermission(roomRow.mic_permission),
      superMicEnabled: Boolean(roomRow.super_mic_enabled),
      roomAdminIds: new Set(parseJsonStringArray(roomRow.room_admins_json)),
      blacklistIds: new Set(parseJsonStringArray(roomRow.blacklist_json)),
      maxSeats: Math.max(4, Math.min(30, roomRow.max_seats || 8)),
      roomTheme: normalizeRoomThemeId(roomRow.theme_id),
      customBgUrl: roomRow.custom_bg_url || null,
      coverUrl: roomRow.cover_url || null,
      stageLocked: false,
      lockedSeats: new Set(),
      members: new Map(),
      music: {
        trackId: MUSIC_TRACKS[0].id,
        customTitle: null,
        customUrl: null,
        youtubeVideoId: null,
        isPlaying: false,
        positionSec: 0,
        updatedAt: Date.now(),
        controllerName: roomRow.host_name,
      },
      messages: [
        {
          id: crypto.randomUUID(),
          userId: 'system',
          displayName: 'ROYAL JUTT',
          avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
          text: `Welcome to ${roomRow.name} (ID:${roomRow.room_number || '10251974'}). Claim a mic seat to speak or play music & games together.`,
          type: 'system',
          createdAt: new Date().toISOString(),
        },
      ],
      game: { type: 'none' },
      pkBattle: getActiveRoomPkBattle(roomRow.id) || getLatestRoomPkBattle(roomRow.id),
    };
    roomsRuntime.set(roomRow.id, rt);
  }
  return rt;
}

export function getRoomLiveStats(roomId: string) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) {
    return {
      memberCount: 0,
      speakerCount: 0,
      isPlayingMusic: false,
      currentTrackTitle: null as string | null,
      activeGame: 'none' as const,
    };
  }
  let speakerCount = 0;
  for (const m of rt.members.values()) {
    if (m.seatIndex !== null) speakerCount++;
  }
  const track = MUSIC_TRACKS.find((t) => t.id === rt.music.trackId);
  return {
    memberCount: rt.members.size,
    speakerCount,
    isPlayingMusic: rt.music.isPlaying,
    currentTrackTitle: rt.music.customTitle || track?.title || null,
    activeGame: rt.game.type,
  };
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomState(rt: RoomRuntime) {
  const membersList: RoomMember[] = Array.from(rt.members.values()).map(({ ws: _ws, ...rest }) => rest);
  const luckyBags: RoomLuckyBagState[] = listRoomLuckyBags(rt.roomId, false);
  const payload = {
    type: 'room:state',
    roomId: rt.roomId,
    roomNumber: rt.roomNumber,
    roomName: rt.roomName,
    roomTopic: rt.roomTopic,
    announcement: rt.announcement,
    roomMode: rt.roomMode,
    chatPermission: rt.chatPermission,
    micPermission: rt.micPermission,
    superMicEnabled: rt.superMicEnabled,
    roomAdminIds: Array.from(rt.roomAdminIds),
    blacklistIds: Array.from(rt.blacklistIds),
    maxSeats: rt.maxSeats,
    roomTheme: rt.roomTheme,
    customBgUrl: rt.customBgUrl,
    coverUrl: rt.coverUrl,
    stageLocked: rt.stageLocked,
    lockedSeats: Array.from(rt.lockedSeats),
    members: membersList,
    music: rt.music,
    messages: rt.messages.slice(-50),
    game: rt.game,
    luckyBags,
    pkBattle: rt.pkBattle,
    serverNow: Date.now(),
  };
  for (const member of rt.members.values()) {
    sendJson(member.ws, payload);
  }
}

export function broadcastRoomLuckyBags(roomId: string) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) return;
  broadcastToRoom(rt, {
    type: 'room:lucky-bag-update',
    roomId,
    luckyBags: listRoomLuckyBags(roomId, false),
  });
}

export function broadcastRoomPkUpdate(roomId: string, pk: RoomPkBattleState | null) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) return;
  rt.pkBattle = pk;
  broadcastToRoom(rt, {
    type: 'room:pk-update',
    roomId,
    pkBattle: pk,
    serverNow: Date.now(),
  });
}

export function clearRoomChatMessages(roomId: string, actorName: string) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) return;
  const sysMsg: RoomMessage = {
    id: crypto.randomUUID(),
    userId: 'system',
    displayName: 'ROYAL JUTT',
    avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
    text: `Room chat was cleaned by ${actorName}.`,
    type: 'system',
    createdAt: new Date().toISOString(),
  };
  rt.messages = [sysMsg];
  broadcastToRoom(rt, { type: 'room:chat-cleared', roomId, message: sysMsg });
}

export function updateLiveRoomMeta(roomRow: DbRoomRow) {
  const rt = roomsRuntime.get(roomRow.id);
  if (!rt) return;
  rt.roomNumber = roomRow.room_number || rt.roomNumber;
  rt.roomName = roomRow.name;
  rt.roomTopic = roomRow.topic;
  rt.announcement = roomRow.announcement || rt.announcement;
  rt.roomMode = normalizeRoomMode(roomRow.room_mode);
  rt.chatPermission = normalizeRoomChatPermission(roomRow.chat_permission);
  rt.micPermission = normalizeRoomMicPermission(roomRow.mic_permission);
  rt.superMicEnabled = Boolean(roomRow.super_mic_enabled);
  rt.roomAdminIds = new Set(parseJsonStringArray(roomRow.room_admins_json));
  rt.blacklistIds = new Set(parseJsonStringArray(roomRow.blacklist_json));
  rt.roomTheme = normalizeRoomThemeId(roomRow.theme_id);
  rt.customBgUrl = roomRow.custom_bg_url || null;
  rt.coverUrl = roomRow.cover_url || null;
  const clamped = Math.max(4, Math.min(30, roomRow.max_seats || rt.maxSeats));
  rt.maxSeats = clamped;
  for (const m of Array.from(rt.members.values())) {
    if (rt.blacklistIds.has(m.userId) && m.role !== 'super_admin' && roomRow.host_id !== m.userId) {
      sendJson(m.ws, { type: 'room:kicked', reason: 'You were added to this room blacklist.' });
      leaveCurrentRoom(m.ws);
      continue;
    }
    if (m.seatIndex !== null && m.seatIndex >= clamped) {
      m.seatIndex = null;
      m.isMuted = true;
      m.isSpeaking = false;
    }
    const isNowAdmin =
      roomRow.host_id === m.userId ||
      m.role === 'super_admin' ||
      rt.roomAdminIds.has(m.userId);
    if (isNowAdmin) m.isHost = true;
  }
  broadcastRoomState(rt);
}

function broadcastToRoom(rt: RoomRuntime, payload: unknown, excludeUserId?: string) {
  for (const member of rt.members.values()) {
    if (excludeUserId && member.userId === excludeUserId) continue;
    sendJson(member.ws, payload);
  }
}

export function sendToUser(userId: string, payload: unknown) {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const sock of sockets) {
    sendJson(sock, payload);
  }
}

const giftComboTracker = new Map<
  string,
  { giftId: string; receiverId: string; count: number; lastAt: number }
>();

function computeUserLevels(row: NonNullable<ReturnType<typeof getUserById>>) {
  const prog = getProgressionSettings();
  return {
    idLevel: computeLevelProgress('id', row.xp, prog).level,
    giftingLevel: computeLevelProgress('gift', Math.max(0, Math.floor(row.gifting_xp ?? 0)), prog).level,
    gameLevel: computeLevelProgress('game', Math.max(0, Math.floor(row.game_xp ?? 0)), prog).level,
  };
}

export function broadcastProgressionConfigUpdated(settings: ProgressionSettings) {
  for (const rt of roomsRuntime.values()) {
    let changed = false;
    for (const [uid, member] of rt.members.entries()) {
      const row = getUserById(uid);
      if (!row) continue;
      const levels = computeUserLevels(row);
      member.idLevel = levels.idLevel;
      member.giftingLevel = levels.giftingLevel;
      member.gameLevel = levels.gameLevel;
      changed = true;
    }
    broadcastToRoom(rt, { type: 'progression:config-updated', config: settings });
    if (changed) broadcastRoomState(rt);
  }
}

export function pushUserProfileUpdate(userId: string) {
  const row = getUserById(userId);
  if (!row) return;
  const profile = mapUserProfile(row);
  sendToUser(userId, { type: 'user:profile', user: profile });
  // Keep room badges in sync whenever profile/levels change
  for (const rt of roomsRuntime.values()) {
    const member = rt.members.get(userId);
    if (member) {
      const levels = computeUserLevels(row);
      if (
        member.idLevel !== levels.idLevel ||
        member.giftingLevel !== levels.giftingLevel ||
        member.gameLevel !== levels.gameLevel
      ) {
        member.idLevel = levels.idLevel;
        member.giftingLevel = levels.giftingLevel;
        member.gameLevel = levels.gameLevel;
        broadcastRoomState(rt);
      }
    }
  }
}

export function syncUserAppearanceInRooms(userId: string) {
  const row = getUserById(userId);
  if (!row) return;
  const decorations = parseUserDecorations(row);
  const activeFrameMeta = decorations.frame.startsWith('custom:')
    ? resolveCustomFrameVisual(decorations.frame)
    : null;
  const vipTier = row.vip_tier === 'svip' ? 'svip' : row.vip_tier === 'vip' ? 'vip' : 'none';
  const levels = computeUserLevels(row);
  for (const rt of roomsRuntime.values()) {
    const member = rt.members.get(userId);
    if (member) {
      member.displayName = row.display_name;
      member.avatarUrl = row.avatar_url;
      member.role = row.role || 'user';
      member.vipTier = vipTier;
      member.idLevel = levels.idLevel;
      member.giftingLevel = levels.giftingLevel;
      member.gameLevel = levels.gameLevel;
      member.decorations = decorations;
      member.activeFrameMeta = activeFrameMeta;
      broadcastRoomState(rt);
    }
  }
}

export function syncAllActiveRoomAppearances() {
  const notifiedUsers = new Set<string>();
  for (const rt of roomsRuntime.values()) {
    let changed = false;
    for (const [uid, member] of rt.members.entries()) {
      const row = getUserById(uid);
      if (!row) continue;
      const decorations = parseUserDecorations(row);
      const activeFrameMeta = decorations.frame.startsWith('custom:')
        ? resolveCustomFrameVisual(decorations.frame)
        : null;
      const vipTier = row.vip_tier === 'svip' ? 'svip' : row.vip_tier === 'vip' ? 'vip' : 'none';
      member.role = row.role || 'user';
      member.vipTier = vipTier;
      member.decorations = decorations;
      member.activeFrameMeta = activeFrameMeta;
      notifiedUsers.add(uid);
      changed = true;
    }
    if (changed) {
      broadcastRoomState(rt);
    }
  }
  for (const uid of notifiedUsers) {
    pushUserProfileUpdate(uid);
  }
}

registerGameRoomHooks({
  sendToUser,
  pushProfile: pushUserProfileUpdate,
});

export function broadcastGameWinBanner(ev: {
  gameId?: string;
  gameName: string;
  roundId?: string;
  roundNumber?: number;
  winnerName: string;
  winnerAvatar?: string;
  payout: number;
  winners?: Array<{ displayName: string; avatarUrl?: string; payout: number }>;
}): void {
  const payload = { type: 'game:win-banner', ...ev };
  for (const sockets of userSockets.values()) {
    for (const sock of sockets) {
      sendJson(sock, payload);
    }
  }
}

setAutoGameUserUpdateHook(pushUserProfileUpdate);
setAutoGameBigWinHook((ev) => {
  broadcastGameWinBanner(ev);
});

const autoGameSubscribers = new Map<string, Set<WebSocket>>();
const socketAutoGameSubs = new Map<WebSocket, Set<string>>();

registerAutoGameListener((gameId) => {
  const subs = autoGameSubscribers.get(gameId);
  if (!subs || subs.size === 0) return;
  for (const sock of Array.from(subs)) {
    if (sock.readyState !== WebSocket.OPEN) {
      subs.delete(sock);
      continue;
    }
    const uid = socketUserMap.get(sock);
    sendJson(sock, {
      type: 'autogame:state',
      gameId,
      state: getAutoGameState(gameId, uid),
    });
  }
});

const socketUserMap = new Map<WebSocket, string>();

let roomAutoTickerStarted = false;
function ensureRoomAutoGamesTicker() {
  if (roomAutoTickerStarted) return;
  roomAutoTickerStarted = true;
  startAutoGameEngine();
  startGameRoomAutoTicker();
  setInterval(() => {
    const now = Date.now();
    for (const rt of roomsRuntime.values()) {
      if (rt.game.type === 'dice') {
        const diceState = rt.game as DiceGameState;
        if (diceState.status === 'betting' && diceState.bettingEndsAt && now >= diceState.bettingEndsAt) {
          if (diceState.bets.length > 0) {
            const { coinsUpdatedUserIds } = resolveDiceRound(diceState, rt.roomId);
            coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
          } else {
            const d1 = crypto.randomInt(1, 7);
            const d2 = crypto.randomInt(1, 7);
            diceState.status = 'rolled';
            diceState.dice = [d1, d2];
            diceState.total = d1 + d2;
            diceState.lastSummary = `Auto Round #${diceState.roundNumber}: Rolled ${d1} + ${d2} = ${d1 + d2}. Next round in 4s.`;
          }
          diceState.nextRoundAt = now + AUTO_RESULT_MS;
          diceState.serverNow = now;
          broadcastRoomState(rt);
        } else if (diceState.status === 'rolled' && diceState.nextRoundAt && now >= diceState.nextRoundAt) {
          rt.game = {
            type: 'dice',
            status: 'betting',
            roundNumber: diceState.roundNumber + 1,
            bets: [],
            dice: null,
            total: null,
            lastSummary: `Round #${diceState.roundNumber + 1} open — place your wagers (10s)!`,
            bettingEndsAt: now + AUTO_BETTING_MS,
            nextRoundAt: null,
            serverNow: now,
          };
          broadcastRoomState(rt);
        }
      } else if (rt.game.type === 'ludo' && rt.game.status === 'lobby' && rt.game.autoStartAt && now >= rt.game.autoStartAt) {
        if (rt.game.players.length === 0) {
          const firstHuman = Array.from(rt.members.values())[0];
          if (firstHuman) {
            addLudoPlayer(rt.game, {
              userId: firstHuman.userId,
              displayName: firstHuman.displayName,
              avatarUrl: firstHuman.avatarUrl,
            });
          }
        }
        while (rt.game.players.length < 2) {
          const botNum = rt.game.players.filter((p) => p.isBot).length + 1;
          addLudoPlayer(rt.game, {
            userId: `bot-ludo-${botNum}`,
            displayName: `Royal Bot ${botNum}`,
            avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
            isBot: true,
          });
        }
        rt.game.status = 'playing';
        rt.game.turnIndex = 0;
        rt.game.canRoll = true;
        rt.game.mustMove = false;
        rt.game.autoStartAt = null;
        rt.game.lastActionText = `Auto-started! ${rt.game.players[0].displayName}'s turn to roll!`;
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
      } else if (rt.game.type === 'tictactoe' && rt.game.status === 'lobby' && rt.game.autoStartAt && now >= rt.game.autoStartAt) {
        const ttt = rt.game as TicTacToeGameState;
        if (ttt.players.length === 0) {
          const firstHuman = Array.from(rt.members.values())[0];
          if (firstHuman) {
            ttt.players.push({
              userId: firstHuman.userId,
              displayName: firstHuman.displayName,
              avatarUrl: firstHuman.avatarUrl,
              isBot: false,
              symbol: '👑',
            });
          }
        }
        if (ttt.players.length < 2) {
          ttt.players.push({
            userId: 'bot-ttt-1',
            displayName: 'Royal Bot',
            avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
            isBot: true,
            symbol: ttt.players.length === 0 ? '👑' : '💎',
          });
        }
        ttt.status = 'playing';
        ttt.turnIndex = 0;
        ttt.autoStartAt = null;
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
      }

      // Auto-finish active PK Battle when timer reaches 0
      if (rt.pkBattle && rt.pkBattle.status === 'active' && now >= rt.pkBattle.endsAt) {
        const pk = rt.pkBattle;
        pk.status = 'finished';
        pk.winnerSide =
          pk.left.score > pk.right.score
            ? 'left'
            : pk.right.score > pk.left.score
              ? 'right'
              : 'draw';
        saveRoomPkBattle(pk);
        const winnerLabel =
          pk.winnerSide === 'left'
            ? `${pk.left.displayName} wins the PK Battle!`
            : pk.winnerSide === 'right'
              ? `${pk.right.displayName} wins the PK Battle!`
              : 'PK Battle ended in a Draw!';
        const sysMsg: RoomMessage = {
          id: crypto.randomUUID(),
          userId: 'system',
          displayName: 'PK ARENA',
          avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
          text: `${winnerLabel} (${pk.left.score.toLocaleString()} vs ${pk.right.score.toLocaleString()})`,
          type: 'system',
          createdAt: new Date().toISOString(),
        };
        rt.messages.push(sysMsg);
        if (rt.messages.length > 60) rt.messages.shift();
        broadcastToRoom(rt, { type: 'chat:message', message: sysMsg });
        broadcastRoomPkUpdate(rt.roomId, pk);
      }
    }
  }, 500);
}

export function disconnectUserSockets(userId: string) {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const sock of sockets) {
    leaveCurrentRoom(sock);
    sendJson(sock, { type: 'error', message: 'This account is suspended.' });
    sock.close();
  }
  userSockets.delete(userId);
}

export function updateLiveRoomSeats(roomId: string, maxSeats: number) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) return;
  const clamped = Math.max(4, Math.min(30, Math.floor(maxSeats)));
  rt.maxSeats = clamped;
  for (const m of rt.members.values()) {
    if (m.seatIndex !== null && m.seatIndex >= clamped) {
      m.seatIndex = null;
      m.isMuted = true;
      m.isSpeaking = false;
    }
  }
  for (const idx of Array.from(rt.lockedSeats)) {
    if (idx >= clamped) rt.lockedSeats.delete(idx);
  }
  broadcastRoomState(rt);
}

export function closeLiveRoom(roomId: string) {
  const rt = roomsRuntime.get(roomId);
  if (!rt) return;
  for (const m of Array.from(rt.members.values())) {
    sendJson(m.ws, { type: 'room:kicked', reason: 'Room closed by moderator.' });
    leaveCurrentRoom(m.ws);
  }
  if (rt.botTimer) clearTimeout(rt.botTimer);
  roomsRuntime.delete(roomId);
}

export function broadcastGiftCatalogUpdate() {
  for (const sockets of userSockets.values()) {
    for (const sock of sockets) {
      sendJson(sock, { type: 'gift:catalog-updated' });
    }
  }
}

export function broadcastToAllUsers(payload: unknown) {
  for (const sockets of userSockets.values()) {
    for (const sock of sockets) {
      sendJson(sock, payload);
    }
  }
}

function scheduleBotIfNeeded(rt: RoomRuntime) {
  if (rt.botTimer) {
    clearTimeout(rt.botTimer);
    rt.botTimer = undefined;
  }

  if (rt.game.type === 'ludo' && rt.game.status === 'playing') {
    const ludo = rt.game;
    const currentPlayer = ludo.players[ludo.turnIndex];
    if (currentPlayer?.isBot) {
      rt.botTimer = setTimeout(() => {
        if (rt.game.type !== 'ludo' || rt.game.status !== 'playing') return;
        const pIdx = rt.game.turnIndex;
        const bot = rt.game.players[pIdx];
        if (!bot?.isBot) return;
        if (rt.game.canRoll) {
          performLudoRoll(rt.game, pIdx);
          broadcastRoomState(rt);
          scheduleBotIfNeeded(rt);
        } else if (rt.game.mustMove) {
          const tokIdx = chooseBotLudoToken(bot, pIdx, rt.game);
          if (tokIdx !== null) {
            const { coinsUpdatedUserIds } = applyLudoMove(rt.game, pIdx, tokIdx, rt.roomId);
            coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
            broadcastRoomState(rt);
            scheduleBotIfNeeded(rt);
          }
        }
      }, 750);
    }
  } else if (rt.game.type === 'tictactoe' && rt.game.status === 'playing') {
    const ttt = rt.game;
    const currentPlayer = ttt.players[ttt.turnIndex];
    if (currentPlayer?.isBot) {
      rt.botTimer = setTimeout(() => {
        if (rt.game.type !== 'tictactoe' || rt.game.status !== 'playing') return;
        const pIdx = rt.game.turnIndex;
        const bot = rt.game.players[pIdx];
        if (!bot?.isBot) return;
        const cell = chooseBotTicTacToeCell(rt.game, pIdx);
        if (cell !== null) {
          const { coinsUpdatedUserIds } = applyTicTacToeMove(rt.game, pIdx, cell, rt.roomId);
          coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
          broadcastRoomState(rt);
        }
      }, 650);
    }
  }
}

function leaveCurrentRoom(ws: WebSocket) {
  const membership = clientRoomMap.get(ws);
  if (!membership) return;
  clientRoomMap.delete(ws);
  cancelPendingSeatRelease(membership.roomId, membership.userId);

  const rt = roomsRuntime.get(membership.roomId);
  if (!rt) return;

  const existing = rt.members.get(membership.userId);
  if (existing && existing.ws === ws) {
    rt.members.delete(membership.userId);
    broadcastToRoom(rt, { type: 'rtc:peer-left', userId: membership.userId });
    broadcastRoomState(rt);
  }
}

export function attachWebSocketServer(wss: WebSocketServer) {
  ensureRoomAutoGamesTicker();
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    let authedUserId: string | null = null;
    let authInFlight = false;
    const pendingMessages: Record<string, unknown>[] = [];

    const authenticateSocket = (userId: string) => {
      authedUserId = userId;
      socketUserMap.set(ws, authedUserId);
      if (!userSockets.has(authedUserId)) userSockets.set(authedUserId, new Set());
      userSockets.get(authedUserId)!.add(ws);
      sendJson(ws, { type: 'auth:ok', userId: authedUserId });
    };

    const reqUrl = new URL(req.url || '/ws', 'http://localhost');
    const queryToken = reqUrl.searchParams.get('token');
    if (queryToken) {
      authInFlight = true;
      void resolveUserFromAuthToken(queryToken)
        .then((u) => {
          if (u && !u.is_banned) {
            authenticateSocket(u.id);
          }
        })
        .catch(() => {})
        .finally(() => {
          authInFlight = false;
          if (pendingMessages.length > 0) {
            const queued = pendingMessages.splice(0, pendingMessages.length);
            for (const queuedMsg of queued) {
              handleSocketMessage(queuedMsg);
            }
          }
        });
    }

    const handleSocketMessage = (msg: Record<string, unknown>) => {
      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        authInFlight = true;
        void resolveUserFromAuthToken(token)
          .then((u) => {
            if (!u || u.is_banned) {
              sendJson(ws, { type: 'error', message: u?.is_banned ? 'Account suspended' : 'Invalid session token' });
              return;
            }
            authenticateSocket(u.id);
          })
          .catch(() => {
            sendJson(ws, { type: 'error', message: 'Invalid session token' });
          })
          .finally(() => {
            authInFlight = false;
            if (pendingMessages.length > 0) {
              const queued = pendingMessages.splice(0, pendingMessages.length);
              for (const queuedMsg of queued) {
                if (typeof queuedMsg.type === 'string' && queuedMsg.type !== 'auth') {
                  handleSocketMessage(queuedMsg);
                }
              }
            }
          });
        return;
      }

      if (!authedUserId) {
        sendJson(ws, { type: 'error', message: 'Please sign in first.' });
        return;
      }

      const userRow = getUserById(authedUserId);
      if (!userRow || userRow.is_banned) {
        sendJson(ws, { type: 'error', message: userRow?.is_banned ? 'This account is suspended.' : 'Account not found.' });
        return;
      }

      if (type === 'autogame:subscribe') {
        const gameId = typeof msg.gameId === 'string' ? msg.gameId.trim() : '';
        if (!gameId) return;
        if (!autoGameSubscribers.has(gameId)) autoGameSubscribers.set(gameId, new Set());
        autoGameSubscribers.get(gameId)!.add(ws);
        if (!socketAutoGameSubs.has(ws)) socketAutoGameSubs.set(ws, new Set());
        socketAutoGameSubs.get(ws)!.add(gameId);
        sendJson(ws, {
          type: 'autogame:state',
          gameId,
          state: getAutoGameState(gameId, userRow.id),
        });
        return;
      }

      if (type === 'autogame:bet') {
        const gameId = typeof msg.gameId === 'string' ? msg.gameId.trim() : '';
        const choice = typeof msg.choice === 'string' ? msg.choice.trim() : '';
        const amount = Number(msg.amount ?? 0);
        const clientRequestId = typeof msg.clientRequestId === 'string' ? msg.clientRequestId : undefined;
        const autoCashout = typeof msg.autoCashout === 'number' ? msg.autoCashout : undefined;
        try {
          const result = placeAutoGameBet({
            userId: userRow.id,
            gameId,
            choice,
            amount,
            clientRequestId,
            autoCashout,
          });
          sendJson(ws, { type: 'autogame:bet-ok', gameId, state: result.state, bet: result.bet });
        } catch (err) {
          sendJson(ws, { type: 'error', message: err instanceof Error ? err.message : 'Bet failed.' });
        }
        return;
      }

      if (handleGameRoomWsMessage(ws, userRow, msg, sendJson)) {
        return;
      }

      if (type === 'room:join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
        if (!roomRow) {
          sendJson(ws, { type: 'error', message: 'Room not found.' });
          return;
        }

        const entryCheck = checkUserRoomEntryAllowed(userRow, roomRow);
        if (!entryCheck.allowed) {
          sendJson(ws, { type: 'error', message: entryCheck.reason || 'Room entry restricted.' });
          return;
        }

        const roomAdmins = new Set(parseJsonStringArray(roomRow.room_admins_json));
        const blacklist = new Set(parseJsonStringArray(roomRow.blacklist_json));
        if (blacklist.has(userRow.id) && userRow.role !== 'super_admin' && roomRow.host_id !== userRow.id) {
          sendJson(ws, { type: 'error', message: 'You are blocked from entering this room.' });
          return;
        }

        // Only leave a DIFFERENT room; rejoining the same room preserves seat & ID position
        const currentMembership = clientRoomMap.get(ws);
        if (currentMembership && currentMembership.roomId !== roomRow.id) {
          leaveCurrentRoom(ws);
        }

        const rt = getOrCreateRuntime(roomRow);
        cancelPendingSeatRelease(roomRow.id, userRow.id);
        // Kick stale socket for same user in same room if reconnecting (keeping seat!)
        const prev = rt.members.get(userRow.id);
        if (prev && prev.ws !== ws) {
          clientRoomMap.delete(prev.ws);
        }

        const isHost =
          roomRow.host_id === userRow.id ||
          rt.members.size === 0 ||
          roomAdmins.has(userRow.id) ||
          userRow.role === 'super_admin' ||
          ((userRow.role === 'manager' || userRow.role === 'admin') && canActorManageRoom(userRow, roomRow.id));
        const vipTier = userRow.vip_tier === 'svip' ? 'svip' : userRow.vip_tier === 'vip' ? 'vip' : 'none';
        const decorations = parseUserDecorations(userRow);
        const activeFrameMeta = decorations.frame.startsWith('custom:')
          ? resolveCustomFrameVisual(decorations.frame)
          : null;
        const levels = computeUserLevels(userRow);
        const safeAvatar = userRow.avatar_url || '/src/assets/images/avatar_emperor_1797175835998.jpg';
        rt.members.set(userRow.id, {
          userId: userRow.id,
          username: userRow.username,
          displayName: userRow.display_name,
          avatarUrl: safeAvatar,
          role: userRow.role || 'user',
          vipTier,
          idLevel: levels.idLevel,
          giftingLevel: levels.giftingLevel,
          gameLevel: levels.gameLevel,
          seatIndex: prev ? prev.seatIndex : null,
          isMuted: prev ? prev.isMuted : true,
          isSpeaking: false,
          isHost,
          decorations,
          activeFrameMeta,
          ws,
        });
        clientRoomMap.set(ws, { roomId: roomRow.id, userId: userRow.id });
        if (!prev) {
          rt.messages.push({
            id: crypto.randomUUID(),
            userId: userRow.id,
            displayName: userRow.display_name,
            avatarUrl: safeAvatar,
            text: `${userRow.display_name} joined the lounge`,
            type: 'system',
            createdAt: new Date().toISOString(),
          });
          if (rt.messages.length > 60) rt.messages.shift();
        }
        broadcastRoomState(rt);
        broadcastToRoom(rt, {
          type: 'room:entry-effect',
          userId: userRow.id,
          displayName: userRow.display_name,
          avatarUrl: safeAvatar,
          vipTier,
          role: userRow.role || 'user',
          decorations,
        });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(ws);
        return;
      }

      const active = clientRoomMap.get(ws);
      if (!active) return;
      const rt = roomsRuntime.get(active.roomId);
      if (!rt) return;
      const member = rt.members.get(active.userId);
      if (!member) return;

      const canMod =
        member.isHost ||
        rt.roomAdminIds.has(member.userId) ||
        userRow.role === 'super_admin' ||
        ((hasPermission(userRow, 'moderate_room_mic') || hasPermission(userRow, 'manage_rooms')) &&
          canActorManageRoom(userRow, rt.roomId));

      if (type === 'seat:take') {
        const requestedSeat = typeof msg.seatIndex === 'number' ? msg.seatIndex : 0;
        if (requestedSeat < 0 || requestedSeat >= rt.maxSeats) return;

        if (!canMod && rt.micPermission === 'admins') {
          sendJson(ws, { type: 'error', message: 'Only Room Owner or Admins can take the mic right now.' });
          return;
        }
        if (!canMod && rt.micPermission === 'members' && member.vipTier === 'none' && member.role === 'user') {
          // Allow regular authenticated users if not restricted further, or notify nicely
        }

        if (!canMod && member.vipTier !== 'svip' && (rt.stageLocked || rt.lockedSeats.has(requestedSeat))) {
          sendJson(ws, { type: 'error', message: 'This seat or stage is locked by the room host/admin.' });
          return;
        }

        for (const m of rt.members.values()) {
          if (m.seatIndex === requestedSeat && m.userId !== member.userId) {
            sendJson(ws, { type: 'error', message: 'Seat is already occupied.' });
            return;
          }
        }
        member.seatIndex = requestedSeat;
        member.isMuted = msg.isMuted === true ? true : false;
        broadcastRoomState(rt);
        broadcastToRoom(rt, { type: 'rtc:renegotiate', userId: member.userId }, member.userId);
        return;
      }

      if (type === 'seat:leave') {
        member.seatIndex = null;
        member.isMuted = true;
        member.isSpeaking = false;
        broadcastRoomState(rt);
        broadcastToRoom(rt, { type: 'rtc:renegotiate', userId: member.userId }, member.userId);
        return;
      }

      if (type === 'room:set-seats') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Only Host, BD, Admin, or Super Admin can change seats.' });
          return;
        }
        const nextSeats = typeof msg.maxSeats === 'number' ? Math.max(4, Math.min(30, Math.floor(msg.maxSeats))) : 8;
        updateRoomMaxSeats(rt.roomId, nextSeats);
        updateLiveRoomSeats(rt.roomId, nextSeats);
        return;
      }

      if (type === 'room:set-theme') {
        const isVipMember = userRow.vip_tier === 'vip' || userRow.vip_tier === 'svip';
        if (!canMod && !isVipMember) {
          sendJson(ws, { type: 'error', message: 'Only Room Owners, VIPs, or Admins can change lounge themes.' });
          return;
        }
        const requestedTheme = typeof msg.themeId === 'string' ? msg.themeId : '';
        const themeItem = DECORATION_CATALOG.find(
          (d) => d.category === 'room_bg' && d.id === requestedTheme
        );
        if (!themeItem) {
          sendJson(ws, { type: 'error', message: 'Room theme not found.' });
          return;
        }
        const unlockedKeys = parseUnlockedDecorations(userRow);
        const actorVip = userRow.vip_tier === 'svip' ? 'svip' : userRow.vip_tier === 'vip' ? 'vip' : 'none';
        if (!isDecorationUnlockedForUser(themeItem, unlockedKeys, actorVip, userRow.role)) {
          sendJson(ws, {
            type: 'error',
            message: `Unlock ${themeItem.name} in your Wardrobe (${themeItem.cost.toLocaleString()} coins or VIP perk) to apply this room theme.`,
          });
          return;
        }
        rt.roomTheme = updateRoomTheme(rt.roomId, themeItem.id);
        const shouldClearBg = msg.preserveCustomBg !== true;
        const updatedRoom = updateRoomDetails({
          roomId: rt.roomId,
          themeId: themeItem.id,
          ...(shouldClearBg ? { customBgUrl: null } : {}),
        });
        updateLiveRoomMeta(updatedRoom);
        return;
      }

      if (type === 'room:clear-custom-bg') {
        const isVipMember = userRow.vip_tier === 'vip' || userRow.vip_tier === 'svip';
        if (!canMod && !isVipMember) return;
        const updatedRoom = updateRoomDetails({ roomId: rt.roomId, customBgUrl: null });
        updateLiveRoomMeta(updatedRoom);
        return;
      }

      if (type === 'room:toggle-stage-lock') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Moderator permission required.' });
          return;
        }
        rt.stageLocked = Boolean(msg.locked);
        broadcastRoomState(rt);
        return;
      }

      if (type === 'room:toggle-seat-lock') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Moderator permission required.' });
          return;
        }
        const seatIndex = typeof msg.seatIndex === 'number' ? Math.floor(msg.seatIndex) : -1;
        if (seatIndex < 0 || seatIndex >= rt.maxSeats) return;
        if (rt.lockedSeats.has(seatIndex)) {
          rt.lockedSeats.delete(seatIndex);
        } else {
          rt.lockedSeats.add(seatIndex);
        }
        broadcastRoomState(rt);
        return;
      }

      if (type === 'room:mute-all') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Moderator permission required.' });
          return;
        }
        for (const m of rt.members.values()) {
          if (m.userId !== member.userId && m.seatIndex !== null && m.role !== 'super_admin') {
            m.isMuted = true;
            m.isSpeaking = false;
          }
        }
        broadcastRoomState(rt);
        return;
      }

      if (type === 'room:mod-mute') {
        if (!canMod) return;
        const target = rt.members.get(String(msg.targetUserId || ''));
        if (!target) return;
        if (target.role === 'super_admin' && member.role !== 'super_admin') return;
        target.isMuted = Boolean(msg.isMuted);
        if (target.isMuted) target.isSpeaking = false;
        broadcastRoomState(rt);
        return;
      }

      if (type === 'room:mod-unseat') {
        if (!canMod) return;
        const target = rt.members.get(String(msg.targetUserId || ''));
        if (!target) return;
        if (target.role === 'super_admin' && member.role !== 'super_admin') return;
        target.seatIndex = null;
        target.isMuted = true;
        target.isSpeaking = false;
        broadcastRoomState(rt);
        broadcastToRoom(rt, { type: 'rtc:renegotiate', userId: target.userId }, target.userId);
        return;
      }

      if (type === 'room:mod-seat') {
        if (!canMod) return;
        const target = rt.members.get(String(msg.targetUserId || ''));
        if (!target) return;
        let seatIdx = typeof msg.seatIndex === 'number' ? Math.floor(msg.seatIndex) : -1;
        if (seatIdx < 0 || seatIdx >= rt.maxSeats) {
          const occupied = new Set(Array.from(rt.members.values()).map((m) => m.seatIndex).filter((s) => s !== null));
          for (let i = 0; i < rt.maxSeats; i++) {
            if (!occupied.has(i) && !rt.lockedSeats.has(i)) {
              seatIdx = i;
              break;
            }
          }
        }
        if (seatIdx < 0 || seatIdx >= rt.maxSeats) {
          sendJson(ws, { type: 'error', message: 'No available open mic seat.' });
          return;
        }
        target.seatIndex = seatIdx;
        target.isMuted = false;
        broadcastRoomState(rt);
        broadcastToRoom(rt, { type: 'rtc:renegotiate', userId: target.userId }, target.userId);
        return;
      }

      if (type === 'room:mod-kick') {
        if (!canMod) return;
        const target = rt.members.get(String(msg.targetUserId || ''));
        if (!target || target.userId === member.userId) return;
        if (target.role === 'super_admin' && member.role !== 'super_admin') {
          sendJson(ws, { type: 'error', message: 'Cannot kick Super Admin.' });
          return;
        }
        const reason =
          typeof msg.reason === 'string' && msg.reason.trim()
            ? msg.reason.trim().slice(0, 160)
            : `Removed by ${member.displayName}`;
        recordRoomKick({
          roomId: rt.roomId,
          targetUserId: target.userId,
          targetName: target.displayName,
          targetAvatarUrl: target.avatarUrl,
          actorId: member.userId,
          actorName: member.displayName,
          reason,
        });
        sendJson(target.ws, { type: 'room:kicked', reason });
        leaveCurrentRoom(target.ws);
        return;
      }

      if (type === 'room:clean-chat') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Only Room Owner or Admins can clean chat for everyone.' });
          return;
        }
        clearRoomChatMessages(rt.roomId, member.displayName);
        return;
      }

      if (type === 'room:set-mode') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Only Room Owner or Admins can switch Voice / Video mode.' });
          return;
        }
        const nextMode = msg.mode === 'video' ? 'video' : 'voice';
        rt.roomMode = nextMode;
        db.prepare('UPDATE rooms SET room_mode = ? WHERE id = ?').run(nextMode, rt.roomId);
        broadcastRoomState(rt);
        return;
      }

      if (type === 'room:set-super-mic') {
        if (!canMod) {
          sendJson(ws, { type: 'error', message: 'Only Room Owner or Admins can toggle Super Mic.' });
          return;
        }
        const enabled = Boolean(msg.enabled);
        rt.superMicEnabled = enabled;
        db.prepare('UPDATE rooms SET super_mic_enabled = ? WHERE id = ?').run(enabled ? 1 : 0, rt.roomId);
        broadcastRoomState(rt);
        return;
      }

      if (type === 'voice:mute') {
        member.isMuted = Boolean(msg.isMuted);
        if (member.isMuted) member.isSpeaking = false;
        broadcastRoomState(rt);
        return;
      }

      if (type === 'voice:speaking') {
        const nextSpeaking = Boolean(msg.isSpeaking) && !member.isMuted && member.seatIndex !== null;
        if (member.isSpeaking !== nextSpeaking) {
          member.isSpeaking = nextSpeaking;
          broadcastToRoom(rt, {
            type: 'voice:speaking',
            userId: member.userId,
            isSpeaking: nextSpeaking,
          });
        }
        return;
      }

      // WebRTC signaling relay inside the same room
      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const targetUserId = typeof msg.targetUserId === 'string' ? msg.targetUserId : '';
        const target = rt.members.get(targetUserId);
        if (!target) return;
        sendJson(target.ws, {
          type,
          fromUserId: member.userId,
          sdp: msg.sdp,
          candidate: msg.candidate,
        });
        return;
      }

      if (type === 'chat:send') {
        const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
        if (!rawText) return;
        if (!canMod) {
          if (rt.chatPermission === 'admins') {
            sendJson(ws, { type: 'error', message: 'Only Room Owner and Admins can chat right now.' });
            return;
          }
          if (rt.chatPermission === 'seated' && member.seatIndex === null) {
            sendJson(ws, { type: 'error', message: 'Take a mic seat to send messages in this room.' });
            return;
          }
        }
        const text = rawText.slice(0, 280);
        const chatMsg: RoomMessage = {
          id: crypto.randomUUID(),
          userId: member.userId,
          displayName: member.displayName,
          avatarUrl: member.avatarUrl,
          text,
          type: 'chat',
          bubbleTheme: member.decorations?.chatBubble || 'classic',
          senderIdLevel: member.idLevel,
          senderGiftingLevel: member.giftingLevel,
          senderGameLevel: member.gameLevel,
          createdAt: new Date().toISOString(),
        };
        rt.messages.push(chatMsg);
        if (rt.messages.length > 60) rt.messages.shift();
        // Fast incremental broadcast (eliminates full-state chat delay!)
        broadcastToRoom(rt, { type: 'chat:message', message: chatMsg });

        // Server-side cooldown-gated User ID XP for active room chat
        if (tryAwardChatIdXp(member.userId)) {
          const freshSender = getUserById(member.userId);
          if (freshSender) {
            const levels = computeUserLevels(freshSender);
            member.idLevel = levels.idLevel;
            member.giftingLevel = levels.giftingLevel;
            member.gameLevel = levels.gameLevel;
            sendToUser(member.userId, { type: 'user:profile', user: mapUserProfile(freshSender) });
          }
        }
        return;
      }

      if (type === 'gift:send') {
        const giftId = typeof msg.giftId === 'string' ? msg.giftId : '';
        const receiverId = typeof msg.receiverId === 'string' ? msg.receiverId : '';
        const rawQty = typeof msg.quantity === 'number' ? Math.floor(msg.quantity) : 1;
        const quantity = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, rawQty)) : 1;
        const gift = getResolvedGiftById(giftId, false);
        if (!gift) {
          sendJson(ws, { type: 'error', message: 'Gift not found or currently disabled by Admin.' });
          return;
        }
        const receiverRow = getUserById(receiverId);
        if (!receiverRow) {
          sendJson(ws, { type: 'error', message: 'Select a valid member in the room to gift.' });
          return;
        }

        // Server-authoritative combo tracking (never trusts client combo counts)
        const prog = getProgressionSettings();
        const comboKey = `${rt.roomId}:${member.userId}`;
        const nowMs = Date.now();
        const prevCombo = giftComboTracker.get(comboKey);
        const withinWindow =
          prog.comboEnabled &&
          prevCombo &&
          prevCombo.giftId === gift.id &&
          prevCombo.receiverId === receiverRow.id &&
          nowMs - prevCombo.lastAt <= prog.comboWindowMs + 450;
        const comboCount = withinWindow
          ? Math.min(prog.comboMaxBurst, prevCombo.count + quantity)
          : quantity;
        const comboMilestone = prog.comboEnabled
          ? getComboMilestoneHit(comboCount, prog.comboMilestones)
          : null;

        const totalCost = gift.cost * quantity;
        const giftTitle = quantity > 1 ? `${gift.name} x${quantity}` : gift.name;
        const requestId =
          typeof msg.requestId === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(msg.requestId)
            ? msg.requestId
            : crypto.randomUUID();
        const giftEventId = crypto.randomUUID();
        try {
          const result = transferGiftCoins({
            senderId: member.userId,
            receiverId: receiverRow.id,
            roomId: rt.roomId,
            giftId: gift.id,
            giftName: giftTitle,
            coinCost: totalCost,
            category: gift.category,
            comboCount,
            quantity,
            eventId: requestId,
          });

          // Refresh sender/receiver profiles and room level badges
          const updatedSender = getUserById(member.userId);
          if (updatedSender) {
            const levels = computeUserLevels(updatedSender);
            member.idLevel = levels.idLevel;
            member.giftingLevel = levels.giftingLevel;
            member.gameLevel = levels.gameLevel;
          }
          const updatedReceiver = getUserById(receiverRow.id);
          const receiverMember = rt.members.get(receiverRow.id);
          if (updatedReceiver && receiverMember) {
            const rLevels = computeUserLevels(updatedReceiver);
            receiverMember.idLevel = rLevels.idLevel;
            receiverMember.giftingLevel = rLevels.giftingLevel;
            receiverMember.gameLevel = rLevels.gameLevel;
          }
          pushUserProfileUpdate(member.userId);
          pushUserProfileUpdate(receiverRow.id);
          if (result.duplicate) return;
          giftComboTracker.set(comboKey, {
            giftId: gift.id,
            receiverId: receiverRow.id,
            count: comboCount,
            lastAt: nowMs,
          });

          const luckyText =
            result.luckyBackupCoins && result.luckyBackupCoins > 0
              ? ` ✨ LUCKY BACKUP (+${result.luckyBackupCoins.toLocaleString()} coins)!`
              : '';
          const cpText = gift.category === 'cp' ? ' 💞 [CP Bond]' : '';
          const comboText = comboCount > 1 ? ` 🔥 Combo ×${comboCount}` : '';

          const giftMsg: RoomMessage = {
            id: giftEventId,
            userId: member.userId,
            displayName: member.displayName,
            avatarUrl: member.avatarUrl,
            text: `sent ${gift.emoji} ${giftTitle} (${totalCost.toLocaleString()} coins) to ${receiverRow.display_name}!${comboText}${cpText}${luckyText}`,
            type: 'gift',
            giftId: gift.id,
            giftCost: totalCost,
            comboCount,
            senderIdLevel: member.idLevel,
            senderGiftingLevel: member.giftingLevel,
            senderGameLevel: member.gameLevel,
            createdAt: new Date().toISOString(),
          };
          rt.messages.push(giftMsg);
          if (rt.messages.length > 60) rt.messages.shift();

          broadcastToRoom(rt, {
            type: 'gift:celebrate',
            eventId: giftMsg.id,
            senderId: member.userId,
            senderName: member.displayName,
            receiverId: receiverRow.id,
            receiverName: receiverRow.display_name,
            quantity,
            totalCost,
            comboCount,
            comboMilestone,
            comboWindowMs: prog.comboWindowMs,
            giftingXpEarned: result.senderGiftingXpEarned,
            idXpEarned: result.senderIdXpEarned,
            gift: quantity > 1 ? { ...gift, name: giftTitle, cost: totalCost } : gift,
            luckyMultiplier: result.luckyMultiplier,
            luckyBonusCoins: result.luckyBonusCoins,
            luckyBackupCoins: result.luckyBackupCoins,
            luckyBackupEventId: result.luckyBackupEventId,
          });
          broadcastToRoom(rt, { type: 'chat:message', message: giftMsg });

          // Live PK Battle gift tallying
          if (rt.pkBattle && rt.pkBattle.status === 'active' && Date.now() < rt.pkBattle.endsAt) {
            const pk = rt.pkBattle;
            let hit = false;
            if (receiverRow.id === pk.left.userId) {
              pk.left.score += totalCost;
              const prevSup = pk.left.supporters[member.userId];
              pk.left.supporters[member.userId] = {
                displayName: member.displayName,
                coins: (prevSup?.coins || 0) + totalCost,
              };
              hit = true;
            } else if (receiverRow.id === pk.right.userId) {
              pk.right.score += totalCost;
              const prevSup = pk.right.supporters[member.userId];
              pk.right.supporters[member.userId] = {
                displayName: member.displayName,
                coins: (prevSup?.coins || 0) + totalCost,
              };
              hit = true;
            }
            if (hit) {
              saveRoomPkBattle(pk);
              broadcastRoomPkUpdate(rt.roomId, pk);
            }
          }
          broadcastRoomState(rt);
        } catch (err) {
          sendJson(ws, { type: 'error', message: err instanceof Error ? err.message : 'Gift failed' });
        }
        return;
      }

      if (type === 'music:control') {
        const action = typeof msg.action === 'string' ? msg.action : '';
        const now = Date.now();
        if (rt.music.isPlaying) {
          rt.music.positionSec += (now - rt.music.updatedAt) / 1000;
        }
        rt.music.updatedAt = now;
        rt.music.controllerName = member.displayName;

        if (action === 'play') {
          rt.music.isPlaying = true;
        } else if (action === 'pause') {
          rt.music.isPlaying = false;
        } else if (action === 'select') {
          const trackId = typeof msg.trackId === 'string' ? msg.trackId : '';
          if (MUSIC_TRACKS.some((t) => t.id === trackId)) {
            rt.music.trackId = trackId;
            rt.music.customUrl = null;
            rt.music.customTitle = null;
            rt.music.youtubeVideoId = null;
            rt.music.positionSec = 0;
            rt.music.isPlaying = true;
          }
        } else if (action === 'custom') {
          const url = typeof msg.url === 'string' ? msg.url.trim() : '';
          const title = typeof msg.title === 'string' ? msg.title.trim().slice(0, 80) : 'Custom Track';
          const isValidUrl =
            url.startsWith('/api/music/') || url.startsWith('https://') || url.startsWith('http://');
          if (url && isValidUrl) {
            rt.music.customUrl = url;
            rt.music.customTitle = title || 'Custom Audio';
            rt.music.youtubeVideoId = null;
            rt.music.positionSec = 0;
            rt.music.isPlaying = true;
          }
        } else if (action === 'youtube') {
          const videoId = typeof msg.videoId === 'string' ? msg.videoId.trim() : '';
          const title = typeof msg.title === 'string' ? msg.title.trim().slice(0, 90) : 'YouTube Track';
          if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
            rt.music.youtubeVideoId = videoId;
            rt.music.customUrl = null;
            rt.music.customTitle = title || `YouTube (${videoId})`;
            rt.music.positionSec = 0;
            rt.music.isPlaying = true;
          }
        } else if (action === 'stop-youtube') {
          rt.music.youtubeVideoId = null;
          rt.music.customTitle = null;
          rt.music.isPlaying = false;
          rt.music.positionSec = 0;
        } else if (action === 'seek') {
          const pos = typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec) ? Math.max(0, msg.positionSec) : 0;
          rt.music.positionSec = pos;
        }

        broadcastToRoom(rt, { type: 'music:state', music: rt.music, serverNow: Date.now() });
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:select') {
        const gameType = msg.gameType;
        const mode = msg.mode === '5x5' ? '5x5' : '3x3';
        if (rt.botTimer) {
          clearTimeout(rt.botTimer);
          rt.botTimer = undefined;
        }
        const now = Date.now();
        if (gameType === 'none') {
          rt.game = { type: 'none' };
        } else if (gameType === 'ludo' || gameType === 'tictactoe' || gameType === 'dice') {
          const created = createInitialGame(gameType, mode);
          if (created.type === 'dice') {
            created.bettingEndsAt = now + AUTO_BETTING_MS;
            created.nextRoundAt = null;
            created.serverNow = now;
            created.lastSummary = 'Round #1 open — place your wagers (10s)!';
          } else if (created.type === 'ludo' || created.type === 'tictactoe') {
            created.autoStartAt = now + AUTO_BETTING_MS;
            created.serverNow = now;
          }
          rt.game = created;
        }
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:ludo:join') {
        if (rt.game.type !== 'ludo') return;
        addLudoPlayer(rt.game, {
          userId: member.userId,
          displayName: member.displayName,
          avatarUrl: member.avatarUrl,
        });
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:ludo:add-bot') {
        if (rt.game.type !== 'ludo' || rt.game.status !== 'lobby') return;
        const botNum = rt.game.players.filter((p) => p.isBot).length + 1;
        addLudoPlayer(rt.game, {
          userId: `bot-ludo-${botNum}`,
          displayName: `Royal Bot ${botNum}`,
          avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
          isBot: true,
        });
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:ludo:start') {
        if (rt.game.type !== 'ludo' || rt.game.status !== 'lobby') return;
        if (rt.game.players.length < 2) {
          sendJson(ws, { type: 'error', message: 'Need at least 2 players (or add a Royal Bot) to start.' });
          return;
        }
        rt.game.status = 'playing';
        rt.game.turnIndex = 0;
        rt.game.canRoll = true;
        rt.game.mustMove = false;
        rt.game.lastActionText = `${rt.game.players[0].displayName}'s turn to roll!`;
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:ludo:roll') {
        if (rt.game.type !== 'ludo' || rt.game.status !== 'playing') return;
        const pIdx = rt.game.players.findIndex((p) => p.userId === member.userId);
        if (pIdx === -1 || pIdx !== rt.game.turnIndex) return;
        performLudoRoll(rt.game as LudoGameState, pIdx);
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:ludo:move') {
        if (rt.game.type !== 'ludo' || rt.game.status !== 'playing') return;
        const pIdx = rt.game.players.findIndex((p) => p.userId === member.userId);
        if (pIdx === -1 || pIdx !== rt.game.turnIndex) return;
        const tokenIndex = typeof msg.tokenIndex === 'number' ? msg.tokenIndex : -1;
        const { coinsUpdatedUserIds } = applyLudoMove(rt.game as LudoGameState, pIdx, tokenIndex, rt.roomId);
        coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:ttt:join') {
        if (rt.game.type !== 'tictactoe' || rt.game.status !== 'lobby') return;
        const ttt = rt.game as TicTacToeGameState;
        if (ttt.players.some((p) => p.userId === member.userId) || ttt.players.length >= 2) return;
        ttt.players.push({
          userId: member.userId,
          displayName: member.displayName,
          avatarUrl: member.avatarUrl,
          isBot: false,
          symbol: ttt.players.length === 0 ? '👑' : '💎',
        });
        if (ttt.players.length === 2) {
          ttt.status = 'playing';
          ttt.turnIndex = 0;
        }
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:ttt:add-bot') {
        if (rt.game.type !== 'tictactoe' || rt.game.status !== 'lobby') return;
        const ttt = rt.game as TicTacToeGameState;
        if (ttt.players.length >= 2) return;
        ttt.players.push({
          userId: 'bot-ttt-1',
          displayName: 'Royal Bot',
          avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
          isBot: true,
          symbol: ttt.players.length === 0 ? '👑' : '💎',
        });
        if (ttt.players.length === 2) {
          ttt.status = 'playing';
          ttt.turnIndex = 0;
        }
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:ttt:move') {
        if (rt.game.type !== 'tictactoe' || rt.game.status !== 'playing') return;
        const ttt = rt.game as TicTacToeGameState;
        const pIdx = ttt.players.findIndex((p) => p.userId === member.userId);
        if (pIdx === -1 || pIdx !== ttt.turnIndex) return;
        const cellIndex = typeof msg.cellIndex === 'number' ? msg.cellIndex : -1;
        const { coinsUpdatedUserIds } = applyTicTacToeMove(ttt, pIdx, cellIndex, rt.roomId);
        coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
        broadcastRoomState(rt);
        scheduleBotIfNeeded(rt);
        return;
      }

      if (type === 'game:dice:bet') {
        if (rt.game.type !== 'dice') return;
        const choice = msg.choice;
        const wager = typeof msg.wager === 'number' ? msg.wager : 0;
        if (choice !== 'under' && choice !== 'seven' && choice !== 'over') return;
        const res = placeDiceBet(rt.game as DiceGameState, member.userId, member.displayName, choice, wager);
        if (res.error) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        pushUserProfileUpdate(member.userId);
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:dice:roll') {
        if (rt.game.type !== 'dice') return;
        const diceState = rt.game as DiceGameState;
        if (diceState.bets.length === 0) {
          sendJson(ws, { type: 'error', message: 'Place at least one wager before rolling.' });
          return;
        }
        const { coinsUpdatedUserIds } = resolveDiceRound(diceState, rt.roomId);
        coinsUpdatedUserIds.forEach(pushUserProfileUpdate);
        broadcastRoomState(rt);
        return;
      }

      if (type === 'game:dice:next') {
        if (rt.game.type !== 'dice') return;
        const prev = rt.game as DiceGameState;
        rt.game = {
          type: 'dice',
          status: 'betting',
          roundNumber: prev.roundNumber + 1,
          bets: [],
          dice: null,
          total: null,
          lastSummary: `Round ${prev.roundNumber + 1} open — place your wagers!`,
        };
        broadcastRoomState(rt);
        return;
      }
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (authInFlight && msg.type !== 'auth') {
        pendingMessages.push(msg);
        return;
      }
      handleSocketMessage(msg);
    });

    ws.on('close', () => {
      // Preserve room seat on momentary disconnects/navigation/screen-off
      scheduleSeatReleaseOnDisconnect(ws);
      socketUserMap.delete(ws);
      const subGames = socketAutoGameSubs.get(ws);
      if (subGames) {
        for (const gid of subGames) {
          autoGameSubscribers.get(gid)?.delete(ws);
        }
        socketAutoGameSubs.delete(ws);
      }
      if (authedUserId) {
        const set = userSockets.get(authedUserId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            userSockets.delete(authedUserId);
            leaveGameRoom(authedUserId);
          }
        }
      }
    });
  });
}

function buildRoomStatePayload(rt: RoomRuntime) {
  const membersList: RoomMember[] = Array.from(rt.members.values()).map(({ ws: _ws, ...rest }) => rest);
  const luckyBags: RoomLuckyBagState[] = listRoomLuckyBags(rt.roomId, false);
  return {
    type: 'room:state' as const,
    roomId: rt.roomId,
    roomNumber: rt.roomNumber,
    roomName: rt.roomName,
    roomTopic: rt.roomTopic,
    announcement: rt.announcement,
    roomMode: rt.roomMode,
    chatPermission: rt.chatPermission,
    micPermission: rt.micPermission,
    superMicEnabled: rt.superMicEnabled,
    roomAdminIds: Array.from(rt.roomAdminIds),
    blacklistIds: Array.from(rt.blacklistIds),
    maxSeats: rt.maxSeats,
    roomTheme: rt.roomTheme,
    customBgUrl: rt.customBgUrl,
    coverUrl: rt.coverUrl,
    stageLocked: rt.stageLocked,
    lockedSeats: Array.from(rt.lockedSeats),
    members: membersList,
    music: rt.music,
    messages: rt.messages.slice(-50),
    game: rt.game,
    luckyBags,
    pkBattle: rt.pkBattle,
    serverNow: Date.now(),
  };
}

export function getHttpRoomState(roomRow: DbRoomRow) {
  const rt = getOrCreateRuntime(roomRow);
  return buildRoomStatePayload(rt);
}

export function handleHttpRoomAction(
  roomRow: DbRoomRow,
  actor: import('./db.ts').DbUserRow,
  body: Record<string, unknown>
) {
  const rt = getOrCreateRuntime(roomRow);
  const type = typeof body.type === 'string' ? body.type : '';
  const profile = mapUserProfile(actor);

  const ensureMember = (): ConnectedMember => {
    const existing = rt.members.get(actor.id);
    if (existing) return existing;
    const m: ConnectedMember = {
      ws: null as unknown as WebSocket,
      userId: actor.id,
      displayName: actor.display_name,
      username: actor.username,
      avatarUrl: actor.avatar_url,
      role: actor.role,
      vipTier: profile.vipTier,
      activeFrameMeta: profile.activeFrameMeta || null,
      decorations: profile.decorations,
      seatIndex: null,
      isMuted: false,
      isSpeaking: false,
      isHost: actor.id === roomRow.host_id,
    };
    rt.members.set(actor.id, m);
    return m;
  };

  if (type === 'room:join') {
    ensureMember();
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'room:leave') {
    rt.members.delete(actor.id);
    broadcastToRoom(rt, { type: 'rtc:peer-left', userId: actor.id });
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'seat:take') {
    const member = ensureMember();
    const requested = Number(body.seatIndex);
    if (!Number.isInteger(requested) || requested < 0 || requested >= rt.maxSeats) {
      throw new Error('Invalid seat index.');
    }
    const isAdminOrHost =
      actor.id === roomRow.host_id || actor.role === 'super_admin' || rt.roomAdminIds.has(actor.id);
    if ((rt.stageLocked || rt.lockedSeats.has(requested)) && !isAdminOrHost) {
      throw new Error('This mic seat is locked.');
    }
    for (const other of rt.members.values()) {
      if (other.userId !== actor.id && other.seatIndex === requested) {
        throw new Error('That mic seat is already occupied.');
      }
    }
    member.seatIndex = requested;
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'seat:leave') {
    const member = ensureMember();
    member.seatIndex = null;
    member.isSpeaking = false;
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'seat:mute') {
    const member = ensureMember();
    member.isMuted = Boolean(body.muted);
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'seat:lock-seat' || type === 'seat:lock-all' || type === 'seat:kick' || type === 'seat:mute-user') {
    const isAdminOrHost =
      actor.id === roomRow.host_id || actor.role === 'super_admin' || rt.roomAdminIds.has(actor.id);
    if (!isAdminOrHost) throw new Error('Only host or room admins can manage mic seats.');
    if (type === 'seat:lock-seat') {
      const seatIndex = Number(body.seatIndex);
      if (body.locked) rt.lockedSeats.add(seatIndex);
      else rt.lockedSeats.delete(seatIndex);
    } else if (type === 'seat:lock-all') {
      rt.stageLocked = Boolean(body.locked);
    } else if (type === 'seat:kick' && typeof body.targetUserId === 'string') {
      const t = rt.members.get(body.targetUserId);
      if (t) t.seatIndex = null;
    } else if (type === 'seat:mute-user' && typeof body.targetUserId === 'string') {
      const t = rt.members.get(body.targetUserId);
      if (t) t.isMuted = Boolean(body.muted);
    }
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }
  if (type === 'chat:send') {
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
    if (!text) throw new Error('Message cannot be empty.');
    const chatMsg: RoomMessage = {
      id: crypto.randomUUID(),
      userId: actor.id,
      displayName: actor.display_name,
      avatarUrl: actor.avatar_url,
      bubbleTheme: profile.decorations?.chatBubble || 'none',
      text,
      type: 'chat',
      createdAt: new Date().toISOString(),
    };
    rt.messages.push(chatMsg);
    if (rt.messages.length > 80) rt.messages.splice(0, rt.messages.length - 80);
    broadcastToRoom(rt, { type: 'chat:message', message: chatMsg });
    tryAwardChatIdXp(actor.id);
    return { state: buildRoomStatePayload(rt), message: chatMsg };
  }
  if (type === 'music:update') {
    const isAdminOrHost =
      actor.id === roomRow.host_id || actor.role === 'super_admin' || rt.roomAdminIds.has(actor.id) || hasPermission(actor, 'manage_rooms');
    if (!isAdminOrHost && !ensureMember()) {
      throw new Error('Join the room first.');
    }
    rt.music = {
      trackId: typeof body.trackId === 'string' ? body.trackId : rt.music.trackId,
      customTitle: typeof body.customTitle === 'string' ? body.customTitle : rt.music.customTitle,
      customUrl: typeof body.customUrl === 'string' ? body.customUrl : rt.music.customUrl,
      youtubeVideoId: typeof body.youtubeVideoId === 'string' ? body.youtubeVideoId : rt.music.youtubeVideoId,
      isPlaying: typeof body.isPlaying === 'boolean' ? body.isPlaying : rt.music.isPlaying,
      positionSec: typeof body.positionSec === 'number' ? body.positionSec : rt.music.positionSec,
      updatedAt: Date.now(),
      controllerName: actor.display_name,
    };
    broadcastToRoom(rt, { type: 'music:state', music: rt.music, serverNow: Date.now() });
    broadcastRoomState(rt);
    return { state: buildRoomStatePayload(rt) };
  }

  return { state: buildRoomStatePayload(rt) };
}


