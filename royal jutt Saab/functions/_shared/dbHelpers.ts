import {
  DEFAULT_USER_DECORATIONS,
  DECORATION_CATALOG,
  isDecorationUnlockedForUser,
  type RoomThemeId,
  type UserDecorations,
} from '../../src/shared/decorations.ts';
import { computeLevelProgress, sanitizeProgressionSettings, type ProgressionSettings } from '../../src/shared/levels.ts';
import {
  DEFAULT_COIN_EXCHANGE_SETTINGS,
  GIFT_CATALOG,
  type ActiveFrameVisual,
  type CoinExchangeSettings,
  type CoinPolicySettings,
  type GiftCategory,
  type GiftItem,
  type PublicUser,
  type RoomChatPermission,
  type RoomEntryPolicy,
  type RoomMicPermission,
  type RoomMode,
  type RoomSummary,
  type StaffPermission,
  type UserProfile,
  type VipTier,
} from '../../src/shared/types.ts';
import { resolveMediaAssetUrl } from '../../src/shared/r2Media.ts';
import type { DbUserRow } from './auth.ts';
import type { PagesEnv } from './cfTypes.ts';

export interface DbRoomRow {
  id: string;
  room_number: string | null;
  name: string;
  topic: string;
  category: string;
  host_id: string;
  host_name: string;
  is_private: number;
  passcode_hash: string | null;
  max_seats: number;
  theme_id: string;
  custom_bg_url: string | null;
  cover_url: string | null;
  announcement: string | null;
  room_mode: string | null;
  chat_permission: string | null;
  mic_permission: string | null;
  super_mic_enabled: number;
  room_admins_json: string | null;
  blacklist_json: string | null;
  entry_policy_json: string | null;
  assigned_staff_ids_json: string | null;
  created_at: string;
}

export function normalizeVipTier(raw: unknown): VipTier {
  if (raw === 'svip' || raw === 'vip') return raw;
  return 'none';
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function normalizeRoomThemeId(raw: unknown): RoomThemeId {
  const valid = new Set(DECORATION_CATALOG.filter((d) => d.category === 'room_bg').map((d) => d.id));
  if (typeof raw === 'string' && valid.has(raw)) return raw as RoomThemeId;
  return 'velvet_magenta';
}

export function normalizeRoomMode(raw: unknown): RoomMode {
  return raw === 'video' ? 'video' : 'voice';
}

export function normalizeRoomChatPermission(raw: unknown): RoomChatPermission {
  if (raw === 'all' || raw === 'members' || raw === 'seated' || raw === 'admins') return raw;
  return 'all';
}

export function normalizeRoomMicPermission(raw: unknown): RoomMicPermission {
  if (raw === 'all' || raw === 'members' || raw === 'admins') return raw;
  return 'all';
}

export function parseRoomEntryPolicy(raw: string | null | undefined): RoomEntryPolicy {
  if (!raw) return { mode: 'open' };
  try {
    const p = JSON.parse(raw) as RoomEntryPolicy;
    const valid = ['open', 'vip_only', 'min_level', 'frame_required', 'whitelist_only'];
    return { mode: valid.includes(p?.mode) ? p.mode : 'open' };
  } catch {
    return { mode: 'open' };
  }
}

export function parseUserDecorationsState(row: DbUserRow): { unlocked: string[]; equipped: UserDecorations } {
  try {
    const parsed = row.decorations_json ? (JSON.parse(row.decorations_json) as Record<string, unknown>) : {};
    const unlocked = Array.isArray(parsed.unlocked)
      ? parsed.unlocked.filter((x): x is string => typeof x === 'string')
      : [];
    const eqRaw = (parsed.equipped && typeof parsed.equipped === 'object' ? parsed.equipped : parsed) as Record<string, unknown>;
    return {
      unlocked,
      equipped: {
        frame: typeof eqRaw.frame === 'string' ? eqRaw.frame : DEFAULT_USER_DECORATIONS.frame,
        entryEffect: (typeof eqRaw.entryEffect === 'string' ? eqRaw.entryEffect : DEFAULT_USER_DECORATIONS.entryEffect) as UserDecorations['entryEffect'],
        chatBubble: (typeof eqRaw.chatBubble === 'string' ? eqRaw.chatBubble : DEFAULT_USER_DECORATIONS.chatBubble) as UserDecorations['chatBubble'],
        micWave: (typeof eqRaw.micWave === 'string' ? eqRaw.micWave : DEFAULT_USER_DECORATIONS.micWave) as UserDecorations['micWave'],
        personalBg: (typeof eqRaw.personalBg === 'string' ? eqRaw.personalBg : DEFAULT_USER_DECORATIONS.personalBg) as UserDecorations['personalBg'],
        roomTheme: normalizeRoomThemeId(eqRaw.roomTheme),
      },
    };
  } catch {
    return { unlocked: [], equipped: { ...DEFAULT_USER_DECORATIONS } };
  }
}

export async function getAppSetting(env: PagesEnv, key: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT value FROM app_settings WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  return row ? row.value : null;
}

export async function setAppSetting(env: PagesEnv, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  )
    .bind(key, value)
    .run();
}

