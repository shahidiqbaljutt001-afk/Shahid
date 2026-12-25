import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { WebSocketServer } from 'ws';
import {
  clearSessionCookie,
  extractTokenFromRequest,
  hashPassword,
  isOwnerUser,
  isVerifiedOwnerEmail,
  requireAuth,
  requireGiftManager,
  requireOwner,
  requireRole,
  revokeAllUserSessions,
  revokeSessionToken,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
} from './src/server/auth.ts';
import { isEmailResetConfigured, sendPasswordResetEmail } from './src/server/mailer.ts';
import {
  addGalleryMediaItem,
  addHostTeamMember,
  assignAgencyToBd,
  assignHostToAgency,
  awardUserCoins,
  claimHostRewardTask,
  computeGameRoundXp,
  countSuperAdmins,
  createCustomGift,
  db,
  deleteCustomGift,
  deleteGalleryMediaItem,
  deleteHostBankAccount,
  normalizeVipTier,
  distributeCoinsToAllUsers,
  distributeCoinsWithPolicy,
  equipUserDecoration,
  executeAtomicCoinExchange,
  executeHostDiamondExchange,
  generateUniqueRoomNumber,
  getUserGiftInventory,
  purchaseGiftToInventory,
  listHostDiamondExchanges,
  getActorQuotaStatus,
  getAdminHostCenterDashboard,
  getAppSetting,
  getCoinExchangeGlobalStats,
  getCoinExchangeSettings,
  getCoinPolicySettings,
  getDailyRewardSettings,
  getEconomy24hStats,
  getFruitWheelSettings,
  getGameControlConfig,
  getGameLeaderboard,
  getGiftOverrides,
  getHostCenterDashboard,
  getHostCenterSettings,
  getJackpotSlotNextRoundNumber,
  getJackpotSlotSettings,
  getProgressionSettings,
  getRecentAuditLogs,
  updateProgressionSettings,
  getResolvedGiftCatalog,
  getUserById,
  getUserByUsernameOrEmail,
  getUserCoinHistory,
  getUserJackpotTodayWin,
  initDatabase,
  listAgencies,
  listAgencyRoster,
  listAllAssignedHosts,
  listAllCoinExchangesAdmin,
  listAllHostsForBd,
  listAllUsersAdmin,
  listBdManagers,
  listCustomGifts,
  listFruitWheelHistory,
  listGlobalCoinLedger,
  listJackpotSlotHistory,
  listRoomGalleries,
  listUserCoinExchanges,
  logAdminAction,
  mapPublicUser,
  mapUserProfile,
  normalizeRoomThemeId,
  parseUnlockedDecorations,
  playColorCrownRound,
  playFruitWheelRound,
  playGreedyKingRound,
  playJackpotSlotRound,
  playLucky77Round,
  parseJsonStringArray,
  parseRoomEntryPolicy,
  removeHostTeamMember,
  requestHostWithdrawal,
  reviewHostWithdrawalAdmin,
  saveCoinExchangeSettings,
  saveCoinPolicySettings,
  saveDailyRewardSettings,
  saveFruitWheelSettings,
  saveGameControlConfig,
  saveGiftOverrides,
  saveHostCenterSettings,
  saveJackpotSlotSettings,
  setAppSetting,
  setUserBanned,
  setUserRole,
  setUserVipTier,
  unlockUserDecoration,
  updateGiftAdmin,
  updateHostAdminRecord,
  updateHostCenterProfile,
  updateRoomDetails,
  updateRoomMaxSeats,
  upsertHostBankAccount,
  claimRoomLuckyBag,
  createRoomLuckyBag,
  getActiveRoomPkBattle,
  getLatestRoomPkBattle,
  getRoomActivityFeed,
  listRoomKickHistory,
  listRoomLuckyBags,
  normalizeRoomChatPermission,
  normalizeRoomMicPermission,
  normalizeRoomMode,
  saveRoomPkBattle,
  upsertRoomGallery,
  purchaseGalleryAccess,
  upsertSyncedGift,
  type DbRoomRow,
  type DbUserRow,
} from './src/server/db.ts';
import {
  getAutoGameHistory,
  getAutoGameState,
  placeAutoGameBet,
  startAutoGameEngine,
} from './src/server/autoGames.ts';
import {
  getLiveGameRooms,
  settleRoyalCrashFlight,
  startGameRoomAutoTicker,
  startRoyalCrashFlight,
} from './src/server/gameRooms.ts';
import {
  assignUserPrivilege,
  buildFinancialAndActivityReport,
  canActorManageRoom,
  createCoinPackage,
  createCustomFrame,
  createCustomRole,
  createSensitiveCoinRequest,
  createStaffAccount,
  deleteCustomFrame,
  deleteCustomRole,
  hasPermission,
  listAllPrivilegeGrants,
  listCoinAdjustmentRequests,
  listCoinPackages,
  listCoinSales,
  listCustomFrames,
  listCustomRoles,
  listStaffMembers,
  purchaseCustomFrame,
  reviewCoinAdjustmentRequest,
  sellCoinPackage,
  toggleCoinPackage,
  updateCustomFrame,
  updatePrivilegeGrantStatus,
  updateRoomPolicyAndStaff,
  updateStaffConfig,
} from './src/server/rbacAdmin.ts';
import {
  attachWebSocketServer,
  broadcastGiftCatalogUpdate,
  broadcastProgressionConfigUpdated,
  broadcastRoomLuckyBags,
  broadcastGameWinBanner,
  broadcastRoomPkUpdate,
  broadcastToAllUsers,
  clearRoomChatMessages,
  closeLiveRoom,
  disconnectUserSockets,
  getHttpRoomState,
  getRoomLiveStats,
  handleHttpRoomAction,
  pushUserProfileUpdate,
  sendToUser,
  syncAllActiveRoomAppearances,
  syncUserAppearanceInRooms,
  updateLiveRoomMeta,
  updateLiveRoomSeats,
} from './src/server/realtime.ts';
import { isR2Configured, uploadBufferToR2 } from './src/server/r2Storage.ts';
import { extractYouTubeVideoId, fetchYouTubeOEmbed, searchYouTubeVideos } from './src/server/youtube.ts';
import {
  DECORATION_CATALOG,
  isDecorationUnlockedForUser,
  makeDecorationKey,
  type DecorationCategory,
} from './src/shared/decorations.ts';
import { GAME_CATALOG } from './src/shared/gameCatalog.ts';
import {
  AVATAR_OPTIONS,
  GIFT_CATALOG,
  type GiftCategory,
  type MembershipLevel,
  type RoomCategory,
  type RoomEntryPolicy,
  type RoomSummary,
  type StaffPermission,
  type UserRole,
  type VipTier,
} from './src/shared/types.ts';

initDatabase();

const avatarUploadDir = path.resolve(process.cwd(), 'data/avatars');
if (!fs.existsSync(avatarUploadDir)) {
  fs.mkdirSync(avatarUploadDir, { recursive: true });
}

const ALLOWED_AVATAR_EXTS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function isValidCustomAvatarUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.startsWith('/api/r2/rooms/') || url.startsWith('https://')) return url.length <= 2048;
  if (!url.startsWith('/api/avatars/')) return false;
  const filename = url.slice('/api/avatars/'.length);
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(filename)) return false;
  const resolved = path.resolve(avatarUploadDir, path.basename(filename));
  return resolved.startsWith(avatarUploadDir + path.sep) && fs.existsSync(resolved);
}

const roomThemeDir = path.resolve(process.cwd(), 'data/room_themes');
if (!fs.existsSync(roomThemeDir)) {
  fs.mkdirSync(roomThemeDir, { recursive: true });
}
const frameMediaDir = path.resolve(process.cwd(), 'data/frame_media');
if (!fs.existsSync(frameMediaDir)) {
  fs.mkdirSync(frameMediaDir, { recursive: true });
}
const momentUploadDir = path.resolve(process.cwd(), 'data/moments');
if (!fs.existsSync(momentUploadDir)) {
  fs.mkdirSync(momentUploadDir, { recursive: true });
}
const roomCoverDir = path.resolve(process.cwd(), 'data/room_covers');
if (!fs.existsSync(roomCoverDir)) {
  fs.mkdirSync(roomCoverDir, { recursive: true });
}
const dmMediaDir = path.resolve(process.cwd(), 'data/dm_media');
if (!fs.existsSync(dmMediaDir)) {
  fs.mkdirSync(dmMediaDir, { recursive: true });
}
const roomGalleryDir = path.resolve(process.cwd(), 'data/room_galleries');
if (!fs.existsSync(roomGalleryDir)) {
  fs.mkdirSync(roomGalleryDir, { recursive: true });
}

const DM_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const DM_VIDEO_MIMES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};
const DM_AUDIO_MIMES: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};
const DM_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const DM_MAX_VIDEO_BYTES = 40 * 1024 * 1024;
const DM_MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const VALID_DM_PRIVACY = new Set(['everyone', 'following', 'mutual', 'nobody']);
const VALID_DM_TYPES = new Set(['text', 'image', 'video', 'voice', 'sticker']);

function getUserDmPrivacy(userId: string): 'everyone' | 'following' | 'mutual' | 'nobody' {
  const row = db.prepare('SELECT dm_privacy FROM users WHERE id = ?').get(userId) as
    | { dm_privacy?: string | null }
    | undefined;
  const val = String(row?.dm_privacy || 'everyone');
  return VALID_DM_PRIVACY.has(val) ? (val as 'everyone' | 'following' | 'mutual' | 'nobody') : 'everyone';
}

function isBlockedBetween(userA: string, userB: string): { byA: boolean; byB: boolean } {
  const rows = db
    .prepare(
      'SELECT blocker_id, blocked_id FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)'
    )
    .all(userA, userB, userB, userA) as Array<{ blocker_id: string; blocked_id: string }>;
  let byA = false;
  let byB = false;
  for (const r of rows) {
    if (r.blocker_id === userA && r.blocked_id === userB) byA = true;
    if (r.blocker_id === userB && r.blocked_id === userA) byB = true;
  }
  return { byA, byB };
}

function getFollowRelation(viewerId: string, peerId: string): { isFollowing: boolean; isFollower: boolean } {
  const rows = db
    .prepare(
      'SELECT follower_id, following_id FROM user_follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)'
    )
    .all(viewerId, peerId, peerId, viewerId) as Array<{ follower_id: string; following_id: string }>;
  let isFollowing = false;
  let isFollower = false;
  for (const r of rows) {
    if (r.follower_id === viewerId && r.following_id === peerId) isFollowing = true;
    if (r.follower_id === peerId && r.following_id === viewerId) isFollower = true;
  }
  return { isFollowing, isFollower };
}

function evaluateDmPermission(
  sender: { id: string; role: string },
  recipient: { id: string; role: string }
): {
  allowed: boolean;
  reason: string | null;
  peerPrivacy: 'everyone' | 'following' | 'mutual' | 'nobody';
  isBlockedByMe: boolean;
  isBlockedByPeer: boolean;
  isFollowing: boolean;
  isFollower: boolean;
} {
  const block = isBlockedBetween(sender.id, recipient.id);
  const rel = getFollowRelation(sender.id, recipient.id);
  const peerPrivacy = getUserDmPrivacy(recipient.id);

  if (block.byA) {
    return {
      allowed: false,
      reason: 'You blocked this member. Unblock them to send messages.',
      peerPrivacy,
      isBlockedByMe: true,
      isBlockedByPeer: block.byB,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }
  if (block.byB) {
    return {
      allowed: false,
      reason: 'You cannot send messages to this member.',
      peerPrivacy,
      isBlockedByMe: false,
      isBlockedByPeer: true,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }

  // Always allow messaging Owner/Support or Owner reaching out for safety/support
  if (sender.role === 'super_admin' || recipient.role === 'super_admin') {
    return {
      allowed: true,
      reason: null,
      peerPrivacy,
      isBlockedByMe: false,
      isBlockedByPeer: false,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }

  if (peerPrivacy === 'nobody') {
    return {
      allowed: false,
      reason: 'This member has disabled private messages.',
      peerPrivacy,
      isBlockedByMe: false,
      isBlockedByPeer: false,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }
  if (peerPrivacy === 'following' && !rel.isFollower) {
    return {
      allowed: false,
      reason: 'Only people this member follows can message them.',
      peerPrivacy,
      isBlockedByMe: false,
      isBlockedByPeer: false,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }
  if (peerPrivacy === 'mutual' && !(rel.isFollowing && rel.isFollower)) {
    return {
      allowed: false,
      reason: 'Follow each other to start a private conversation.',
      peerPrivacy,
      isBlockedByMe: false,
      isBlockedByPeer: false,
      isFollowing: rel.isFollowing,
      isFollower: rel.isFollower,
    };
  }

  return {
    allowed: true,
    reason: null,
    peerPrivacy,
    isBlockedByMe: false,
    isBlockedByPeer: false,
    isFollowing: rel.isFollowing,
    isFollower: rel.isFollower,
  };
}

function formatDmPreviewLabel(messageType: string | null | undefined, text: string, deletedAt?: string | null): string {
  if (deletedAt) return 'Message deleted';
  switch (messageType) {
    case 'image':
      return text ? `📷 ${text}` : '📷 Photo';
    case 'video':
      return text ? `🎬 ${text}` : '🎬 Video';
    case 'voice':
      return '🎤 Voice message';
    case 'sticker':
      return text || '✨ Sticker';
    default:
      return text;
  }
}

function isSafeChatMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string' || url.length > 2048) return false;
  return (
    url.startsWith('/api/messages/media/') ||
    url.startsWith('/api/r2/rooms/') ||
    url.startsWith('https://')
  );
}

interface DmDbRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  text: string;
  message_type?: string | null;
  media_url?: string | null;
  media_mime?: string | null;
  media_size?: number | null;
  media_filename?: string | null;
  sticker_id?: string | null;
  duration_sec?: number | null;
  status?: string | null;
  delivered_at?: string | null;
  read_at: string | null;
  deleted_at?: string | null;
  created_at: string;
}

function mapDmRow(r: DmDbRow) {
  const deleted = Boolean(r.deleted_at);
  const messageType = (r.message_type && VALID_DM_TYPES.has(r.message_type) ? r.message_type : 'text') as
    | 'text'
    | 'image'
    | 'video'
    | 'voice'
    | 'sticker';
  const status = (r.read_at ? 'read' : r.status === 'sent' ? 'sent' : 'delivered') as 'sent' | 'delivered' | 'read';
  return {
    id: r.id,
    senderId: r.sender_id,
    receiverId: r.receiver_id,
    text: deleted ? '' : r.text,
    messageType,
    mediaUrl: deleted ? null : r.media_url || null,
    mediaMime: deleted ? null : r.media_mime || null,
    mediaSize: deleted ? null : r.media_size ?? null,
    mediaFilename: deleted ? null : r.media_filename || null,
    stickerId: deleted ? null : r.sticker_id || null,
    durationSec: deleted ? null : r.duration_sec ?? null,
    status,
    deliveredAt: r.delivered_at || r.created_at,
    readAt: r.read_at,
    deletedAt: r.deleted_at || null,
    createdAt: r.created_at,
  };
}


function resolveImageUploadPayload(req: express.Request): {
  filename: string;
  mimeType: string;
  buffer: Buffer | null;
} {
  let filename = 'image.jpg';
  let mimeType = '';
  let buffer: Buffer | null = null;

  if (Buffer.isBuffer(req.body)) {
    const headerName = req.headers['x-file-name'];
    const rawHeader = Array.isArray(headerName) ? headerName[0] : headerName;
    try {
      filename = typeof rawHeader === 'string' && rawHeader.trim() ? decodeURIComponent(rawHeader) : 'image.jpg';
    } catch {
      filename = 'image.jpg';
    }
    mimeType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';
    buffer = req.body;
  } else {
    const { filename: bodyName, mimeType: bodyMime, dataBase64 } = req.body ?? {};
    if (typeof dataBase64 === 'string' && dataBase64) {
      filename = typeof bodyName === 'string' && bodyName.trim() ? bodyName : 'image.jpg';
      mimeType = typeof bodyMime === 'string' ? bodyMime : '';
      const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
      try {
        buffer = Buffer.from(cleanB64, 'base64');
      } catch {
        buffer = null;
      }
    }
  }
  return { filename, mimeType, buffer };
}

function detectImageExt(filename: string, mimeType: string): string {
  const rawExt = path.extname(filename.trim().toLowerCase());
  const mimeLower = mimeType.toLowerCase();
  if (ALLOWED_AVATAR_EXTS[rawExt]) return rawExt;
  if (mimeLower.includes('png')) return '.png';
  if (mimeLower.includes('webp')) return '.webp';
  if (mimeLower.includes('gif')) return '.gif';
  if (mimeLower.includes('jpeg') || mimeLower.includes('jpg')) return '.jpg';
  return '';
}

const app = express();
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self), autoplay=(self)');
  next();
});
const json1mb = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (
    req.path.endsWith('/music-upload') ||
    req.path.endsWith('/gifts/upload-media') ||
    req.path.endsWith('/avatar-upload') ||
    req.path.endsWith('/theme-upload') ||
    req.path.endsWith('/frames/upload') ||
    req.path.endsWith('/moments/upload') ||
    req.path.endsWith('/cover-upload') ||
    req.path.includes('/gallery-upload')
  ) {
    return next();
  }
  return json1mb(req, res, next);
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'royal-jutt' });
});

// Auth: Register (requires 18+ age verification)
app.post('/api/auth/register', (req, res) => {
  const { username, displayName, email, password, avatarUrl, isOver18 } = req.body ?? {};
  const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') : '';
  const cleanDisplay = typeof displayName === 'string' ? displayName.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  if (isOver18 !== true) {
    return res.status(400).json({ error: 'You must confirm you are at least 18 years old (18+) to register.' });
  }
  if (cleanUsername.length < 3 || cleanUsername.length > 20) {
    return res.status(400).json({ error: 'Username must be 3 to 20 letters, numbers, or underscores.' });
  }
  if (cleanDisplay.length < 2 || cleanDisplay.length > 32) {
    return res.status(400).json({ error: 'Display name must be 2 to 32 characters.' });
  }
  if (!cleanEmail.includes('@') || cleanEmail.length < 5 || cleanEmail.length > 100) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (rawPassword.length < 6 || rawPassword.length > 128) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(cleanUsername, cleanEmail) as { id: string } | undefined;
  if (existing) {
    return res.status(409).json({ error: 'Username or email is already registered.' });
  }

  const allowedAvatars = new Set(AVATAR_OPTIONS.map((a) => a.url));
  const chosenAvatar =
    typeof avatarUrl === 'string' && (allowedAvatars.has(avatarUrl) || isValidCustomAvatarUrl(avatarUrl))
      ? avatarUrl
      : AVATAR_OPTIONS[0].url;

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(rawPassword);
  const now = new Date().toISOString();
  const isOwner = isVerifiedOwnerEmail(cleanEmail);
  const role = isOwner ? 'super_admin' : 'user';
  const startingCoins = isOwner ? 10_000_000 : 1_000_000;

  db.prepare(`
    INSERT INTO users (id, username, display_name, email, password_hash, avatar_url, bio, role, age_verified_at, coins, xp, wins, gifts_sent_value, gifts_received_value, last_daily_bonus_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 50, 0, 0, 0, NULL, ?)
  `).run(userId, cleanUsername, cleanDisplay, cleanEmail, passwordHash, chosenAvatar, 'New member of the Royal Jutt court.', role, now, startingCoins, now);

  db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    userId,
    startingCoins,
    isOwner ? 'Royal Owner Treasury Grant (10M)' : 'Royal Welcome Treasury Grant (1M)',
    now
  );

  const user = getUserById(userId)!;
  const token = signSessionToken(user.id);
  setSessionCookie(res, token, req);
  res.status(201).json({ token, user: mapUserProfile(user) });
});

// Auth: Login
app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body ?? {};
  const cleanId = typeof identifier === 'string' ? identifier.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  if (!cleanId || !rawPassword) {
    return res.status(400).json({ error: 'Username/email and password are required.' });
  }

  const user = getUserByUsernameOrEmail(cleanId);
  if (!user) {
    return res.status(401).json({
      error:
        'No account found with that email or username. Tap "Register" to create your account.',
    });
  }
  if (!verifyPassword(rawPassword, user.password_hash)) {
    return res.status(401).json({
      error: 'Incorrect password. Please check your password or tap "Forgot password?" to reset it.',
    });
  }
  if (user.is_banned) {
    return res.status(403).json({ error: 'This account is suspended.' });
  }

  const token = signSessionToken(user.id);
  setSessionCookie(res, token, req);
  res.json({ token, user: mapUserProfile(user) });
});

// Auth: Logout (revokes persistent session server-side)
app.post('/api/auth/logout', (req, res) => {
  const { token } = extractTokenFromRequest(req);
  revokeSessionToken(token);
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

// Auth: Email Reset Capability Status
app.get('/api/auth/email-reset-status', (_req, res) => {
  res.json({ emailConfigured: isEmailResetConfigured() });
});

// Auth: Forgot Password (send 6-digit code via real email)
app.post('/api/auth/forgot-password', async (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!rawEmail || !rawEmail.includes('@') || rawEmail.length < 5 || rawEmail.length > 100) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  if (!isEmailResetConfigured()) {
    return res.status(503).json({
      error:
        'Email password reset is not configured yet. Please ask the admin to add SMTP or Resend email settings in Settings → Secrets.',
    });
  }

  const genericOk = {
    ok: true,
    message:
      'If an account matches that email, a 6-digit reset code has been sent. Check your inbox and spam folder.',
  };

  // Enforce 60-second cooldown per email to prevent spam
  const cooldownIso = new Date(Date.now() - 60 * 1000).toISOString();
  const recent = db
    .prepare('SELECT id FROM password_resets WHERE email = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1')
    .get(rawEmail, cooldownIso) as { id: string } | undefined;
  if (recent) {
    return res.json(genericOk);
  }

  const user = db
    .prepare('SELECT id, email, display_name, is_banned FROM users WHERE LOWER(email) = ? LIMIT 1')
    .get(rawEmail) as { id: string; email: string; display_name: string; is_banned: number } | undefined;

  if (!user || user.is_banned) {
    return res.json(genericOk);
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  const resetId = crypto.randomUUID();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = now + 15 * 60 * 1000; // 15 minutes

  db.prepare(
    'INSERT INTO password_resets (id, user_id, email, code_hash, attempts, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, 0, ?, NULL, ?)'
  ).run(resetId, user.id, rawEmail, codeHash, expiresAt, nowIso);

  try {
    await sendPasswordResetEmail({
      to: user.email,
      displayName: user.display_name,
      code,
    });
  } catch (err) {
    db.prepare('DELETE FROM password_resets WHERE id = ?').run(resetId);
    console.error('Failed to send password reset email:', err);
    return res.status(502).json({
      error: 'Could not send reset email right now. Please try again in a moment.',
    });
  }

  return res.json(genericOk);
});

// Auth: Reset Password with 6-digit email verification code
app.post('/api/auth/reset-password', (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!rawEmail || !rawEmail.includes('@') || rawEmail.length < 5 || rawEmail.length > 100) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!/^\d{6}$/.test(rawCode)) {
    return res.status(400).json({ error: 'Enter the 6-digit verification code from your email.' });
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
  }

  const now = Date.now();
  const row = db
    .prepare(
      'SELECT id, user_id, code_hash, attempts, expires_at FROM password_resets WHERE email = ? AND used_at IS NULL AND expires_at >= ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(rawEmail, now) as
    | { id: string; user_id: string; code_hash: string; attempts: number; expires_at: number }
    | undefined;

  if (!row || row.attempts >= 5) {
    return res.status(400).json({ error: 'Invalid or expired reset code. Please request a new one.' });
  }

  const providedHash = Buffer.from(crypto.createHash('sha256').update(rawCode).digest('hex'), 'hex');
  const storedHash = Buffer.from(row.code_hash, 'hex');
  const matches = providedHash.length === storedHash.length && crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    db.prepare('UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    return res.status(400).json({ error: 'Incorrect reset code. Please check your email and try again.' });
  }

  const user = getUserById(row.user_id);
  if (!user || user.is_banned) {
    return res.status(400).json({ error: 'This account is unavailable for password reset.' });
  }

  const nowIso = new Date(now).toISOString();
  const newHash = hashPassword(newPassword);

  const resetTx = db.transaction(() => {
    db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(nowIso, user.id);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
    db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(user.id);
  });
  resetTx();

  disconnectUserSockets(user.id);
  const updatedUser = getUserById(user.id)!;
  const token = signSessionToken(updatedUser.id);
  setSessionCookie(res, token, req);
  return res.json({ token, user: mapUserProfile(updatedUser) });
});

// Auth: Me
app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    token: req.authToken,
    user: mapUserProfile(req.authUser!),
  });
});

// Upload Profile Photo from Device Gallery
app.post(
  '/api/profile/avatar-upload',
  requireAuth,
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '10mb' }),
  express.json({ limit: '12mb' }),
  async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    let filename = 'avatar.jpg';
    let mimeType = '';
    let buffer: Buffer | null = null;

    if (Buffer.isBuffer(req.body)) {
      const headerName = req.headers['x-file-name'];
      const rawHeader = Array.isArray(headerName) ? headerName[0] : headerName;
      try {
        filename = typeof rawHeader === 'string' && rawHeader.trim() ? decodeURIComponent(rawHeader) : 'avatar.jpg';
      } catch {
        filename = 'avatar.jpg';
      }
      mimeType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';
      buffer = req.body;
    } else {
      const { filename: bodyName, mimeType: bodyMime, dataBase64 } = req.body ?? {};
      if (typeof dataBase64 === 'string' && dataBase64) {
        filename = typeof bodyName === 'string' && bodyName.trim() ? bodyName : 'avatar.jpg';
        mimeType = typeof bodyMime === 'string' ? bodyMime : '';
        const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
        try {
          buffer = Buffer.from(cleanB64, 'base64');
        } catch {
          return res.status(400).json({ error: 'Invalid image file data.' });
        }
      }
    }

    if (!buffer || buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Profile image must be between 1 byte and 8 MB.' });
    }

    const rawExt = path.extname(filename.trim().toLowerCase());
    const mimeLower = mimeType.toLowerCase();
    let ext = ALLOWED_AVATAR_EXTS[rawExt] ? rawExt : '';
    if (!ext) {
      if (mimeLower.includes('png')) ext = '.png';
      else if (mimeLower.includes('webp')) ext = '.webp';
      else if (mimeLower.includes('gif')) ext = '.gif';
      else if (mimeLower.includes('jpeg') || mimeLower.includes('jpg')) ext = '.jpg';
    }
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported photo format. Use JPG, PNG, WebP, or GIF.' });
    }

    let nextAvatarUrl = '';
    if (isR2Configured()) {
      try {
        const r2Res = await uploadBufferToR2(buffer, `avatar${ext}`, ALLOWED_AVATAR_EXTS[ext], 'rooms', 'avatars');
        nextAvatarUrl = r2Res.url;
      } catch (err) {
        console.warn('R2 avatar upload fallback to local disk:', err);
      }
    }
    if (!nextAvatarUrl) {
      const storedName = `${crypto.randomUUID()}${ext}`;
      const resolvedTarget = path.resolve(avatarUploadDir, storedName);
      if (!resolvedTarget.startsWith(avatarUploadDir + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }
      fs.writeFileSync(resolvedTarget, buffer);
      nextAvatarUrl = `/api/avatars/${storedName}`;
    }

    db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(nextAvatarUrl, user.id);
    const updated = getUserById(user.id)!;
    pushUserProfileUpdate(user.id);
    syncUserAppearanceInRooms(user.id);
    res.status(201).json({ avatarUrl: nextAvatarUrl, user: mapUserProfile(updated) });
  }
);

app.get('/api/avatars/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const mime = ALLOWED_AVATAR_EXTS[ext];
  if (!mime || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid avatar filename.' });
  }
  const resolved = path.resolve(avatarUploadDir, safeName);
  if (!resolved.startsWith(avatarUploadDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Avatar photo not found.' });
  }
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// Profile Update
app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const { displayName, bio, avatarUrl } = req.body ?? {};
  const user = req.authUser!;

  const nextDisplay = typeof displayName === 'string' && displayName.trim().length >= 2
    ? displayName.trim().slice(0, 32)
    : user.display_name;
  const nextBio = typeof bio === 'string' ? bio.trim().slice(0, 180) : user.bio;
  const allowedAvatars = new Set(AVATAR_OPTIONS.map((a) => a.url));
  const nextAvatar =
    typeof avatarUrl === 'string' && (allowedAvatars.has(avatarUrl) || isValidCustomAvatarUrl(avatarUrl))
      ? avatarUrl
      : user.avatar_url;

  db.prepare('UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ?').run(
    nextDisplay,
    nextBio,
    nextAvatar,
    user.id
  );

  const updated = getUserById(user.id)!;
  pushUserProfileUpdate(user.id);
  syncUserAppearanceInRooms(user.id);
  res.json({ user: mapUserProfile(updated) });
});

// Decorations Store, Equip & Personal Page APIs
app.get('/api/decorations', (_req, res) => {
  res.json({ catalog: DECORATION_CATALOG });
});

app.post('/api/decorations/unlock', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const category = typeof req.body?.category === 'string' ? (req.body.category as DecorationCategory) : null;
  const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
  const equip = req.body?.equip !== false;
  if (!category || !itemId) {
    return res.status(400).json({ error: 'Select a valid decoration item.' });
  }
  try {
    const result = unlockUserDecoration({ userId: user.id, category, itemId, equip });
    pushUserProfileUpdate(user.id);
    syncUserAppearanceInRooms(user.id);
    res.json({
      user: mapUserProfile(result.user),
      unlockedItem: result.unlockedItem,
      spentCoins: result.spentCoins,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to unlock decoration.' });
  }
});

app.post('/api/decorations/equip', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const category = typeof req.body?.category === 'string' ? (req.body.category as DecorationCategory) : null;
  const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
  if (!category || !itemId) {
    return res.status(400).json({ error: 'Select a valid decoration item.' });
  }
  try {
    const updated = equipUserDecoration({ userId: user.id, category, itemId });
    pushUserProfileUpdate(user.id);
    syncUserAppearanceInRooms(user.id);
    res.json({ user: mapUserProfile(updated) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to equip decoration.' });
  }
});

app.get('/api/users/:id/personal-page', (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Member profile not found.' });
  }
  res.json({ user: mapPublicUser(target) });
});

// Self-service Account Deletion (Google Play Store Data Safety requirement)
app.post('/api/auth/delete-account', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Enter your current password to confirm account deletion.' });
  }
  if (user.role === 'super_admin' && countSuperAdmins() <= 1) {
    return res.status(409).json({
      error: 'Promote another Super Admin before deleting the only Super Admin account.',
    });
  }

  const deleteTx = db.transaction(() => {
    db.prepare('UPDATE users SET agency_id = NULL WHERE agency_id = ?').run(user.id);
    db.prepare('UPDATE users SET bd_id = NULL WHERE bd_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  });
  deleteTx();

  revokeAllUserSessions(user.id);
  disconnectUserSockets(user.id);
  logAdminAction(user.id, user.display_name, 'ACCOUNT_DELETED', `@${user.username}`, 'User deleted own account in-app');
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

// User-Generated Content / Abuse Report (Google Play UGC Safety requirement + Owner Safety Queue)
app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const reporter = req.authUser!;
  const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim().slice(0, 64) : '';
  const targetName = typeof req.body?.targetName === 'string' ? req.body.targetName.trim().slice(0, 64) : 'Member';
  const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId.trim().slice(0, 80) : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
  if (!reason) {
    return res.status(400).json({ error: 'Please include a short reason for your report.' });
  }
  const reportId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO safety_reports (id, reporter_id, reporter_name, target_user_id, target_name, message_id, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(reportId, reporter.id, reporter.display_name, targetUserId || null, targetName, messageId || null, reason, createdAt);
  logAdminAction(
    reporter.id,
    reporter.display_name,
    'USER_REPORT',
    targetUserId ? `${targetName} (${targetUserId})` : targetName,
    messageId ? `[Msg ${messageId.slice(0, 8)}] ${reason}` : reason
  );
  res.json({ ok: true, reportId });
});

// Serve uploaded Moment photos safely
app.get('/api/moments-media/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(filename)) {
    return res.status(400).json({ error: 'Invalid media filename.' });
  }
  const resolved = path.resolve(momentUploadDir, filename);
  if (!resolved.startsWith(momentUploadDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).end();
  }
  res.sendFile(resolved);
});

// Social Summary: visitors, following, followers, unread DMs, visited rooms
app.get('/api/social/summary', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const visitorsRow = db
    .prepare('SELECT COUNT(DISTINCT visitor_id) AS cnt FROM user_profile_visits WHERE target_user_id = ?')
    .get(me.id) as { cnt: number };
  const followingRows = db
    .prepare('SELECT following_id FROM user_follows WHERE follower_id = ?')
    .all(me.id) as Array<{ following_id: string }>;
  const followersRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?')
    .get(me.id) as { cnt: number };
  const unreadRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM direct_messages dm
       LEFT JOIN dm_hidden_conversations hc
         ON hc.user_id = ? AND hc.peer_id = dm.sender_id
       WHERE dm.receiver_id = ? AND dm.read_at IS NULL AND dm.deleted_at IS NULL
         AND (hc.hidden_before IS NULL OR dm.created_at > hc.hidden_before)`
    )
    .get(me.id, me.id) as { cnt: number };
  const unreadAnnRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM global_announcements ga
       LEFT JOIN announcement_reads ar
         ON ar.announcement_id = ga.id AND ar.user_id = ?
       WHERE ar.announcement_id IS NULL`
    )
    .get(me.id) as { cnt: number };
  const visitedRows = db
    .prepare('SELECT room_id FROM room_visits WHERE user_id = ? ORDER BY visited_at DESC LIMIT 40')
    .all(me.id) as Array<{ room_id: string }>;

  res.json({
    visitorsCount: Number(visitorsRow?.cnt || 0),
    followingCount: followingRows.length,
    followersCount: Number(followersRow?.cnt || 0),
    unreadMessagesCount: Number(unreadRow?.cnt || 0) + Number(unreadAnnRow?.cnt || 0),
    followingIds: followingRows.map((r) => r.following_id),
    visitedRoomIds: visitedRows.map((r) => r.room_id),
  });
});

// Record profile visit
app.post('/api/users/:id/visit', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const targetId = String(req.params.id || '');
  if (!targetId || targetId === me.id || !getUserById(targetId)) {
    return res.json({ ok: true });
  }
  db.prepare(
    'INSERT INTO user_profile_visits (id, visitor_id, target_user_id, created_at) VALUES (?, ?, ?, ?)'
  ).run(crypto.randomUUID(), me.id, targetId, new Date().toISOString());
  res.json({ ok: true });
});