export async function getProgressionSettings(env: PagesEnv): Promise<ProgressionSettings> {
  const raw = await getAppSetting(env, 'progression_settings');
  if (!raw) return sanitizeProgressionSettings({});
  try {
    return sanitizeProgressionSettings(JSON.parse(raw));
  } catch {
    return sanitizeProgressionSettings({});
  }
}

export async function getCoinPolicySettings(env: PagesEnv): Promise<CoinPolicySettings> {
  const raw = await getAppSetting(env, 'coin_policy_settings');
  const defaults: CoinPolicySettings = {
    adminMaxDelta: 500_000,
    managerMaxDelta: 2_000_000,
    sensitiveApprovalThreshold: 1_000_000,
    bdMaxPerTransfer: 2_000_000,
    bdDailyLimit: 10_000_000,
    agencyMaxPerTransfer: 500_000,
    agencyDailyLimit: 2_000_000,
    agencyUsesOwnBalance: true,
  };
  if (!raw) return defaults;
  try {
    return { ...defaults, ...(JSON.parse(raw) as Partial<CoinPolicySettings>) };
  } catch {
    return defaults;
  }
}

export async function getCoinExchangeSettings(env: PagesEnv): Promise<CoinExchangeSettings> {
  const raw = await getAppSetting(env, 'coin_exchange_settings');
  if (!raw) return { ...DEFAULT_COIN_EXCHANGE_SETTINGS };
  try {
    return { ...DEFAULT_COIN_EXCHANGE_SETTINGS, ...(JSON.parse(raw) as Partial<CoinExchangeSettings>) };
  } catch {
    return { ...DEFAULT_COIN_EXCHANGE_SETTINGS };
  }
}

export async function getUserById(env: PagesEnv, id: string): Promise<DbUserRow | null> {
  return env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<DbUserRow>();
}

export async function getUserByUsernameOrEmail(env: PagesEnv, identifier: string): Promise<DbUserRow | null> {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return null;
  return env.DB.prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?')
    .bind(clean, clean)
    .first<DbUserRow>();
}

export function hasPermission(user: DbUserRow, perm: StaffPermission): boolean {
  if (user.role === 'super_admin') return true;
  return parseJsonStringArray(user.permissions_json).includes(perm);
}

export async function resolveCustomFrameVisual(
  env: PagesEnv,
  frameId: string | null | undefined
): Promise<ActiveFrameVisual | null> {
  if (!frameId || frameId === 'none') return null;
  const row = await env.DB.prepare(
    'SELECT id, name, badge_label, primary_color, secondary_color, animation_style, frame_image_url FROM custom_frames WHERE id = ? AND enabled = 1'
  )
    .bind(frameId)
    .first<{
      id: string;
      name: string;
      badge_label: string;
      primary_color: string;
      secondary_color: string;
      animation_style: string;
      frame_image_url: string | null;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    badgeLabel: row.badge_label || 'FRAME',
    primaryColor: row.primary_color || '#F3CF65',
    secondaryColor: row.secondary_color || '#B45309',
    animationStyle: (row.animation_style as ActiveFrameVisual['animationStyle']) || 'shimmer',
    frameImageUrl: row.frame_image_url ? resolveMediaAssetUrl(row.frame_image_url) : null,
  };
}