// Follow / Unfollow
app.post('/api/social/follow/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const targetId = String(req.params.userId || '');
  if (!targetId || targetId === me.id) {
    return res.status(400).json({ error: 'Cannot follow yourself.' });
  }
  if (!getUserById(targetId)) {
    return res.status(404).json({ error: 'Member not found.' });
  }
  const existing = db
    .prepare('SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?')
    .get(me.id, targetId);
  let following = false;
  if (existing) {
    db.prepare('DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?').run(me.id, targetId);
  } else {
    db.prepare('INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
      me.id,
      targetId,
      new Date().toISOString()
    );
    following = true;
  }
  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?')
    .get(targetId) as { cnt: number };
  res.json({ following, followersCount: Number(countRow?.cnt || 0) });
});

// Friends / Member Directory
app.get('/api/social/directory', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const q = rawQ.startsWith('@') ? rawQ.slice(1).trim() : rawQ;
  const rows = (q
    ? db
        .prepare(
          `SELECT id FROM users WHERE id != ? AND is_banned = 0
           AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ? OR LOWER(id) LIKE ?)
           ORDER BY xp DESC, created_at DESC LIMIT 100`
        )
        .all(me.id, `%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT id FROM users WHERE id != ? AND is_banned = 0
           ORDER BY xp DESC, created_at DESC LIMIT 100`
        )
        .all(me.id)) as Array<{ id: string }>;

  const myFollowing = new Set(
    (db.prepare('SELECT following_id FROM user_follows WHERE follower_id = ?').all(me.id) as Array<{ following_id: string }>).map(
      (r) => r.following_id
    )
  );
  const myFollowers = new Set(
    (db.prepare('SELECT follower_id FROM user_follows WHERE following_id = ?').all(me.id) as Array<{ follower_id: string }>).map(
      (r) => r.follower_id
    )
  );

  const myBlocked = new Set(
    (db.prepare('SELECT blocked_id FROM user_blocks WHERE blocker_id = ?').all(me.id) as Array<{ blocked_id: string }>).map(
      (r) => r.blocked_id
    )
  );
  const blockedMe = new Set(
    (db.prepare('SELECT blocker_id FROM user_blocks WHERE blocked_id = ?').all(me.id) as Array<{ blocker_id: string }>).map(
      (r) => r.blocker_id
    )
  );

  const users = rows
    .map((r) => getUserById(r.id))
    .filter((u): u is NonNullable<ReturnType<typeof getUserById>> => Boolean(u))
    .map((u) => {
      const pub = mapPublicUser(u);
      const isFollowing = myFollowing.has(pub.id);
      const isFollower = myFollowers.has(pub.id);
      const isBlocked = myBlocked.has(pub.id);
      const isBlockedByPeer = blockedMe.has(pub.id);
      const dmPrivacy = getUserDmPrivacy(pub.id);
      let canMessage = !isBlocked && !isBlockedByPeer;
      if (canMessage && me.role !== 'super_admin' && pub.role !== 'super_admin') {
        if (dmPrivacy === 'nobody') canMessage = false;
        else if (dmPrivacy === 'following' && !isFollower) canMessage = false;
        else if (dmPrivacy === 'mutual' && !(isFollowing && isFollower)) canMessage = false;
      }
      return {
        id: pub.id,
        username: pub.username,
        displayName: pub.displayName,
        avatarUrl: pub.avatarUrl,
        vipTier: pub.vipTier,
        role: pub.role,
        isFollowing,
        isFollower,
        isBlocked,
        canMessage,
        dmPrivacy,
        activeFrameMeta: pub.activeFrameMeta,
      };
    });

  res.json({ users });
});

// Social: Block / Unblock Management
app.get('/api/social/blocks', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const rows = db
    .prepare(
      `SELECT ub.blocked_id, ub.created_at, u.username, u.display_name, u.avatar_url
       FROM user_blocks ub
       JOIN users u ON u.id = ub.blocked_id
       WHERE ub.blocker_id = ?
       ORDER BY ub.created_at DESC`
    )
    .all(me.id) as Array<{
      blocked_id: string;
      created_at: string;
      username: string;
      display_name: string;
      avatar_url: string;
    }>;
  res.json({
    blocks: rows.map((r) => ({
      userId: r.blocked_id,
      username: r.username,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/social/block/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const targetId = String(req.params.userId || '');
  if (!targetId || targetId === me.id) {
    return res.status(400).json({ error: 'Cannot block yourself.' });
  }
  const target = getUserById(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Member not found.' });
  }
  if (target.role === 'super_admin') {
    return res.status(403).json({ error: 'Official Owner account cannot be blocked.' });
  }
  db.prepare(
    'INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)'
  ).run(me.id, targetId, new Date().toISOString());
  res.json({ ok: true, blocked: true });
});

app.delete('/api/social/block/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const targetId = String(req.params.userId || '');
  db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(me.id, targetId);
  res.json({ ok: true, blocked: false });
});

// Record room visit for Mine -> Visited
app.post('/api/rooms/:id/visit', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const roomId = String(req.params.id || '');
  if (!roomId) return res.json({ ok: false });
  const exists = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
  if (!exists) return res.json({ ok: false });
  db.prepare(
    `INSERT INTO room_visits (user_id, room_id, visited_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, room_id) DO UPDATE SET visited_at = excluded.visited_at`
  ).run(me.id, roomId, new Date().toISOString());
  res.json({ ok: true });
});

// Moments: Upload photo
app.post(
  '/api/moments/upload',
  requireAuth,
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '10mb' }),
  express.json({ limit: '12mb' }),
  async (req: AuthenticatedRequest, res) => {
    const { filename, mimeType, buffer } = resolveImageUploadPayload(req);
    if (!buffer || buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Photo must be between 1 byte and 8 MB.' });
    }
    const ext = detectImageExt(filename, mimeType);
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported photo format. Use JPG, PNG, WebP, or GIF.' });
    }
    if (isR2Configured()) {
      try {
        const uploaded = await uploadBufferToR2(buffer, `moment${ext}`, ALLOWED_AVATAR_EXTS[ext] || 'image/jpeg', 'rooms', 'moments');
        return res.json({ imageUrl: uploaded.url });
      } catch (err) {
        console.warn('R2 moment upload fallback:', err);
      }
    }
    const storedName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(momentUploadDir, storedName);
    if (!resolvedTarget.startsWith(momentUploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }
    fs.writeFileSync(resolvedTarget, buffer);
    res.json({ imageUrl: `/api/moments-media/${storedName}` });
  }
);

// Moments: List feed (latest / hot / following)
app.get('/api/moments', (req, res) => {
  const tab = String(req.query.tab || 'latest');
  const { token } = extractTokenFromRequest(req);
  const payload = token ? verifySessionToken(token) : null;
  const meId = payload?.uid || null;

  let rows: Array<{
    id: string;
    user_id: string;
    caption: string;
    image_url: string | null;
    likes_count: number;
    created_at: string;
    comments_count: number;
  }> = [];

  if (tab === 'following' && meId) {
    rows = db
      .prepare(
        `SELECT m.id, m.user_id, m.caption, m.image_url, m.likes_count, m.created_at,
                (SELECT COUNT(*) FROM moment_comments mc WHERE mc.moment_id = m.id) AS comments_count
         FROM moments m
         WHERE m.user_id = ? OR m.user_id IN (SELECT following_id FROM user_follows WHERE follower_id = ?)
         ORDER BY m.created_at DESC LIMIT 60`
      )
      .all(meId, meId) as typeof rows;
  } else if (tab === 'hot') {
    rows = db
      .prepare(
        `SELECT m.id, m.user_id, m.caption, m.image_url, m.likes_count, m.created_at,
                (SELECT COUNT(*) FROM moment_comments mc WHERE mc.moment_id = m.id) AS comments_count
         FROM moments m
         ORDER BY m.likes_count DESC, comments_count DESC, m.created_at DESC LIMIT 60`
      )
      .all() as typeof rows;
  } else {
    rows = db
      .prepare(
        `SELECT m.id, m.user_id, m.caption, m.image_url, m.likes_count, m.created_at,
                (SELECT COUNT(*) FROM moment_comments mc WHERE mc.moment_id = m.id) AS comments_count
         FROM moments m
         ORDER BY m.created_at DESC LIMIT 60`
      )
      .all() as typeof rows;
  }

  const likedIds = new Set(
    meId
      ? (db.prepare('SELECT moment_id FROM moment_likes WHERE user_id = ?').all(meId) as Array<{ moment_id: string }>).map(
          (r) => r.moment_id
        )
      : []
  );
  const followingIds = new Set(
    meId
      ? (db.prepare('SELECT following_id FROM user_follows WHERE follower_id = ?').all(meId) as Array<{ following_id: string }>).map(
          (r) => r.following_id
        )
      : []
  );

  const moments = rows
    .map((r) => {
      const author = getUserById(r.user_id);
      if (!author) return null;
      const pub = mapPublicUser(author);
      return {
        id: r.id,
        userId: pub.id,
        username: pub.username,
        displayName: pub.displayName,
        avatarUrl: pub.avatarUrl,
        vipTier: pub.vipTier,
        role: pub.role,
        activeFrameMeta: pub.activeFrameMeta,
        caption: r.caption,
        imageUrl: r.image_url,
        likesCount: Number(r.likes_count || 0),
        commentsCount: Number(r.comments_count || 0),
        likedByMe: likedIds.has(r.id),
        isFollowing: followingIds.has(pub.id),
        createdAt: r.created_at,
      };
    })
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  res.json({ moments });
});

// Moments: Create post
app.post('/api/moments', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 600) : '';
  const rawImg = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  const imageUrl = rawImg && rawImg.startsWith('/api/moments-media/') ? rawImg : null;
  if (!caption && !imageUrl) {
    return res.status(400).json({ error: 'Write a caption or attach a photo to share a Moment.' });
  }
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO moments (id, user_id, caption, image_url, likes_count, created_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(id, me.id, caption, imageUrl, createdAt);
  const pub = mapPublicUser(me);
  res.status(201).json({
    moment: {
      id,
      userId: pub.id,
      username: pub.username,
      displayName: pub.displayName,
      avatarUrl: pub.avatarUrl,
      vipTier: pub.vipTier,
      role: pub.role,
      activeFrameMeta: pub.activeFrameMeta,
      caption,
      imageUrl,
      likesCount: 0,
      commentsCount: 0,
      likedByMe: false,
      isFollowing: false,
      createdAt,
    },
  });
});

// Moments: Toggle like
app.post('/api/moments/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const momentId = String(req.params.id || '');
  const existing = db.prepare('SELECT id, likes_count FROM moments WHERE id = ?').get(momentId) as
    | { id: string; likes_count: number }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Moment not found.' });

  const already = db
    .prepare('SELECT 1 FROM moment_likes WHERE moment_id = ? AND user_id = ?')
    .get(momentId, me.id);
  let liked = false;
  if (already) {
    db.prepare('DELETE FROM moment_likes WHERE moment_id = ? AND user_id = ?').run(momentId, me.id);
    db.prepare('UPDATE moments SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(momentId);
  } else {
    db.prepare('INSERT INTO moment_likes (moment_id, user_id, created_at) VALUES (?, ?, ?)').run(
      momentId,
      me.id,
      new Date().toISOString()
    );
    db.prepare('UPDATE moments SET likes_count = likes_count + 1 WHERE id = ?').run(momentId);
    liked = true;
  }
  const updated = db.prepare('SELECT likes_count FROM moments WHERE id = ?').get(momentId) as { likes_count: number };
  res.json({ liked, likesCount: Number(updated?.likes_count || 0) });
});

// Moments: Comments
app.get('/api/moments/:id/comments', (req, res) => {
  const momentId = String(req.params.id || '');
  const rows = db
    .prepare(
      `SELECT id, moment_id, user_id, text, created_at
       FROM moment_comments WHERE moment_id = ? ORDER BY created_at ASC LIMIT 100`
    )
    .all(momentId) as Array<{ id: string; moment_id: string; user_id: string; text: string; created_at: string }>;
  const comments = rows
    .map((r) => {
      const u = getUserById(r.user_id);
      if (!u) return null;
      return {
        id: r.id,
        momentId: r.moment_id,
        userId: u.id,
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        text: r.text,
        createdAt: r.created_at,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  res.json({ comments });
});

app.post('/api/moments/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const momentId = String(req.params.id || '');
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 300) : '';
  if (!text) return res.status(400).json({ error: 'Write a comment first.' });
  const exists = db.prepare('SELECT id FROM moments WHERE id = ?').get(momentId);
  if (!exists) return res.status(404).json({ error: 'Moment not found.' });
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO moment_comments (id, moment_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    momentId,
    me.id,
    text,
    createdAt
  );
  const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM moment_comments WHERE moment_id = ?').get(momentId) as {
    cnt: number;
  };
  res.status(201).json({
    comment: {
      id,
      momentId,
      userId: me.id,
      displayName: me.display_name,
      avatarUrl: me.avatar_url,
      text,
      createdAt,
    },
    commentsCount: Number(cnt?.cnt || 0),
  });
});

app.delete('/api/moments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const momentId = String(req.params.id || '');
  const row = db.prepare('SELECT user_id FROM moments WHERE id = ?').get(momentId) as { user_id: string } | undefined;
  if (!row) return res.status(404).json({ error: 'Moment not found.' });
  if (row.user_id !== me.id && me.role !== 'super_admin') {
    return res.status(403).json({ error: 'Only the author or owner can delete this Moment.' });
  }
  db.prepare('DELETE FROM moments WHERE id = ?').run(momentId);
  res.json({ deleted: true });
});

// Direct Messages: Privacy Settings
app.get('/api/messages/privacy', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  res.json({ dmPrivacy: getUserDmPrivacy(me.id) });
});

app.put('/api/messages/privacy', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const raw = typeof req.body?.dmPrivacy === 'string' ? req.body.dmPrivacy.trim() : '';
  if (!VALID_DM_PRIVACY.has(raw)) {
    return res.status(400).json({ error: 'Invalid privacy setting.' });
  }
  db.prepare('UPDATE users SET dm_privacy = ? WHERE id = ?').run(raw, me.id);
  res.json({ ok: true, dmPrivacy: raw });
});

// Direct Messages: Upload private chat media (Image / Video / Voice) with strict MIME & size checks
app.post(
  '/api/messages/media',
  requireAuth,
  express.raw({
    type: () => true,
    limit: '42mb',
  }),
  (req: AuthenticatedRequest, res) => {
    const me = req.authUser!;
    const peerIdHeader = req.headers['x-peer-id'];
    const peerId = String(Array.isArray(peerIdHeader) ? peerIdHeader[0] : peerIdHeader || '').trim();
    if (!peerId || peerId === me.id) {
      return res.status(400).json({ error: 'Invalid recipient for private media.' });
    }
    const peer = getUserById(peerId);
    if (!peer) {
      return res.status(404).json({ error: 'Recipient not found.' });
    }
    const perm = evaluateDmPermission(me, peer);
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.reason || 'Messaging is restricted with this member.' });
    }

    const buffer = Buffer.isBuffer(req.body) ? req.body : null;
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Empty media file.' });
    }

    const rawMime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const kindHeader = String(req.headers['x-media-kind'] || '').trim().toLowerCase();

    let kind: 'image' | 'video' | 'voice' | null = null;
    let ext: string | null = null;
    let maxBytes = 0;

    if (DM_IMAGE_MIMES[rawMime]) {
      kind = 'image';
      ext = DM_IMAGE_MIMES[rawMime];
      maxBytes = DM_MAX_IMAGE_BYTES;
    } else if (DM_VIDEO_MIMES[rawMime]) {
      kind = 'video';
      ext = DM_VIDEO_MIMES[rawMime];
      maxBytes = DM_MAX_VIDEO_BYTES;
    } else if (DM_AUDIO_MIMES[rawMime]) {
      kind = 'voice';
      ext = DM_AUDIO_MIMES[rawMime];
      maxBytes = DM_MAX_AUDIO_BYTES;
    } else if (kindHeader === 'voice' && rawMime === 'application/octet-stream') {
      kind = 'voice';
      ext = 'webm';
      maxBytes = DM_MAX_AUDIO_BYTES;
    }

    if (!kind || !ext) {
      return res.status(400).json({
        error: 'Unsupported file type. Allowed: JPG/PNG/WEBP/GIF images, MP4/WEBM/MOV videos, or voice audio.',
      });
    }
    if (buffer.length > maxBytes) {
      const mbLimit = Math.round(maxBytes / (1024 * 1024));
      return res.status(413).json({ error: `File exceeds the ${mbLimit} MB limit for ${kind} messages.` });
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(dmMediaDir, filename);
    if (!targetPath.startsWith(dmMediaDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid storage path.' });
    }

    fs.writeFileSync(targetPath, buffer);
    db.prepare(
      `INSERT INTO dm_media_files (filename, sender_id, receiver_id, mime_type, size_bytes, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(filename, me.id, peerId, rawMime || `${kind}/${ext}`, buffer.length, kind, new Date().toISOString());

    res.status(201).json({
      filename,
      url: `/api/messages/media/${filename}`,
      mimeType: rawMime || `${kind}/${ext}`,
      sizeBytes: buffer.length,
      kind,
    });
  }
);

// Direct Messages: Serve private chat media ONLY to conversation participants or verified Owner
app.get('/api/messages/media/:filename', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(filename)) {
    return res.status(400).json({ error: 'Invalid media filename.' });
  }
  const meta = db
    .prepare('SELECT filename, sender_id, receiver_id, mime_type FROM dm_media_files WHERE filename = ?')
    .get(filename) as
    | { filename: string; sender_id: string; receiver_id: string; mime_type: string }
    | undefined;
  if (!meta) {
    return res.status(404).json({ error: 'Media not found.' });
  }
  const isParticipant = meta.sender_id === me.id || meta.receiver_id === me.id;
  if (!isParticipant && me.role !== 'super_admin') {
    return res.status(403).json({ error: 'You are not authorized to access this private media.' });
  }
  const resolved = path.resolve(dmMediaDir, filename);
  if (!resolved.startsWith(dmMediaDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).end();
  }
  res.setHeader('Content-Type', meta.mime_type);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(resolved);
});

// Direct Messages: Inbox
app.get('/api/messages/inbox', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const msgs = db
    .prepare(
      `SELECT id, sender_id, receiver_id, text, message_type, media_url, media_mime, media_size,
              media_filename, sticker_id, duration_sec, status, delivered_at, read_at, deleted_at,
              created_at
       FROM direct_messages
       WHERE sender_id = ? OR receiver_id = ?
       ORDER BY created_at DESC LIMIT 500`
    )
    .all(me.id, me.id) as DmDbRow[];

  const hiddenRows = db
    .prepare('SELECT peer_id, hidden_before FROM dm_hidden_conversations WHERE user_id = ?')
    .all(me.id) as Array<{ peer_id: string; hidden_before: string }>;
  const hiddenMap = new Map(hiddenRows.map((r) => [r.peer_id, r.hidden_before]));

  const myFollowing = new Set(
    (db.prepare('SELECT following_id FROM user_follows WHERE follower_id = ?').all(me.id) as Array<{ following_id: string }>).map(
      (r) => r.following_id
    )
  );
  const myFollowers = new Set(
    (db.prepare('SELECT follower_id FROM user_follows WHERE following_id = ?').all(me.id) as Array<{ follower_id: string }>).map(
      (r) => r.follower_id
    )
  );
  const myBlocked = new Set(
    (db.prepare('SELECT blocked_id FROM user_blocks WHERE blocker_id = ?').all(me.id) as Array<{ blocked_id: string }>).map(
      (r) => r.blocked_id
    )
  );

  const convMap = new Map<
    string,
    {
      lastText: string;
      lastType: 'text' | 'image' | 'video' | 'voice' | 'sticker';
      lastSenderId: string;
      lastAt: string;
      unreadCount: number;
    }
  >();
  let totalUnread = 0;

  for (const m of msgs) {
    const peerId = m.sender_id === me.id ? m.receiver_id : m.sender_id;
    const hiddenBefore = hiddenMap.get(peerId);
    if (hiddenBefore && m.created_at <= hiddenBefore) continue;

    const isUnread = m.receiver_id === me.id && !m.read_at && !m.deleted_at;
    if (isUnread) totalUnread += 1;

    const prev = convMap.get(peerId);
    if (!prev) {
      convMap.set(peerId, {
        lastText: formatDmPreviewLabel(m.message_type, m.text, m.deleted_at),
        lastType: (m.message_type && VALID_DM_TYPES.has(m.message_type) ? m.message_type : 'text') as
          | 'text'
          | 'image'
          | 'video'
          | 'voice'
          | 'sticker',
        lastSenderId: m.sender_id,
        lastAt: m.created_at,
        unreadCount: isUnread ? 1 : 0,
      });
    } else if (isUnread) {
      prev.unreadCount += 1;
    }
  }

  const conversations = Array.from(convMap.entries())
    .map(([peerId, meta]) => {
      const peer = getUserById(peerId);
      if (!peer) return null;
      const pub = mapPublicUser(peer);
      return {
        peerId: pub.id,
        username: pub.username,
        displayName: pub.displayName,
        avatarUrl: pub.avatarUrl,
        vipTier: pub.vipTier,
        role: pub.role,
        lastText: meta.lastText,
        lastType: meta.lastType,
        lastSenderId: meta.lastSenderId,
        lastAt: meta.lastAt,
        unreadCount: meta.unreadCount,
        isFollowing: myFollowing.has(pub.id),
        isFollower: myFollowers.has(pub.id),
        isBlocked: myBlocked.has(pub.id),
        activeFrameMeta: pub.activeFrameMeta,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const supportRow = db
    .prepare("SELECT id FROM users WHERE role = 'super_admin' AND id != ? ORDER BY created_at ASC LIMIT 1")
    .get(me.id) as { id: string } | undefined;
  const supportUser = supportRow ? getUserById(supportRow.id) : null;

  const notifications = getUserCoinHistory(me.id).slice(0, 20);
  const unreadAnnRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM global_announcements ga
       LEFT JOIN announcement_reads ar
         ON ar.announcement_id = ga.id AND ar.user_id = ?
       WHERE ar.announcement_id IS NULL`
    )
    .get(me.id) as { cnt: number };
  const latestAnnRow = db
    .prepare(
      `SELECT ga.id, ga.sender_id, ga.sender_name, ga.sender_role, ga.sender_avatar_url,
              ga.title, ga.text, ga.is_pinned, ga.created_at,
              CASE WHEN ar.announcement_id IS NOT NULL THEN 1 ELSE 0 END AS is_read
       FROM global_announcements ga
       LEFT JOIN announcement_reads ar
         ON ar.announcement_id = ga.id AND ar.user_id = ?
       ORDER BY ga.is_pinned DESC, ga.created_at DESC LIMIT 1`
    )
    .get(me.id) as
    | {
        id: string;
        sender_id: string;
        sender_name: string;
        sender_role: string;
        sender_avatar_url: string;
        title: string;
        text: string;
        is_pinned: number;
        created_at: string;
        is_read: number;
      }
    | undefined;
  const unreadAnnouncementsCount = Number(unreadAnnRow?.cnt || 0);
  res.json({
    conversations,
    notifications,
    unreadCount: totalUnread + unreadAnnouncementsCount,
    unreadAnnouncementsCount,
    dmPrivacy: getUserDmPrivacy(me.id),
    latestAnnouncement: latestAnnRow
      ? {
          id: latestAnnRow.id,
          senderId: latestAnnRow.sender_id,
          senderName: latestAnnRow.sender_name,
          senderRole: latestAnnRow.sender_role,
          senderAvatarUrl: latestAnnRow.sender_avatar_url,
          title: latestAnnRow.title,
          text: latestAnnRow.text,
          isPinned: Boolean(latestAnnRow.is_pinned),
          isRead: Boolean(latestAnnRow.is_read),
          createdAt: latestAnnRow.created_at,
        }
      : null,
    supportPeer: supportUser ? mapPublicUser(supportUser) : null,
  });
});

// Direct Messages: Thread (only accessible to the authenticated participant)
app.get('/api/messages/thread/:peerId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const peerId = String(req.params.peerId || '');
  const peer = getUserById(peerId);
  if (!peer) return res.status(404).json({ error: 'Member not found.' });

  const nowIso = new Date().toISOString();
  const unreadRes = db
    .prepare(
      "UPDATE direct_messages SET read_at = ?, status = 'read' WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL AND deleted_at IS NULL"
    )
    .run(nowIso, peerId, me.id);

  if (unreadRes.changes > 0) {
    sendToUser(peerId, {
      type: 'dm:read',
      readerId: me.id,
      readAt: nowIso,
    });
  }

  const hiddenRow = db
    .prepare('SELECT hidden_before FROM dm_hidden_conversations WHERE user_id = ? AND peer_id = ?')
    .get(me.id, peerId) as { hidden_before?: string } | undefined;

  const rows = (hiddenRow?.hidden_before
    ? db
        .prepare(
          `SELECT id, sender_id, receiver_id, text, message_type, media_url, media_mime, media_size,
                  media_filename, sticker_id, duration_sec, status, delivered_at, read_at, deleted_at,
                  created_at
           FROM direct_messages
           WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
             AND created_at > ?
           ORDER BY created_at ASC LIMIT 200`
        )
        .all(me.id, peerId, peerId, me.id, hiddenRow.hidden_before)
    : db
        .prepare(
          `SELECT id, sender_id, receiver_id, text, message_type, media_url, media_mime, media_size,
                  media_filename, sticker_id, duration_sec, status, delivered_at, read_at, deleted_at,
                  created_at
           FROM direct_messages
           WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
           ORDER BY created_at ASC LIMIT 200`
        )
        .all(me.id, peerId, peerId, me.id)) as DmDbRow[];

  const dmState = evaluateDmPermission(me, peer);

  res.json({
    peer: mapPublicUser(peer),
    dmState,
    messages: rows.map(mapDmRow),
  });
});

app.post('/api/messages/thread/:peerId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const peerId = String(req.params.peerId || '');
  if (peerId === me.id) return res.status(400).json({ error: 'Cannot message yourself.' });
  const peer = getUserById(peerId);
  if (!peer) return res.status(404).json({ error: 'Member not found.' });

  const perm = evaluateDmPermission(me, peer);
  if (!perm.allowed) {
    return res.status(403).json({ error: perm.reason || 'Messaging is restricted with this member.' });
  }

  const rawType = typeof req.body?.messageType === 'string' ? req.body.messageType.trim() : 'text';
  if (!VALID_DM_TYPES.has(rawType)) {
    return res.status(400).json({ error: 'Unsupported message type.' });
  }
  const messageType = rawType as 'text' | 'image' | 'video' | 'voice' | 'sticker';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 1000) : '';
  const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
  const mediaMime = typeof req.body?.mediaMime === 'string' ? req.body.mediaMime.trim().slice(0, 80) : null;
  const mediaSize = Number.isFinite(Number(req.body?.mediaSize)) ? Math.max(0, Math.round(Number(req.body.mediaSize))) : null;
  const mediaFilename = typeof req.body?.mediaFilename === 'string' ? path.basename(req.body.mediaFilename.trim()) : null;
  const stickerId = typeof req.body?.stickerId === 'string' ? req.body.stickerId.trim().slice(0, 48) : null;
  const durationSec = Number.isFinite(Number(req.body?.durationSec))
    ? Math.max(0, Math.min(300, Number(req.body.durationSec)))
    : null;

  if (messageType === 'text' && !text) {
    return res.status(400).json({ error: 'Enter a message.' });
  }
  if (messageType === 'sticker' && !stickerId) {
    return res.status(400).json({ error: 'Choose a sticker to send.' });
  }
  if (messageType === 'image' || messageType === 'video' || messageType === 'voice') {
    if (!isSafeChatMediaUrl(mediaUrl)) {
      return res.status(400).json({ error: 'Invalid or untrusted media URL.' });
    }
    // Verify media belongs to this exact conversation if served locally
    if (mediaUrl.startsWith('/api/messages/media/')) {
      const fn = path.basename(mediaUrl);
      const mediaRow = db
        .prepare('SELECT sender_id, receiver_id FROM dm_media_files WHERE filename = ?')
        .get(fn) as { sender_id: string; receiver_id: string } | undefined;
      if (!mediaRow || mediaRow.sender_id !== me.id || mediaRow.receiver_id !== peerId) {
        return res.status(403).json({ error: 'You cannot attach media belonging to another conversation.' });
      }
    }
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO direct_messages (
       id, sender_id, receiver_id, text, message_type, media_url, media_mime, media_size,
       media_filename, sticker_id, duration_sec, status, delivered_at, read_at, deleted_at,
       created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'delivered', ?, NULL, NULL, ?)`
  ).run(
    id,
    me.id,
    peerId,
    text,
    messageType,
    messageType === 'image' || messageType === 'video' || messageType === 'voice' ? mediaUrl : null,
    mediaMime,
    mediaSize,
    mediaFilename,
    messageType === 'sticker' ? stickerId : null,
    durationSec,
    createdAt,
    createdAt
  );

  // If either participant had deleted/hidden this conversation earlier, new messages bring it back cleanly
  db.prepare('DELETE FROM dm_hidden_conversations WHERE (user_id = ? AND peer_id = ?) OR (user_id = ? AND peer_id = ?)').run(
    me.id,
    peerId,
    peerId,
    me.id
  );

  const row = db
    .prepare(
      `SELECT id, sender_id, receiver_id, text, message_type, media_url, media_mime, media_size,
              media_filename, sticker_id, duration_sec, status, delivered_at, read_at, deleted_at,
              created_at
       FROM direct_messages WHERE id = ?`
    )
    .get(id) as DmDbRow;
  const message = mapDmRow(row);
  const senderPub = mapPublicUser(me);

  sendToUser(peerId, {
    type: 'dm:received',
    message,
    sender: senderPub,
  });
  sendToUser(me.id, {
    type: 'dm:received',
    message,
    sender: senderPub,
  });
  res.status(201).json({ message });
});

// Direct Messages: Delete own message (or Owner)
app.delete('/api/messages/message/:messageId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const messageId = String(req.params.messageId || '');
  const row = db
    .prepare('SELECT id, sender_id, receiver_id, media_filename, deleted_at FROM direct_messages WHERE id = ?')
    .get(messageId) as
    | { id: string; sender_id: string; receiver_id: string; media_filename: string | null; deleted_at: string | null }
    | undefined;
  if (!row) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  if (row.sender_id !== me.id && me.role !== 'super_admin') {
    return res.status(403).json({ error: 'You can only delete your own messages.' });
  }
  const deletedAt = new Date().toISOString();
  db.prepare(
    "UPDATE direct_messages SET deleted_at = ?, text = '', media_url = NULL, media_mime = NULL, media_size = NULL, sticker_id = NULL WHERE id = ?"
  ).run(deletedAt, messageId);
  if (row.media_filename) {
    const safeName = path.basename(row.media_filename);
    const resolved = path.resolve(dmMediaDir, safeName);
    if (resolved.startsWith(dmMediaDir + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // ignore unlink errors
      }
    }
    db.prepare('DELETE FROM dm_media_files WHERE filename = ?').run(safeName);
  }
  sendToUser(row.sender_id, { type: 'dm:deleted', messageId, deletedAt });
  sendToUser(row.receiver_id, { type: 'dm:deleted', messageId, deletedAt });
  res.json({ ok: true, messageId, deletedAt });
});

// Direct Messages: Delete / clear conversation for caller only
app.delete('/api/messages/thread/:peerId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const peerId = String(req.params.peerId || '');
  if (!peerId) return res.status(400).json({ error: 'Invalid conversation.' });
  if (!getUserById(peerId)) {
    return res.json({ ok: true, peerId });
  }
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO dm_hidden_conversations (user_id, peer_id, hidden_before)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, peer_id) DO UPDATE SET hidden_before = excluded.hidden_before`
  ).run(me.id, peerId, nowIso);
  // Clear unread count for this hidden conversation
  db.prepare(
    "UPDATE direct_messages SET read_at = ?, status = 'read' WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL"
  ).run(nowIso, peerId, me.id);
  res.json({ ok: true, peerId });
});

// Owner-Only Safety Moderation Routes (Reports & Abusive Private Content)
app.get('/api/admin/safety/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin') {
    return res.status(403).json({ error: 'Owner access required to review safety reports.' });
  }
  const rows = db
    .prepare(
      `SELECT sr.id, sr.reporter_id, sr.reporter_name, sr.target_user_id, sr.target_name,
              sr.message_id, sr.reason, sr.status, sr.reviewed_by_name, sr.reviewed_at,
              sr.resolution_note, sr.created_at,
              tu.avatar_url AS target_avatar_url, tu.is_banned AS target_is_banned,
              dm.text AS dm_text, dm.message_type AS dm_type, dm.media_url AS dm_media_url, dm.deleted_at AS dm_deleted_at
       FROM safety_reports sr
       LEFT JOIN users tu ON tu.id = sr.target_user_id
       LEFT JOIN direct_messages dm ON dm.id = sr.message_id
       ORDER BY CASE WHEN sr.status = 'open' THEN 0 ELSE 1 END, sr.created_at DESC
       LIMIT 200`
    )
    .all() as Array<{
      id: string;
      reporter_id: string;
      reporter_name: string;
      target_user_id: string | null;
      target_name: string;
      message_id: string | null;
      reason: string;
      status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
      reviewed_by_name: string | null;
      reviewed_at: string | null;
      resolution_note: string | null;
      created_at: string;
      target_avatar_url: string | null;
      target_is_banned: number | null;
      dm_text: string | null;
      dm_type: string | null;
      dm_media_url: string | null;
      dm_deleted_at: string | null;
    }>;

  res.json({
    reports: rows.map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterName: r.reporter_name,
      targetUserId: r.target_user_id,
      targetName: r.target_name,
      targetAvatarUrl: r.target_avatar_url,
      targetIsBanned: Boolean(r.target_is_banned),
      messageId: r.message_id,
      messagePreview: r.dm_deleted_at ? 'Message deleted' : r.dm_text,
      messageType: (r.dm_type || null) as 'text' | 'image' | 'video' | 'voice' | 'sticker' | null,
      messageMediaUrl: r.dm_deleted_at ? null : r.dm_media_url,
      messageDeleted: Boolean(r.dm_deleted_at),
      reason: r.reason,
      status: r.status,
      reviewedByName: r.reviewed_by_name,
      reviewedAt: r.reviewed_at,
      resolutionNote: r.resolution_note,
      createdAt: r.created_at,
    })),
  });
});

app.patch('/api/admin/safety/reports/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin') {
    return res.status(403).json({ error: 'Owner access required.' });
  }
  const reportId = String(req.params.id || '');
  const report = db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(reportId) as
    | { id: string; target_user_id: string | null; target_name: string; message_id: string | null }
    | undefined;
  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  const status = typeof req.body?.status === 'string' ? req.body.status : 'resolved';
  if (!['open', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  const note = typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote.trim().slice(0, 240) : '';
  const deleteMessage = Boolean(req.body?.deleteMessage);
  const banTarget = typeof req.body?.banTarget === 'boolean' ? req.body.banTarget : null;
  const nowIso = new Date().toISOString();

  if (deleteMessage && report.message_id) {
    const dmRow = db
      .prepare('SELECT id, sender_id, receiver_id, media_filename FROM direct_messages WHERE id = ?')
      .get(report.message_id) as
      | { id: string; sender_id: string; receiver_id: string; media_filename: string | null }
      | undefined;
    if (dmRow) {
      db.prepare(
        "UPDATE direct_messages SET deleted_at = ?, text = '', media_url = NULL, media_mime = NULL, media_size = NULL, sticker_id = NULL WHERE id = ?"
      ).run(nowIso, dmRow.id);
      if (dmRow.media_filename) {
        const safeName = path.basename(dmRow.media_filename);
        const resolved = path.resolve(dmMediaDir, safeName);
        if (resolved.startsWith(dmMediaDir + path.sep) && fs.existsSync(resolved)) {
          try {
            fs.unlinkSync(resolved);
          } catch {
            // ignore
          }
        }
        db.prepare('DELETE FROM dm_media_files WHERE filename = ?').run(safeName);
      }
      sendToUser(dmRow.sender_id, { type: 'dm:deleted', messageId: dmRow.id, deletedAt: nowIso });
      sendToUser(dmRow.receiver_id, { type: 'dm:deleted', messageId: dmRow.id, deletedAt: nowIso });
    }
  }

  if (banTarget !== null && report.target_user_id) {
    const targetUser = getUserById(report.target_user_id);
    if (targetUser && targetUser.role !== 'super_admin') {
      db.prepare('UPDATE users SET is_banned = ? WHERE id = ?').run(banTarget ? 1 : 0, targetUser.id);
      if (banTarget) {
        revokeAllUserSessions(targetUser.id);
        disconnectUserSockets(targetUser.id);
      }
      logAdminAction(
        actor.id,
        actor.display_name,
        banTarget ? 'SAFETY_BAN_USER' : 'SAFETY_UNBAN_USER',
        targetUser.display_name,
        note || `From safety report ${reportId.slice(0, 8)}`
      );
    }
  }

  db.prepare(
    `UPDATE safety_reports
     SET status = ?, reviewed_by_id = ?, reviewed_by_name = ?, reviewed_at = ?, resolution_note = ?
     WHERE id = ?`
  ).run(status, actor.id, actor.display_name, nowIso, note || null, reportId);

  logAdminAction(actor.id, actor.display_name, 'SAFETY_REPORT_UPDATED', report.target_name, `${status}: ${note || 'Reviewed'}`);
  res.json({ ok: true, status });
});

app.delete('/api/admin/messages/:messageId', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin') {
    return res.status(403).json({ error: 'Owner access required.' });
  }
  const messageId = String(req.params.messageId || '');
  const row = db
    .prepare('SELECT id, sender_id, receiver_id, media_filename FROM direct_messages WHERE id = ?')
    .get(messageId) as
    | { id: string; sender_id: string; receiver_id: string; media_filename: string | null }
    | undefined;
  if (!row) return res.status(404).json({ error: 'Message not found.' });
  const deletedAt = new Date().toISOString();
  db.prepare(
    "UPDATE direct_messages SET deleted_at = ?, text = '', media_url = NULL, media_mime = NULL, media_size = NULL, sticker_id = NULL WHERE id = ?"
  ).run(deletedAt, messageId);
  if (row.media_filename) {
    const safeName = path.basename(row.media_filename);
    const resolved = path.resolve(dmMediaDir, safeName);
    if (resolved.startsWith(dmMediaDir + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // ignore
      }
    }
    db.prepare('DELETE FROM dm_media_files WHERE filename = ?').run(safeName);
  }
  sendToUser(row.sender_id, { type: 'dm:deleted', messageId, deletedAt });
  sendToUser(row.receiver_id, { type: 'dm:deleted', messageId, deletedAt });
  logAdminAction(actor.id, actor.display_name, 'ADMIN_DELETE_DM', messageId.slice(0, 8), 'Removed abusive message');
  res.json({ ok: true, messageId, deletedAt });
});


// Global Broadcast Announcements (Admin / Super Admin -> Everyone)
app.get('/api/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const rows = db
    .prepare(
      `SELECT ga.id, ga.sender_id, ga.sender_name, ga.sender_role, ga.sender_avatar_url,
              ga.title, ga.text, ga.is_pinned, ga.created_at,
              CASE WHEN ar.announcement_id IS NOT NULL THEN 1 ELSE 0 END AS is_read
       FROM global_announcements ga
       LEFT JOIN announcement_reads ar
         ON ar.announcement_id = ga.id AND ar.user_id = ?
       ORDER BY ga.is_pinned DESC, ga.created_at DESC
       LIMIT 60`
    )
    .all(me.id) as Array<{
      id: string;
      sender_id: string;
      sender_name: string;
      sender_role: string;
      sender_avatar_url: string;
      title: string;
      text: string;
      is_pinned: number;
      created_at: string;
      is_read: number;
    }>;

  const announcements = rows.map((r) => ({
    id: r.id,
    senderId: r.sender_id,
    senderName: r.sender_name,
    senderRole: r.sender_role,
    senderAvatarUrl: r.sender_avatar_url,
    title: r.title,
    text: r.text,
    isPinned: Boolean(r.is_pinned),
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  }));

  res.json({
    announcements,
    unreadCount: announcements.filter((a) => !a.isRead).length,
  });
});

app.post('/api/announcements/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const nowIso = new Date().toISOString();
  const ids = db.prepare('SELECT id FROM global_announcements').all() as Array<{ id: string }>;
  const insertRead = db.prepare(
    'INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id, read_at) VALUES (?, ?, ?)'
  );
  const tx = db.transaction(() => {
    for (const row of ids) {
      insertRead.run(me.id, row.id, nowIso);
    }
  });
  tx();
  res.json({ ok: true });
});

app.post(
  '/api/announcements',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 1000) : '';
    const isPinned = Boolean(req.body?.isPinned);

    if (!text || text.length < 2) {
      return res.status(400).json({ error: 'Enter a message to send to everyone.' });
    }
    const finalTitle = title || 'Official Announcement';
    const id = `ann_${crypto.randomUUID().slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const senderPub = mapPublicUser(actor);

    db.prepare(
      `INSERT INTO global_announcements
       (id, sender_id, sender_name, sender_role, sender_avatar_url, title, text, is_pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      actor.id,
      senderPub.displayName,
      senderPub.role,
      senderPub.avatarUrl,
      finalTitle,
      text,
      isPinned ? 1 : 0,
      createdAt
    );

    // Mark as read for the sender immediately
    db.prepare(
      'INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id, read_at) VALUES (?, ?, ?)'
    ).run(actor.id, id, createdAt);

    const announcement = {
      id,
      senderId: actor.id,
      senderName: senderPub.displayName,
      senderRole: senderPub.role,
      senderAvatarUrl: senderPub.avatarUrl,
      title: finalTitle,
      text,
      isPinned,
      isRead: false,
      createdAt,
    };

    const userCountRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_banned = 0')
      .get() as { cnt: number };

    broadcastToAllUsers({
      type: 'announcement:new',
      announcement,
    });

    res.status(201).json({
      announcement: { ...announcement, isRead: true },
      reachedUsers: Number(userCountRow?.cnt || 0),
    });
  }
);

app.delete(
  '/api/announcements/:id',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const annId = String(req.params.id || '');
    const result = db.prepare('DELETE FROM global_announcements WHERE id = ?').run(annId);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Announcement not found.' });
    }
    broadcastToAllUsers({ type: 'announcement:deleted', announcementId: annId });
    res.json({ deleted: true });
  }
);

// Wallet History, Dual Balances, Coin Exchange & Daily Bonus
app.get('/api/wallet', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const history = getUserCoinHistory(user.id);
  const dailyCfg = getDailyRewardSettings();
  const exchangeSettings = getCoinExchangeSettings();
  const exchangeHistory = listUserCoinExchanges(user.id, 60);
  const canClaimDaily =
    dailyCfg.enabled &&
    (!user.last_daily_bonus_at || Date.now() - new Date(user.last_daily_bonus_at).getTime() >= 1000 * 60 * 60 * 24);
  res.json({
    coins: user.coins,
    ownCoins: user.coins,
    exchangeCoins: Math.max(0, Math.floor(user.exchange_coins ?? 0)),
    canClaimDaily,
    dailyRewardAmount: dailyCfg.amount,
    dailyRewardEnabled: dailyCfg.enabled,
    lastDailyBonusAt: user.last_daily_bonus_at,
    history,
    exchangeSettings,
    exchangeHistory,
  });
});

app.get('/api/wallet/exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.json({
    ownCoins: user.coins,
    exchangeCoins: Math.max(0, Math.floor(user.exchange_coins ?? 0)),
    exchangeSettings: getCoinExchangeSettings(),
    exchangeHistory: listUserCoinExchanges(user.id, 60),
  });
});

app.post('/api/wallet/exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (req.body?.targetUserId && String(req.body.targetUserId) !== user.id) {
    return res.status(403).json({ error: 'Unauthorized coin transfer attempt.' });
  }
  const rawAmount = Number(req.body?.amount);
  const amount = Number.isFinite(rawAmount) ? Math.floor(rawAmount) : 0;
  const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Enter a valid positive amount of Exchange Coins to exchange.' });
  }
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
    return res.status(400).json({ error: 'Invalid exchange transaction key.' });
  }
  try {
    const result = executeAtomicCoinExchange({
      userId: user.id,
      amount,
      idempotencyKey,
    });
    if (!result.duplicate) {
      pushUserProfileUpdate(user.id);
    }
    res.json({
      user: mapUserProfile(result.user),
      record: result.record,
      duplicate: result.duplicate,
      exchangeSettings: getCoinExchangeSettings(),
      exchangeHistory: listUserCoinExchanges(user.id, 60),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to complete coin exchange.';
    const status = msg.includes('disabled') || msg.includes('Unauthorized') || msg.includes('suspended') ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

app.get('/api/control/coin-exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can manage Coin Exchange settings.' });
  }
  res.json({
    settings: getCoinExchangeSettings(),
    stats: getCoinExchangeGlobalStats(),
    recentExchanges: listAllCoinExchangesAdmin(100),
  });
});

app.put('/api/control/coin-exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can update Coin Exchange settings.' });
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if (typeof body.enabled === 'boolean') {
    patch.enabled = body.enabled;
  }
  if (body.rateFromCoins !== undefined) {
    const val = Math.floor(Number(body.rateFromCoins));
    if (!Number.isSafeInteger(val) || val < 1 || val > 1_000_000_000) {
      return res.status(400).json({ error: 'Source rate amount must be between 1 and 1,000,000,000.' });
    }
    patch.rateFromCoins = val;
  }
  if (body.rateToExchangeCoins !== undefined) {
    const val = Math.floor(Number(body.rateToExchangeCoins));
    if (!Number.isSafeInteger(val) || val < 1 || val > 1_000_000_000) {
      return res.status(400).json({ error: 'Received Exchange Coins rate must be between 1 and 1,000,000,000.' });
    }
    patch.rateToExchangeCoins = val;
  }
  if (body.minExchangeAmount !== undefined) {
    const val = Math.floor(Number(body.minExchangeAmount));
    if (!Number.isSafeInteger(val) || val < 1 || val > 100_000_000) {
      return res.status(400).json({ error: 'Minimum exchange amount must be between 1 and 100,000,000.' });
    }
    patch.minExchangeAmount = val;
  }

  const saved = saveCoinExchangeSettings(patch, actor.display_name);
  logAdminAction(
    actor.id,
    actor.display_name,
    'COIN_EXCHANGE_SETTINGS',
    'Dual Coin Wallet',
    `Enabled=${saved.enabled ? 'ON' : 'OFF'} · Rate=${saved.rateFromCoins.toLocaleString()} → ${saved.rateToExchangeCoins.toLocaleString()} · Min=${saved.minExchangeAmount.toLocaleString()}`
  );
  broadcastToAllUsers({ type: 'coin-exchange:config-updated', config: saved });
  res.json({ settings: saved });
});

// ==========================================
// Host Center & Diamond Economy Routes
// ==========================================

app.get('/api/host-center', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const dashboard = getHostCenterDashboard(req.authUser!.id);
    res.json(dashboard);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load Host Center.' });
  }
});

app.put('/api/host-center/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const agencyName = typeof req.body?.agencyName === 'string' ? req.body.agencyName : '';
    const updated = updateHostCenterProfile(user.id, { agencyName });
    pushUserProfileUpdate(user.id);
    res.json({
      user: mapUserProfile(updated),
      dashboard: getHostCenterDashboard(user.id),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update host profile.' });
  }
});

app.post('/api/host-center/team', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const result = addHostTeamMember(user.id, identifier);
    pushUserProfileUpdate(result.member.id);
    res.json({
      member: mapPublicUser(result.member),
      dashboard: getHostCenterDashboard(user.id),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to add team member.';
    res.status(msg.includes('Only verified') ? 403 : 400).json({ error: msg });
  }
});

app.delete('/api/host-center/team/:memberId', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const memberId = String(req.params.memberId || '');
    removeHostTeamMember(user.id, memberId);
    pushUserProfileUpdate(memberId);
    res.json({ dashboard: getHostCenterDashboard(user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to remove team member.' });
  }
});

app.post('/api/host-center/bank-accounts', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const account = upsertHostBankAccount(user.id, {
      bankName: String(body.bankName || ''),
      accountTitle: String(body.accountTitle || ''),
      accountNumber: String(body.accountNumber || ''),
      ibanOrRouting: typeof body.ibanOrRouting === 'string' ? body.ibanOrRouting : '',
      country: typeof body.country === 'string' ? body.country : 'Pakistan',
      methodType: typeof body.methodType === 'string' ? (body.methodType as 'bank' | 'jazzcash' | 'easypaisa' | 'wise' | 'usdt') : 'bank',
      isDefault: Boolean(body.isDefault),
    });
    res.json({ account, dashboard: getHostCenterDashboard(user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save bank account.' });
  }
});

app.put('/api/host-center/bank-accounts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const accountId = String(req.params.id || '');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const account = upsertHostBankAccount(user.id, {
      id: accountId,
      bankName: String(body.bankName || ''),
      accountTitle: String(body.accountTitle || ''),
      accountNumber: String(body.accountNumber || ''),
      ibanOrRouting: typeof body.ibanOrRouting === 'string' ? body.ibanOrRouting : '',
      country: typeof body.country === 'string' ? body.country : 'Pakistan',
      methodType: typeof body.methodType === 'string' ? (body.methodType as 'bank' | 'jazzcash' | 'easypaisa' | 'wise' | 'usdt') : 'bank',
      isDefault: body.isDefault !== undefined ? Boolean(body.isDefault) : undefined,
    });
    res.json({ account, dashboard: getHostCenterDashboard(user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update bank account.' });
  }
});

app.delete('/api/host-center/bank-accounts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    deleteHostBankAccount(user.id, String(req.params.id || ''));
    res.json({ dashboard: getHostCenterDashboard(user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete bank account.' });
  }
});

app.post('/api/host-center/exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const diamondsAmount = Math.floor(Number(req.body?.diamondsAmount));
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (!Number.isSafeInteger(diamondsAmount) || diamondsAmount < 2) {
      return res.status(400).json({ error: 'Enter at least 2 diamonds to exchange at the 50% rate.' });
    }
    const result = executeHostDiamondExchange({
      userId: user.id,
      diamondsAmount,
      idempotencyKey,
    });
    if (!result.duplicate) {
      pushUserProfileUpdate(user.id);
    }
    res.json({
      record: result.record,
      duplicate: result.duplicate,
      user: mapUserProfile(result.user),
      diamondExchanges: listHostDiamondExchanges(user.id, 50),
      dashboard: getHostCenterDashboard(user.id),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to exchange diamonds.' });
  }
});

app.get('/api/host-center/exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.json({
    diamonds: Math.max(0, Math.floor(user.diamonds ?? 0)),
    ratePct: 50,
    diamondExchanges: listHostDiamondExchanges(user.id, 50),
  });
});

app.post('/api/host-center/withdrawals', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const bankAccountId = typeof req.body?.bankAccountId === 'string' ? req.body.bankAccountId.trim() : '';
    const diamondsAmount = Math.floor(Number(req.body?.diamondsAmount));
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (!bankAccountId) {
      return res.status(400).json({ error: 'Cash withdrawal has been replaced by instant 50% Exchange.' });
    }
    if (!Number.isSafeInteger(diamondsAmount) || diamondsAmount <= 0) {
      return res.status(400).json({ error: 'Enter a valid positive number of diamonds.' });
    }
    const result = requestHostWithdrawal({
      userId: user.id,
      bankAccountId,
      diamondsAmount,
      idempotencyKey,
    });
    if (!result.duplicate) {
      pushUserProfileUpdate(user.id);
    }
    res.json({
      withdrawal: result.withdrawal,
      duplicate: result.duplicate,
      user: mapUserProfile(result.user),
      dashboard: getHostCenterDashboard(user.id),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to request withdrawal.' });
  }
});

app.post('/api/host-center/rewards/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const taskId = typeof req.body?.taskId === 'string' ? req.body.taskId.trim() : '';
    if (!taskId) return res.status(400).json({ error: 'Missing reward task ID.' });
    const result = claimHostRewardTask(user.id, taskId);
    pushUserProfileUpdate(user.id);
    res.json({
      awardedDiamonds: result.awardedDiamonds,
      claim: result.claim,
      user: mapUserProfile(result.user),
      dashboard: getHostCenterDashboard(user.id),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim reward.' });
  }
});

app.get('/api/control/host-center', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can manage Host Center.' });
  }
  res.json(getAdminHostCenterDashboard());
});

app.put('/api/control/host-center/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can update Host Center settings.' });
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const saved = saveHostCenterSettings(
    {
      hostDiamondSharePct:
        body.hostDiamondSharePct !== undefined ? Number(body.hostDiamondSharePct) : undefined,
      agentCommissionPct:
        body.agentCommissionPct !== undefined ? Number(body.agentCommissionPct) : undefined,
      minWithdrawalDiamonds:
        body.minWithdrawalDiamonds !== undefined ? Number(body.minWithdrawalDiamonds) : undefined,
      diamondsPerUsd:
        body.diamondsPerUsd !== undefined ? Number(body.diamondsPerUsd) : undefined,
      dailyTasks: Array.isArray(body.dailyTasks) ? (body.dailyTasks as never) : undefined,
      weeklyTasks: Array.isArray(body.weeklyTasks) ? (body.weeklyTasks as never) : undefined,
    },
    actor.display_name
  );
  logAdminAction(
    actor.id,
    actor.display_name,
    'HOST_CENTER_SETTINGS',
    'Host Center',
    `Share=${saved.hostDiamondSharePct}% · AgentComm=${saved.agentCommissionPct}% · MinWithdraw=${saved.minWithdrawalDiamonds.toLocaleString()}`
  );
  res.json({ settings: saved, dashboard: getAdminHostCenterDashboard() });
});

app.put('/api/control/host-center/hosts/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can update host records.' });
  }
  const targetUserId = String(req.params.userId || '');
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  try {
    const updated = updateHostAdminRecord({
      actorId: actor.id,
      actorName: actor.display_name,
      targetUserId,
      hostStatus: typeof body.hostStatus === 'string' ? (body.hostStatus as never) : undefined,
      hostId: body.hostId !== undefined ? (typeof body.hostId === 'string' ? body.hostId : null) : undefined,
      agencyId: body.agencyId !== undefined ? (typeof body.agencyId === 'string' && body.agencyId ? body.agencyId : null) : undefined,
      agencyName: body.agencyName !== undefined ? (typeof body.agencyName === 'string' ? body.agencyName : null) : undefined,
      commissionRate: body.commissionRate !== undefined ? Number(body.commissionRate) : undefined,
      diamondsDelta: body.diamondsDelta !== undefined ? Number(body.diamondsDelta) : undefined,
      adjustReason: typeof body.adjustReason === 'string' ? body.adjustReason : undefined,
    });
    pushUserProfileUpdate(updated.id);
    logAdminAction(
      actor.id,
      actor.display_name,
      'HOST_ADMIN_UPDATE',
      `${updated.display_name} (${updated.host_id || updated.username})`,
      `Status=${updated.host_status || 'member'} · Comm=${updated.commission_rate ?? 10}%`
    );
    res.json({ user: mapPublicUser(updated), dashboard: getAdminHostCenterDashboard() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update host record.' });
  }
});

app.post('/api/control/host-center/withdrawals/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (!isOwnerUser(actor) && !['super_admin', 'admin', 'manager'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only Owner or Admin can review withdrawal requests.' });
  }
  const withdrawalId = String(req.params.id || '');
  const action = req.body?.action === 'approve' ? 'approve' : req.body?.action === 'reject' ? 'reject' : null;
  if (!action) {
    return res.status(400).json({ error: 'Review action must be approve or reject.' });
  }
  const note = typeof req.body?.note === 'string' ? req.body.note : '';
  try {
    const result = reviewHostWithdrawalAdmin({
      actorId: actor.id,
      actorName: actor.display_name,
      withdrawalId,
      action,
      note,
    });
    pushUserProfileUpdate(result.user.id);
    logAdminAction(
      actor.id,
      actor.display_name,
      action === 'approve' ? 'HOST_WITHDRAWAL_APPROVE' : 'HOST_WITHDRAWAL_REJECT',
      `${result.user.display_name} (${result.withdrawal.diamondsAmount.toLocaleString()} diamonds)`,
      note || result.withdrawal.payoutLabel
    );
    res.json({ withdrawal: result.withdrawal, dashboard: getAdminHostCenterDashboard() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review withdrawal.' });
  }
});

app.post('/api/wallet/daily-bonus', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const dailyCfg = getDailyRewardSettings();
  if (!dailyCfg.enabled || dailyCfg.amount <= 0) {
    return res.status(403).json({ error: 'Daily Royal Tribute is currently paused by the Admin.' });
  }
  const nowMs = Date.now();
  if (user.last_daily_bonus_at) {
    const elapsed = nowMs - new Date(user.last_daily_bonus_at).getTime();
    if (elapsed < 1000 * 60 * 60 * 24) {
      return res.status(429).json({ error: 'Daily Royal Tribute already claimed today.' });
    }
  }
  const nowIso = new Date(nowMs).toISOString();
  const vipTier = user.vip_tier === 'svip' ? 'svip' : user.vip_tier === 'vip' ? 'vip' : 'none';
  const vipMultiplier = vipTier === 'svip' ? 1.25 : vipTier === 'vip' ? 1.1 : 1;
  const awardAmount = Math.floor(dailyCfg.amount * vipMultiplier);
  const reasonLabel =
    vipTier === 'svip'
      ? `SVIP Daily Royal Tribute +25% (${awardAmount.toLocaleString()})`
      : vipTier === 'vip'
        ? `VIP Daily Royal Tribute +10% (${awardAmount.toLocaleString()})`
        : `Daily Royal Tribute (${awardAmount.toLocaleString()})`;
  const progCfg = getProgressionSettings();
  const baseDailyIdXp = progCfg.idDailyBonusXp;
  const dailyIdXp = Math.round(baseDailyIdXp * vipMultiplier);
  db.prepare('UPDATE users SET last_daily_bonus_at = ? WHERE id = ?').run(nowIso, user.id);
  awardUserCoins(user.id, awardAmount, reasonLabel, { xp: dailyIdXp });
  const updated = getUserById(user.id)!;
  res.json({ user: mapUserProfile(updated), awarded: awardAmount });
});

// Rooms List (supports case-insensitive alphanumeric ID / room_number / name search via ?q=)
app.get('/api/rooms', (req, res) => {
  const q = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const allRows = db.prepare('SELECT * FROM rooms ORDER BY created_at DESC').all() as DbRoomRow[];
  const rows = q
    ? allRows.filter(
        (r) =>
          (r.room_number || '').toLowerCase().includes(q) ||
          (r.id || '').toLowerCase().includes(q) ||
          (r.name || '').toLowerCase().includes(q)
      )
    : allRows;
  const summaries: RoomSummary[] = rows.map((row) => formatDbRoomSummary(row));
  res.json({ rooms: summaries });
});

const ROOM_LEVEL_THRESHOLDS = [0, 100_000, 500_000, 2_000_000, 10_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000];
function computeRoomLevel(totalValue: number): { level: number; levelFloor: number; levelNext: number } {
  let lvl = 1;
  for (let i = 1; i < ROOM_LEVEL_THRESHOLDS.length; i++) {
    if (totalValue >= ROOM_LEVEL_THRESHOLDS[i]) lvl = i + 1;
    else {
      return { level: lvl, levelFloor: ROOM_LEVEL_THRESHOLDS[i - 1], levelNext: ROOM_LEVEL_THRESHOLDS[i] };
    }
  }
  const top = ROOM_LEVEL_THRESHOLDS[ROOM_LEVEL_THRESHOLDS.length - 1];
  return { level: ROOM_LEVEL_THRESHOLDS.length, levelFloor: top, levelNext: Math.max(top * 2, totalValue + 1) };
}

function formatDbRoomSummary(row: DbRoomRow): RoomSummary {
  const live = getRoomLiveStats(row.id);
  const trophyRow = db
    .prepare('SELECT COALESCE(SUM(coin_cost), 0) AS total FROM gift_transactions WHERE room_id = ?')
    .get(row.id) as { total: number } | undefined;
  const roomTrophy = Math.max(0, Number(trophyRow?.total) || 0);
  const { level: roomLevel } = computeRoomLevel(roomTrophy);
  const hostUser = row.host_id
    ? (db.prepare('SELECT avatar_url FROM users WHERE id = ?').get(row.host_id) as { avatar_url?: string } | undefined)
    : undefined;
  return {
    id: row.id,
    roomNumber: row.room_number || '10251974',
    name: row.name,
    topic: row.topic,
    category: row.category,
    roomMode: normalizeRoomMode(row.room_mode),
    hostId: row.host_id,
    hostName: row.host_name,
    hostAvatarUrl: hostUser?.avatar_url || null,
    isPrivate: Boolean(row.is_private),
    maxSeats: row.max_seats,
    themeId: normalizeRoomThemeId(row.theme_id),
    customBgUrl: row.custom_bg_url || null,
    coverUrl: row.cover_url || null,
    announcement: row.announcement || "Welcome everyone! Let's chat and have fun together.",
    memberFee: Math.max(0, Number(row.member_fee) || 0),
    requireMicRequests: Boolean(row.require_mic_requests),
    micPermission: normalizeRoomMicPermission(row.mic_permission),
    chatPermission: normalizeRoomChatPermission(row.chat_permission),
    superMicEnabled: Boolean(row.super_mic_enabled),
    roomAdminIds: parseJsonStringArray(row.room_admins_json),
    blacklistIds: parseJsonStringArray(row.blacklist_json),
    entryPolicy: parseRoomEntryPolicy(row.entry_policy_json),
    assignedStaffIds: parseJsonStringArray(row.assigned_staff_ids_json),
    roomTrophy,
    roomLevel,
    activeGame: live.activeGame,
    memberCount: live.memberCount,
    speakerCount: live.speakerCount,
    isPlayingMusic: live.isPlayingMusic,
    currentTrackTitle: live.currentTrackTitle,
    createdAt: row.created_at,
  };
}

function canEditRoomSettings(user: DbUserRow, roomRow: DbRoomRow): boolean {
  if (user.role === 'super_admin' || user.role === 'manager' || user.role === 'admin') return true;
  if (roomRow.host_id && roomRow.host_id === user.id) return true;
  const staffIds = parseJsonStringArray(roomRow.assigned_staff_ids_json);
  if (staffIds.includes(user.id)) return true;
  const roomAdmins = parseJsonStringArray(roomRow.room_admins_json);
  return roomAdmins.includes(user.id);
}

app.get('/api/room-covers/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName.includes('..')) {
    return res.status(400).json({ error: 'Invalid filename' });
  }
  const fullPath = path.join(roomCoverDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).end();
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(fullPath);
});

app.get('/api/rooms/:id/contributions', (req, res) => {
  const roomId = String(req.params.id || '');
  const rawPeriod = String(req.query.period || 'month');
  const period: 'day' | 'week' | 'month' | 'all' =
    rawPeriod === 'day'
      ? 'day'
      : rawPeriod === 'week'
        ? 'week'
        : rawPeriod === 'all'
          ? 'all'
          : 'month';

  const nowMs = Date.now();
  const cutoffIso =
    period === 'day'
      ? new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()
      : period === 'week'
        ? new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
        : period === 'all'
          ? '1970-01-01T00:00:00.000Z'
          : new Date(nowMs - 30 * 24 * 60 * 60 * 1000).toISOString();

  const allRow = db
    .prepare('SELECT COALESCE(SUM(coin_cost), 0) AS total FROM gift_transactions WHERE room_id = ?')
    .get(roomId) as { total: number };
  const roomValueAllTime = Number(allRow?.total) || 0;
  const { level, levelFloor, levelNext } = computeRoomLevel(roomValueAllTime);

  const limitCount = period === 'all' ? 100 : 30;
  const rows = db
    .prepare(
      `SELECT g.sender_id, SUM(g.coin_cost) AS total_coins, COUNT(*) AS gift_count,
              u.username, u.display_name, u.avatar_url, u.vip_tier, u.decorations_json
       FROM gift_transactions g
       JOIN users u ON u.id = g.sender_id
       WHERE g.room_id = ? AND g.created_at >= ?
       GROUP BY g.sender_id
       ORDER BY total_coins DESC
       LIMIT ?`
    )
    .all(roomId, cutoffIso, limitCount) as Array<{
    sender_id: string;
    total_coins: number;
    gift_count: number;
    username: string;
    display_name: string;
    avatar_url: string;
    vip_tier: string;
    decorations_json: string | null;
  }>;

  const contributors = rows.map((r, i) => ({
    rank: i + 1,
    userId: r.sender_id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: r.avatar_url,
    vipTier: normalizeVipTier(r.vip_tier),
    totalCoins: Number(r.total_coins) || 0,
    giftCount: Number(r.gift_count) || 0,
  }));

  const sentTotals: Record<string, number> = {};
  for (const r of rows) {
    sentTotals[r.sender_id] = Number(r.total_coins) || 0;
  }

  const receivedRows = db
    .prepare(
      `SELECT receiver_id, SUM(coin_cost) AS total_coins
       FROM gift_transactions
       WHERE room_id = ? AND created_at >= ?
       GROUP BY receiver_id`
    )
    .all(roomId, cutoffIso) as Array<{ receiver_id: string; total_coins: number }>;

  const receivedTotals: Record<string, number> = {};
  for (const r of receivedRows) {
    receivedTotals[r.receiver_id] = Number(r.total_coins) || 0;
  }

  const periodTotal = contributors.reduce((sum, c) => sum + c.totalCoins, 0);
  res.json({
    period,
    contributors,
    receivedTotals,
    sentTotals,
    periodTotal,
    roomValueAllTime,
    level,
    levelFloor,
    levelNext,
  });
});