export async function mapPublicUserAsync(
  env: PagesEnv,
  row: DbUserRow,
  progSettings?: ProgressionSettings
): Promise<PublicUser> {
  const prog = progSettings || (await getProgressionSettings(env));
  const decState = parseUserDecorationsState(row);
  const frameMeta = await resolveCustomFrameVisual(env, decState.equipped.frame);
  const idProg = computeLevelProgress('id', Number(row.xp || 0), prog);
  const giftProg = computeLevelProgress('gift', Number(row.gifts_sent_value || 0), prog);
  const gameProg = computeLevelProgress('game', Number(row.game_xp || 0), prog);
  const cleanEmail = (row.email || '').trim().toLowerCase();
  const isOwner = cleanEmail === 'saabj7791@gmail.com';
  const permissions = parseJsonStringArray(row.permissions_json) as StaffPermission[];
  const canManageGifts = isOwner || permissions.includes('manage_games_gifts');

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: resolveMediaAssetUrl(row.avatar_url),
    bio: row.bio || '',
    role: row.role,
    isOwner,
    canManageGifts,
    vipTier: normalizeVipTier(row.vip_tier),
    xp: Number(row.xp || 0),
    gameXp: Number(row.game_xp || 0),
    giftingXp: Number(row.gifts_sent_value || 0),
    coins: Number(row.coins || 0),
    wins: Number(row.wins || 0),
    giftsSentValue: Number(row.gifts_sent_value || 0),
    giftsReceivedValue: Number(row.gifts_received_value || 0),
    idLevel: idProg.level,
    giftingLevel: giftProg.level,
    gameLevel: gameProg.level,
    agencyId: row.agency_id || null,
    bdId: row.bd_id || null,
    isBanned: Boolean(row.is_banned),
    permissions,
    decorations: decState.equipped,
    activeFrameMeta: frameMeta,
  };
}

export async function mapUserProfileAsync(
  env: PagesEnv,
  row: DbUserRow,
  progSettings?: ProgressionSettings
): Promise<UserProfile> {
  const pub = await mapPublicUserAsync(env, row, progSettings);
  const decState = parseUserDecorationsState(row);
  return {
    ...pub,
    email: row.email,
    coins: Number(row.coins || 0),
    exchangeCoins: Number(row.exchange_coins || 0),
    diamonds: Number(row.diamonds ?? row.host_earnings_coins ?? 0),
    lastDailyBonusAt: row.last_daily_bonus_at || null,
    createdAt: row.created_at,
    unlockedDecorations: decState.unlocked,
    isBanned: Boolean(row.is_banned),
  };
}