app.patch('/api/rooms/:id/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  if (!canEditRoomSettings(user, roomRow)) {
    return res.status(403).json({ error: 'Only the room owner, staff, or admin can update room settings.' });
  }

  const {
    name,
    roomNumber,
    announcement,
    coverUrl,
    memberFee,
    requireMicRequests,
    micPermission,
    chatPermission,
    roomMode,
    superMicEnabled,
    roomAdminIds,
    blacklistIds,
    maxSeats,
    passcode,
    clearPasscode,
  } = req.body ?? {};
  const nextName = typeof name === 'string' && name.trim().length >= 2 ? name.trim().slice(0, 48) : roomRow.name;
  let nextRoomNumber = roomRow.room_number || '10251974';
  if (typeof roomNumber === 'string' && roomNumber.trim()) {
    const cleaned = roomNumber.trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(cleaned)) {
      return res.status(400).json({ error: 'Room ID must be 3 to 24 letters, numbers, underscores, or hyphens.' });
    }
    const conflict = db
      .prepare('SELECT id FROM rooms WHERE LOWER(room_number) = LOWER(?) AND id != ?')
      .get(cleaned, roomId) as { id: string } | undefined;
    if (conflict) {
      return res.status(409).json({ error: `Room ID "${cleaned}" is already in use.` });
    }
    nextRoomNumber = cleaned;
  }
  const nextAnnouncement =
    typeof announcement === 'string'
      ? announcement.trim().slice(0, 260) || "Welcome everyone! Let's chat and have fun together."
      : roomRow.announcement || "Welcome everyone! Let's chat and have fun together.";
  const nextCoverUrl =
    coverUrl === null
      ? null
      : typeof coverUrl === 'string' && coverUrl.trim() && (coverUrl.trim().startsWith('/') || coverUrl.trim().startsWith('https://'))
        ? coverUrl.trim().slice(0, 500)
        : roomRow.cover_url || null;
  const nextFee =
    typeof memberFee === 'number' && Number.isFinite(memberFee)
      ? Math.max(0, Math.min(100_000_000, Math.floor(memberFee)))
      : Math.max(0, Number(roomRow.member_fee) || 0);
  const nextReqMic =
    typeof requireMicRequests === 'boolean' ? (requireMicRequests ? 1 : 0) : roomRow.require_mic_requests ? 1 : 0;
  const nextMicPerm =
    micPermission === 'members' || micPermission === 'admins' || micPermission === 'all'
      ? micPermission
      : normalizeRoomMicPermission(roomRow.mic_permission);
  const nextChatPerm =
    chatPermission === 'members' || chatPermission === 'seated' || chatPermission === 'admins' || chatPermission === 'all'
      ? chatPermission
      : normalizeRoomChatPermission(roomRow.chat_permission);
  const nextRoomMode =
    roomMode === 'video' || roomMode === 'voice'
      ? roomMode
      : normalizeRoomMode(roomRow.room_mode);
  const nextSuperMic =
    typeof superMicEnabled === 'boolean' ? (superMicEnabled ? 1 : 0) : roomRow.super_mic_enabled ? 1 : 0;
  const nextMaxSeats =
    typeof maxSeats === 'number' && Number.isFinite(maxSeats)
      ? Math.max(4, Math.min(30, Math.floor(maxSeats)))
      : roomRow.max_seats;
  const nextAdmins = Array.isArray(roomAdminIds)
    ? JSON.stringify(Array.from(new Set(roomAdminIds.filter((x) => typeof x === 'string' && x.trim()).slice(0, 30))))
    : roomRow.room_admins_json || '[]';
  const nextBlacklist = Array.isArray(blacklistIds)
    ? JSON.stringify(Array.from(new Set(blacklistIds.filter((x) => typeof x === 'string' && x.trim()).slice(0, 100))))
    : roomRow.blacklist_json || '[]';

  let nextIsPrivate = roomRow.is_private ? 1 : 0;
  let nextPassHash = roomRow.passcode_hash || null;
  if (clearPasscode === true) {
    nextIsPrivate = 0;
    nextPassHash = null;
  } else if (typeof passcode === 'string' && passcode.trim().length > 0) {
    const cleanPass = passcode.trim();
    if (cleanPass.length < 4 || cleanPass.length > 32) {
      return res.status(400).json({ error: 'Room password must be 4 to 32 characters.' });
    }
    nextIsPrivate = 1;
    nextPassHash = hashPassword(cleanPass);
  }

  db.prepare(
    `UPDATE rooms
     SET name = ?, room_number = ?, announcement = ?, cover_url = ?, member_fee = ?,
         require_mic_requests = ?, mic_permission = ?, chat_permission = ?, room_mode = ?,
         super_mic_enabled = ?, room_admins_json = ?, blacklist_json = ?, max_seats = ?,
         is_private = ?, passcode_hash = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextRoomNumber,
    nextAnnouncement,
    nextCoverUrl,
    nextFee,
    nextReqMic,
    nextMicPerm,
    nextChatPerm,
    nextRoomMode,
    nextSuperMic,
    nextAdmins,
    nextBlacklist,
    nextMaxSeats,
    nextIsPrivate,
    nextPassHash,
    roomId
  );

  const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow;
  updateLiveRoomMeta(updated);
  res.json({ room: formatDbRoomSummary(updated) });
});

// Case-insensitive lookup by Room ID or custom Room Number (for shared links)
app.get('/api/rooms/lookup/:identifier', (req, res) => {
  const ident = String(req.params.identifier || '').trim();
  if (!ident) return res.status(400).json({ error: 'Room identifier is required.' });
  const row = db
    .prepare('SELECT * FROM rooms WHERE id = ? OR LOWER(room_number) = LOWER(?) LIMIT 1')
    .get(ident, ident) as DbRoomRow | undefined;
  if (!row) return res.status(404).json({ error: 'Room not found.' });
  res.json({ room: formatDbRoomSummary(row) });
});

// Moderation details: Room Admins, Blacklisted users & Kick History
app.get('/api/rooms/:id/moderation', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  if (!canEditRoomSettings(user, roomRow)) {
    return res.status(403).json({ error: 'Only the room owner or authorized admins can view moderation records.' });
  }
  const hydrateUsers = (ids: string[]) =>
    ids
      .map((uid) => getUserById(uid))
      .filter((u): u is DbUserRow => Boolean(u))
      .map((u) => ({
        userId: u.id,
        username: u.username,
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: u.role,
      }));
  const adminIds = parseJsonStringArray(roomRow.room_admins_json);
  const blacklistIds = parseJsonStringArray(roomRow.blacklist_json);
  res.json({
    admins: hydrateUsers(adminIds),
    blacklisted: hydrateUsers(blacklistIds),
    kickHistory: listRoomKickHistory(roomId, 50),
  });
});

app.post('/api/rooms/:id/admins', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  const isOwnerOrStaff =
    actor.role === 'super_admin' ||
    actor.role === 'manager' ||
    actor.role === 'admin' ||
    (roomRow.host_id && roomRow.host_id === actor.id);
  if (!isOwnerOrStaff) {
    return res.status(403).json({ error: 'Only the room owner or staff can assign room admins.' });
  }
  const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
  if (!identifier) return res.status(400).json({ error: 'Enter a username or user ID.' });
  const target = db
    .prepare('SELECT * FROM users WHERE id = ? OR LOWER(username) = LOWER(?) LIMIT 1')
    .get(identifier, identifier) as DbUserRow | undefined;
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const current = parseJsonStringArray(roomRow.room_admins_json);
  if (!current.includes(target.id)) current.push(target.id);
  db.prepare('UPDATE rooms SET room_admins_json = ? WHERE id = ?').run(JSON.stringify(current.slice(0, 30)), roomId);
  const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow;
  updateLiveRoomMeta(updated);
  res.json({ room: formatDbRoomSummary(updated) });
});

app.delete('/api/rooms/:id/admins/:targetUserId', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const targetUserId = String(req.params.targetUserId || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  const isOwnerOrStaff =
    actor.role === 'super_admin' ||
    actor.role === 'manager' ||
    actor.role === 'admin' ||
    (roomRow.host_id && roomRow.host_id === actor.id);
  if (!isOwnerOrStaff) {
    return res.status(403).json({ error: 'Only the room owner or staff can remove room admins.' });
  }
  const next = parseJsonStringArray(roomRow.room_admins_json).filter((id) => id !== targetUserId);
  db.prepare('UPDATE rooms SET room_admins_json = ? WHERE id = ?').run(JSON.stringify(next), roomId);
  const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow;
  updateLiveRoomMeta(updated);
  res.json({ room: formatDbRoomSummary(updated) });
});

app.post('/api/rooms/:id/clean-chat', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  if (!canEditRoomSettings(actor, roomRow)) {
    return res.status(403).json({ error: 'Only the room owner or admins can clean room chat for everyone.' });
  }
  clearRoomChatMessages(roomId, actor.display_name);
  res.json({ ok: true });
});

app.get('/api/rooms/:id/activity', requireAuth, (req: AuthenticatedRequest, res) => {
  const roomId = String(req.params.id || '');
  const exists = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
  if (!exists) return res.status(404).json({ error: 'Room not found.' });
  res.json({ activity: getRoomActivityFeed(roomId, 50) });
});

// Room Lucky Bags (server-authoritative coin escrow & atomic claims)
app.get('/api/rooms/:id/lucky-bags', requireAuth, (req: AuthenticatedRequest, res) => {
  const roomId = String(req.params.id || '');
  res.json({ luckyBags: listRoomLuckyBags(roomId, true) });
});

app.post('/api/rooms/:id/lucky-bags', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const exists = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
  if (!exists) return res.status(404).json({ error: 'Room not found.' });
  try {
    const result = createRoomLuckyBag({
      roomId,
      creatorId: actor.id,
      totalCoins: Number(req.body?.totalCoins),
      totalSlots: Number(req.body?.totalSlots),
      message: typeof req.body?.message === 'string' ? req.body.message : undefined,
      durationSec: Number(req.body?.durationSec) || 600,
    });
    pushUserProfileUpdate(actor.id);
    broadcastRoomLuckyBags(roomId);
    res.status(201).json({ bag: result.bag, user: mapUserProfile(result.updatedCreator) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to launch Lucky Bag.' });
  }
});

app.post('/api/rooms/:id/lucky-bags/:bagId/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const bagId = String(req.params.bagId || '');
  try {
    const result = claimRoomLuckyBag({ roomId, bagId, userId: actor.id });
    pushUserProfileUpdate(actor.id);
    broadcastRoomLuckyBags(roomId);
    res.json({
      bag: result.bag,
      claimedAmount: result.claimedAmount,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim Lucky Bag.' });
  }
});

// Room PK Battles (live synchronized gift battles)
app.get('/api/rooms/:id/pk', requireAuth, (req: AuthenticatedRequest, res) => {
  const roomId = String(req.params.id || '');
  res.json({ pkBattle: getActiveRoomPkBattle(roomId) || getLatestRoomPkBattle(roomId) });
});

app.post('/api/rooms/:id/pk/start', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  if (!canEditRoomSettings(actor, roomRow)) {
    return res.status(403).json({ error: 'Only the room owner or admins can start a PK Battle.' });
  }
  const leftUserId = typeof req.body?.leftUserId === 'string' ? req.body.leftUserId.trim() : '';
  const rightUserId = typeof req.body?.rightUserId === 'string' ? req.body.rightUserId.trim() : '';
  if (!leftUserId || !rightUserId || leftUserId === rightUserId) {
    return res.status(400).json({ error: 'Choose two different contestants for PK Battle.' });
  }
  const leftUser = getUserById(leftUserId);
  const rightUser = getUserById(rightUserId);
  if (!leftUser || !rightUser) {
    return res.status(404).json({ error: 'One or both PK contestants were not found.' });
  }
  const durationSec = Math.max(30, Math.min(900, Math.floor(Number(req.body?.durationSec) || 180)));
  const title =
    typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim().slice(0, 60)
      : `${leftUser.display_name} vs ${rightUser.display_name}`;
  const now = Date.now();
  const pk = {
    id: `pk_${crypto.randomUUID()}`,
    roomId,
    title,
    status: 'active' as const,
    left: {
      userId: leftUser.id,
      displayName: leftUser.display_name,
      avatarUrl: leftUser.avatar_url || AVATAR_OPTIONS[0].url,
      score: 0,
      supporters: {},
    },
    right: {
      userId: rightUser.id,
      displayName: rightUser.display_name,
      avatarUrl: rightUser.avatar_url || AVATAR_OPTIONS[0].url,
      score: 0,
      supporters: {},
    },
    durationSec,
    startedAt: now,
    endsAt: now + durationSec * 1000,
    winnerSide: null,
    startedById: actor.id,
    startedByName: actor.display_name,
  };
  saveRoomPkBattle(pk);
  broadcastRoomPkUpdate(roomId, pk);
  res.status(201).json({ pkBattle: pk });
});

app.post('/api/rooms/:id/pk/end', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const roomId = String(req.params.id || '');
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  if (!canEditRoomSettings(actor, roomRow)) {
    return res.status(403).json({ error: 'Only the room owner or admins can end a PK Battle.' });
  }
  const activePk = getActiveRoomPkBattle(roomId);
  if (!activePk) return res.status(404).json({ error: 'No active PK Battle in this room.' });
  activePk.status = 'finished';
  activePk.winnerSide =
    activePk.left.score > activePk.right.score
      ? 'left'
      : activePk.right.score > activePk.left.score
        ? 'right'
        : 'draw';
  saveRoomPkBattle(activePk);
  broadcastRoomPkUpdate(roomId, activePk);
  res.json({ pkBattle: activePk });
});

app.post(
  '/api/rooms/:id/cover-upload',
  requireAuth,
  express.raw({ type: ['image/*', 'application/octet-stream'], limit: '8mb' }),
  (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const roomId = String(req.params.id || '');
    const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow | undefined;
    if (!roomRow) {
      return res.status(404).json({ error: 'Room not found.' });
    }
    if (!canEditRoomSettings(user, roomRow)) {
      return res.status(403).json({ error: 'Only the room owner, staff, or admin can change the room cover.' });
    }
    const { filename, mimeType, buffer } = resolveImageUploadPayload(req);
    if (!buffer || buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Upload a valid image up to 8 MB.' });
    }
    const ext = detectImageExt(filename, mimeType);
    if (!ext) {
      return res.status(400).json({ error: 'Only JPG, PNG, WebP, or GIF images are allowed.' });
    }
    const outName = `cover_${roomId.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}${ext}`;
    fs.writeFileSync(path.join(roomCoverDir, outName), buffer);
    const url = `/api/room-covers/${outName}`;
    db.prepare('UPDATE rooms SET cover_url = ? WHERE id = ?').run(url, roomId);
    const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as DbRoomRow;
    res.status(201).json({ url, room: formatDbRoomSummary(updated) });
  }
);

// Create Room
app.post('/api/rooms', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { name, topic, category, maxSeats, isPrivate, passcode, themeId, roomNumber } = req.body ?? {};

  const cleanName = typeof name === 'string' ? name.trim().slice(0, 48) : '';
  const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 120) : 'Open voice, music & games';
  const validCategories: RoomCategory[] = ['Voice & Music', 'Gaming', 'VIP Lounge'];
  const cleanCategory: RoomCategory = validCategories.includes(category) ? category : 'Voice & Music';
  const parsedSeats = typeof maxSeats === 'number' ? Math.floor(maxSeats) : Number(maxSeats);
  const cleanMaxSeats = Number.isFinite(parsedSeats) && parsedSeats >= 4 && parsedSeats <= 30 ? parsedSeats : 8;
  const privateFlag = Boolean(isPrivate);
  const rawPasscode = typeof passcode === 'string' ? passcode.trim() : '';

  const requestedTheme = normalizeRoomThemeId(themeId);
  const requestedThemeItem = DECORATION_CATALOG.find(
    (d) => d.category === 'room_bg' && d.id === requestedTheme
  );
  const unlockedKeys = parseUnlockedDecorations(user);
  const userVipTier: VipTier =
    user.vip_tier === 'svip' ? 'svip' : user.vip_tier === 'vip' ? 'vip' : 'none';
  const cleanThemeId =
    requestedThemeItem && isDecorationUnlockedForUser(requestedThemeItem, unlockedKeys, userVipTier, user.role)
      ? requestedTheme
      : 'velvet_magenta';

  if (cleanName.length < 3) {
    return res.status(400).json({ error: 'Room name must be at least 3 characters.' });
  }
  if (privateFlag && rawPasscode.length < 4) {
    return res.status(400).json({ error: 'Private rooms require a 4+ character passcode.' });
  }

  let cleanRoomNum = generateUniqueRoomNumber();
  if (typeof roomNumber === 'string' && roomNumber.trim()) {
    const trimmed = roomNumber.trim();
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(trimmed)) {
      return res.status(400).json({ error: 'Room ID must be 3 to 24 letters, numbers, underscores, or hyphens.' });
    }
    const exists = db.prepare('SELECT id FROM rooms WHERE LOWER(room_number) = LOWER(?)').get(trimmed);
    if (exists) {
      return res.status(409).json({ error: `Room ID #${trimmed} is already taken.` });
    }
    cleanRoomNum = trimmed;
  }

  const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const passcodeHash = privateFlag ? hashPassword(rawPasscode) : null;

  db.prepare(`
    INSERT INTO rooms (id, room_number, name, topic, category, host_id, host_name, is_private, passcode_hash, max_seats, theme_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(roomId, cleanRoomNum, cleanName, cleanTopic, cleanCategory, user.id, user.display_name, privateFlag ? 1 : 0, passcodeHash, cleanMaxSeats, cleanThemeId, now);

  const summary: RoomSummary = {
    id: roomId,
    roomNumber: cleanRoomNum,
    name: cleanName,
    topic: cleanTopic,
    category: cleanCategory,
    hostId: user.id,
    hostName: user.display_name,
    isPrivate: privateFlag,
    maxSeats: cleanMaxSeats,
    themeId: cleanThemeId,
    customBgUrl: null,
    entryPolicy: { mode: 'open' },
    assignedStaffIds: [],
    activeGame: 'none',
    memberCount: 0,
    speakerCount: 0,
    isPlayingMusic: false,
    currentTrackTitle: null,
    createdAt: now,
  };
  res.status(201).json({ room: summary });
});

// Upload custom gallery wallpaper image for a room (unlimited MB, streamed directly to disk)
app.post(
  '/api/rooms/:id/theme-upload',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id) as DbRoomRow | undefined;
    if (!room) return res.status(404).json({ error: 'Room not found.' });

    const isVip = user.vip_tier === 'vip' || user.vip_tier === 'svip';
    const isPrivileged =
      user.role === 'super_admin' ||
      room.host_id === user.id ||
      canActorManageRoom(user, room.id) ||
      isVip;
    if (!isPrivileged) {
      return res.status(403).json({ error: 'Only Room Host, VIPs, authorized Staff, or Owner can upload a room background.' });
    }

    const contentType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';

    // Keep JSON base64 fallback working without an artificial MB cap
    if (contentType.toLowerCase().includes('application/json')) {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const filename = typeof parsed?.filename === 'string' && parsed.filename.trim() ? parsed.filename : 'room-theme.jpg';
          const mimeType = typeof parsed?.mimeType === 'string' ? parsed.mimeType : '';
          const rawB64 = typeof parsed?.dataBase64 === 'string' ? parsed.dataBase64 : '';
          const cleanB64 = rawB64.includes(',') ? rawB64.split(',').pop() || '' : rawB64;
          const buffer = Buffer.from(cleanB64, 'base64');
          if (!buffer.length) {
            return res.status(400).json({ error: 'Room wallpaper file is empty.' });
          }
          const ext = detectImageExt(filename, mimeType);
          if (!ext) {
            return res.status(400).json({ error: 'Unsupported wallpaper format. Use JPG, PNG, WebP, or GIF.' });
          }
          let customBgUrl = '';
          if (isR2Configured()) {
            try {
              const r2Up = await uploadBufferToR2(buffer, `theme${ext}`, ALLOWED_AVATAR_EXTS[ext] || 'image/jpeg', 'rooms', `themes/${room.id}`);
              customBgUrl = r2Up.url;
            } catch (err) {
              console.warn('R2 room theme upload fallback:', err);
            }
          }
          if (!customBgUrl) {
            const storedName = `${crypto.randomUUID()}${ext}`;
            const resolvedTarget = path.resolve(roomThemeDir, storedName);
            if (!resolvedTarget.startsWith(roomThemeDir + path.sep)) {
              return res.status(400).json({ error: 'Invalid upload path.' });
            }
            fs.writeFileSync(resolvedTarget, buffer);
            customBgUrl = `/api/room-themes/${storedName}`;
          }
          const updatedRoom = updateRoomDetails({ roomId: room.id, customBgUrl });
          updateLiveRoomMeta(updatedRoom);
          logAdminAction(user.id, user.display_name, 'ROOM_BG_UPLOAD', updatedRoom.name, 'Uploaded custom room gallery wallpaper');
          return res.status(201).json({ customBgUrl, room: updatedRoom });
        } catch {
          return res.status(400).json({ error: 'Invalid wallpaper upload payload.' });
        }
      });
      req.on('error', () => {
        if (!res.headersSent) res.status(400).json({ error: 'Upload stream interrupted.' });
      });
      return;
    }

    // Stream raw binary image directly to disk (no RAM limit, no MB cap)
    const rawHeader = Array.isArray(req.headers['x-file-name'])
      ? req.headers['x-file-name'][0]
      : req.headers['x-file-name'];
    let filename = 'room-theme.jpg';
    if (typeof rawHeader === 'string' && rawHeader.trim()) {
      try {
        filename = decodeURIComponent(rawHeader);
      } catch {
        filename = rawHeader;
      }
    }
    const ext = detectImageExt(filename, contentType);
    if (!ext) {
      req.resume();
      return res.status(400).json({ error: 'Unsupported wallpaper format. Use JPG, PNG, WebP, or GIF.' });
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(roomThemeDir, storedName);
    if (!resolvedTarget.startsWith(roomThemeDir + path.sep)) {
      req.resume();
      return res.status(400).json({ error: 'Invalid upload path.' });
    }

    let bytesWritten = 0;
    let finished = false;
    const writeStream = fs.createWriteStream(resolvedTarget);

    const cleanupPartial = () => {
      try {
        if (fs.existsSync(resolvedTarget)) fs.unlinkSync(resolvedTarget);
      } catch {
        // Ignore cleanup failure
      }
    };

    req.on('data', (chunk: Buffer) => {
      bytesWritten += chunk.length;
    });

    req.on('aborted', () => {
      if (finished) return;
      finished = true;
      writeStream.destroy();
      cleanupPartial();
    });

    res.on('close', () => {
      if (!finished && !res.writableEnded) {
        finished = true;
        writeStream.destroy();
        cleanupPartial();
      }
    });

    writeStream.on('error', () => {
      if (finished) return;
      finished = true;
      cleanupPartial();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to save wallpaper file.' });
      }
    });

    writeStream.on('finish', () => {
      if (finished) return;
      finished = true;
      if (bytesWritten === 0) {
        cleanupPartial();
        if (!res.headersSent) {
          res.status(400).json({ error: 'Room wallpaper file is empty.' });
        }
        return;
      }
      const customBgUrl = `/api/room-themes/${storedName}`;
      const updatedRoom = updateRoomDetails({ roomId: room.id, customBgUrl });
      updateLiveRoomMeta(updatedRoom);
      logAdminAction(
        user.id,
        user.display_name,
        'ROOM_BG_UPLOAD',
        updatedRoom.name,
        `Uploaded custom room gallery wallpaper (${(bytesWritten / (1024 * 1024)).toFixed(2)} MB)`
      );
      if (!res.headersSent) {
        res.status(201).json({ customBgUrl, room: updatedRoom });
      }
    });

    req.pipe(writeStream);
  }
);

app.get('/api/room-themes/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const mime = ALLOWED_AVATAR_EXTS[ext];
  if (!mime || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid room wallpaper filename.' });
  }
  const resolved = path.resolve(roomThemeDir, safeName);
  if (!resolved.startsWith(roomThemeDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Room wallpaper not found.' });
  }
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// Edit Room Name, Room ID Number, Topic, Max Seats, Theme, Custom Background
app.patch('/api/control/rooms/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id) as DbRoomRow | undefined;
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const b = req.body ?? {};
  const isVip = actor.vip_tier === 'vip' || actor.vip_tier === 'svip';
  const isModeratorOrOwner =
    actor.role === 'super_admin' ||
    room.host_id === actor.id ||
    canActorManageRoom(actor, room.id);

  const editsRoomIdentity =
    b.name !== undefined ||
    b.roomNumber !== undefined ||
    b.topic !== undefined ||
    b.category !== undefined ||
    b.maxSeats !== undefined;

  if (!isModeratorOrOwner && (editsRoomIdentity || !isVip)) {
    return res.status(403).json({
      error: 'Only Room Owner, authorized Staff, or VIPs can edit lounge themes (Room ID/Name requires Host or Owner).',
    });
  }

  if (typeof b.themeId === 'string' && !isModeratorOrOwner) {
    const reqTheme = normalizeRoomThemeId(b.themeId);
    const themeItem = DECORATION_CATALOG.find((d) => d.category === 'room_bg' && d.id === reqTheme);
    const unlockedKeys = parseUnlockedDecorations(actor);
    const actorVip: VipTier =
      actor.vip_tier === 'svip' ? 'svip' : actor.vip_tier === 'vip' ? 'vip' : 'none';
    if (!themeItem || !isDecorationUnlockedForUser(themeItem, unlockedKeys, actorVip, actor.role)) {
      return res.status(403).json({ error: 'Unlock this room theme in your Wardrobe first.' });
    }
  }

  try {
    const updated = updateRoomDetails({
      roomId: room.id,
      name: isModeratorOrOwner && typeof b.name === 'string' ? b.name : undefined,
      roomNumber:
        isModeratorOrOwner && (typeof b.roomNumber === 'string' || typeof b.roomNumber === 'number')
          ? String(b.roomNumber)
          : undefined,
      topic: isModeratorOrOwner && typeof b.topic === 'string' ? b.topic : undefined,
      category: isModeratorOrOwner ? (b.category as RoomCategory | undefined) : undefined,
      maxSeats: isModeratorOrOwner && b.maxSeats !== undefined ? Number(b.maxSeats) : undefined,
      themeId: typeof b.themeId === 'string' ? b.themeId : undefined,
      customBgUrl: b.customBgUrl === null ? null : typeof b.customBgUrl === 'string' ? b.customBgUrl : undefined,
    });
    updateLiveRoomMeta(updated);
    logAdminAction(
      actor.id,
      actor.display_name,
      'ROOM_UPDATE',
      updated.name,
      `ID #${updated.room_number} · Seats=${updated.max_seats} · Theme=${updated.theme_id}`
    );
    res.json({
      room: {
        id: updated.id,
        roomNumber: updated.room_number || '10251974',
        name: updated.name,
        topic: updated.topic,
        category: updated.category,
        hostId: updated.host_id,
        hostName: updated.host_name,
        isPrivate: Boolean(updated.is_private),
        maxSeats: updated.max_seats,
        themeId: normalizeRoomThemeId(updated.theme_id),
        customBgUrl: updated.custom_bg_url || null,
        entryPolicy: parseRoomEntryPolicy(updated.entry_policy_json),
        assignedStaffIds: parseJsonStringArray(updated.assigned_staff_ids_json),
        ...getRoomLiveStats(updated.id),
        createdAt: updated.created_at,
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update room.' });
  }
});

// Live update room seat count (4..30) by Host, Manager, Admin, BD, or Super Admin
app.patch('/api/rooms/:id/seats', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id) as DbRoomRow | undefined;
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const isPrivileged =
    user.role === 'super_admin' ||
    room.host_id === user.id ||
    canActorManageRoom(user, room.id);
  if (!isPrivileged) {
    return res.status(403).json({ error: 'Only Room Host, authorized Staff, or Owner can resize seats.' });
  }
  const rawSeats = typeof req.body?.maxSeats === 'number' ? Math.floor(req.body.maxSeats) : Number(req.body?.maxSeats);
  if (!Number.isFinite(rawSeats) || rawSeats < 4 || rawSeats > 30) {
    return res.status(400).json({ error: 'Seats must be between 4 and 30.' });
  }
  updateRoomMaxSeats(room.id, rawSeats);
  updateLiveRoomSeats(room.id, rawSeats);
  logAdminAction(user.id, user.display_name, 'ROOM_SEATS', room.name, `Set mic seats to ${rawSeats}`);
  res.json({ maxSeats: rawSeats });
});

// Delete room (Super Admin, Manager/Admin with manage_rooms, or Room Host)
app.delete('/api/rooms/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id) as DbRoomRow | undefined;
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const canDelete =
    user.role === 'super_admin' ||
    room.host_id === user.id ||
    (hasPermission(user, 'manage_rooms') && canActorManageRoom(user, room.id));
  if (!canDelete) {
    return res.status(403).json({ error: 'Only Owner, authorized Room Staff, or the Room Host can close this room.' });
  }
  closeLiveRoom(room.id);
  db.prepare('DELETE FROM rooms WHERE id = ?').run(room.id);
  logAdminAction(user.id, user.display_name, 'ROOM_DELETE', room.name, `Deleted room ${room.id}`);
  res.json({ deleted: true });
});

// Verify private room access
app.post('/api/rooms/:id/verify', requireAuth, (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id) as DbRoomRow | undefined;
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!room.is_private) return res.json({ allowed: true });

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!room.passcode_hash || !verifyPassword(passcode, room.passcode_hash)) {
    return res.status(403).json({ error: 'Incorrect room passcode.' });
  }
  res.json({ allowed: true });
});

// Upload audio file from phone gallery / device for room playback
const musicUploadDir = path.resolve(process.cwd(), 'data/music_uploads');
if (!fs.existsSync(musicUploadDir)) {
  fs.mkdirSync(musicUploadDir, { recursive: true });
}

const ALLOWED_AUDIO_EXTS: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.flac': 'audio/flac',
  '.mp4': 'audio/mp4',
};

app.post(
  '/api/rooms/:id/music-upload',
  requireAuth,
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '25mb' }),
  express.json({ limit: '30mb' }),
  (req: AuthenticatedRequest, res) => {
    const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(req.params.id) as { id: string } | undefined;
    if (!room) return res.status(404).json({ error: 'Room not found' });

    let filename = '';
    let mimeType = '';
    let buffer: Buffer | null = null;

    if (Buffer.isBuffer(req.body)) {
      const headerName = req.headers['x-file-name'];
      const rawHeader = Array.isArray(headerName) ? headerName[0] : headerName;
      try {
        filename = typeof rawHeader === 'string' ? decodeURIComponent(rawHeader) : 'uploaded_track.mp3';
      } catch {
        filename = 'uploaded_track.mp3';
      }
      mimeType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';
      buffer = req.body;
    } else {
      const { filename: bodyName, mimeType: bodyMime, dataBase64 } = req.body ?? {};
      if (typeof bodyName !== 'string' || typeof dataBase64 !== 'string' || !dataBase64) {
        return res.status(400).json({ error: 'Select a valid audio file.' });
      }
      filename = bodyName;
      mimeType = typeof bodyMime === 'string' ? bodyMime : '';
      const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
      try {
        buffer = Buffer.from(cleanB64, 'base64');
      } catch {
        return res.status(400).json({ error: 'Invalid audio file data.' });
      }
    }

    const rawExt = path.extname(filename.trim().toLowerCase());
    const mimeLower = mimeType.toLowerCase();
    let ext = ALLOWED_AUDIO_EXTS[rawExt] ? rawExt : '';
    if (!ext) {
      if (mimeLower.includes('mpeg') || mimeLower.includes('mp3')) ext = '.mp3';
      else if (mimeLower.includes('wav')) ext = '.wav';
      else if (mimeLower.includes('ogg')) ext = '.ogg';
      else if (mimeLower.includes('mp4') || mimeLower.includes('m4a')) ext = '.m4a';
      else if (mimeLower.includes('aac')) ext = '.aac';
      else if (mimeLower.includes('webm')) ext = '.webm';
      else if (mimeLower.includes('flac')) ext = '.flac';
    }
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported audio format. Use MP3, M4A, WAV, AAC, or OGG.' });
    }

    if (!buffer || buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
      return res.status(400).json({ error: 'Audio file must be between 1 byte and 20 MB.' });
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(musicUploadDir, storedName);
    if (!resolvedTarget.startsWith(musicUploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }

    fs.writeFileSync(resolvedTarget, buffer);
    const displayTitle = path.basename(filename, path.extname(filename)).replace(/[_-]+/g, ' ').trim().slice(0, 64) || 'Uploaded Audio';
    res.status(201).json({
      url: `/api/music/${storedName}`,
      title: displayTitle,
    });
  }
);

app.get('/api/music/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const contentType = ALLOWED_AUDIO_EXTS[ext];
  if (!contentType || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid audio track name.' });
  }
  const resolved = path.resolve(musicUploadDir, safeName);
  if (!resolved.startsWith(musicUploadDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Audio track not found.' });
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// YouTube search & video URL metadata lookup
app.get('/api/youtube/search', requireAuth, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  if (!q) {
    return res.status(400).json({ error: 'Type a song or video name to search.' });
  }
  try {
    const results = await searchYouTubeVideos(q);
    res.json({ results });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to search YouTube right now.',
    });
  }
});

app.get('/api/youtube/resolve', requireAuth, async (req, res) => {
  const input = typeof req.query.input === 'string' ? req.query.input.trim() : '';
  const videoId = extractYouTubeVideoId(input);
  if (!videoId) {
    return res.status(400).json({ error: 'Enter a valid YouTube link or 11-character video ID.' });
  }
  const video = await fetchYouTubeOEmbed(videoId);
  res.json({ video });
});

// Custom Video & Category Gifts
const giftMediaDir = path.resolve(process.cwd(), 'data/gift_media');
if (!fs.existsSync(giftMediaDir)) {
  fs.mkdirSync(giftMediaDir, { recursive: true });
}

const ALLOWED_GIFT_MEDIA_EXTS: Record<string, { mime: string; mediaType: 'video' | 'image' }> = {
  '.mp4': { mime: 'video/mp4', mediaType: 'video' },
  '.webm': { mime: 'video/webm', mediaType: 'video' },
  '.mov': { mime: 'video/quicktime', mediaType: 'video' },
  '.m4v': { mime: 'video/mp4', mediaType: 'video' },
  '.gif': { mime: 'image/gif', mediaType: 'image' },
  '.png': { mime: 'image/png', mediaType: 'image' },
  '.jpg': { mime: 'image/jpeg', mediaType: 'image' },
  '.jpeg': { mime: 'image/jpeg', mediaType: 'image' },
  '.webp': { mime: 'image/webp', mediaType: 'image' },
};

app.get('/api/gifts', (_req, res) => {
  res.json(getResolvedGiftCatalog({ includeDisabled: false }));
});

// Owner Full Gift Control (ONLY Owner)
app.get(
  '/api/control/gifts',
  requireAuth,
  requireOwner,
  (_req: AuthenticatedRequest, res) => {
    res.json(getResolvedGiftCatalog({ includeDisabled: true }));
  }
);

app.put(
  '/api/control/gifts/:id',
  requireAuth,
  requireOwner,
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    try {
      const b = req.body ?? {};
      const cleanVideoUrl =
        b.videoUrl === null
          ? null
          : typeof b.videoUrl === 'string' &&
            (b.videoUrl.startsWith('https://') ||
              b.videoUrl.startsWith('http://') ||
              b.videoUrl.startsWith('/api/r2/gifts/') ||
              /^\/api\/gift-media\/[a-zA-Z0-9_\-.]+$/.test(b.videoUrl))
            ? b.videoUrl.trim().slice(0, 2048)
            : undefined;
      const gift = updateGiftAdmin(req.params.id, {
        name: typeof b.name === 'string' ? b.name : undefined,
        cost: b.cost !== undefined ? Number(b.cost) : undefined,
        category: b.category as GiftCategory | undefined,
        description: typeof b.description === 'string' ? b.description : undefined,
        emoji: typeof b.emoji === 'string' ? b.emoji : undefined,
        videoUrl: cleanVideoUrl,
        mediaType: b.mediaType,
        enabled: typeof b.enabled === 'boolean' ? b.enabled : undefined,
      });
      broadcastGiftCatalogUpdate();
      logAdminAction(
        actor.id,
        actor.display_name,
        'GIFT_UPDATE',
        gift.name,
        `Cost=${gift.cost.toLocaleString()} · Enabled=${gift.enabled !== false}`
      );
      res.json({ gift });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update gift.' });
    }
  }
);

// Bulk gift catalog sync into database (Owner only)
app.post(
  '/api/control/gifts/sync-from-cloud',
  requireAuth,
  requireOwner,
  async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const isOwner = isOwnerUser(actor);
    const rawGifts: Array<Record<string, unknown>> = Array.isArray(req.body?.gifts) ? req.body.gifts : [];

    let synced = 0;
    for (const g of rawGifts) {
      if (!g || typeof g.id !== 'string' || typeof g.name !== 'string') continue;
      const safeId = g.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const cleanName = g.name.trim().slice(0, 48);
      if (!safeId || cleanName.length < 2) continue;
      const cleanCat: GiftCategory =
        g.category === 'classic' ||
        g.category === 'cp' ||
        g.category === 'lucky' ||
        g.category === 'exclusive' ||
        g.category === 'vip' ||
        g.category === 'svip'
          ? g.category
          : 'exclusive';
      const cleanCost = Math.min(999_999_999_999, Math.max(1, Math.floor(Number(g.cost) || 100)));
      const cleanEmoji = typeof g.emoji === 'string' && g.emoji.trim() ? g.emoji.trim().slice(0, 12) : '🎁';
      const cleanDesc = typeof g.description === 'string' ? g.description.trim().slice(0, 160) : '';
      const rawUrl = typeof g.videoUrl === 'string' ? g.videoUrl.trim() : '';
      const cleanUrl =
        rawUrl &&
        (rawUrl.startsWith('https://') ||
          rawUrl.startsWith('http://') ||
          rawUrl.startsWith('/api/r2/gifts/') ||
          /^\/api\/gift-media\/[a-zA-Z0-9_\-.]+$/.test(rawUrl))
          ? rawUrl.slice(0, 2048)
          : null;
      const cleanMediaType: 'video' | 'image' | 'emoji' =
        cleanUrl && (g.mediaType === 'video' || g.mediaType === 'image') ? g.mediaType : 'emoji';
      const saved = upsertSyncedGift({
        id: safeId,
        creatorId: typeof g.creatorId === 'string' && g.creatorId ? g.creatorId : actor.id,
        fallbackCreatorId: actor.id,
        creatorName: typeof g.creatorName === 'string' && g.creatorName ? g.creatorName : actor.display_name,
        name: cleanName,
        category: cleanCat,
        cost: cleanCost,
        emoji: cleanEmoji,
        description: cleanDesc,
        videoUrl: cleanUrl,
        mediaType: cleanMediaType,
        enabled: g.enabled !== false,
        isBuiltIn: Boolean(g.isBuiltIn),
      });
      if (saved) synced++;
    }
    if (synced > 0) {
      broadcastGiftCatalogUpdate();
    }
    res.json({ synced, catalog: getResolvedGiftCatalog({ includeDisabled: isOwner }) });
  }
);

// Owner-Only Gift Backup Export & Safe Restore (never deletes newer gifts)
app.get('/api/control/gifts/export', requireAuth, requireOwner, (_req, res) => {
  const catalog = getResolvedGiftCatalog({ includeDisabled: true });
  res.json({
    exportedAt: new Date().toISOString(),
    builtIn: catalog.builtIn,
    custom: catalog.custom,
  });
});

app.post('/api/control/gifts/restore', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const items = Array.isArray(req.body?.gifts) ? req.body.gifts : [];
  let restored = 0;
  for (const g of items) {
    if (!g || typeof g.id !== 'string' || typeof g.name !== 'string') continue;
    const safeId = g.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const cleanName = g.name.trim().slice(0, 48);
    if (!safeId || cleanName.length < 2) continue;
    const cleanCat: GiftCategory =
      g.category === 'classic' ||
      g.category === 'cp' ||
      g.category === 'lucky' ||
      g.category === 'exclusive' ||
      g.category === 'vip' ||
      g.category === 'svip'
        ? g.category
        : 'exclusive';
    const rawUrl = typeof g.videoUrl === 'string' ? g.videoUrl.trim() : '';
    const cleanUrl =
      rawUrl &&
      (rawUrl.startsWith('https://') ||
        rawUrl.startsWith('http://') ||
        /^\/api\/gift-media\/[a-zA-Z0-9_\-.]+$/.test(rawUrl))
        ? rawUrl.slice(0, 2048)
        : null;
    upsertSyncedGift({
      id: safeId,
      creatorId: actor.id,
      creatorName: typeof g.creatorName === 'string' && g.creatorName ? g.creatorName : actor.display_name,
      name: cleanName,
      category: cleanCat,
      cost: Math.min(999_999_999_999, Math.max(1, Math.floor(Number(g.cost) || 100))),
      emoji: typeof g.emoji === 'string' && g.emoji.trim() ? g.emoji.trim().slice(0, 12) : '🎁',
      description: typeof g.description === 'string' ? g.description.trim().slice(0, 160) : '',
      videoUrl: cleanUrl,
      mediaType: cleanUrl && (g.mediaType === 'video' || g.mediaType === 'image') ? g.mediaType : 'emoji',
      enabled: g.enabled !== false,
      isBuiltIn: Boolean(g.isBuiltIn),
    });
    restored++;
  }
  logAdminAction(actor.id, actor.display_name, 'GIFT_RESTORE', 'Gift Catalog', `Restored ${restored} gifts`);
  broadcastGiftCatalogUpdate();
  res.json({ restored, catalog: getResolvedGiftCatalog({ includeDisabled: true }) });
});

// Owner-Only Gift Management Admin Authorization Controls
app.get('/api/control/gift-admins', requireAuth, requireOwner, (_req, res) => {
  const rows = db
    .prepare(
      'SELECT * FROM users WHERE is_banned = 0 ORDER BY CASE WHEN role = \'super_admin\' THEN 0 WHEN role = \'admin\' THEN 1 WHEN role = \'manager\' THEN 2 ELSE 3 END, created_at DESC LIMIT 200'
    )
    .all() as DbUserRow[];
  const admins = rows.map((r) => {
    const profile = mapUserProfile(r);
    return {
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      email: profile.email,
      role: profile.role,
      isOwner: Boolean(profile.isOwner),
      canManageGifts: Boolean(profile.canManageGifts),
      explicitGiftPerm: (profile.permissions || []).includes('manage_games_gifts'),
    };
  });
  res.json({ admins });
});

app.post('/api/control/gift-admins/:userId', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const target = getUserById(req.params.userId);
  if (!target) {
    return res.status(404).json({ error: 'User account not found.' });
  }
  if (isOwnerUser(target)) {
    return res.status(400).json({ error: 'The Owner account always holds permanent gift authority.' });
  }
  const grant = Boolean(req.body?.canManageGifts);
  const currentPerms = parseJsonStringArray(target.permissions_json);
  const nextPerms = grant
    ? Array.from(new Set([...currentPerms, 'manage_games_gifts']))
    : currentPerms.filter((p) => p !== 'manage_games_gifts');

  db.prepare('UPDATE users SET permissions_json = ? WHERE id = ?').run(JSON.stringify(nextPerms), target.id);
  logAdminAction(
    actor.id,
    actor.display_name,
    grant ? 'GIFT_ADMIN_GRANT' : 'GIFT_ADMIN_REVOKE',
    target.display_name,
    grant ? 'Granted gift management permission' : 'Revoked gift management permission'
  );
  pushUserProfileUpdate(target.id);
  const updated = getUserById(target.id)!;
  res.json({ user: mapUserProfile(updated) });
});

app.post(
  '/api/gifts/upload-media',
  requireAuth,
  requireOwner,
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '25mb' }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0 || req.body.length > 20 * 1024 * 1024) {
      return res.status(400).json({ error: 'Gift video or image must be between 1 byte and 20 MB.' });
    }
    const headerName = req.headers['x-file-name'];
    const rawHeader = Array.isArray(headerName) ? headerName[0] : headerName;
    let filename = 'gift_video.mp4';
    try {
      if (typeof rawHeader === 'string' && rawHeader.trim()) filename = decodeURIComponent(rawHeader);
    } catch {
      filename = 'gift_video.mp4';
    }

    const rawExt = path.extname(filename.trim().toLowerCase());
    const mimeLower = (typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '').toLowerCase();
    let ext = ALLOWED_GIFT_MEDIA_EXTS[rawExt] ? rawExt : '';
    if (!ext) {
      if (mimeLower.includes('mp4')) ext = '.mp4';
      else if (mimeLower.includes('webm')) ext = '.webm';
      else if (mimeLower.includes('quicktime')) ext = '.mov';
      else if (mimeLower.includes('gif')) ext = '.gif';
      else if (mimeLower.includes('png')) ext = '.png';
      else if (mimeLower.includes('webp')) ext = '.webp';
      else if (mimeLower.includes('jpeg') || mimeLower.includes('jpg')) ext = '.jpg';
    }
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported gift media format. Use MP4, WebM, MOV, GIF, PNG, or JPG.' });
    }

    const contentType = ALLOWED_GIFT_MEDIA_EXTS[ext].mime;
    const mediaType = ALLOWED_GIFT_MEDIA_EXTS[ext].mediaType;

    // Upload to Cloudflare R2 ('royal-jutt-gifts') first if configured
    try {
      const { isR2Configured, uploadBufferToR2 } = await import('./src/server/r2Storage.ts');
      if (isR2Configured()) {
        const uploaded = await uploadBufferToR2(req.body, filename, contentType, 'gifts', 'gifts');
        return res.status(201).json({ mediaUrl: uploaded.url, mediaType });
      }
    } catch (err) {
      console.warn('Cloudflare R2 upload fallback to local storage:', err);
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(giftMediaDir, storedName);
    if (!resolvedTarget.startsWith(giftMediaDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }
    fs.writeFileSync(resolvedTarget, req.body);
    res.status(201).json({
      mediaUrl: `/api/gift-media/${storedName}`,
      mediaType,
    });
  }
);

app.get('/api/gift-media/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const entry = ALLOWED_GIFT_MEDIA_EXTS[ext];
  if (!entry || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid gift media filename.' });
  }
  const resolved = path.resolve(giftMediaDir, safeName);
  if (!resolved.startsWith(giftMediaDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Gift media not found.' });
  }
  res.setHeader('Content-Type', entry.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

app.get('/api/gifts/inventory', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.json({ items: getUserGiftInventory(user.id) });
});

app.post('/api/gifts/inventory/buy', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const giftId = typeof req.body?.giftId === 'string' ? req.body.giftId.trim() : '';
    const quantity = Math.max(1, Math.min(999, Math.floor(Number(req.body?.quantity) || 1)));
    const catalog = getResolvedGiftCatalog({ includeDisabled: false });
    const allGifts = [...catalog.builtIn, ...catalog.custom];
    const gift = allGifts.find((g) => g.id === giftId);
    if (!gift) {
      return res.status(404).json({ error: 'Gift not found in catalog.' });
    }
    const result = purchaseGiftToInventory({ userId: user.id, gift, quantity });
    pushUserProfileUpdate(user.id);
    res.status(201).json({
      user: mapUserProfile(result.user),
      item: result.item,
      totalCost: result.totalCost,
      items: getUserGiftInventory(user.id),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to purchase gift.' });
  }
});

app.post('/api/gifts', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { name, category, cost, emoji, description, mediaUrl, mediaType } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 48) : '';
  const cleanCategory: GiftCategory =
    category === 'classic' ||
    category === 'cp' ||
    category === 'lucky' ||
    category === 'exclusive' ||
    category === 'vip' ||
    category === 'svip'
      ? category
      : 'exclusive';
  const cleanCost = typeof cost === 'number' ? Math.floor(cost) : Number(cost);
  const cleanEmoji = typeof emoji === 'string' && emoji.trim() ? emoji.trim().slice(0, 12) : '🎬';
  const cleanDesc =
    typeof description === 'string' && description.trim()
      ? description.trim().slice(0, 160)
      : `Created by ${user.display_name}`;
  const rawUrl = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
  const cleanUrl =
    rawUrl &&
    (rawUrl.startsWith('https://') ||
      rawUrl.startsWith('http://') ||
      rawUrl.startsWith('/api/r2/gifts/') ||
      /^\/api\/gift-media\/[a-zA-Z0-9_\-.]+$/.test(rawUrl))
      ? rawUrl.slice(0, 2048)
      : null;
  const cleanMediaType: 'video' | 'image' | 'emoji' =
    cleanUrl && (mediaType === 'video' || mediaType === 'image') ? mediaType : 'emoji';

  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Gift name must be at least 2 characters.' });
  }
  if (!Number.isFinite(cleanCost) || cleanCost < 1 || cleanCost > 999_999_999_999) {
    return res.status(400).json({ error: 'Gift coin cost must be a valid positive number.' });
  }

  const gift = createCustomGift({
    creatorId: user.id,
    creatorName: user.display_name,
    name: cleanName,
    category: cleanCategory,
    cost: cleanCost,
    emoji: cleanEmoji,
    description: cleanDesc,
    videoUrl: cleanUrl,
    mediaType: cleanMediaType,
  });
  logAdminAction(user.id, user.display_name, 'GIFT_CREATE', gift.name, `Cost=${gift.cost.toLocaleString()}`);
  broadcastGiftCatalogUpdate();
  res.status(201).json({ gift });
});

app.delete('/api/gifts/:id', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const giftId = req.params.id;
  const existing = db.prepare('SELECT id, name FROM custom_gifts WHERE id = ?').get(giftId) as
    | { id: string; name: string }
    | undefined;
  db.prepare('DELETE FROM custom_gifts WHERE id = ?').run(giftId);
  const overrides = getGiftOverrides();
  if (overrides[giftId]) {
    delete overrides[giftId];
    saveGiftOverrides(overrides);
  }
  logAdminAction(user.id, user.display_name, 'GIFT_DELETE', existing?.name || giftId, 'Deleted gift');
  broadcastGiftCatalogUpdate();
  res.json({ deleted: true, id: giftId });
});

// Full Control Center: Super Admin Claim & RBAC Management
app.get('/api/control/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim() || '';
  const savedHash = getAppSetting('super_admin_passcode_hash');
  const hasSuperAdmin = countSuperAdmins() > 0;
  res.json({
    role: req.authUser!.role,
    hasSuperAdmin,
    envPasscodeConfigured: envPass.length >= 6,
    hasSavedPasscode: Boolean(savedHash && savedHash.length > 0),
    firstRunAvailable: !envPass && !hasSuperAdmin && !savedHash,
  });
});

app.post('/api/control/claim-super-admin', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6 || passcode.length > 128) {
    return res.status(400).json({ error: 'Master passcode must be at least 6 characters.' });
  }

  const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim() || '';
  const savedHash = getAppSetting('super_admin_passcode_hash');
  const hasSuperAdmin = countSuperAdmins() > 0;

  if (envPass.length >= 6) {
    const a = crypto.createHash('sha256').update(passcode).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Invalid master passcode.' });
    }
  } else if (!hasSuperAdmin && !savedHash) {
    // First-run owner bootstrap: hash and lock chosen master passcode
    setAppSetting('super_admin_passcode_hash', hashPassword(passcode));
  } else if (savedHash && verifyPassword(passcode, savedHash)) {
    // Verified against saved master hash
  } else {
    return res.status(403).json({ error: 'Invalid master passcode.' });
  }

  setUserRole(user.id, 'super_admin');
  logAdminAction(user.id, user.display_name, 'SUPER_ADMIN_CLAIM', user.display_name, 'Claimed Super Admin control');
  pushUserProfileUpdate(user.id);
  const updated = getUserById(user.id)!;
  res.json({ user: mapUserProfile(updated) });
});

app.post(
  '/api/control/change-super-admin-passcode',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const envPass = process.env.SUPER_ADMIN_PASSCODE?.trim() || '';
    if (envPass.length >= 6) {
      return res.status(400).json({
        error: 'Master passcode is locked by SUPER_ADMIN_PASSCODE environment secret. Update it in Secrets settings.',
      });
    }

    const currentRaw = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode : '';
    const currentTrimmed = currentRaw.trim();
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

    if (!currentRaw) {
      return res.status(400).json({ error: 'Enter your current master passcode or account login password.' });
    }
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      return res.status(400).json({ error: 'New master passcode must be between 6 and 128 characters.' });
    }

    const savedHash = getAppSetting('super_admin_passcode_hash');
    const verifiedByMaster = Boolean(savedHash && verifyPassword(currentTrimmed, savedHash));
    const verifiedByAccountPassword = verifyPassword(currentRaw, user.password_hash);

    if (!verifiedByMaster && !verifiedByAccountPassword) {
      return res.status(403).json({ error: 'Current master passcode or account password is incorrect.' });
    }

    setAppSetting('super_admin_passcode_hash', hashPassword(newPasscode));
    logAdminAction(
      user.id,
      user.display_name,
      'SUPER_ADMIN_PASSCODE_CHANGE',
      'Master Access',
      'Updated Super Admin master passcode'
    );

    res.json({ ok: true, hasSavedPasscode: true });
  }
);

app.get(
  '/api/control/dashboard',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const search = typeof req.query.q === 'string' ? req.query.q : '';
    const totals = db.prepare(`
      SELECT
        COUNT(*) as totalUsers,
        COALESCE(SUM(coins), 0) as totalCoins,
        COALESCE(SUM(gifts_received_value), 0) as totalGiftsValue,
        SUM(CASE WHEN role = 'agency' THEN 1 ELSE 0 END) as totalAgencies,
        SUM(CASE WHEN role = 'bd' THEN 1 ELSE 0 END) as totalBds,
        SUM(CASE WHEN role IN ('admin', 'super_admin', 'manager', 'coin_seller') THEN 1 ELSE 0 END) as totalAdmins
      FROM users
    `).get() as {
      totalUsers: number;
      totalCoins: number;
      totalGiftsValue: number;
      totalAgencies: number;
      totalBds: number;
      totalAdmins: number;
    };

    const stats24h = getEconomy24hStats();
    const totalRooms = (db.prepare('SELECT COUNT(*) as cnt FROM rooms').get() as { cnt: number }).cnt;
    const users =
      actor.role === 'agency' || actor.role === 'coin_seller'
        ? []
        : listAllUsersAdmin(search);
    const bdList =
      actor.role === 'super_admin' || actor.role === 'manager' || actor.role === 'admin'
        ? listBdManagers()
        : actor.role === 'bd'
          ? [mapPublicUser(actor)]
          : [];
    const agencyList =
      actor.role === 'super_admin' || actor.role === 'manager' || actor.role === 'admin'
        ? listAgencies()
        : actor.role === 'bd'
          ? listAgencies(actor.id)
          : actor.role === 'agency'
            ? [mapPublicUser(actor)]
            : [];
    const hierarchyHosts =
      actor.role === 'super_admin' || actor.role === 'manager' || actor.role === 'admin'
        ? listAllAssignedHosts()
        : actor.role === 'bd'
          ? listAllHostsForBd(actor.id)
          : actor.role === 'agency'
            ? listAgencyRoster(actor.id)
            : [];
    const agencyRoster =
      actor.role === 'bd'
        ? listAllHostsForBd(actor.id)
        : actor.role === 'agency'
          ? listAgencyRoster(actor.id)
          : [];

    const rooms = (db.prepare('SELECT * FROM rooms ORDER BY created_at DESC').all() as DbRoomRow[]).map((r) => ({
      id: r.id,
      roomNumber: r.room_number || '10251974',
      name: r.name,
      topic: r.topic,
      category: r.category,
      hostId: r.host_id,
      hostName: r.host_name,
      isPrivate: Boolean(r.is_private),
      maxSeats: r.max_seats,
      themeId: normalizeRoomThemeId(r.theme_id),
      customBgUrl: r.custom_bg_url || null,
      entryPolicy: parseRoomEntryPolicy(r.entry_policy_json),
      assignedStaffIds: parseJsonStringArray(r.assigned_staff_ids_json),
      ...getRoomLiveStats(r.id),
      createdAt: r.created_at,
    }));
    const auditLogs =
      actor.role === 'super_admin' || hasPermission(actor, 'view_reports') ? getRecentAuditLogs(60) : [];
    const coinPolicy = getCoinPolicySettings();
    const myCoinQuota = getActorQuotaStatus(actor);
    const recentLedger = listGlobalCoinLedger({ actor, limit: 60 });

    const customRoles = actor.role === 'super_admin' || actor.role === 'manager' ? listCustomRoles() : [];
    const staffList =
      actor.role === 'super_admin' || actor.role === 'manager' || hasPermission(actor, 'manage_assigned_admins')
        ? listStaffMembers(actor)
        : [];
    const customFrames = listCustomFrames(actor.role !== 'super_admin');
    const privilegeGrants =
      actor.role === 'super_admin' || hasPermission(actor, 'assign_approved_frames')
        ? listAllPrivilegeGrants(80)
        : [];
    const coinPackages = listCoinPackages(actor.role !== 'super_admin');
    const coinSales =
      actor.role === 'super_admin' || actor.role === 'coin_seller' || hasPermission(actor, 'sell_coin_packages') || hasPermission(actor, 'view_reports')
        ? listCoinSales(actor, 60)
        : [];
    const pendingRequests =
      actor.role === 'super_admin' || hasPermission(actor, 'approve_coin_requests')
        ? listCoinAdjustmentRequests(50)
        : [];
    const reports =
      actor.role === 'super_admin' || actor.role === 'coin_seller' || hasPermission(actor, 'view_reports')
        ? buildFinancialAndActivityReport(actor)
        : null;

    res.json({
      stats: { ...totals, ...stats24h, totalRooms },
      users,
      bdList,
      agencyList,
      hierarchyHosts,
      agencyRoster,
      rooms,
      auditLogs,
      coinPolicy,
      myCoinQuota,
      recentLedger,
      customRoles,
      staffList,
      customFrames,
      privilegeGrants,
      coinPackages,
      coinSales,
      pendingRequests,
      reports,
    });
  }
);

app.post(
  '/api/control/coin-policy',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const saved = saveCoinPolicySettings(req.body ?? {});
    logAdminAction(
      actor.id,
      actor.display_name,
      'COIN_POLICY_UPDATE',
      'Treasury Policy',
      `Admin ±${saved.adminMaxDelta.toLocaleString()} · Manager ±${saved.managerMaxDelta.toLocaleString()} · Approval > ${saved.sensitiveApprovalThreshold.toLocaleString()}`
    );
    res.json({ coinPolicy: saved });
  }
);

app.get(
  '/api/control/ledger',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const search = typeof req.query.q === 'string' ? req.query.q : '';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const ledger = listGlobalCoinLedger({ actor, search, category, limit: 120 });
    const quota = getActorQuotaStatus(actor);
    const stats24h = getEconomy24hStats();
    res.json({ ledger, quota, stats24h });
  }
);

app.post(
  '/api/control/users/:id/role',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'bd'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const nextRole = req.body?.role as UserRole;
    const allowedRoles: UserRole[] = ['super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency', 'user'];
    if (!allowedRoles.includes(nextRole)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    if (actor.role !== 'super_admin' && nextRole === 'super_admin') {
      return res.status(403).json({ error: 'Security Lock: Only Owner can grant Super Admin privileges.' });
    }

    if (actor.role === 'manager') {
      if (target.role === 'super_admin' || target.role === 'manager') {
        return res.status(403).json({ error: 'Managers cannot modify Owners or other Managers.' });
      }
      if (!hasPermission(actor, 'manage_assigned_admins')) {
        return res.status(403).json({ error: 'Your Manager account lacks Manage Assigned Admins permission.' });
      }
      if (!['admin', 'bd', 'agency', 'user'].includes(nextRole)) {
        return res.status(403).json({ error: 'Managers can only assign Admin, BD, Agency, or Member roles.' });
      }
    } else if (actor.role === 'admin') {
      if (target.role === 'super_admin' || target.role === 'manager' || target.role === 'admin') {
        return res.status(403).json({ error: 'Admins cannot modify Owners, Managers, or other Admins.' });
      }
      if (!['bd', 'agency', 'user'].includes(nextRole)) {
        return res.status(403).json({ error: 'Admins can assign BD, Agency, or Member roles only.' });
      }
    } else if (actor.role === 'bd') {
      if (['super_admin', 'manager', 'admin', 'coin_seller', 'bd'].includes(target.role)) {
        return res.status(403).json({ error: 'BD managers can only manage Agency and Member accounts.' });
      }
      if (!['agency', 'user'].includes(nextRole)) {
        return res.status(403).json({ error: 'BD managers can assign Agency or Member roles only.' });
      }
    }

    if (target.id === actor.id && actor.role === 'super_admin' && nextRole !== 'super_admin' && countSuperAdmins() <= 1) {
      return res.status(400).json({ error: 'Cannot demote the last remaining Super Admin.' });
    }

    setUserRole(target.id, nextRole);
    if (actor.role === 'bd' && nextRole === 'agency') {
      assignAgencyToBd(target.id, actor.id);
    }
    logAdminAction(actor.id, actor.display_name, 'ROLE_UPDATE', target.display_name, `Changed role to ${nextRole}`);
    pushUserProfileUpdate(target.id);
    syncUserAppearanceInRooms(target.id);
    res.json({ user: mapPublicUser(getUserById(target.id)!) });
  }
);

app.post(
  '/api/control/users/:id/vip',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'assign_approved_frames')) {
      return res.status(403).json({ error: 'You do not have permission to assign VIP tiers or frames.' });
    }
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    const nextTier = req.body?.vipTier as VipTier;
    if (!['none', 'vip', 'svip'].includes(nextTier)) {
      return res.status(400).json({ error: 'Invalid VIP tier.' });
    }
    setUserVipTier(target.id, nextTier);
    logAdminAction(actor.id, actor.display_name, 'VIP_UPDATE', target.display_name, `Set VIP tier to ${nextTier.toUpperCase()}`);
    pushUserProfileUpdate(target.id);
    syncUserAppearanceInRooms(target.id);
    res.json({ user: mapPublicUser(getUserById(target.id)!) });
  }
);

app.post(
  '/api/control/users/:id/coins',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'bd', 'agency'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const actorIsOwner = isOwnerUser(actor);
    if (!actorIsOwner && !hasPermission(actor, 'adjust_user_coins') && actor.role !== 'bd' && actor.role !== 'agency') {
      return res.status(403).json({ error: 'You do not have permission to adjust user coins.' });
    }
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const rawDelta = req.body?.delta;
    const rawExact = req.body?.setExactBalance;
    const delta = typeof rawDelta === 'number' ? rawDelta : rawDelta !== undefined ? Number(rawDelta) : undefined;
    const setExactBalance =
      typeof rawExact === 'number' ? rawExact : rawExact !== undefined && rawExact !== null && rawExact !== '' ? Number(rawExact) : undefined;

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 80)
        : actorIsOwner
          ? 'Owner Unlimited Mint'
          : `${actor.role.toUpperCase()} Coin Distribution`;

    // Sensitive adjustment protection: queue for Owner approval when above threshold (never applies to Owner)
    const policy = getCoinPolicySettings();
    if (!actorIsOwner && typeof delta === 'number' && Math.abs(delta) > policy.sensitiveApprovalThreshold) {
      if (target.id === actor.id) {
        return res.status(403).json({ error: 'Security Lock: Staff cannot submit coin requests for their own balance.' });
      }
      const pendingReq = createSensitiveCoinRequest({ requester: actor, target, delta, reason });
      logAdminAction(
        actor.id,
        actor.display_name,
        'COIN_REQUEST_SUBMIT',
        target.display_name,
        `Requested ${delta >= 0 ? '+' : ''}${delta.toLocaleString()} coins for Owner approval`
      );
      return res.json({ pendingApproval: true, request: pendingReq });
    }

    try {
      const result = distributeCoinsWithPolicy({
        actorId: actor.id,
        targetId: req.params.id,
        delta,
        setExactBalance,
        reason,
      });
      logAdminAction(
        actor.id,
        actor.display_name,
        'COINS_ADJUST',
        result.target.display_name,
        `${result.appliedDelta >= 0 ? '+' : ''}${result.appliedDelta.toLocaleString()} coins (${reason})`
      );
      pushUserProfileUpdate(result.target.id);
      if (result.actor.id !== result.target.id) {
        pushUserProfileUpdate(result.actor.id);
      }
      res.json({
        user: mapPublicUser(result.target),
        actorCoins: result.actor.coins,
        quota: result.quota,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Coin distribution failed.';
      const status = message.includes('cannot') || message.includes('limit') || message.includes('quota') || message.includes('only') || message.includes('belongs')
        ? 403
        : 400;
      res.status(status).json({ error: message });
    }
  }
);

app.post(
  '/api/control/coins/distribute',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'bd', 'agency'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const actorIsOwner = isOwnerUser(actor);
    if (!actorIsOwner && !hasPermission(actor, 'adjust_user_coins') && actor.role !== 'bd' && actor.role !== 'agency') {
      return res.status(403).json({ error: 'You do not have permission to transfer coins.' });
    }
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const target = identifier ? getUserByUsernameOrEmail(identifier) || getUserById(identifier) : undefined;
    if (!target) {
      return res.status(404).json({ error: 'Target username or email not found.' });
    }

    const rawDelta = req.body?.delta;
    const rawExact = req.body?.setExactBalance;
    const delta = typeof rawDelta === 'number' ? rawDelta : rawDelta !== undefined && rawDelta !== '' ? Number(rawDelta) : undefined;
    const setExactBalance =
      typeof rawExact === 'number' ? rawExact : rawExact !== undefined && rawExact !== null && rawExact !== '' ? Number(rawExact) : undefined;

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 80)
        : actorIsOwner
          ? 'Owner Unlimited Mint'
          : `${actor.role.toUpperCase()} Treasury Transfer`;

    const policy = getCoinPolicySettings();
    if (!actorIsOwner && typeof delta === 'number' && Math.abs(delta) > policy.sensitiveApprovalThreshold) {
      if (target.id === actor.id) {
        return res.status(403).json({ error: 'Security Lock: Staff cannot submit coin requests for their own balance.' });
      }
      const pendingReq = createSensitiveCoinRequest({ requester: actor, target, delta, reason });
      logAdminAction(
        actor.id,
        actor.display_name,
        'COIN_REQUEST_SUBMIT',
        target.display_name,
        `Requested ${delta >= 0 ? '+' : ''}${delta.toLocaleString()} coins for Owner approval`
      );
      return res.json({ pendingApproval: true, request: pendingReq });
    }

    try {
      const result = distributeCoinsWithPolicy({
        actorId: actor.id,
        targetId: target.id,
        delta,
        setExactBalance,
        reason,
      });
      logAdminAction(
        actor.id,
        actor.display_name,
        'COINS_DISTRIBUTE',
        result.target.display_name,
        `${result.appliedDelta >= 0 ? '+' : ''}${result.appliedDelta.toLocaleString()} coins (${reason})`
      );
      pushUserProfileUpdate(result.target.id);
      if (result.actor.id !== result.target.id) {
        pushUserProfileUpdate(result.actor.id);
      }
      res.json({
        user: mapPublicUser(result.target),
        actorCoins: result.actor.coins,
        quota: result.quota,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Coin distribution failed.';
      const status = message.includes('cannot') || message.includes('limit') || message.includes('quota') || message.includes('only') || message.includes('belongs')
        ? 403
        : 400;
      res.status(status).json({ error: message });
    }
  }
);

app.post(
  '/api/control/coins/distribute-all',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const rawDelta = req.body?.delta;
    const delta = typeof rawDelta === 'number' ? rawDelta : Number(rawDelta);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 80)
        : `Owner Broadcast Gift (+${Number.isFinite(delta) ? Math.floor(delta).toLocaleString() : ''} coins)`;
    try {
      const result = distributeCoinsToAllUsers({
        actorId: actor.id,
        delta,
        reason,
      });
      result.updatedUserIds.forEach(pushUserProfileUpdate);
      logAdminAction(
        actor.id,
        actor.display_name,
        'COINS_BROADCAST_ALL',
        `${result.count} Members`,
        `Credited +${result.appliedDelta.toLocaleString()} coins to every member (Total ${result.totalDistributed.toLocaleString()})`
      );
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Broadcast coin grant failed.' });
    }
  }
);

app.post(
  '/api/control/users/:id/ban',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'manage_users')) {
      return res.status(403).json({ error: 'You do not have permission to suspend or restore users.' });
    }
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.id === actor.id) {
      return res.status(400).json({ error: 'Cannot suspend your own account.' });
    }
    if (target.role === 'super_admin') {
      return res.status(403).json({ error: 'Owner / Super Admin accounts cannot be suspended.' });
    }
    if (actor.role === 'manager' && target.role === 'manager') {
      return res.status(403).json({ error: 'Managers cannot suspend other Managers.' });
    }
    if (actor.role === 'admin' && (target.role === 'manager' || target.role === 'admin')) {
      return res.status(403).json({ error: 'Admins cannot suspend Managers or other Admins.' });
    }

    const banned = Boolean(req.body?.banned);
    setUserBanned(target.id, banned);
    if (banned) {
      disconnectUserSockets(target.id);
    }
    logAdminAction(
      actor.id,
      actor.display_name,
      banned ? 'USER_SUSPEND' : 'USER_UNBAN',
      target.display_name,
      banned ? 'Suspended account' : 'Restored account'
    );
    res.json({ user: mapPublicUser(getUserById(target.id)!) });
  }
);

app.post(
  '/api/control/bd/assign-agency',
  requireAuth,
  requireRole('super_admin', 'admin', 'bd'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const target = identifier ? getUserByUsernameOrEmail(identifier) || getUserById(identifier) : undefined;
    if (!target) return res.status(404).json({ error: 'Agency or member username not found.' });
    if (['super_admin', 'admin', 'bd'].includes(target.role)) {
      return res.status(400).json({ error: 'Cannot assign Super Admin, Admin, or BD accounts as an Agency.' });
    }

    const remove = req.body?.remove === true;
    if (remove) {
      if (actor.role === 'bd' && target.bd_id !== actor.id) {
        return res.status(403).json({ error: 'You can only unassign Agencies supervised by you.' });
      }
      assignAgencyToBd(target.id, null);
      logAdminAction(actor.id, actor.display_name, 'BD_REMOVE_AGENCY', target.display_name, 'Unlinked agency from BD manager');
      pushUserProfileUpdate(target.id);
      return res.json({ user: mapPublicUser(getUserById(target.id)!) });
    }

    const requestedBdId =
      actor.role === 'bd'
        ? actor.id
        : typeof req.body?.bdId === 'string' && req.body.bdId.trim()
          ? req.body.bdId.trim()
          : actor.id;

    const bdUser = getUserById(requestedBdId);
    if (!bdUser || bdUser.role !== 'bd') {
      return res.status(400).json({ error: 'Select a valid BD Manager first.' });
    }

    if (actor.role === 'bd' && target.bd_id && target.bd_id !== actor.id) {
      return res.status(403).json({ error: 'This Agency is already assigned to another BD Manager.' });
    }

    if (target.role === 'user') {
      setUserRole(target.id, 'agency');
      assignHostToAgency(target.id, null);
    }
    assignAgencyToBd(target.id, bdUser.id);
    logAdminAction(
      actor.id,
      actor.display_name,
      'BD_ASSIGN_AGENCY',
      target.display_name,
      `Assigned Agency under BD ${bdUser.display_name}`
    );
    pushUserProfileUpdate(target.id);
    res.json({ user: mapPublicUser(getUserById(target.id)!) });
  }
);