export async function awardUserCoins(
  env: PagesEnv,
  userId: string,
  delta: number,
  reason: string,
  opts?: { category?: string; actorId?: string; actorName?: string; roomId?: string | null }
): Promise<DbUserRow> {
  const user = await getUserById(env, userId);
  if (!user) throw new Error('User not found.');
  const rounded = Math.round(delta);
  const nextCoins = Math.min(Number.MAX_SAFE_INTEGER, Number(user.coins || 0) + rounded);
  if (nextCoins < 0) throw new Error('Insufficient coins.');

  await env.DB.prepare('UPDATE users SET coins = ? WHERE id = ?').bind(nextCoins, userId).run();
  await env.DB.prepare(
    `INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      userId,
      nextCoins - Number(user.coins || 0),
      reason.slice(0, 140),
      opts?.actorId || null,
      opts?.actorName || null,
      opts?.category || 'treasury',
      new Date().toISOString()
    )
    .run();

  return (await getUserById(env, userId))!;
}

export async function logAdminAction(
  env: PagesEnv,
  actorId: string,
  actorName: string,
  action: string,
  targetLabel: string,
  details: string
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO role_audit_logs (id, actor_id, actor_name, action, target_name, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), actorId, actorName, action, targetLabel, details, new Date().toISOString())
    .run();
}

export async function getGiftOverrides(env: PagesEnv): Promise<Record<string, Partial<GiftItem> & { disabled?: boolean }>> {
  const raw = await getAppSetting(env, 'gift_catalog_overrides');
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, Partial<GiftItem> & { disabled?: boolean }>;
  } catch {
    return {};
  }
}

export async function getResolvedGiftCatalog(
  env: PagesEnv,
  opts?: { includeDisabled?: boolean }
): Promise<{ builtIn: GiftItem[]; custom: GiftItem[] }> {
  const overrides = await getGiftOverrides(env);
  const builtIn = GIFT_CATALOG.map((g) => {
    const ov = overrides[g.id] || {};
    const merged: GiftItem = {
      ...g,
      ...ov,
      id: g.id,
      videoUrl: ov.videoUrl !== undefined ? (ov.videoUrl ? resolveMediaAssetUrl(ov.videoUrl) : null) : (g.videoUrl ? resolveMediaAssetUrl(g.videoUrl) : null),
      enabled: ov.disabled === true ? false : ov.enabled !== false,
      isBuiltIn: true,
    };
    return merged;
  }).filter((g) => (opts?.includeDisabled ? true : g.enabled !== false));

  const customRows = await env.DB.prepare('SELECT * FROM custom_gifts ORDER BY created_at DESC').all<{
    id: string;
    creator_id: string;
    creator_name: string;
    name: string;
    category: GiftCategory;
    cost: number;
    emoji: string;
    description: string;
    video_url: string | null;
    media_type: string | null;
    created_at: string;
  }>();

  const custom = (customRows.results || [])
    .map((r) => {
      const ov = overrides[r.id] || {};
      const item: GiftItem = {
        id: r.id,
        name: ov.name || r.name,
        category: (ov.category || r.category) as GiftCategory,
        cost: Number(ov.cost ?? r.cost),
        accent: 'gold',
        emoji: ov.emoji || r.emoji || '🎁',
        description: ov.description ?? r.description ?? '',
        videoUrl:
          ov.videoUrl !== undefined
            ? ov.videoUrl
              ? resolveMediaAssetUrl(ov.videoUrl)
              : null
            : r.video_url
              ? resolveMediaAssetUrl(r.video_url)
              : null,
        mediaType: (ov.mediaType || r.media_type || (r.video_url ? 'video' : 'emoji')) as GiftItem['mediaType'],
        creatorId: r.creator_id,
        creatorName: r.creator_name,
        enabled: ov.disabled === true ? false : ov.enabled !== false,
        isBuiltIn: false,
      };
      return item;
    })
    .filter((g) => (opts?.includeDisabled ? true : g.enabled !== false));

  return { builtIn, custom };
}

export async function formatDbRoomSummary(env: PagesEnv, row: DbRoomRow): Promise<RoomSummary> {
  const host = await getUserById(env, row.host_id);
  const live = await env.DB.prepare('SELECT seats_json, music_json, speaker_count, member_count FROM room_live_state WHERE room_id = ?')
    .bind(row.id)
    .first<{ seats_json: string; music_json: string; speaker_count?: number; member_count?: number }>();
  let memberCount = 0;
  let speakerCount = 0;
  let isPlayingMusic = false;
  let currentTrackTitle: string | null = null;
  if (live) {
    memberCount = Number(live.member_count || 0);
    speakerCount = Number(live.speaker_count || 0);
    try {
      const parsedSeats = JSON.parse(live.seats_json) as unknown;
      const members = Array.isArray(parsedSeats)
        ? (parsedSeats as Array<{ seatIndex?: number | null }>)
        : parsedSeats && typeof parsedSeats === 'object' && Array.isArray((parsedSeats as { members?: unknown }).members)
          ? ((parsedSeats as { members: Array<{ seatIndex?: number | null }> }).members)
          : [];
      if (members.length > 0) {
        memberCount = members.length;
        speakerCount = members.filter((m) => m.seatIndex !== null && m.seatIndex !== undefined).length;
      }
    } catch {}
    try {
      const music = JSON.parse(live.music_json) as { isPlaying?: boolean; customTitle?: string | null };
      isPlayingMusic = Boolean(music?.isPlaying);
      currentTrackTitle = music?.customTitle || null;
    } catch {}
  }

  return {
    id: row.id,
    roomNumber: row.room_number || '10251974',
    name: row.name,
    topic: row.topic,
    category: (row.category as RoomSummary['category']) || 'Voice & Music',
    hostId: row.host_id,
    hostName: row.host_name,
    hostAvatarUrl: host ? resolveMediaAssetUrl(host.avatar_url) : undefined,
    isPrivate: Boolean(row.is_private),
    maxSeats: Number(row.max_seats || 8),
    themeId: normalizeRoomThemeId(row.theme_id),
    customBgUrl: row.custom_bg_url ? resolveMediaAssetUrl(row.custom_bg_url) : null,
    coverUrl: row.cover_url ? resolveMediaAssetUrl(row.cover_url) : null,
    entryPolicy: parseRoomEntryPolicy(row.entry_policy_json),
    assignedStaffIds: parseJsonStringArray(row.assigned_staff_ids_json),
    activeGame: 'none',
    memberCount,
    speakerCount,
    isPlayingMusic,
    currentTrackTitle,
    createdAt: row.created_at,
  };
}

export function canEditRoomSettings(user: DbUserRow, room: DbRoomRow): boolean {
  if (user.role === 'super_admin' || room.host_id === user.id) return true;
  if (hasPermission(user, 'manage_rooms')) return true;
  const assigned = parseJsonStringArray(room.assigned_staff_ids_json);
  if (assigned.includes(user.id)) return true;
  const roomAdmins = parseJsonStringArray(room.room_admins_json);
  return roomAdmins.includes(user.id);
}

export async function generateUniqueRoomNumber(env: PagesEnv): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const candidate = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
    const existing = await env.DB.prepare('SELECT id FROM rooms WHERE room_number = ?')
      .bind(candidate)
      .first();
    if (!existing) return candidate;
  }
  return String(Date.now()).slice(-8);
}

export async function listCustomFrames(env: PagesEnv, activeOnly = false) {
  const rows = await env.DB.prepare(
    activeOnly
      ? 'SELECT * FROM custom_frames WHERE enabled = 1 ORDER BY created_at DESC'
      : 'SELECT * FROM custom_frames ORDER BY created_at DESC'
  ).all<{
    id: string;
    name: string;
    description: string;
    category: string;
    membership_level: string;
    badge_label: string;
    primary_color: string;
    secondary_color: string;
    animation_style: string;
    frame_image_url: string | null;
    enabled: number;
    default_duration_days: number;
    approved_for_staff: number;
    price_coins: number;
    created_by: string | null;
    created_at: string;
  }>();

  return (rows.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    category: (r.category as 'frame' | 'entry' | 'membership') || 'frame',
    membershipLevel: (r.membership_level as 'standard' | 'vip' | 'svip' | 'royal') || 'royal',
    badgeLabel: r.badge_label || 'FRAME',
    primaryColor: r.primary_color || '#F3CF65',
    secondaryColor: r.secondary_color || '#B45309',
    animationStyle: (r.animation_style as 'shimmer' | 'pulse' | 'aurora' | 'crown_rain' | 'none') || 'shimmer',
    frameImageUrl: r.frame_image_url ? resolveMediaAssetUrl(r.frame_image_url) : null,
    enabled: Boolean(r.enabled),
    defaultDurationDays: Number(r.default_duration_days || 30),
    approvedForStaff: Boolean(r.approved_for_staff ?? 1),
    priceCoins: Number(r.price_coins || 0),
    createdBy: r.created_by || 'Owner',
    createdAt: r.created_at,
  }));
}

export async function isDecorationUnlocked(
  env: PagesEnv,
  user: DbUserRow,
  category: string,
  itemId: string
): Promise<boolean> {
  const dec = parseUserDecorationsState(user);
  const item = DECORATION_CATALOG.find((d) => d.category === category && d.id === itemId);
  if (item) {
    return isDecorationUnlockedForUser(item, dec.unlocked, normalizeVipTier(user.vip_tier), user.role);
  }
  return dec.unlocked.includes(`${category}:${itemId}`);
}