app.post(
  '/api/control/agency/assign',
  requireAuth,
  requireRole('super_admin', 'admin', 'bd', 'agency'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const target = identifier ? getUserByUsernameOrEmail(identifier) || getUserById(identifier) : undefined;
    if (!target) return res.status(404).json({ error: 'Member username not found.' });

    const remove = req.body?.remove === true;
    if (remove) {
      if (actor.role === 'agency' && target.agency_id !== actor.id) {
        return res.status(403).json({ error: 'You can only remove Hosts from your own Agency roster.' });
      }
      if (actor.role === 'bd') {
        const targetAgency = target.agency_id ? getUserById(target.agency_id) : undefined;
        if (target.bd_id !== actor.id && targetAgency?.bd_id !== actor.id) {
          return res.status(403).json({ error: 'You can only remove Hosts belonging to your Agencies.' });
        }
      }
      assignHostToAgency(target.id, null);
      logAdminAction(actor.id, actor.display_name, 'AGENCY_REMOVE_HOST', target.display_name, 'Removed host from agency');
      pushUserProfileUpdate(target.id);
      return res.json({ user: mapPublicUser(getUserById(target.id)!) });
    }

    if (target.role !== 'user') {
      return res.status(400).json({ error: 'Only Member accounts can be assigned as Agency Hosts.' });
    }

    const chosenAgencyId =
      actor.role === 'agency'
        ? actor.id
        : typeof req.body?.agencyId === 'string' && req.body.agencyId.trim()
          ? req.body.agencyId.trim()
          : '';

    const agencyUser = chosenAgencyId ? getUserById(chosenAgencyId) : undefined;
    if (!agencyUser || (agencyUser.role !== 'agency' && actor.role !== 'super_admin' && actor.role !== 'admin')) {
      return res.status(400).json({ error: 'Select a valid Agency account to assign this Host.' });
    }
    const finalAgencyId = agencyUser ? agencyUser.id : actor.id;

    if (actor.role === 'bd') {
      if (!agencyUser || agencyUser.role !== 'agency' || agencyUser.bd_id !== actor.id) {
        return res.status(403).json({ error: 'BD managers can only assign Hosts to Agencies they supervise.' });
      }
    }
    if (actor.role === 'agency' && target.agency_id && target.agency_id !== actor.id) {
      return res.status(403).json({ error: 'This Host is already assigned to another Agency.' });
    }

    assignHostToAgency(target.id, finalAgencyId);
    const agencyLabel = agencyUser ? agencyUser.display_name : actor.display_name;
    logAdminAction(
      actor.id,
      actor.display_name,
      'AGENCY_ADD_HOST',
      target.display_name,
      `Assigned to agency ${agencyLabel}`
    );
    pushUserProfileUpdate(target.id);
    res.json({ user: mapPublicUser(getUserById(target.id)!) });
  }
);

// Rankings
app.get('/api/rankings', (_req, res) => {
  const byCoins = (db.prepare('SELECT * FROM users ORDER BY coins DESC, xp DESC LIMIT 25').all() as DbUserRow[]).map(mapPublicUser);
  const byGifts = (db.prepare('SELECT * FROM users ORDER BY gifts_received_value DESC, coins DESC LIMIT 25').all() as DbUserRow[]).map(mapPublicUser);
  const byWins = (db.prepare('SELECT * FROM users ORDER BY wins DESC, xp DESC LIMIT 25').all() as DbUserRow[]).map(mapPublicUser);

  const recentGifts = db.prepare(`
    SELECT gt.id, s.display_name as senderName, r.display_name as receiverName, gt.gift_name as giftName, gt.coin_cost as coinCost, gt.created_at as createdAt
    FROM gift_transactions gt
    JOIN users s ON s.id = gt.sender_id
    JOIN users r ON r.id = gt.receiver_id
    ORDER BY gt.created_at DESC
    LIMIT 15
  `).all();

  res.json({ byCoins, byGifts, byWins, recentGifts });
});

function parsePeriodCutoff(raw: unknown): { period: 'day' | 'week' | 'month'; cutoffIso: string } {
  const s = String(raw || 'day');
  const period: 'day' | 'week' | 'month' =
    s === 'week' ? 'week' : s === 'month' ? 'month' : 'day';
  const nowMs = Date.now();
  const cutoffIso =
    period === 'day'
      ? new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()
      : period === 'week'
        ? new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
        : new Date(nowMs - 30 * 24 * 60 * 60 * 1000).toISOString();
  return { period, cutoffIso };
}

const VALID_FAMILY_EMBLEMS = new Set(['crown', 'flame', 'shield', 'star', 'diamond', 'swords']);

// Top individual gifters by Day | Week | Month
app.get('/api/rankings/gifters', (req, res) => {
  const { period, cutoffIso } = parsePeriodCutoff(req.query.period);
  const rows = db
    .prepare(
      `SELECT g.sender_id,
              SUM(g.coin_cost) AS total_coins,
              COUNT(*) AS gift_count,
              u.username,
              u.display_name,
              u.avatar_url,
              u.vip_tier,
              f.name AS family_name,
              f.tag AS family_tag
       FROM gift_transactions g
       JOIN users u ON u.id = g.sender_id
       LEFT JOIN family_members fm ON fm.user_id = g.sender_id
       LEFT JOIN families f ON f.id = fm.family_id
       WHERE g.created_at >= ?
       GROUP BY g.sender_id
       ORDER BY total_coins DESC, gift_count DESC
       LIMIT 50`
    )
    .all(cutoffIso) as Array<{
    sender_id: string;
    total_coins: number;
    gift_count: number;
    username: string;
    display_name: string;
    avatar_url: string;
    vip_tier: string;
    family_name: string | null;
    family_tag: string | null;
  }>;

  const gifters = rows.map((r, i) => ({
    rank: i + 1,
    userId: r.sender_id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: r.avatar_url,
    vipTier: normalizeVipTier(r.vip_tier),
    totalCoins: Number(r.total_coins) || 0,
    giftCount: Number(r.gift_count) || 0,
    familyName: r.family_name || null,
    familyTag: r.family_tag || null,
  }));

  res.json({ period, gifters });
});

// List & rank Families by gifted coins (Day | Week | Month) — public browse, optional auth for membership status
app.get('/api/families', (req, res) => {
  const { period, cutoffIso } = parsePeriodCutoff(req.query.period);
  const q = String(req.query.q || '').trim().toLowerCase();

  const { token } = extractTokenFromRequest(req);
  const payload = token ? verifySessionToken(token) : null;
  const callerId = payload?.uid || null;

  let myFamilyId: string | null = null;
  let myRole: 'owner' | 'member' | null = null;
  if (callerId) {
    const m = db
      .prepare('SELECT family_id, role FROM family_members WHERE user_id = ?')
      .get(callerId) as { family_id: string; role: string } | undefined;
    if (m) {
      myFamilyId = m.family_id;
      myRole = m.role === 'owner' ? 'owner' : 'member';
    }
  }

  const rows = db
    .prepare(
      `SELECT f.id,
              f.name,
              f.tag,
              f.description,
              f.emblem,
              f.owner_id,
              f.created_at,
              COALESCE(o.display_name, 'Founder') AS owner_name,
              (SELECT COUNT(*) FROM family_members fm2 WHERE fm2.family_id = f.id) AS member_count,
              COALESCE((
                SELECT SUM(g.coin_cost)
                FROM family_members fm3
                JOIN gift_transactions g ON g.sender_id = fm3.user_id
                WHERE fm3.family_id = f.id AND g.created_at >= ?
              ), 0) AS gift_coins
       FROM families f
       LEFT JOIN users o ON o.id = f.owner_id
       ORDER BY gift_coins DESC, member_count DESC, f.created_at ASC`
    )
    .all(cutoffIso) as Array<{
    id: string;
    name: string;
    tag: string;
    description: string;
    emblem: string;
    owner_id: string;
    created_at: string;
    owner_name: string;
    member_count: number;
    gift_coins: number;
  }>;

  const ranked = rows.map((r, i) => ({
    id: r.id,
    name: r.name,
    tag: r.tag || '',
    description: r.description || '',
    emblem: VALID_FAMILY_EMBLEMS.has(r.emblem) ? r.emblem : 'crown',
    ownerId: r.owner_id,
    ownerName: r.owner_name,
    memberCount: Number(r.member_count) || 0,
    giftCoins: Number(r.gift_coins) || 0,
    rank: i + 1,
    isMember: myFamilyId === r.id,
    myRole: myFamilyId === r.id ? myRole : null,
    createdAt: r.created_at,
  }));

  const families = q
    ? ranked.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.tag.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.ownerName.toLowerCase().includes(q)
      )
    : ranked;

  res.json({ period, families, myFamilyId });
});

// Create a Family — open to EVERY signed-in user
app.post('/api/families', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const rawName = String(req.body?.name || '').trim();
  const rawTag = String(req.body?.tag || '').trim().toUpperCase();
  const rawDesc = String(req.body?.description || '').trim();
  const rawEmblem = String(req.body?.emblem || 'crown').trim().toLowerCase();

  if (rawName.length < 2 || rawName.length > 36) {
    return res.status(400).json({ error: 'Family name must be between 2 and 36 characters.' });
  }
  if (rawTag.length > 6) {
    return res.status(400).json({ error: 'Family tag must be 6 characters or fewer.' });
  }
  if (rawDesc.length > 200) {
    return res.status(400).json({ error: 'Description must be 200 characters or fewer.' });
  }
  const dup = db
    .prepare('SELECT id FROM families WHERE LOWER(name) = LOWER(?)')
    .get(rawName) as { id: string } | undefined;
  if (dup) {
    return res.status(409).json({ error: 'A family with this name already exists.' });
  }

  const emblem = VALID_FAMILY_EMBLEMS.has(rawEmblem) ? rawEmblem : 'crown';
  const id = `fam-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    // If creator was previously in another family, leave it cleanly first
    const prev = db
      .prepare('SELECT family_id, role FROM family_members WHERE user_id = ?')
      .get(user.id) as { family_id: string; role: string } | undefined;
    if (prev) {
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(user.id);
      const nextMember = db
        .prepare('SELECT user_id FROM family_members WHERE family_id = ? ORDER BY joined_at ASC LIMIT 1')
        .get(prev.family_id) as { user_id: string } | undefined;
      if (!nextMember) {
        db.prepare('DELETE FROM families WHERE id = ?').run(prev.family_id);
      } else if (prev.role === 'owner') {
        db.prepare("UPDATE family_members SET role = 'owner' WHERE family_id = ? AND user_id = ?").run(
          prev.family_id,
          nextMember.user_id
        );
        db.prepare('UPDATE families SET owner_id = ? WHERE id = ?').run(nextMember.user_id, prev.family_id);
      }
    }

    db.prepare(
      'INSERT INTO families (id, name, tag, description, emblem, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, rawName, rawTag, rawDesc, emblem, user.id, now);
    db.prepare(
      'INSERT INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    ).run(id, user.id, 'owner', now);
  });
  tx();

  res.status(201).json({
    family: {
      id,
      name: rawName,
      tag: rawTag,
      description: rawDesc,
      emblem,
      ownerId: user.id,
      ownerName: user.display_name,
      memberCount: 1,
      giftCoins: 0,
      rank: 0,
      isMember: true,
      myRole: 'owner',
      createdAt: now,
    },
  });
});

// Join a Family — open to EVERY signed-in user
app.post('/api/families/:id/join', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const familyId = String(req.params.id || '').trim();
  const fam = db.prepare('SELECT id, name FROM families WHERE id = ?').get(familyId) as
    | { id: string; name: string }
    | undefined;
  if (!fam) {
    return res.status(404).json({ error: 'Family not found.' });
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    const prev = db
      .prepare('SELECT family_id, role FROM family_members WHERE user_id = ?')
      .get(user.id) as { family_id: string; role: string } | undefined;
    if (prev && prev.family_id === familyId) {
      return;
    }
    if (prev) {
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(user.id);
      const nextMember = db
        .prepare('SELECT user_id FROM family_members WHERE family_id = ? ORDER BY joined_at ASC LIMIT 1')
        .get(prev.family_id) as { user_id: string } | undefined;
      if (!nextMember) {
        db.prepare('DELETE FROM families WHERE id = ?').run(prev.family_id);
      } else if (prev.role === 'owner') {
        db.prepare("UPDATE family_members SET role = 'owner' WHERE family_id = ? AND user_id = ?").run(
          prev.family_id,
          nextMember.user_id
        );
        db.prepare('UPDATE families SET owner_id = ? WHERE id = ?').run(nextMember.user_id, prev.family_id);
      }
    }
    db.prepare(
      'INSERT INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    ).run(familyId, user.id, 'member', now);
  });
  tx();

  res.json({ ok: true, familyId, familyName: fam.name });
});

// Leave a Family
app.post('/api/families/:id/leave', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const familyId = String(req.params.id || '').trim();
  const membership = db
    .prepare('SELECT family_id, role FROM family_members WHERE family_id = ? AND user_id = ?')
    .get(familyId, user.id) as { family_id: string; role: string } | undefined;
  if (!membership) {
    return res.status(404).json({ error: 'You are not a member of this family.' });
  }

  let deletedFamily = false;
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').run(familyId, user.id);
    const nextMember = db
      .prepare('SELECT user_id FROM family_members WHERE family_id = ? ORDER BY joined_at ASC LIMIT 1')
      .get(familyId) as { user_id: string } | undefined;
    if (!nextMember) {
      db.prepare('DELETE FROM families WHERE id = ?').run(familyId);
      deletedFamily = true;
    } else if (membership.role === 'owner') {
      db.prepare("UPDATE family_members SET role = 'owner' WHERE family_id = ? AND user_id = ?").run(
        familyId,
        nextMember.user_id
      );
      db.prepare('UPDATE families SET owner_id = ? WHERE id = ?').run(nextMember.user_id, familyId);
    }
  });
  tx();

  res.json({ ok: true, deletedFamily });
});

// Get Family detail + ranked member list for Day | Week | Month
app.get('/api/families/:id/members', (req, res) => {
  const familyId = String(req.params.id || '').trim();
  const { period, cutoffIso } = parsePeriodCutoff(req.query.period);

  const { token } = extractTokenFromRequest(req);
  const payload = token ? verifySessionToken(token) : null;
  const callerId = payload?.uid || null;

  const fam = db
    .prepare(
      `SELECT f.id, f.name, f.tag, f.description, f.emblem, f.owner_id, f.created_at,
              COALESCE(o.display_name, 'Founder') AS owner_name
       FROM families f
       LEFT JOIN users o ON o.id = f.owner_id
       WHERE f.id = ?`
    )
    .get(familyId) as
    | {
        id: string;
        name: string;
        tag: string;
        description: string;
        emblem: string;
        owner_id: string;
        created_at: string;
        owner_name: string;
      }
    | undefined;
  if (!fam) {
    return res.status(404).json({ error: 'Family not found.' });
  }

  const memberRows = db
    .prepare(
      `SELECT fm.user_id,
              fm.role,
              fm.joined_at,
              u.username,
              u.display_name,
              u.avatar_url,
              u.vip_tier,
              COALESCE((
                SELECT SUM(g.coin_cost) FROM gift_transactions g
                WHERE g.sender_id = fm.user_id AND g.created_at >= ?
              ), 0) AS gift_coins,
              COALESCE((
                SELECT COUNT(*) FROM gift_transactions g
                WHERE g.sender_id = fm.user_id AND g.created_at >= ?
              ), 0) AS gift_count
       FROM family_members fm
       JOIN users u ON u.id = fm.user_id
       WHERE fm.family_id = ?
       ORDER BY gift_coins DESC, CASE WHEN fm.role = 'owner' THEN 0 ELSE 1 END, fm.joined_at ASC`
    )
    .all(cutoffIso, cutoffIso, familyId) as Array<{
    user_id: string;
    role: string;
    joined_at: string;
    username: string;
    display_name: string;
    avatar_url: string;
    vip_tier: string;
    gift_coins: number;
    gift_count: number;
  }>;

  const members = memberRows.map((m) => ({
    userId: m.user_id,
    username: m.username,
    displayName: m.display_name,
    avatarUrl: m.avatar_url,
    role: m.role === 'owner' ? 'owner' : 'member',
    vipTier: normalizeVipTier(m.vip_tier),
    giftCoins: Number(m.gift_coins) || 0,
    giftCount: Number(m.gift_count) || 0,
    joinedAt: m.joined_at,
  }));

  const myMembership = callerId ? members.find((m) => m.userId === callerId) : undefined;
  const giftCoins = members.reduce((sum, m) => sum + m.giftCoins, 0);

  res.json({
    period,
    family: {
      id: fam.id,
      name: fam.name,
      tag: fam.tag || '',
      description: fam.description || '',
      emblem: VALID_FAMILY_EMBLEMS.has(fam.emblem) ? fam.emblem : 'crown',
      ownerId: fam.owner_id,
      ownerName: fam.owner_name,
      memberCount: members.length,
      giftCoins,
      rank: 0,
      isMember: Boolean(myMembership),
      myRole: myMembership?.role || null,
      createdAt: fam.created_at,
    },
    members,
  });
});

// ---------------------------------------------------------------------------
// CP, Brother & Sister Bonding Hub (Every user can bind using 1,000,000 coins)
// ---------------------------------------------------------------------------
const BOND_BIND_COST_COINS = 1_000_000;
const VALID_BOND_TYPES = new Set(['cp', 'brother', 'sister']);

const BOND_MILESTONES: Record<'cp' | 'brother' | 'sister', Array<{
  tierCoins: number;
  label: string;
  bonusCoins: number;
  rewards: Array<{ id: string; name: string; subtitle: string; imageUrl: string }>;
}>> = {
  cp: [
    {
      tierCoins: 10_000_000,
      label: '10M',
      bonusCoins: 1_500_000,
      rewards: [
        { id: 'cp_ring', name: 'Aurora Couple Ring', subtitle: '7-Day Glow Badge', imageUrl: '/src/assets/images/cp_aurora_palace_1797471063932.jpg' },
        { id: 'cp_frame', name: 'Rose Garden Frame', subtitle: '+1.5M Bonus Coins', imageUrl: '/src/assets/images/cp_rose_garden_1797471065546.jpg' },
      ],
    },
    {
      tierCoins: 50_000_000,
      label: '50M',
      bonusCoins: 8_000_000,
      rewards: [
        { id: 'cp_palace', name: 'Cloud Kingdom Show', subtitle: 'Luxury Entry FX', imageUrl: '/src/assets/images/cp_cloud_kingdom_1797471065994.jpg' },
        { id: 'cp_whale', name: 'Crescent Whale Ride', subtitle: '+8M Bonus Coins', imageUrl: '/src/assets/images/cp_crescent_whale_1797471064180.jpg' },
      ],
    },
  ],
  brother: [
    {
      tierCoins: 10_000_000,
      label: '10M',
      bonusCoins: 1_500_000,
      rewards: [
        { id: 'bro_band', name: 'Royal Oath Band', subtitle: 'Brotherhood Emblem', imageUrl: '/src/assets/images/card_family_icon_1797640175564.jpg' },
        { id: 'bro_ring', name: 'Sapphire Crest Ring', subtitle: '+1.5M Bonus Coins', imageUrl: '/src/assets/images/gift_imperial_crown_1797175836934.jpg' },
      ],
    },
    {
      tierCoins: 50_000_000,
      label: '50M',
      bonusCoins: 8_000_000,
      rewards: [
        { id: 'bro_dragon', name: 'Golden Dragon Aura', subtitle: 'Room Entry Ride', imageUrl: '/src/assets/images/dragon_tiger_icon_1797604840134.jpg' },
        { id: 'bro_car', name: 'Imperial Racer Ride', subtitle: '+8M Bonus Coins', imageUrl: '/src/assets/images/svip_banner_gold_1797640177320.jpg' },
      ],
    },
  ],
  sister: [
    {
      tierCoins: 10_000_000,
      label: '10M',
      bonusCoins: 1_500_000,
      rewards: [
        { id: 'sis_frame', name: 'Pearl Blossom Frame', subtitle: 'Sisterhood Glow', imageUrl: '/src/assets/images/cp_pearl_seashell_1797471064306.jpg' },
        { id: 'sis_halo', name: 'Starlight Halo Frame', subtitle: '+1.5M Bonus Coins', imageUrl: '/src/assets/images/cp_lantern_gala_1797471065612.jpg' },
      ],
    },
    {
      tierCoins: 50_000_000,
      label: '50M',
      bonusCoins: 8_000_000,
      rewards: [
        { id: 'sis_cloud', name: 'Velvet Star Entry', subtitle: 'VIP Entry FX', imageUrl: '/src/assets/images/vip_banner_purple_1797640176913.jpg' },
        { id: 'sis_gala', name: 'Lantern Gala Ride', subtitle: '+8M Bonus Coins', imageUrl: '/src/assets/images/card_cp_icon_1797640178158.jpg' },
      ],
    },
  ],
};

function getNextBondSeasonEndIso(): string {
  const now = new Date();
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
  return nextMonth.toISOString();
}

function getBondGiftTotal(userA: string, userB: string, sinceIso: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(coin_cost), 0) AS total
       FROM gift_transactions
       WHERE created_at >= ?
         AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))`
    )
    .get(sinceIso, userA, userB, userB, userA) as { total: number } | undefined;
  return Number(row?.total || 0);
}

app.get('/api/bonds', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const q = String(req.query.q || '').trim().toLowerCase();

  const bondRows = db
    .prepare(
      `SELECT b.id, b.bond_type, b.slot_number, b.creator_id, b.partner_id, b.cost_coins, b.created_at,
              u.id AS p_id, u.username AS p_username, u.display_name AS p_display_name,
              u.avatar_url AS p_avatar_url, u.vip_tier AS p_vip_tier
       FROM social_bonds b
       JOIN users u ON u.id = CASE WHEN b.creator_id = ? THEN b.partner_id ELSE b.creator_id END
       WHERE b.creator_id = ? OR b.partner_id = ?
       ORDER BY b.created_at DESC`
    )
    .all(me.id, me.id, me.id) as Array<{
    id: string;
    bond_type: 'cp' | 'brother' | 'sister';
    slot_number: 1 | 2 | 3;
    creator_id: string;
    partner_id: string;
    cost_coins: number;
    created_at: string;
    p_id: string;
    p_username: string;
    p_display_name: string;
    p_avatar_url: string;
    p_vip_tier: string;
  }>;

  const claimsStmt = db.prepare(
    'SELECT tier_coins FROM bond_milestone_claims WHERE bond_id = ? AND user_id = ?'
  );

  const bonds = bondRows.map((b) => {
    const giftTotal = getBondGiftTotal(b.creator_id, b.partner_id, b.created_at);
    const claimedTiers = (
      claimsStmt.all(b.id, me.id) as Array<{ tier_coins: number }>
    ).map((c) => Number(c.tier_coins));
    return {
      id: b.id,
      bondType: b.bond_type,
      slotNumber: Number(b.slot_number) as 1 | 2 | 3,
      creatorId: b.creator_id,
      partnerId: b.partner_id,
      partner: {
        id: b.p_id,
        username: b.p_username,
        displayName: b.p_display_name,
        avatarUrl: b.p_avatar_url,
        vipTier: normalizeVipTier(b.p_vip_tier),
      },
      costCoins: Number(b.cost_coins) || BOND_BIND_COST_COINS,
      giftTotal,
      claimedTiers,
      isInitiator: b.creator_id === me.id,
      createdAt: b.created_at,
    };
  });

  const candidateRows = (
    q
      ? db
          .prepare(
            `SELECT id, username, display_name, avatar_url, vip_tier
             FROM users
             WHERE id != ? AND is_banned = 0
               AND (LOWER(display_name) LIKE ? OR LOWER(username) LIKE ?)
             ORDER BY vip_tier != 'none' DESC, xp DESC, display_name ASC
             LIMIT 40`
          )
          .all(me.id, `%${q}%`, `%${q}%`)
      : db
          .prepare(
            `SELECT id, username, display_name, avatar_url, vip_tier
             FROM users
             WHERE id != ? AND is_banned = 0
             ORDER BY vip_tier != 'none' DESC, xp DESC, display_name ASC
             LIMIT 40`
          )
          .all(me.id)
  ) as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_url: string;
    vip_tier: string;
  }>;

  const recentGiftWins = db
    .prepare(
      `SELECT g.id, u.display_name, u.avatar_url, g.coin_cost, g.gift_name
       FROM gift_transactions g
       JOIN users u ON u.id = g.sender_id
       WHERE g.coin_cost >= 10000
       ORDER BY g.created_at DESC
       LIMIT 6`
    )
    .all() as Array<{
    id: string;
    display_name: string;
    avatar_url: string;
    coin_cost: number;
    gift_name: string;
  }>;

  res.json({
    bindCostCoins: BOND_BIND_COST_COINS,
    seasonEndsAt: getNextBondSeasonEndIso(),
    bonds,
    candidates: candidateRows.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      avatarUrl: u.avatar_url,
      vipTier: normalizeVipTier(u.vip_tier),
    })),
    milestones: BOND_MILESTONES,
    recentWins: recentGiftWins.map((w) => ({
      id: w.id,
      displayName: w.display_name,
      avatarUrl: w.avatar_url,
      amount: Number(w.coin_cost) || 0,
      label: w.gift_name,
    })),
  });
});

// Create / Bind a CP, Brother, or Sister bond — costs 1,000,000 Royal Coins
app.post('/api/bonds', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const bondType = String(req.body?.bondType || '').trim().toLowerCase() as 'cp' | 'brother' | 'sister';
  const slotNumber = Math.floor(Number(req.body?.slotNumber || 1));
  const partnerId = String(req.body?.partnerId || '').trim();

  if (!VALID_BOND_TYPES.has(bondType)) {
    return res.status(400).json({ error: 'Invalid bond type. Choose CP, Brother, or Sister.' });
  }
  if (![1, 2, 3].includes(slotNumber)) {
    return res.status(400).json({ error: 'Slot must be 1, 2, or 3.' });
  }
  if (!partnerId || partnerId === me.id) {
    return res.status(400).json({ error: 'Please select another Royal Jutt member to bind with.' });
  }

  const partner = getUserById(partnerId);
  if (!partner || partner.is_banned) {
    return res.status(404).json({ error: 'Selected partner account was not found.' });
  }

  const now = new Date().toISOString();
  const bondId = `bond-${crypto.randomUUID().slice(0, 10)}`;
  const typeLabel = bondType === 'cp' ? 'CP' : bondType === 'brother' ? 'Brother' : 'Sister';

  let errorResp: { status: number; message: string } | null = null;
  let updatedUserRow = me;

  const tx = db.transaction(() => {
    const existingSlot = db
      .prepare(
        `SELECT id FROM social_bonds
         WHERE creator_id = ? AND bond_type = ? AND slot_number = ?`
      )
      .get(me.id, bondType, slotNumber) as { id: string } | undefined;
    if (existingSlot) {
      errorResp = {
        status: 409,
        message: `${typeLabel}${slotNumber} slot is already bound. Unbind it first to choose a new partner.`,
      };
      return;
    }

    const freshMe = db.prepare('SELECT coins FROM users WHERE id = ?').get(me.id) as
      | { coins: number }
      | undefined;
    if (!freshMe || freshMe.coins < BOND_BIND_COST_COINS) {
      errorResp = {
        status: 400,
        message: `You need ${BOND_BIND_COST_COINS.toLocaleString()} Royal Coins to bind ${typeLabel}${slotNumber}.`,
      };
      return;
    }

    const deduct = db
      .prepare('UPDATE users SET coins = coins - ?, xp = xp + 100 WHERE id = ? AND coins >= ?')
      .run(BOND_BIND_COST_COINS, me.id, BOND_BIND_COST_COINS);
    if (deduct.changes !== 1) {
      errorResp = {
        status: 400,
        message: `Insufficient Royal Coins (requires ${BOND_BIND_COST_COINS.toLocaleString()} coins).`,
      };
      return;
    }

    db.prepare(
      `INSERT INTO coin_transactions (id, user_id, amount, reason, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      `tx-${crypto.randomUUID().slice(0, 10)}`,
      me.id,
      -BOND_BIND_COST_COINS,
      `Created ${typeLabel}${slotNumber} bond with ${partner.display_name}`,
      now
    );

    db.prepare(
      `INSERT INTO social_bonds (id, bond_type, slot_number, creator_id, partner_id, cost_coins, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(bondId, bondType, slotNumber, me.id, partner.id, BOND_BIND_COST_COINS, now);

    const reloaded = getUserById(me.id);
    if (reloaded) updatedUserRow = reloaded;
  });
  tx();

  if (errorResp) {
    const errObj = errorResp as { status: number; message: string };
    return res.status(errObj.status).json({ error: errObj.message });
  }

  pushUserProfileUpdate(me.id);

  res.status(201).json({
    bond: {
      id: bondId,
      bondType,
      slotNumber: slotNumber as 1 | 2 | 3,
      creatorId: me.id,
      partnerId: partner.id,
      partner: {
        id: partner.id,
        username: partner.username,
        displayName: partner.display_name,
        avatarUrl: partner.avatar_url,
        vipTier: normalizeVipTier(partner.vip_tier),
      },
      costCoins: BOND_BIND_COST_COINS,
      giftTotal: 0,
      claimedTiers: [],
      isInitiator: true,
      createdAt: now,
    },
    user: mapUserProfile(updatedUserRow),
  });
});

// Unbind a CP, Brother, or Sister bond slot
app.delete('/api/bonds/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const bondId = String(req.params.id || '').trim();
  const bond = db
    .prepare('SELECT id, creator_id, partner_id FROM social_bonds WHERE id = ?')
    .get(bondId) as { id: string; creator_id: string; partner_id: string } | undefined;
  if (!bond) {
    return res.status(404).json({ error: 'Bond not found.' });
  }
  if (bond.creator_id !== me.id && bond.partner_id !== me.id) {
    return res.status(403).json({ error: 'You can only unbind your own slots.' });
  }
  db.prepare('DELETE FROM social_bonds WHERE id = ?').run(bondId);
  res.json({ ok: true });
});

// Claim a milestone reward (10M or 50M) for a bound slot
app.post('/api/bonds/:id/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const bondId = String(req.params.id || '').trim();
  const tierCoins = Number(req.body?.tierCoins || 0);

  const bond = db
    .prepare(
      'SELECT id, bond_type, slot_number, creator_id, partner_id, created_at FROM social_bonds WHERE id = ?'
    )
    .get(bondId) as
    | {
        id: string;
        bond_type: 'cp' | 'brother' | 'sister';
        slot_number: number;
        creator_id: string;
        partner_id: string;
        created_at: string;
      }
    | undefined;
  if (!bond) {
    return res.status(404).json({ error: 'Bond not found.' });
  }
  if (bond.creator_id !== me.id && bond.partner_id !== me.id) {
    return res.status(403).json({ error: 'Not authorized to claim rewards for this bond.' });
  }

  const def = BOND_MILESTONES[bond.bond_type]?.find((m) => m.tierCoins === tierCoins);
  if (!def) {
    return res.status(400).json({ error: 'Invalid milestone tier.' });
  }

  const giftTotal = getBondGiftTotal(bond.creator_id, bond.partner_id, bond.created_at);
  if (giftTotal < def.tierCoins) {
    return res.status(400).json({
      error: `Send ${(def.tierCoins - giftTotal).toLocaleString()} more gift coins together to unlock the ${def.label} reward.`,
    });
  }

  const now = new Date().toISOString();
  let alreadyClaimed = false;
  let updatedUserRow = me;
  let claimedTiers: number[] = [];

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT 1 FROM bond_milestone_claims WHERE bond_id = ? AND user_id = ? AND tier_coins = ?')
      .get(bondId, me.id, def.tierCoins);
    if (existing) {
      alreadyClaimed = true;
      return;
    }

    db.prepare(
      `INSERT INTO bond_milestone_claims (bond_id, user_id, tier_coins, bonus_coins, claimed_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(bondId, me.id, def.tierCoins, def.bonusCoins, now);

    db.prepare('UPDATE users SET coins = coins + ?, xp = xp + 250 WHERE id = ?').run(
      def.bonusCoins,
      me.id
    );
    db.prepare(
      `INSERT INTO coin_transactions (id, user_id, amount, reason, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      `tx-${crypto.randomUUID().slice(0, 10)}`,
      me.id,
      def.bonusCoins,
      `${bond.bond_type.toUpperCase()} ${def.label} Milestone Reward`,
      now
    );

    claimedTiers = (
      db
        .prepare('SELECT tier_coins FROM bond_milestone_claims WHERE bond_id = ? AND user_id = ?')
        .all(bondId, me.id) as Array<{ tier_coins: number }>
    ).map((r) => Number(r.tier_coins));

    const reloaded = getUserById(me.id);
    if (reloaded) updatedUserRow = reloaded;
  });
  tx();

  if (alreadyClaimed) {
    return res.status(409).json({ error: `You already claimed the ${def.label} reward for this slot.` });
  }

  pushUserProfileUpdate(me.id);
  res.json({
    ok: true,
    bonusCoins: def.bonusCoins,
    user: mapUserProfile(updatedUserRow),
    claimedTiers,
  });
});

// Deduct wager before starting a table/card round
app.post('/api/games/wager', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { gameId, wager } = req.body ?? {};
  const item = GAME_CATALOG.find((g) => g.id === gameId);
  if (!item || !item.wagerOptions) {
    return res.status(400).json({ error: 'Invalid wager game.' });
  }
  const amount = typeof wager === 'number' ? Math.floor(wager) : 0;
  if (!item.wagerOptions.includes(amount)) {
    return res.status(400).json({ error: 'Invalid wager amount.' });
  }
  const freshUser = getUserById(user.id)!;
  if (freshUser.coins < amount) {
    return res.status(400).json({ error: 'Insufficient Royal Coins for this wager.' });
  }
  awardUserCoins(user.id, -amount, `Wager: ${item.name}`);
  const updated = getUserById(user.id)!;
  res.json({ user: mapUserProfile(updated) });
});

// Record game completion & award coins/wins/XP
app.post('/api/games/complete', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { gameId, won, wager, multiplier, summary } = req.body ?? {};
  const item = GAME_CATALOG.find((g) => g.id === gameId);
  if (!item) {
    return res.status(400).json({ error: 'Unknown game ID.' });
  }
  const isWin = Boolean(won);
  const safeWager = typeof wager === 'number' && item.wagerOptions?.includes(wager) ? wager : 0;
  const safeMult = typeof multiplier === 'number' && multiplier >= 0 && multiplier <= 9 ? multiplier : 2;

  let awarded = 0;
  if (isWin) {
    awarded = safeWager > 0 ? Math.round(safeWager * safeMult) : item.rewardCoins;
    const rxp = computeGameRoundXp({ won: true, payout: awarded });
    awardUserCoins(user.id, awarded, `Won ${item.name}`, { xp: rxp.idXp, gameXp: rxp.gameXp, wins: 1 });
  } else if (safeWager > 0 && multiplier === 1) {
    // Push / Tie refund
    awarded = safeWager;
    const rxp = computeGameRoundXp({ won: false });
    awardUserCoins(user.id, awarded, `Push refund: ${item.name}`, { xp: rxp.idXp, gameXp: rxp.gameXp });
  } else {
    const rxp = computeGameRoundXp({ won: false });
    awardUserCoins(user.id, 0, `Played ${item.name}`, { xp: rxp.idXp, gameXp: rxp.gameXp });
  }

  const cleanSummary = typeof summary === 'string' && summary.trim()
    ? summary.trim().slice(0, 120)
    : `${user.display_name} ${isWin ? 'won' : 'played'} ${item.name}`;

  db.prepare('INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    'arena',
    item.id,
    isWin ? user.id : null,
    awarded,
    cleanSummary,
    new Date().toISOString()
  );

  const updated = getUserById(user.id)!;
  res.json({ user: mapUserProfile(updated), awarded });
});

// Fruit Wheel Game APIs
app.get('/api/fruit-wheel/state', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const settings = getFruitWheelSettings();
  const history = listFruitWheelHistory(20);
  const myHistory = listFruitWheelHistory(10, user.id);
  const lastRound = myHistory[0] || null;
  res.json({
    settings,
    history,
    myHistory,
    lastBet: lastRound
      ? {
          watermelon: lastRound.betWatermelon,
          seven: lastRound.betSeven,
          plum: lastRound.betPlum,
        }
      : null,
  });
});

app.post('/api/fruit-wheel/spin', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const bets = req.body?.bets ?? {};
  const bw = Number(bets.watermelon ?? 0);
  const bs = Number(bets.seven ?? 0);
  const bp = Number(bets.plum ?? 0);

  if (!Number.isFinite(bw) || !Number.isFinite(bs) || !Number.isFinite(bp) || bw < 0 || bs < 0 || bp < 0) {
    return res.status(400).json({ error: 'Invalid Fruit Wheel bet amounts.' });
  }

  try {
    const { round, updatedUser } = playFruitWheelRound({
      userId: user.id,
      betWatermelon: bw,
      betSeven: bs,
      betPlum: bp,
    });
    pushUserProfileUpdate(user.id);
    const history = listFruitWheelHistory(20);
    const myHistory = listFruitWheelHistory(10, user.id);
    res.json({
      round,
      user: mapUserProfile(updatedUser),
      history,
      myHistory,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to spin Fruit Wheel.' });
  }
});

// Admin Control: Fruit Wheel Betting History, Game Settings & Daily Rewards
app.get(
  '/api/control/fruit-wheel',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q : '';
    const stats = db.prepare(`
      SELECT
        COUNT(*) as totalSpins,
        COALESCE(SUM(total_bet), 0) as totalWagered,
        COALESCE(SUM(payout), 0) as totalPaidOut
      FROM fruit_wheel_bets
    `).get() as { totalSpins: number; totalWagered: number; totalPaidOut: number };

    res.json({
      settings: getFruitWheelSettings(),
      dailyReward: getDailyRewardSettings(),
      stats,
      bets: listFruitWheelHistory(60, undefined, search),
    });
  }
);

app.put(
  '/api/control/fruit-wheel/settings',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const current = getFruitWheelSettings();
    const b = req.body ?? {};
    const saved = saveFruitWheelSettings({
      enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
      minBet: Number.isFinite(Number(b.minBet)) ? Number(b.minBet) : current.minBet,
      maxBet: Number.isFinite(Number(b.maxBet)) ? Number(b.maxBet) : current.maxBet,
      watermelonMultiplier: Number.isFinite(Number(b.watermelonMultiplier)) ? Number(b.watermelonMultiplier) : current.watermelonMultiplier,
      plumMultiplier: Number.isFinite(Number(b.plumMultiplier)) ? Number(b.plumMultiplier) : current.plumMultiplier,
      sevenMultiplier: Number.isFinite(Number(b.sevenMultiplier)) ? Number(b.sevenMultiplier) : current.sevenMultiplier,
      watermelonWeight: Number.isFinite(Number(b.watermelonWeight)) ? Number(b.watermelonWeight) : current.watermelonWeight,
      plumWeight: Number.isFinite(Number(b.plumWeight)) ? Number(b.plumWeight) : current.plumWeight,
      sevenWeight: Number.isFinite(Number(b.sevenWeight)) ? Number(b.sevenWeight) : current.sevenWeight,
    });
    logAdminAction(
      actor.id,
      actor.display_name,
      'FRUIT_WHEEL_SETTINGS',
      'Fruit Wheel',
      `Enabled=${saved.enabled}, Multipliers W=${saved.watermelonMultiplier}x / 777=${saved.sevenMultiplier}x / P=${saved.plumMultiplier}x`
    );
    res.json({ settings: saved });
  }
);

app.put(
  '/api/control/daily-rewards',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const current = getDailyRewardSettings();
    const b = req.body ?? {};
    const saved = saveDailyRewardSettings({
      enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
      amount: Number.isFinite(Number(b.amount)) ? Number(b.amount) : current.amount,
    });
    logAdminAction(
      actor.id,
      actor.display_name,
      'DAILY_REWARD_CONFIG',
      'Daily Rewards',
      `Enabled=${saved.enabled}, Amount=${saved.amount.toLocaleString()}`
    );
    res.json({ dailyReward: saved });
  }
);

app.post(
  '/api/control/users/:id/reset-daily',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    db.prepare('UPDATE users SET last_daily_bonus_at = NULL WHERE id = ?').run(target.id);
    logAdminAction(actor.id, actor.display_name, 'DAILY_RESET', target.display_name, 'Reset 24h daily reward cooldown');
    pushUserProfileUpdate(target.id);
    res.json({ ok: true });
  }
);

// Jackpot Fruit Slot Game APIs
app.get('/api/jackpot-slot/state', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const settings = getJackpotSlotSettings();
  const history = listJackpotSlotHistory(20);
  const myHistory = listJackpotSlotHistory(12, user.id);
  const todayWin = getUserJackpotTodayWin(user.id);
  const nextRoundNumber = getJackpotSlotNextRoundNumber();
  res.json({
    settings,
    history,
    myHistory,
    todayWin,
    nextRoundNumber,
  });
});

app.post('/api/jackpot-slot/spin', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const betAmount = Number(req.body?.betAmount ?? 0);
  if (!Number.isFinite(betAmount) || betAmount <= 0) {
    return res.status(400).json({ error: 'Invalid bet amount.' });
  }

  try {
    const result = playJackpotSlotRound({ userId: user.id, betAmount });
    pushUserProfileUpdate(user.id);
    const history = listJackpotSlotHistory(20);
    const myHistory = listJackpotSlotHistory(12, user.id);
    res.json({
      round: result.round,
      user: mapUserProfile(result.updatedUser),
      settings: result.settings,
      todayWin: result.todayWin,
      nextRoundNumber: result.round.roundNumber + 1,
      history,
      myHistory,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to spin Jackpot Fruit Slot.' });
  }
});

// Admin Control: Jackpot Fruit Slot Settings & Rounds History
app.get(
  '/api/control/jackpot-slot',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q : '';
    const stats = db.prepare(`
      SELECT
        COUNT(*) as totalSpins,
        COALESCE(SUM(bet_amount), 0) as totalWagered,
        COALESCE(SUM(payout), 0) as totalPaidOut,
        COALESCE(SUM(CASE WHEN jackpot_won > 0 THEN 1 ELSE 0 END), 0) as jackpotHits
      FROM jackpot_slot_rounds
    `).get() as { totalSpins: number; totalWagered: number; totalPaidOut: number; jackpotHits: number };

    res.json({
      settings: getJackpotSlotSettings(),
      dailyReward: getDailyRewardSettings(),
      stats,
      rounds: listJackpotSlotHistory(80, undefined, search),
    });
  }
);

app.put(
  '/api/control/jackpot-slot/settings',
  requireAuth,
  requireRole('super_admin', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const current = getJackpotSlotSettings();
    const b = req.body ?? {};
    const saved = saveJackpotSlotSettings({
      enabled: typeof b.enabled === 'boolean' ? b.enabled : current.enabled,
      minBet: Number.isFinite(Number(b.minBet)) ? Number(b.minBet) : current.minBet,
      maxBet: Number.isFinite(Number(b.maxBet)) ? Number(b.maxBet) : current.maxBet,
      jackpotEnabled: typeof b.jackpotEnabled === 'boolean' ? b.jackpotEnabled : current.jackpotEnabled,
      jackpotBase: Number.isFinite(Number(b.jackpotBase)) ? Number(b.jackpotBase) : current.jackpotBase,
      jackpotPool: Number.isFinite(Number(b.jackpotPool)) ? Number(b.jackpotPool) : current.jackpotPool,
      jackpotContributionPct: Number.isFinite(Number(b.jackpotContributionPct))
        ? Number(b.jackpotContributionPct)
        : current.jackpotContributionPct,
      multipliers: b.multipliers && typeof b.multipliers === 'object' ? { ...current.multipliers, ...b.multipliers } : current.multipliers,
      weights: b.weights && typeof b.weights === 'object' ? { ...current.weights, ...b.weights } : current.weights,
    });
    logAdminAction(
      actor.id,
      actor.display_name,
      'JACKPOT_SLOT_SETTINGS',
      'Jackpot Fruit Slot',
      `Enabled=${saved.enabled}, Limits=${saved.minBet.toLocaleString()}-${saved.maxBet.toLocaleString()}, Jackpot=${saved.jackpotPool.toLocaleString()}`
    );
    res.json({ settings: saved });
  }
);

// HD Multiplayer Game Rooms, Leaderboards & Party Games APIs
app.get('/api/games/rooms', (req, res) => {
  const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : 'all';
  res.json({ rooms: getLiveGameRooms(gameId) });
});

app.get('/api/games/leaderboard', (req, res) => {
  const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : 'all';
  const data = getGameLeaderboard(gameId, 20);
  res.json(data);
});

app.post('/api/games/party/lucky77', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = playLucky77Round({
      userId: req.authUser!.id,
      bets: req.body?.bets ?? {},
    });
    pushUserProfileUpdate(req.authUser!.id);
    res.json({
      dice: result.dice,
      total: result.total,
      totalBet: result.totalBet,
      payout: result.payout,
      netProfit: result.netProfit,
      winningChoices: result.winningChoices,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to roll Lucky 77.' });
  }
});

app.post('/api/games/party/greedyking', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = playGreedyKingRound({
      userId: req.authUser!.id,
      bets: req.body?.bets ?? {},
    });
    pushUserProfileUpdate(req.authUser!.id);
    res.json({
      winningSectorIndex: result.winningSectorIndex,
      winningSectorId: result.winningSectorId,
      winningMultiplier: result.winningMultiplier,
      totalBet: result.totalBet,
      payout: result.payout,
      netProfit: result.netProfit,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to spin Greedy King.' });
  }
});

app.post('/api/games/party/colorcrown', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = playColorCrownRound({
      userId: req.authUser!.id,
      bets: req.body?.bets ?? {},
    });
    pushUserProfileUpdate(req.authUser!.id);
    res.json({
      rolledColors: result.rolledColors,
      totalBet: result.totalBet,
      payout: result.payout,
      netProfit: result.netProfit,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to roll Color Crown.' });
  }
});

app.post('/api/games/party/crash/start', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = startRoyalCrashFlight({
      userId: req.authUser!.id,
      betAmount: Number(req.body?.betAmount ?? 0),
    });
    pushUserProfileUpdate(req.authUser!.id);
    res.json({
      flightId: result.flightId,
      betAmount: result.betAmount,
      crashAt: result.crashAt,
      startedAt: result.startedAt,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to launch Falcon flight.' });
  }
});

app.post('/api/games/party/crash/cashout', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = settleRoyalCrashFlight({
      userId: req.authUser!.id,
      flightId: String(req.body?.flightId ?? ''),
      cashoutMultiplier:
        typeof req.body?.multiplier === 'number' ? req.body.multiplier : Number(req.body?.multiplier),
      crashed: Boolean(req.body?.crashed),
    });
    pushUserProfileUpdate(req.authUser!.id);
    res.json({
      payout: result.payout,
      finalMultiplier: result.finalMultiplier,
      crashAt: result.crashAt,
      user: mapUserProfile(result.updatedUser),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to settle Falcon flight.' });
  }
});

// =========================================================================
// Synchronized 20-Second Auto-Game System (All Royal Jatt Games)
// =========================================================================
app.get('/api/autogames/:gameId', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const state = getAutoGameState(req.params.gameId, req.authUser!.id);
    res.json({ state });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load auto-game state.' });
  }
});

app.post('/api/autogames/:gameId/bet', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const choice = typeof req.body?.choice === 'string' ? req.body.choice : '';
  const amount = Number(req.body?.amount ?? 0);
  const clientRequestId =
    typeof req.body?.clientRequestId === 'string' && req.body.clientRequestId.trim()
      ? req.body.clientRequestId.trim().slice(0, 80)
      : undefined;
  const autoCashout = req.body?.autoCashout !== undefined ? Number(req.body.autoCashout) : undefined;

  try {
    const result = placeAutoGameBet({
      userId: user.id,
      gameId: req.params.gameId,
      choice,
      amount,
      clientRequestId,
      autoCashout,
    });
    pushUserProfileUpdate(user.id);
    const updatedUser = getUserById(user.id)!;
    res.json({
      state: result.state,
      bet: result.bet,
      user: mapUserProfile(updatedUser),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to place bet.';
    const status = message.includes('Duplicate') ? 409 : message.includes('locked') ? 423 : 400;
    res.status(status).json({ error: message });
  }
});

app.get('/api/autogames/:gameId/history', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const history = getAutoGameHistory(req.params.gameId, req.authUser!.id, 40);
    res.json(history);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load game history.' });
  }
});

// =========================================================================
// Advanced Owner Admin Panel: Custom Roles, Staff, Frames, Coin Sales & Reports
// =========================================================================

app.get('/api/control/custom-roles', requireAuth, requireRole('super_admin', 'manager'), (_req, res) => {
  res.json({ customRoles: listCustomRoles() });
});

app.post('/api/control/custom-roles', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const created = createCustomRole({
      name: String(req.body?.name ?? ''),
      baseRole: req.body?.baseRole,
      badgeColor: String(req.body?.badgeColor ?? '#7C3AED'),
      permissions: Array.isArray(req.body?.permissions) ? (req.body.permissions as StaffPermission[]) : [],
      description: typeof req.body?.description === 'string' ? req.body.description : '',
    });
    logAdminAction(req.authUser!.id, req.authUser!.display_name, 'CUSTOM_ROLE_CREATE', created.name, `Created custom role (${created.baseRole})`);
    res.status(201).json({ customRole: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create custom role.' });
  }
});

app.delete('/api/control/custom-roles/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const deleted = deleteCustomRole(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Custom role not found.' });
  logAdminAction(req.authUser!.id, req.authUser!.display_name, 'CUSTOM_ROLE_DELETE', req.params.id, 'Removed custom role');
  res.json({ deleted: true });
});

app.post(
  '/api/control/staff',
  requireAuth,
  requireRole('super_admin', 'manager'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    try {
      const requestedPerms = Array.isArray(req.body?.permissions) ? (req.body.permissions as StaffPermission[]) : undefined;
      if (!isOwnerUser(actor) && requestedPerms?.includes('manage_games_gifts')) {
        return res.status(403).json({ error: 'Only the verified Owner can grant gift management permissions.' });
      }
      const created = createStaffAccount({
        actor,
        username: String(req.body?.username ?? ''),
        displayName: String(req.body?.displayName ?? ''),
        email: String(req.body?.email ?? ''),
        password: String(req.body?.password ?? ''),
        role: req.body?.role,
        customRoleId: typeof req.body?.customRoleId === 'string' && req.body.customRoleId ? req.body.customRoleId : null,
        permissions: requestedPerms,
        assignedRoomIds: Array.isArray(req.body?.assignedRoomIds) ? req.body.assignedRoomIds.map(String) : [],
        managerId: typeof req.body?.managerId === 'string' && req.body.managerId ? req.body.managerId : null,
        commissionRate: typeof req.body?.commissionRate === 'number' ? req.body.commissionRate : Number(req.body?.commissionRate ?? 10),
      });
      logAdminAction(actor.id, actor.display_name, 'STAFF_CREATE', created.displayName, `Created ${created.role} (@${created.username})`);
      res.status(201).json({ staff: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create staff account.';
      res.status(msg.includes('Only') || msg.includes('Managers can') ? 403 : 400).json({ error: msg });
    }
  }
);

app.patch(
  '/api/control/staff/:id',
  requireAuth,
  requireRole('super_admin', 'manager'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    try {
      if (!isOwnerUser(actor) && Array.isArray(req.body?.permissions) && req.body.permissions.includes('manage_games_gifts')) {
        return res.status(403).json({ error: 'Only the verified Owner can grant or modify gift management permissions.' });
      }
      const updated = updateStaffConfig({
        actor,
        targetId: req.params.id,
        role: req.body?.role,
        customRoleId: req.body?.customRoleId,
        permissions: req.body?.permissions,
        assignedRoomIds: Array.isArray(req.body?.assignedRoomIds) ? req.body.assignedRoomIds.map(String) : undefined,
        managerId: req.body?.managerId,
        commissionRate: req.body?.commissionRate !== undefined ? Number(req.body.commissionRate) : undefined,
        membershipLevel: req.body?.membershipLevel as MembershipLevel | undefined,
      });
      logAdminAction(actor.id, actor.display_name, 'STAFF_UPDATE', updated.displayName, `Updated staff role/permissions (${updated.role})`);
      pushUserProfileUpdate(updated.id);
      syncUserAppearanceInRooms(updated.id);
      res.json({ staff: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update staff config.';
      res.status(msg.includes('Only') || msg.includes('Cannot') || msg.includes('Managers') ? 403 : 400).json({ error: msg });
    }
  }
);

function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

app.get('/api/frames/catalog', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const isStaffAdmin = user.role === 'super_admin' || user.role === 'admin';
  const profile = mapUserProfile(user);
  const activePrivs = profile.activePrivileges || [];
  const privIds = new Set(activePrivs.map((p) => p.frameId));
  const ownershipMap: Record<string, { frameId: string; expiresAt: string | null; status: string; grantedByName?: string }> = {};
  for (const p of activePrivs) {
    ownershipMap[p.frameId] = {
      frameId: p.frameId,
      expiresAt: p.expiresAt,
      status: p.status,
      grantedByName: p.grantedByName,
    };
  }
  const nowMs = Date.now();
  const visible = listCustomFrames(false).filter((f) => {
    if (f.enabled === false || f.isPublished === false) return false;
    // Always show frames the user already owns or that were personalized for them
    if (privIds.has(f.id) || f.personalizedForUserId === user.id) return true;
    // Hide expired limited-time frames from non-owners
    if (f.availableUntil && Date.parse(f.availableUntil) <= nowMs) return false;
    // Hide personalized frames crafted for someone else
    if (f.personalizedForUserId && f.personalizedForUserId !== user.id) return false;
    return f.shopVisible !== false || isStaffAdmin;
  });
  res.json({
    frames: visible,
    unlockedFrameIds: user.role === 'super_admin' ? visible.map((f) => f.id) : Array.from(privIds),
    ownershipMap,
  });
});

app.post('/api/frames/:id/purchase', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const equip = req.body?.equip !== false;
  try {
    const result = purchaseCustomFrame({ userId: user.id, frameId: req.params.id, equip });
    pushUserProfileUpdate(user.id);
    syncUserAppearanceInRooms(user.id);
    res.json({
      user: mapUserProfile(result.user),
      frame: result.frame,
      spentCoins: result.spentCoins,
      expiresAt: result.expiresAt,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to purchase frame.' });
  }
});

app.get('/api/control/frames', requireAuth, requireRole('super_admin', 'manager', 'admin'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const seeAll = actor.role === 'super_admin' || actor.role === 'admin' || hasPermission(actor, 'create_custom_frames');
  res.json({ frames: listCustomFrames(!seeAll) });
});

app.post(
  '/api/control/frames/upload',
  requireAuth,
  requireRole('super_admin', 'admin', 'manager'),
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '12mb' }),
  express.json({ limit: '15mb' }),
  async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && actor.role !== 'admin' && !hasPermission(actor, 'create_custom_frames')) {
      return res.status(403).json({ error: 'Only Admin or Super Admin can upload custom frame assets.' });
    }
    const { filename, mimeType, buffer } = resolveImageUploadPayload(req);
    if (!buffer || buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'Frame asset must be between 1 byte and 10 MB.' });
    }
    const ext = detectImageExt(filename, mimeType);
    if (!ext || !hasValidImageMagicBytes(buffer)) {
      return res.status(400).json({ error: 'Unsupported or corrupted image file. Use PNG, GIF, WebP, or JPG.' });
    }
    if (isR2Configured()) {
      try {
        const uploaded = await uploadBufferToR2(buffer, `frame${ext}`, ALLOWED_AVATAR_EXTS[ext] || 'image/png', 'rooms', 'frames');
        return res.status(201).json({ frameImageUrl: uploaded.url });
      } catch (err) {
        console.warn('R2 frame upload fallback:', err);
      }
    }
    const storedName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(frameMediaDir, storedName);
    if (!resolvedTarget.startsWith(frameMediaDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }
    fs.writeFileSync(resolvedTarget, buffer);
    res.status(201).json({ frameImageUrl: `/api/frame-media/${storedName}` });
  }
);

app.get('/api/frame-media/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const mime = ALLOWED_AVATAR_EXTS[ext];
  if (!mime || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid frame media filename.' });
  }
  const resolved = path.resolve(frameMediaDir, safeName);
  if (!resolved.startsWith(frameMediaDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Frame media not found.' });
  }
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

app.post('/api/control/frames', requireAuth, requireRole('super_admin', 'admin', 'manager'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin' && actor.role !== 'admin' && !hasPermission(actor, 'create_custom_frames')) {
    return res.status(403).json({ error: 'Only Admin or Super Admin can create official frames.' });
  }
  try {
    const frame = createCustomFrame({
      actorName: actor.display_name,
      name: String(req.body?.name ?? ''),
      description: typeof req.body?.description === 'string' ? req.body.description : '',
      category: req.body?.category,
      membershipLevel: (req.body?.membershipLevel as MembershipLevel) || 'vip',
      frameStyle: req.body?.frameStyle,
      badgeLabel: String(req.body?.badgeLabel ?? 'VIP'),
      primaryColor: String(req.body?.primaryColor ?? '#D4AF37'),
      secondaryColor: String(req.body?.secondaryColor ?? '#7C3AED'),
      animationStyle: req.body?.animationStyle || 'shimmer',
      frameImageUrl: typeof req.body?.frameImageUrl === 'string' ? req.body.frameImageUrl : null,
      enabled: req.body?.enabled !== false,
      isPublished: req.body?.isPublished !== false,
      shopVisible: req.body?.shopVisible !== false,
      availableUntil: req.body?.availableUntil ?? null,
      customText: typeof req.body?.customText === 'string' ? req.body.customText : null,
      textColor: typeof req.body?.textColor === 'string' ? req.body.textColor : undefined,
      textBgColor: typeof req.body?.textBgColor === 'string' ? req.body.textBgColor : undefined,
      textFont: req.body?.textFont,
      textSize: req.body?.textSize !== undefined ? Number(req.body.textSize) : undefined,
      textPosition: req.body?.textPosition,
      personalizedForUserId: typeof req.body?.personalizedForUserId === 'string' ? req.body.personalizedForUserId : null,
      personalizedForName: typeof req.body?.personalizedForName === 'string' ? req.body.personalizedForName : null,
      defaultDurationDays: Number(req.body?.defaultDurationDays ?? 30),
      approvedForStaff:
        actor.role === 'super_admin' || actor.role === 'admin' ? req.body?.approvedForStaff !== false : false,
      priceCoins: Number(req.body?.priceCoins ?? 0),
    });
    logAdminAction(
      actor.id,
      actor.display_name,
      'FRAME_CREATE',
      frame.name,
      `Created ${frame.category} (${frame.membershipLevel}, published=${frame.isPublished !== false}, price=${frame.priceCoins})`
    );
    res.status(201).json({ frame });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create custom frame.' });
  }
});

app.patch('/api/control/frames/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthenticatedRequest, res) => {
  try {
    const frame = updateCustomFrame(req.params.id, req.body ?? {});
    syncAllActiveRoomAppearances();
    logAdminAction(
      req.authUser!.id,
      req.authUser!.display_name,
      'FRAME_UPDATE',
      frame.name,
      `Updated frame (enabled=${frame.enabled !== false}, published=${frame.isPublished !== false})`
    );
    res.json({ frame });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update custom frame.' });
  }
});

app.delete('/api/control/frames/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthenticatedRequest, res) => {
  const ok = deleteCustomFrame(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Custom frame not found.' });
  syncAllActiveRoomAppearances();
  logAdminAction(req.authUser!.id, req.authUser!.display_name, 'FRAME_DELETE', req.params.id, 'Removed custom frame');
  res.json({ deleted: true });
});

app.post(
  '/api/control/users/:id/equip-frame',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'assign_approved_frames')) {
      return res.status(403).json({ error: 'You do not have permission to equip frames on members.' });
    }
    const target = getUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    const rawFrameId = typeof req.body?.frameId === 'string' ? req.body.frameId.trim() : '';
    if (!rawFrameId) return res.status(400).json({ error: 'Select a frame to equip.' });

    try {
      const customId = rawFrameId.startsWith('custom:') ? rawFrameId.slice(7) : rawFrameId.startsWith('cf_') ? rawFrameId : null;
      const itemIdToEquip = customId ? `custom:${customId}` : rawFrameId;
      if (customId) {
        assignUserPrivilege({
          actor,
          targetIdentifier: target.id,
          frameId: customId,
          durationDays: Number(req.body?.durationDays ?? 30),
          note: 'Admin Direct Frame Equip',
        });
      }
      const updated = equipUserDecoration({
        userId: target.id,
        category: 'frame',
        itemId: itemIdToEquip,
        bypassUnlockCheck: true,
      });
      pushUserProfileUpdate(target.id);
      syncUserAppearanceInRooms(target.id);
      logAdminAction(actor.id, actor.display_name, 'FRAME_EQUIP_USER', target.display_name, `Equipped ${itemIdToEquip}`);
      res.json({ user: mapPublicUser(updated) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to equip frame.' });
    }
  }
);

app.get('/api/games/config', (_req, res) => {
  res.json({ config: getGameControlConfig() });
});

app.get('/api/progression/config', (_req, res) => {
  res.json({ config: getProgressionSettings() });
});

app.put('/api/admin/progression/config', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const updated = updateProgressionSettings(req.body?.config ?? req.body ?? {});
  broadcastProgressionConfigUpdated(updated);
  logAdminAction(
    actor.id,
    actor.display_name,
    'PROGRESSION_CONFIG_UPDATE',
    'Levels & Combo',
    `Combo ${updated.comboEnabled ? 'ON' : 'OFF'} (${updated.comboWindowMs}ms), ID base ${updated.idBaseXp}, Gift base ${updated.giftBaseXp}, Game base ${updated.gameBaseXp}`
  );
  res.json({ config: updated });
});

app.get('/api/control/games', requireAuth, requireRole('super_admin', 'manager', 'admin'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin' && !hasPermission(actor, 'manage_games_gifts')) {
    return res.status(403).json({ error: 'Permission required to view games control settings.' });
  }
  res.json({ config: getGameControlConfig() });
});

app.put('/api/control/games', requireAuth, requireRole('super_admin', 'manager', 'admin'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin' && !hasPermission(actor, 'manage_games_gifts')) {
    return res.status(403).json({ error: 'Permission required to update games control settings.' });
  }
  const saved = saveGameControlConfig(req.body ?? {});
  logAdminAction(
    actor.id,
    actor.display_name,
    'GAMES_CONTROL_UPDATE',
    'All Games',
    `Timer=${saved.globalBettingDurationSec}s · Unlimited=${saved.unlimitedBets} · Bots=${saved.computerBotsEnabled}`
  );
  res.json({ config: saved });
});

app.get('/api/control/privileges', requireAuth, requireRole('super_admin', 'manager', 'admin'), (_req, res) => {
  res.json({ grants: listAllPrivilegeGrants(100) });
});

app.post('/api/control/privileges', requireAuth, requireRole('super_admin', 'manager', 'admin'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  try {
    const grant = assignUserPrivilege({
      actor,
      targetIdentifier: String(req.body?.targetIdentifier ?? ''),
      frameId: String(req.body?.frameId ?? ''),
      durationDays: req.body?.durationDays !== undefined ? Number(req.body.durationDays) : undefined,
      note: typeof req.body?.note === 'string' ? req.body.note : '',
    });
    logAdminAction(
      actor.id,
      actor.display_name,
      'PRIVILEGE_GRANT',
      grant.displayName || grant.userId,
      `Assigned ${grant.frameName} (${grant.membershipLevel})`
    );
    pushUserProfileUpdate(grant.userId);
    syncUserAppearanceInRooms(grant.userId);
    res.status(201).json({ grant });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to assign privilege.';
    res.status(msg.includes('permission') || msg.includes('Owner-exclusive') ? 403 : 400).json({ error: msg });
  }
});

app.post(
  '/api/control/privileges/:id/action',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'assign_approved_frames')) {
      return res.status(403).json({ error: 'You do not have permission to renew or revoke privileges.' });
    }
    const action = req.body?.action === 'revoke' ? 'revoke' : 'renew';
    const result = updatePrivilegeGrantStatus({
      grantId: req.params.id,
      action,
      renewDays: Number(req.body?.renewDays ?? 30),
    });
    if (!result.ok) return res.status(404).json({ error: 'Privilege grant not found.' });
    if (result.userId) {
      pushUserProfileUpdate(result.userId);
      syncUserAppearanceInRooms(result.userId);
    }
    logAdminAction(actor.id, actor.display_name, `PRIVILEGE_${action.toUpperCase()}`, req.params.id, `Action: ${action}`);
    res.json({ ok: true });
  }
);

app.put(
  '/api/control/rooms/:id/policy',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'manage_room_entry')) {
      return res.status(403).json({ error: 'You do not have permission to update room entry policies.' });
    }
    if (!canActorManageRoom(actor, req.params.id)) {
      return res.status(403).json({ error: 'This room is not assigned to your staff account.' });
    }
    try {
      updateRoomPolicyAndStaff({
        roomId: req.params.id,
        entryPolicy: req.body?.entryPolicy as RoomEntryPolicy | undefined,
        assignedStaffIds:
          actor.role === 'super_admin' || actor.role === 'manager'
            ? Array.isArray(req.body?.assignedStaffIds)
              ? req.body.assignedStaffIds.map(String)
              : undefined
            : undefined,
      });
      logAdminAction(actor.id, actor.display_name, 'ROOM_POLICY_UPDATE', req.params.id, `Updated room entry rules`);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update room policy.' });
    }
  }
);

app.get('/api/control/coin-packages', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ packages: listCoinPackages(req.authUser!.role !== 'super_admin') });
});

app.post('/api/control/coin-packages', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const pkg = createCoinPackage({
      name: String(req.body?.name ?? ''),
      coins: Number(req.body?.coins ?? 0),
      bonusCoins: Number(req.body?.bonusCoins ?? 0),
      priceLabel: String(req.body?.priceLabel ?? '$1.99'),
      commissionPct: Number(req.body?.commissionPct ?? 10),
      requiresApproval: Boolean(req.body?.requiresApproval),
    });
    logAdminAction(req.authUser!.id, req.authUser!.display_name, 'COIN_PACKAGE_CREATE', pkg.name, `${pkg.coins.toLocaleString()} coins (${pkg.priceLabel})`);
    res.status(201).json({ package: pkg });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create coin package.' });
  }
});

app.patch('/api/control/coin-packages/:id', requireAuth, requireRole('super_admin'), (req: AuthenticatedRequest, res) => {
  const ok = toggleCoinPackage(req.params.id, Boolean(req.body?.enabled));
  if (!ok) return res.status(404).json({ error: 'Coin package not found.' });
  logAdminAction(req.authUser!.id, req.authUser!.display_name, 'COIN_PACKAGE_TOGGLE', req.params.id, `Enabled=${Boolean(req.body?.enabled)}`);
  res.json({ ok: true });
});

app.get(
  '/api/control/coin-sales',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'coin_seller'),
  (req: AuthenticatedRequest, res) => {
    res.json({ sales: listCoinSales(req.authUser!, 100) });
  }
);

app.post(
  '/api/control/coin-sales',
  requireAuth,
  requireRole('super_admin', 'coin_seller', 'manager', 'admin'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    try {
      const result = sellCoinPackage({
        seller: actor,
        buyerIdentifier: String(req.body?.buyerIdentifier ?? ''),
        packageId: String(req.body?.packageId ?? ''),
        note: typeof req.body?.note === 'string' ? req.body.note : '',
      });
      logAdminAction(
        actor.id,
        actor.display_name,
        result.status === 'pending' ? 'COIN_SALE_PENDING' : 'COIN_SALE_COMPLETED',
        result.sale.buyerDisplayName,
        `${result.sale.packageName} (+${result.sale.coinsCredited.toLocaleString()} coins, ${result.sale.commissionCoins.toLocaleString()} comm.)`
      );
      if (result.status === 'completed') {
        pushUserProfileUpdate(result.sale.buyerId);
      }
      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete coin package sale.';
      res.status(msg.includes('Security Lock') || msg.includes('permission') ? 403 : 400).json({ error: msg });
    }
  }
);

app.get(
  '/api/control/coin-requests',
  requireAuth,
  requireRole('super_admin', 'manager'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'approve_coin_requests')) {
      return res.status(403).json({ error: 'You do not have permission to view coin approval requests.' });
    }
    res.json({ requests: listCoinAdjustmentRequests(80) });
  }
);

app.post(
  '/api/control/coin-requests/:id/review',
  requireAuth,
  requireRole('super_admin', 'manager'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && !hasPermission(actor, 'approve_coin_requests')) {
      return res.status(403).json({ error: 'You do not have permission to approve or reject coin requests.' });
    }
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    try {
      const outcome = reviewCoinAdjustmentRequest({ reviewer: actor, requestId: req.params.id, decision });
      if (outcome.status === 'approved') {
        pushUserProfileUpdate(outcome.targetUserId);
      }
      res.json({ outcome });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review coin request.' });
    }
  }
);

app.get(
  '/api/control/reports',
  requireAuth,
  requireRole('super_admin', 'manager', 'admin', 'coin_seller'),
  (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin' && actor.role !== 'coin_seller' && !hasPermission(actor, 'view_reports')) {
      return res.status(403).json({ error: 'You do not have permission to view financial reports.' });
    }
    res.json({ reports: buildFinancialAndActivityReport(actor) });
  }
);

interface PlayStoreConfigData {
  packageName: string;
  sha256Fingerprints: string[];
  versionName: string;
  versionCode: number;
  supportEmail: string;
}

function getPlayStoreConfig(): PlayStoreConfigData {
  const defaults: PlayStoreConfigData = {
    packageName: process.env.ANDROID_PACKAGE_NAME?.trim() || 'com.royaljutt.app',
    sha256Fingerprints: process.env.ANDROID_SHA256_FINGERPRINT
      ? [process.env.ANDROID_SHA256_FINGERPRINT.trim().toUpperCase()]
      : [],
    versionName: '1.0.0',
    versionCode: 1,
    supportEmail: 'saabj7791@gmail.com',
  };
  const raw = getAppSetting('play_store_config');
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<PlayStoreConfigData>;
    return {
      packageName: typeof parsed.packageName === 'string' && parsed.packageName.trim() ? parsed.packageName.trim() : defaults.packageName,
      sha256Fingerprints: Array.isArray(parsed.sha256Fingerprints)
        ? parsed.sha256Fingerprints.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
        : defaults.sha256Fingerprints,
      versionName: typeof parsed.versionName === 'string' && parsed.versionName.trim() ? parsed.versionName.trim() : defaults.versionName,
      versionCode: typeof parsed.versionCode === 'number' && parsed.versionCode >= 1 ? Math.floor(parsed.versionCode) : defaults.versionCode,
      supportEmail: typeof parsed.supportEmail === 'string' && parsed.supportEmail.trim() ? parsed.supportEmail.trim() : defaults.supportEmail,
    };
  } catch {
    return defaults;
  }
}

app.get('/.well-known/assetlinks.json', (_req, res) => {
  const cfg = getPlayStoreConfig();
  const statements = cfg.sha256Fingerprints.length > 0
    ? [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: cfg.packageName,
            sha256_cert_fingerprints: cfg.sha256Fingerprints,
          },
        },
      ]
    : [];
  res.setHeader('Content-Type', 'application/json');
  res.json(statements);
});

app.get('/privacy-policy', (_req, res) => {
  const cfg = getPlayStoreConfig();
  const safeEmail = cfg.supportEmail.replace(/[<>&"']/g, '');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ROYAL JUTT — Privacy Policy</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #09080D; color: #F7F3EB; margin: 0; padding: 32px 20px; line-height: 1.65; }
    main { max-width: 760px; margin: 0 auto; background: #130F1F; border: 1px solid rgba(212,175,55,0.3); border-radius: 16px; padding: 28px; }
    h1, h2 { color: #F3CF65; }
    a { color: #C4B5FD; }
    .meta { color: #A89EC0; font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <h1>ROYAL JUTT Privacy Policy</h1>
    <p class="meta">Package ID: ${cfg.packageName.replace(/[<>&"']/g, '')} · Effective Date: December 2026</p>
    <h2>1. Information We Collect</h2>
    <p>ROYAL JUTT collects account details you provide during registration (username, display name, email address, and encrypted password hash), as well as room chat messages, virtual coin ledger entries, and game match scores needed to operate multiplayer features.</p>
    <h2>2. Microphone & Audio Permission</h2>
    <p>When you voluntarily take a speaker seat inside a voice lounge, ROYAL JUTT requests microphone access strictly to transmit live WebRTC voice audio to other active participants in that room. Audio is streamed in real time and is not recorded or sold to third parties.</p>
    <h2>3. Virtual Entertainment Coins</h2>
    <p>All Royal Coins, Fruit Wheel spins, Jackpot Slot spins, gifts, and multiplayer game stakes inside ROYAL JUTT are 100% virtual entertainment items with no monetary value, no real-money gambling, and no cash withdrawal.</p>
    <h2>4. User Safety, Moderation &amp; Account Deletion</h2>
    <p>Members can mute, report, or block abusive users inside voice rooms and chat. You can permanently delete your account and associated personal profile data anytime inside the app via <strong>Profile &rarr; Delete Account</strong>, or by emailing <a href="mailto:${safeEmail}">${safeEmail}</a>.</p>
    <h2>5. 18+ Age Requirement &amp; Regional Compliance</h2>
    <p>ROYAL JUTT is intended strictly for adults aged 18 and older (18+). Age confirmation is required at registration. Virtual entertainment coins, games, and gifts have zero monetary value and cannot be exchanged, redeemed, or withdrawn for real currency, in compliance with Google Play policies and applicable regional laws.</p>
  </main>
</body>
</html>`);
});

app.get('/api/control/play-store', requireAuth, requireRole('super_admin', 'admin'), (_req, res) => {
  res.json({ config: getPlayStoreConfig() });
});

app.put('/api/control/play-store', requireAuth, requireRole('super_admin', 'admin'), (req: AuthenticatedRequest, res) => {
  const current = getPlayStoreConfig();
  const body = req.body ?? {};
  const rawPkg = typeof body.packageName === 'string' ? body.packageName.trim() : current.packageName;
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(rawPkg)) {
    return res.status(400).json({ error: 'Enter a valid Android application ID (e.g. com.royaljutt.app).' });
  }
  const rawFingerprints = Array.isArray(body.sha256Fingerprints)
    ? body.sha256Fingerprints
    : typeof body.sha256FingerprintsText === 'string'
      ? body.sha256FingerprintsText.split(/[\n,]+/)
      : current.sha256Fingerprints;
  const cleanedFingerprints = rawFingerprints
    .map((f: unknown) => String(f ?? '').trim().toUpperCase())
    .filter(Boolean);
  for (const fp of cleanedFingerprints) {
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp)) {
      return res.status(400).json({ error: `Invalid SHA-256 fingerprint format: ${fp}` });
    }
  }
  const versionName = typeof body.versionName === 'string' && body.versionName.trim()
    ? body.versionName.trim().slice(0, 24)
    : current.versionName;
  const versionCode = Number.isFinite(Number(body.versionCode)) && Number(body.versionCode) >= 1
    ? Math.floor(Number(body.versionCode))
    : current.versionCode;
  const supportEmail = typeof body.supportEmail === 'string' && body.supportEmail.includes('@')
    ? body.supportEmail.trim().slice(0, 120)
    : current.supportEmail;

  const next: PlayStoreConfigData = {
    packageName: rawPkg,
    sha256Fingerprints: Array.from(new Set(cleanedFingerprints)),
    versionName,
    versionCode,
    supportEmail,
  };
  setAppSetting('play_store_config', JSON.stringify(next));
  logAdminAction(
    req.authUser!.id,
    req.authUser!.display_name,
    'PLAY_STORE_CONFIG',
    next.packageName,
    `Updated Play Store config v${next.versionName} (${next.versionCode})`
  );
  res.json({ config: next });
});

app.get('/api/play-store/twa-manifest', requireAuth, requireRole('super_admin', 'admin'), (req, res) => {
  const cfg = getPlayStoreConfig();
  const host = req.get('host') || 'localhost:3000';
  const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'https';
  const origin = `${proto}://${host}`;
  const twaManifest = {
    packageId: cfg.packageName,
    host,
    name: 'ROYAL JUTT — Voice & Games',
    launcherName: 'ROYAL JUTT',
    display: 'standalone',
    themeColor: '#09080D',
    themeColorDark: '#09080D',
    navigationColor: '#09080D',
    navigationColorDark: '#09080D',
    navigationDividerColor: '#09080D',
    navigationDividerColorDark: '#09080D',
    backgroundColor: '#09080D',
    enableNotifications: true,
    startUrl: '/',
    iconUrl: `${origin}/pwa-512x512.png`,
    maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
    monochromeIconUrl: `${origin}/pwa-192x192.png`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'royaljutt',
    },
    appVersionName: cfg.versionName,
    appVersionCode: cfg.versionCode,
    shortcuts: [],
    generatorApp: 'bubblewrap-cli',
    webManifestUrl: `${origin}/manifest.json`,
    fallbackType: 'customtabs',
    features: {},
    alphaDependencies: { enabled: false },
    enableSiteSettingsShortcut: true,
    isChromeOSOnly: false,
    isMetaQuest: false,
    fullScopeUrl: `${origin}/`,
    minSdkVersion: 23,
    orientation: 'portrait-primary',
    fingerprints: cfg.sha256Fingerprints.map((value) => ({ name: 'Play Signing / Release', value })),
    additionalTrustedOrigins: [],
    retainedBundles: [],
    appVersion: cfg.versionName,
  };
  res.setHeader('Content-Disposition', 'attachment; filename="twa-manifest.json"');
  res.json(twaManifest);
});

app.use((err: { type?: string; status?: number; message?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Audio file is too large. Please select a file under 20 MB.' });
  }
  return next(err);
});

// Room Owner Galleries Routes
app.get('/api/rooms/:roomId/galleries', (req, res) => {
  try {
    const { token } = extractTokenFromRequest(req);
    const payload = token ? verifySessionToken(token) : null;
    const userId = payload?.uid || '';
    const galleries = listRoomGalleries(String(req.params.roomId || ''), userId);
    res.json({ galleries });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to list galleries.' });
  }
});

app.post('/api/rooms/:roomId/galleries', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const roomId = String(req.params.roomId || '');
    const body = req.body ?? {};
    const gallery = upsertRoomGallery({
      roomId,
      ownerId: user.id,
      galleryId: typeof body.id === 'string' ? body.id : undefined,
      title: String(body.title || 'Gallery'),
      galleryType: (['standard', 'vip', 'svip'].includes(body.galleryType) ? body.galleryType : 'standard') as any,
      coinPrice: Number(body.coinPrice || 0),
    });
    res.json({ gallery, galleries: listRoomGalleries(roomId, user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save gallery.' });
  }
});

app.post('/api/rooms/:roomId/galleries/:galleryId/gallery-upload', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const roomId = String(req.params.roomId || '');
    const galleryId = String(req.params.galleryId || '');

    const { filename, mimeType, buffer } = resolveImageUploadPayload(req);
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'No media file provided.' });
    }

    const isVideo = mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi)$/i.test(filename);
    const isImage = mimeType.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(filename);

    if (!isVideo && !isImage) {
      return res.status(400).json({ error: 'Unsupported media file type. Please upload an image or video.' });
    }

    const maxBytes = isVideo ? 50 * 1024 * 1024 : 15 * 1024 * 1024;
    if (buffer.length > maxBytes) {
      return res.status(413).json({ error: `File is too large. Maximum size is ${isVideo ? '50MB' : '15MB'}.` });
    }

    const ext = isVideo ? (mimeType.includes('webm') ? '.webm' : '.mp4') : (mimeType.includes('png') ? '.png' : '.jpg');
    const contentMime = isVideo ? (ext === '.webm' ? 'video/webm' : 'video/mp4') : (ext === '.png' ? 'image/png' : 'image/jpeg');
    let mediaUrl = '';
    if (isR2Configured()) {
      try {
        const uploaded = await uploadBufferToR2(buffer, `gallery${ext}`, contentMime, 'rooms', `galleries/${roomId}`);
        mediaUrl = uploaded.url;
      } catch (err) {
        console.warn('R2 gallery upload fallback:', err);
      }
    }
    if (!mediaUrl) {
      const uniqueFilename = `gal_${crypto.randomUUID()}${ext}`;
      const filePath = path.resolve(roomGalleryDir, uniqueFilename);
      fs.writeFileSync(filePath, buffer);
      mediaUrl = `/api/room-galleries/media/${uniqueFilename}`;
    }

    const mediaItem = addGalleryMediaItem({
      galleryId,
      ownerId: user.id,
      mediaUrl,
      mediaType: isVideo ? 'video' : 'image',
      fileSize: buffer.length,
      filename,
    });

    res.status(201).json({ mediaItem, galleries: listRoomGalleries(roomId, user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to upload gallery media.' });
  }
});

app.get('/api/room-galleries/media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(roomGalleryDir, filename);
  if (!resolved.startsWith(roomGalleryDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).end();
  }
  res.sendFile(resolved);
});

app.delete('/api/rooms/:roomId/galleries/media/:mediaId', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const roomId = String(req.params.roomId || '');
    const mediaId = String(req.params.mediaId || '');
    deleteGalleryMediaItem(mediaId, user.id);
    res.json({ ok: true, galleries: listRoomGalleries(roomId, user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete media item.' });
  }
});

app.post('/api/rooms/galleries/:galleryId/purchase', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const galleryId = String(req.params.galleryId || '');
    const result = purchaseGalleryAccess(galleryId, user.id);
    pushUserProfileUpdate(user.id);
    if (result.user.id !== user.id) {
      pushUserProfileUpdate(result.user.id);
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to purchase gallery access.' });
  }
});

// ============================================================================
// Cloudflare R2 Proxy Serving (royal-jutt-rooms & royal-jutt-gifts)
// ============================================================================
app.get('/api/r2/:target/*', async (req, res) => {
  const target = req.params.target === 'rooms' ? 'rooms' : req.params.target === 'gifts' ? 'gifts' : null;
  if (!target) return res.status(400).json({ error: 'Invalid R2 bucket target.' });
  const key = String((req.params as Record<string, string>)[0] || '').replace(/^\/+/, '');
  if (!key || key.includes('..')) return res.status(400).json({ error: 'Invalid object key.' });
  try {
    const { getObjectFromR2 } = await import('./src/server/r2Storage.ts');
    const obj = await getObjectFromR2(key, target);
    if (!obj) return res.status(404).end();
    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(obj.body);
  } catch {
    res.status(404).end();
  }
});

// ============================================================================
// Home Lobby Banners (D1 / SQLite + R2 royal-jutt-rooms)
// ============================================================================
const bannerMediaDir = path.resolve(process.cwd(), 'data/banners');
if (!fs.existsSync(bannerMediaDir)) {
  fs.mkdirSync(bannerMediaDir, { recursive: true });
}

app.get('/api/banners/media/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const mime = ALLOWED_AVATAR_EXTS[ext];
  if (!mime || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(safeName)) {
    return res.status(400).end();
  }
  const resolved = path.resolve(bannerMediaDir, safeName);
  if (!resolved.startsWith(bannerMediaDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).end();
  }
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.sendFile(resolved);
});

app.post(
  '/api/banners/upload',
  requireAuth,
  requireRole('super_admin', 'admin', 'manager'),
  express.raw({ type: (req) => !req.headers['content-type']?.includes('application/json'), limit: '10mb' }),
  express.json({ limit: '12mb' }),
  async (req: AuthenticatedRequest, res) => {
    const { filename, mimeType, buffer } = resolveImageUploadPayload(req);
    if (!buffer || buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Banner image must be between 1 byte and 8 MB.' });
    }
    const ext = detectImageExt(filename, mimeType);
    if (!ext || !hasValidImageMagicBytes(buffer)) {
      return res.status(400).json({ error: 'Unsupported banner image format. Use PNG, JPG, WebP, or GIF.' });
    }
    try {
      const { isR2Configured, uploadBufferToR2 } = await import('./src/server/r2Storage.ts');
      if (isR2Configured()) {
        const uploaded = await uploadBufferToR2(buffer, `banner${ext}`, ALLOWED_AVATAR_EXTS[ext], 'rooms', 'banners');
        return res.status(201).json({ imageUrl: uploaded.url });
      }
    } catch {
      // fallback to local storage
    }
    const storedName = `${crypto.randomUUID()}${ext}`;
    const target = path.resolve(bannerMediaDir, storedName);
    fs.writeFileSync(target, buffer);
    return res.status(201).json({ imageUrl: `/api/banners/media/${storedName}` });
  }
);

app.get('/api/banners', (req, res) => {
  const includeDisabled = req.query.all === '1';
  const rows = db
    .prepare(
      includeDisabled
        ? 'SELECT * FROM home_banners ORDER BY sort_order ASC, created_at ASC LIMIT 50'
        : 'SELECT * FROM home_banners WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC LIMIT 50'
    )
    .all() as Array<{
      id: string;
      image_url: string;
      title: string;
      subtitle: string;
      show_text_overlay: number;
      target_tab: string;
      sort_order: number;
      enabled: number;
      created_by: string;
      created_at: string;
      updated_at: string;
    }>;
  res.json({
    banners: rows.map((r) => ({
      id: r.id,
      imageUrl: r.image_url,
      title: r.title,
      subtitle: r.subtitle,
      showTextOverlay: Boolean(r.show_text_overlay),
      targetTab: r.target_tab,
      order: r.sort_order,
      enabled: Boolean(r.enabled),
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

app.post('/api/banners', requireAuth, requireRole('super_admin', 'admin', 'manager'), (req: AuthenticatedRequest, res) => {
  const actor = req.authUser!;
  const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!imageUrl || (!imageUrl.startsWith('https://') && !imageUrl.startsWith('http://') && !imageUrl.startsWith('/'))) {
    return res.status(400).json({ error: 'A valid banner image URL is required.' });
  }
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 60) : '';
  const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim().slice(0, 120) : '';
  const showTextOverlay = Boolean(req.body?.showTextOverlay);
  const allowedTargets = new Set(['none', 'games', 'rankings', 'family', 'bonds', 'wallet', 'create_room']);
  const targetTab = allowedTargets.has(req.body?.targetTab) ? req.body.targetTab : 'none';
  const order = Number.isFinite(Number(req.body?.order)) ? Math.floor(Number(req.body.order)) : 0;
  const enabled = req.body?.enabled !== false ? 1 : 0;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO home_banners (id, image_url, title, subtitle, show_text_overlay, target_tab, sort_order, enabled, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, imageUrl, title, subtitle, showTextOverlay ? 1 : 0, targetTab, order, enabled, actor.display_name, now, now);

  res.status(201).json({
    banner: {
      id,
      imageUrl,
      title,
      subtitle,
      showTextOverlay,
      targetTab,
      order,
      enabled: Boolean(enabled),
      createdBy: actor.display_name,
      createdAt: now,
      updatedAt: now,
    },
  });
});

app.patch('/api/banners/:id', requireAuth, requireRole('super_admin', 'admin', 'manager'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '');
  const existing = db.prepare('SELECT * FROM home_banners WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Banner not found.' });
  const now = new Date().toISOString();
  const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : existing.enabled;
  const sortOrder = req.body?.order !== undefined ? Math.floor(Number(req.body.order) || 0) : existing.sort_order;
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 60) : existing.title;
  const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim().slice(0, 120) : existing.subtitle;
  const targetTab = typeof req.body?.targetTab === 'string' ? req.body.targetTab : existing.target_tab;
  const showTextOverlay = req.body?.showTextOverlay !== undefined ? (req.body.showTextOverlay ? 1 : 0) : existing.show_text_overlay;

  db.prepare(
    `UPDATE home_banners SET title = ?, subtitle = ?, show_text_overlay = ?, target_tab = ?, sort_order = ?, enabled = ?, updated_at = ? WHERE id = ?`
  ).run(title, subtitle, showTextOverlay, targetTab, sortOrder, enabled, now, id);
  res.json({ ok: true });
});

app.delete('/api/banners/:id', requireAuth, requireRole('super_admin', 'admin', 'manager'), (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM home_banners WHERE id = ?').run(String(req.params.id || ''));
  res.json({ ok: true });
});

// ============================================================================
// Family Chat & Family Invites (D1 / SQLite)
// ============================================================================
app.get('/api/families/invites', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const rows = db
    .prepare(
      `SELECT id, family_id, family_name, inviter_id, inviter_name, invitee_id, status, created_at, responded_at
       FROM family_invites WHERE invitee_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 30`
    )
    .all(me.id) as Array<Record<string, unknown>>;
  res.json({
    invites: rows.map((r) => ({
      id: r.id,
      familyId: r.family_id,
      familyName: r.family_name,
      inviterId: r.inviter_id,
      inviterName: r.inviter_name,
      inviteeId: r.invitee_id,
      status: r.status,
      createdAt: r.created_at,
      respondedAt: r.responded_at || null,
    })),
  });
});

app.post('/api/families/:id/invite', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const familyId = String(req.params.id || '');
  const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
  const family = db.prepare('SELECT id, name FROM families WHERE id = ?').get(familyId) as { id: string; name: string } | undefined;
  if (!family) return res.status(404).json({ error: 'Family not found.' });
  const membership = db.prepare('SELECT family_id FROM family_members WHERE user_id = ?').get(me.id) as { family_id: string } | undefined;
  if (!membership || membership.family_id !== familyId) {
    return res.status(403).json({ error: 'Only members of this family can invite others.' });
  }
  const target = getUserById(targetUserId);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const targetMem = db.prepare('SELECT family_id FROM family_members WHERE user_id = ?').get(targetUserId) as { family_id: string } | undefined;
  if (targetMem) return res.status(400).json({ error: 'This user already belongs to a family.' });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO family_invites (id, family_id, family_name, inviter_id, inviter_name, invitee_id, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
     ON CONFLICT(family_id, invitee_id) DO UPDATE SET status = 'pending', inviter_id = excluded.inviter_id, inviter_name = excluded.inviter_name, created_at = excluded.created_at, responded_at = NULL`
  ).run(id, familyId, family.name, me.id, me.display_name, targetUserId, now);
  res.status(201).json({ ok: true });
});

app.post('/api/families/invites/:familyId/respond', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const familyId = String(req.params.familyId || '');
  const accept = Boolean(req.body?.accept);
  const inv = db
    .prepare('SELECT * FROM family_invites WHERE family_id = ? AND invitee_id = ?')
    .get(familyId, me.id) as { id: string; family_name: string } | undefined;
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });
  const now = new Date().toISOString();
  if (!accept) {
    db.prepare("UPDATE family_invites SET status = 'declined', responded_at = ? WHERE id = ?").run(now, inv.id);
    return res.json({ accepted: false, familyName: inv.family_name });
  }
  const existingMem = db.prepare('SELECT family_id FROM family_members WHERE user_id = ?').get(me.id) as { family_id: string } | undefined;
  if (existingMem && existingMem.family_id !== familyId) {
    return res.status(400).json({ error: 'Leave your current family first before joining another.' });
  }
  db.prepare("INSERT OR IGNORE INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(familyId, me.id, now);
  db.prepare("UPDATE family_invites SET status = 'accepted', responded_at = ? WHERE id = ?").run(now, inv.id);
  res.json({ accepted: true, familyName: inv.family_name });
});

app.get('/api/families/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const familyId = String(req.params.id || '');
  const mem = db.prepare('SELECT family_id FROM family_members WHERE family_id = ? AND user_id = ?').get(familyId, me.id);
  if (!mem) return res.status(403).json({ error: 'Join this family to view family chat.' });
  const rows = db
    .prepare('SELECT * FROM family_messages WHERE family_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(familyId) as Array<Record<string, unknown>>;
  res.json({
    messages: rows.reverse().map((r) => ({
      id: r.id,
      familyId: r.family_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderAvatarUrl: r.sender_avatar_url,
      senderRole: r.sender_role,
      messageType: r.message_type,
      text: r.text,
      mediaUrl: r.media_url || null,
      mediaMime: r.media_mime || null,
      mediaSize: r.media_size ?? null,
      stickerId: r.sticker_id || null,
      durationSec: r.duration_sec ?? null,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/families/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const familyId = String(req.params.id || '');
  const mem = db.prepare('SELECT role FROM family_members WHERE family_id = ? AND user_id = ?').get(familyId, me.id) as { role: string } | undefined;
  if (!mem) return res.status(403).json({ error: 'Join this family to send messages.' });

  const messageType = ['text', 'voice', 'sticker', 'image'].includes(req.body?.messageType) ? req.body.messageType : 'text';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 1000) : '';
  const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim().slice(0, 400_000) : null;
  const mediaMime = typeof req.body?.mediaMime === 'string' ? req.body.mediaMime.trim().slice(0, 80) : null;
  const mediaSize = Number.isFinite(Number(req.body?.mediaSize)) ? Math.round(Number(req.body.mediaSize)) : null;
  const stickerId = typeof req.body?.stickerId === 'string' ? req.body.stickerId.trim().slice(0, 64) : null;
  const durationSec = Number.isFinite(Number(req.body?.durationSec)) ? Number(req.body.durationSec) : null;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO family_messages (id, family_id, sender_id, sender_name, sender_avatar_url, sender_role, message_type, text, media_url, media_mime, media_size, sticker_id, duration_sec, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, familyId, me.id, me.display_name, me.avatar_url || AVATAR_OPTIONS[0].url, mem.role || 'member', messageType, text, mediaUrl, mediaMime, mediaSize, stickerId, durationSec, createdAt);

  res.status(201).json({
    message: {
      id,
      familyId,
      senderId: me.id,
      senderName: me.display_name,
      senderAvatarUrl: me.avatar_url || AVATAR_OPTIONS[0].url,
      senderRole: mem.role || 'member',
      messageType,
      text,
      mediaUrl,
      mediaMime,
      mediaSize,
      stickerId,
      durationSec,
      createdAt,
    },
  });
});

app.delete('/api/families/:id/messages/:msgId', requireAuth, (req: AuthenticatedRequest, res) => {
  const me = req.authUser!;
  const familyId = String(req.params.id || '');
  const msgId = String(req.params.msgId || '');
  const msg = db.prepare('SELECT sender_id FROM family_messages WHERE id = ? AND family_id = ?').get(msgId, familyId) as { sender_id: string } | undefined;
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  const fam = db.prepare('SELECT owner_id FROM families WHERE id = ?').get(familyId) as { owner_id: string } | undefined;
  if (msg.sender_id !== me.id && fam?.owner_id !== me.id && !isOwnerUser(me)) {
    return res.status(403).json({ error: 'You cannot delete this message.' });
  }
  db.prepare('DELETE FROM family_messages WHERE id = ?').run(msgId);
  res.json({ ok: true });
});

// ============================================================================
// PayPal Coin Store REST API (Server-verified capture)
// ============================================================================
const PAYPAL_PACKAGES = [
  { id: 'royal-starter', name: 'Royal Starter', coins: 100_000, bonusCoins: 10_000, priceUsd: 1.99 },
  { id: 'royal-champion', name: 'Royal Champion', coins: 500_000, bonusCoins: 75_000, priceUsd: 7.99 },
  { id: 'royal-emperor', name: 'Royal Emperor', coins: 1_000_000, bonusCoins: 200_000, priceUsd: 14.99 },
  { id: 'royal-sovereign', name: 'Royal Sovereign', coins: 5_000_000, bonusCoins: 1_000_000, priceUsd: 49.99 },
];

async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('PayPal credentials are not configured in server environment variables.');
  }
  const base = (process.env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
  const resp = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = (await resp.json()) as { access_token?: string; error_description?: string };
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || 'Unable to authenticate with PayPal.');
  }
  return data.access_token;
}

app.post('/api/paypal/create-order', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const me = req.authUser!;
    const pkg = PAYPAL_PACKAGES.find((p) => p.id === String(req.body?.packageId || ''));
    if (!pkg) return res.status(400).json({ error: 'Choose a valid coin package.' });
    const returnUrl = typeof req.body?.returnUrl === 'string' && /^https?:\/\//i.test(req.body.returnUrl) ? req.body.returnUrl : '';
    const cancelUrl = typeof req.body?.cancelUrl === 'string' && /^https?:\/\//i.test(req.body.cancelUrl) ? req.body.cancelUrl : '';
    if (!returnUrl || !cancelUrl) return res.status(400).json({ error: 'Valid checkout return URLs are required.' });

    const accessToken = await getPayPalAccessToken();
    const base = (process.env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
      ? 'https://api-m.sandbox.paypal.com'
      : 'https://api-m.paypal.com';
    const resp = await fetch(`${base}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: pkg.id,
          description: `${pkg.name} - Royal Jutt Coins`,
          custom_id: me.id,
          amount: { currency_code: 'USD', value: pkg.priceUsd.toFixed(2) },
        }],
        application_context: {
          brand_name: 'Royal Jutt',
          user_action: 'PAY_NOW',
          return_url: returnUrl,
          cancel_url: cancelUrl,
        },
      }),
    });
    const order = (await resp.json()) as { id?: string; links?: Array<{ rel?: string; href?: string }>; message?: string };
    if (!resp.ok || !order.id) return res.status(400).json({ error: order.message || 'PayPal rejected the order.' });
    const approvalUrl = order.links?.find((l) => l.rel === 'approve')?.href;
    if (!approvalUrl) return res.status(400).json({ error: 'PayPal did not return a checkout URL.' });

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO paypal_orders (order_id, user_id, package_id, package_name, coins, bonus_coins, coins_credited, amount_usd, currency, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'CREATED', ?)`
    ).run(order.id, me.id, pkg.id, pkg.name, pkg.coins, pkg.bonusCoins, pkg.coins + pkg.bonusCoins, pkg.priceUsd.toFixed(2), now);

    res.json({ orderId: order.id, approvalUrl });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'PayPal checkout unavailable.' });
  }
});

app.post('/api/paypal/capture-order', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const me = req.authUser!;
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(orderId)) return res.status(400).json({ error: 'Invalid PayPal order ID.' });

    const existing = db.prepare('SELECT * FROM paypal_orders WHERE order_id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'PayPal order not found.' });
    if (existing.user_id !== me.id) return res.status(403).json({ error: 'Order belongs to another user.' });
    if (existing.status === 'COMPLETED') {
      return res.json({ duplicate: true, coinsCredited: Number(existing.coins_credited || 0), ownCoins: Number(existing.own_coins_after || me.coins) });
    }

    const accessToken = await getPayPalAccessToken();
    const base = (process.env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
      ? 'https://api-m.sandbox.paypal.com'
      : 'https://api-m.paypal.com';
    const resp = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const cap = (await resp.json()) as { status?: string; purchase_units?: Array<{ payments?: { captures?: Array<{ id?: string; status?: string }> } }> };
    if (!resp.ok || cap.status !== 'COMPLETED') return res.status(400).json({ error: 'PayPal payment was not completed.' });

    const captureId = cap.purchase_units?.[0]?.payments?.captures?.[0]?.id || '';
    const credited = Number(existing.coins_credited || 0);
    const updatedCoins = awardUserCoins(
      me.id,
      credited,
      `PayPal purchase: ${existing.package_name}`,
      undefined,
      { category: 'treasury' }
    );
    const now = new Date().toISOString();
    db.prepare("UPDATE paypal_orders SET status = 'COMPLETED', capture_id = ?, own_coins_after = ?, captured_at = ? WHERE order_id = ?").run(
      captureId,
      updatedCoins,
      now,
      orderId
    );
    pushUserProfileUpdate(me.id);
    res.json({ duplicate: false, coinsCredited: credited, ownCoins: updatedCoins });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to capture PayPal payment.' });
  }
});

// ============================================================================
// Server-authoritative Royal Game Round Wager & Settlement (Teen Patti, Luck 77, Dragon Tiger, Big Eater)
// ============================================================================
app.post('/api/games/royal-round/wager', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const me = req.authUser!;
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const gameId = typeof req.body?.gameId === 'string' ? req.body.gameId.trim() : 'royal';
    const choice = typeof req.body?.choice === 'string' ? req.body.choice.trim() : 'bet';
    if (!Number.isFinite(amount) || amount < 100 || amount > 100_000_000) {
      return res.status(400).json({ error: 'Invalid wager amount.' });
    }
    if (me.coins < amount) return res.status(400).json({ error: 'Not enough Royal Coins.' });
    const nextCoins = awardUserCoins(me.id, -amount, `Wager (${gameId}: ${choice})`, undefined, { category: 'games' });
    const refreshed = getUserById(me.id)!;
    pushUserProfileUpdate(me.id);
    res.json({ coins: nextCoins, user: mapUserProfile(refreshed) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Wager failed.' });
  }
});

app.post('/api/games/royal-round/settle', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const me = req.authUser!;
    const payout = Math.max(0, Math.floor(Number(req.body?.payout) || 0));
    const gameId = typeof req.body?.gameId === 'string' ? req.body.gameId.trim() : 'royal';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 140) : 'Round Won';
    if (payout > 0) {
      awardUserCoins(me.id, payout, `${gameId}: ${summary}`, { xp: 25, gameXp: 45, wins: 1 }, { category: 'games' });
      const refreshed = getUserById(me.id)!;
      pushUserProfileUpdate(me.id);
      broadcastGameWinBanner({
        gameId,
        gameName: gameId.toUpperCase(),
        roundId: `${gameId}-${Date.now()}`,
        winnerName: refreshed.display_name,
        winnerAvatar: refreshed.avatar_url || undefined,
        payout,
      });
      return res.json({ coins: refreshed.coins, user: mapUserProfile(refreshed) });
    }
    res.json({ coins: me.coins, user: mapUserProfile(me) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Settlement failed.' });
  }
});

// ============================================================================
// HTTP Live Room State & Actions (Cloudflare Pages Polling + Express Parity)
// ============================================================================
app.get('/api/rooms/:id/live', (req, res) => {
  const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(String(req.params.id || '')) as DbRoomRow | undefined;
  if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
  res.json(getHttpRoomState(roomRow));
});

app.post('/api/rooms/:id/action', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const roomRow = db.prepare('SELECT * FROM rooms WHERE id = ?').get(String(req.params.id || '')) as DbRoomRow | undefined;
    if (!roomRow) return res.status(404).json({ error: 'Room not found.' });
    const out = handleHttpRoomAction(roomRow, req.authUser!, req.body ?? {});
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Action failed.' });
  }
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  attachWebSocketServer(wss);
  startAutoGameEngine();
  startGameRoomAutoTicker();

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res, next) => {
    const manifestPath = path.resolve(process.cwd(), 'dist', 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      return res.sendFile(manifestPath);
    }
    if (!isProd) {
      return next();
    }
    return res.status(404).end();
  });

  const staticImages = express.static(path.resolve(process.cwd(), 'src/assets/images'), {
    maxAge: '7d',
  });
  app.use('/src/assets/images', (req, res, next) => {
    const q = req.query;
    if (
      !isProd &&
      (q.import !== undefined ||
        q.url !== undefined ||
        q.raw !== undefined ||
        q.inline !== undefined ||
        req.originalUrl.includes('?import') ||
        req.originalUrl.includes('&import'))
    ) {
      return next();
    }
    return staticImages(req, res, next);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(
        `self.addEventListener('install', function () { self.skipWaiting(); });\n` +
          `self.addEventListener('activate', function (event) {\n` +
          `  event.waitUntil(\n` +
          `    caches.keys()\n` +
          `      .then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); })\n` +
          `      .then(function () { return self.registration.unregister(); })\n` +
          `  );\n` +
          `});\n`
      );
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server, path: '/__vite_hmr' },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.get('/manifest.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.sendFile(path.join(distDir, 'manifest.json'));
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`ROYAL JUTT server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
