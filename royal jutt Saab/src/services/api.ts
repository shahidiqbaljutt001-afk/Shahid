import type {
  AdminAuditRecord,
  AdminCoinExchangeLedgerRecord,
  AutoGameBetRecord,
  AutoGameHistoryRecord,
  AutoGamePublicState,
  BannerTargetTab,
  BlockedUserItem,
  BondRecord,
  BondsOverviewResponse,
  BondType,
  CoinAdjustmentRequest,
  CoinExchangeRecord,
  CoinExchangeSettings,
  CoinPackageItem,
  CoinPolicySettings,
  CoinQuotaStatus,
  CoinSaleRecord,
  CoinTransactionRecord,
  CustomFrameDefinition,
  CustomRoleDefinition,
  DailyRewardSettings,
  DecorationCategory,
  DecorationItem,
  DirectMessageRecord,
  DmMessageType,
  DmPrivacySetting,
  FamilyChatMessage,
  FamilyEmblem,
  FamilyInviteRecord,
  FamilyMemberItem,
  FamilySummary,
  FrameOwnershipInfo,
  FrameStylePreset,
  FrameTextFont,
  FrameTextPosition,
  FruitWheelRoundRecord,
  FruitWheelSettings,
  GalleryMediaItem,
  GalleryType,
  GameControlConfig,
  GameLeaderboardEntry,
  GameRecentMatchRecord,
  GameRoomSummary,
  GiftCategory,
  GiftItem,
  GiftTransactionRecord,
  GlobalAnnouncementRecord,
  GlobalCoinLedgerRecord,
  HomeBanner,
  HostBankAccountRecord,
  HostCenterDashboardResponse,
  HostCenterSettings,
  HostDiamondExchangeRecord,
  HostRewardClaimRecord,
  HostStatus,
  HostWithdrawalRecord,
  InboxConversation,
  JackpotSlotRoundRecord,
  JackpotSlotSettings,
  MembershipLevel,
  MomentComment,
  MomentItem,
  PayPalCoinPackage,
  PeriodType,
  PublicUser,
  RoomActivityItem,
  RoomCategory,
  RoomChatPermission,
  RoomContributionsResponse,
  RoomEntryPolicy,
  RoomKickRecord,
  RoomLuckyBagState,
  RoomMicPermission,
  RoomMode,
  RoomOwnerGalleryRecord,
  RoomPkBattleState,
  RoomSummary,
  RoomThemeId,
  SafetyReportRecord,
  SocialFriendItem,
  SocialSummary,
  StaffPermission,
  TopGifterEntry,
  UserGiftInventoryItem,
  UserPrivilegeGrant,
  UserProfile,
  UserRole,
  VipTier,
  WalletSummaryResponse,
  YouTubeSearchResult,
  YouTubeVideoStatistics,
} from '../shared/types';
import type { ProgressionSettings } from '../shared/levels';
import { mediaContentType } from './mediaUtils';

export const PAYPAL_COIN_PACKAGES: PayPalCoinPackage[] = [
  { id: 'royal-starter', name: 'Royal Starter', coins: 100_000, bonusCoins: 10_000, priceUsd: 1.99 },
  { id: 'royal-champion', name: 'Royal Champion', coins: 500_000, bonusCoins: 75_000, priceUsd: 7.99 },
  { id: 'royal-emperor', name: 'Royal Emperor', coins: 1_000_000, bonusCoins: 200_000, priceUsd: 14.99 },
  { id: 'royal-sovereign', name: 'Royal Sovereign', coins: 5_000_000, bonusCoins: 1_000_000, priceUsd: 49.99 },
];

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    const stored = localStorage.getItem('royal_auth_token');
    if (stored) {
      inMemoryToken = stored;
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function savePersistedSession(token: string, user: UserProfile) {
  setAuthToken(token);
  try {
    localStorage.setItem('royal_auth_token', token);
    localStorage.setItem('royal_user_profile', JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearPersistedSession() {
  setAuthToken(null);
  try {
    localStorage.removeItem('royal_auth_token');
    localStorage.removeItem('royal_user_profile');
  } catch {
    // ignore storage errors
  }
}

export function isStaffOrOwnerUser(user: UserProfile | PublicUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.isOwner ||
      user.role === 'super_admin' ||
      user.role === 'admin' ||
      user.role === 'manager'
  );
}

export function canUserManageGifts(user: UserProfile | PublicUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.isOwner ||
      user.canManageGifts ||
      user.role === 'super_admin' ||
      (user.permissions || []).includes('manage_games_gifts')
  );
}

export function canUserManageHomeBanners(user: UserProfile | PublicUser | null | undefined): boolean {
  return isStaffOrOwnerUser(user);
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('X-Requested-With')) headers.set('X-Requested-With', 'RoyalJutt');
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }
  const responseText = await response.text();
  let body: unknown;
  if (responseText) {
    try {
      body = JSON.parse(responseText);
    } catch {
      const looksHtml = /^\s*<!doctype|^\s*<html/i.test(responseText);
      throw new Error(
        looksHtml
          ? `API route ${url} returned HTML instead of JSON. Ensure Cloudflare Pages Functions are deployed cleanly.`
          : `Server returned an invalid response (${response.status}).`
      );
    }
  }
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
          ? body.message
          : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  if (body === undefined) throw new Error('Server returned an empty response.');
  return body as T;
}

// ============================================================================
// Authentication & Sessions (Cloudflare D1 / Express SQLite)
// ============================================================================
export async function loginWithCredentialsApi(
  identifier: string,
  password: string
): Promise<{ token: string; user: UserProfile }> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  savePersistedSession(res.token, res.user);
  return res;
}

export async function registerAccountApi(payload: {
  username: string;
  displayName: string;
  email: string;
  password: string;
  avatarUrl: string;
  isOver18: boolean;
}): Promise<{ token: string; user: UserProfile }> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  savePersistedSession(res.token, res.user);
  return res;
}

export async function requestPasswordResetApi(identifier: string): Promise<{ ok: boolean; message?: string }> {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier, email: identifier }),
  });
}

export async function resetPasswordApi(payload: {
  identifier: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: boolean; token: string; user: UserProfile }> {
  const res = await apiFetch<{ ok: boolean; token: string; user: UserProfile }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.token && res.user) savePersistedSession(res.token, res.user);
  return res;
}

export async function fetchSession(): Promise<{ token: string; user: UserProfile } | null> {
  const localToken = getAuthToken();
  const localUserJson = typeof localStorage !== 'undefined' ? localStorage.getItem('royal_user_profile') : null;

  try {
    const res = await fetch('/api/auth/me', {
      headers: {
        ...(localToken ? { Authorization: `Bearer ${localToken}` } : {}),
        'X-Requested-With': 'RoyalJutt',
      },
      credentials: 'same-origin',
    });
    if (res.ok) {
      const data = (await res.json()) as { user?: UserProfile | null };
      if (data?.user) {
        const activeToken = localToken || 'cookie-session';
        savePersistedSession(activeToken, data.user);
        return { token: activeToken, user: data.user };
      }
      if (data?.user === null) {
        clearPersistedSession();
        return null;
      }
    } else if (res.status === 401 || res.status === 403) {
      clearPersistedSession();
      return null;
    }
  } catch {
    // Network unreachable; restore persisted profile temporarily
  }

  if (localToken && localUserJson) {
    try {
      const user = JSON.parse(localUserJson) as UserProfile;
      return { token: localToken, user };
    } catch {
      clearPersistedSession();
    }
  }
  return null;
}

export async function fetchServerAuthMe(): Promise<{ user: UserProfile | null } | null> {
  try {
    return await apiFetch<{ user: UserProfile | null }>('/api/auth/me');
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: {
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
      'X-Requested-With': 'RoyalJutt',
    },
    credentials: 'same-origin',
  }).catch(() => {});
  clearPersistedSession();
}

export async function deleteMyAccountApi(password: string): Promise<{ ok: boolean }> {
  await apiFetch('/api/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  clearPersistedSession();
  return { ok: true };
}

// ============================================================================
// Profile & Decorations
// ============================================================================
export async function updateProfile(payload: {
  displayName: string;
  bio: string;
  avatarUrl: string;
}): Promise<{ user: UserProfile }> {
  const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

export async function uploadProfileAvatar(file: File): Promise<{ avatarUrl: string; user: UserProfile }> {
  const res = await apiFetch<{ avatarUrl: string; user: UserProfile }>('/api/profile/avatar-upload', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'X-File-Name': encodeURIComponent(file.name || 'avatar.jpg'),
    },
    body: file,
  });
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

export async function fetchPersonalPageApi(userId: string): Promise<{ user: PublicUser }> {
  return apiFetch(`/api/users/${encodeURIComponent(userId)}/personal-page`);
}

export async function unlockDecorationApi(
  category: DecorationCategory,
  itemId: string,
  equip = true
): Promise<{ user: UserProfile; unlockedItem?: DecorationItem; spentCoins: number }> {
  const res = await apiFetch<{ user: UserProfile; unlockedItem?: DecorationItem; spentCoins: number }>(
    '/api/decorations/unlock',
    {
      method: 'POST',
      body: JSON.stringify({ category, itemId, equip }),
    }
  );
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

export async function equipDecorationApi(
  category: DecorationCategory,
  itemId: string
): Promise<{ user: UserProfile }> {
  const res = await apiFetch<{ user: UserProfile }>('/api/decorations/equip', {
    method: 'POST',
    body: JSON.stringify({ category, itemId }),
  });
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

// ============================================================================
// Rooms & Live Rooms ('royal-jutt-rooms' R2)
// ============================================================================
export async function fetchRooms(): Promise<RoomSummary[]> {
  const res = await apiFetch<{ rooms: RoomSummary[] }>('/api/rooms');
  return Array.isArray(res?.rooms) ? res.rooms : [];
}

export async function createRoom(payload: {
  name: string;
  roomNumber?: string;
  topic: string;
  category: RoomCategory;
  maxSeats: number;
  isPrivate: boolean;
  passcode?: string;
  themeId?: RoomThemeId;
}): Promise<RoomSummary> {
  const res = await apiFetch<{ room: RoomSummary }>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.room;
}

export async function lookupRoomApi(identifier: string): Promise<{ room: RoomSummary }> {
  return apiFetch(`/api/rooms/lookup/${encodeURIComponent(identifier)}`);
}

export async function verifyRoomPasscode(roomId: string, passcode: string): Promise<boolean> {
  const res = await apiFetch<{ allowed?: boolean; ok?: boolean }>(
    `/api/rooms/${encodeURIComponent(roomId)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }
  );
  return Boolean(res.allowed ?? res.ok);
}

export async function fetchRoomLiveStateApi(roomId: string): Promise<Record<string, unknown>> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/live`);
}

export async function sendRoomLiveActionApi(
  roomId: string,
  payload: Record<string, unknown>
): Promise<{ state?: Record<string, unknown> }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/action`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateRoomSeatsApi(roomId: string, maxSeats: number): Promise<{ maxSeats?: number; room?: RoomSummary }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/seats`, {
    method: 'PATCH',
    body: JSON.stringify({ maxSeats }),
  });
}

export async function updateRoomSettingsApi(
  roomId: string,
  payload: {
    name?: string;
    roomNumber?: string;
    announcement?: string;
    coverUrl?: string | null;
    memberFee?: number;
    requireMicRequests?: boolean;
    micPermission?: RoomMicPermission;
    chatPermission?: RoomChatPermission;
    roomMode?: RoomMode;
    superMicEnabled?: boolean;
    roomAdminIds?: string[];
    blacklistIds?: string[];
    maxSeats?: number;
    passcode?: string;
    clearPasscode?: boolean;
    themeId?: RoomThemeId | string;
    clearCustomBg?: boolean;
  }
): Promise<{ room: RoomSummary }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateRoomControlApi(
  roomId: string,
  payload: {
    name?: string;
    roomNumber?: string;
    topic?: string;
    category?: RoomCategory;
    maxSeats?: number;
    themeId?: RoomThemeId | string;
    customBgUrl?: string | null;
  }
): Promise<{ room: RoomSummary }> {
  return apiFetch(`/api/control/rooms/${encodeURIComponent(roomId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteRoomApi(roomId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' });
}

export async function uploadRoomThemeApi(
  roomId: string,
  file: File
): Promise<{ customBgUrl: string; room: RoomSummary }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/theme-upload`, {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'X-File-Name': encodeURIComponent(file.name || 'room-theme.jpg'),
    },
    body: file,
  });
}

export async function uploadRoomCoverApi(
  roomId: string,
  file: File
): Promise<{ url: string; room: RoomSummary }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/cover-upload`, {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'X-File-Name': encodeURIComponent(file.name || 'cover.jpg'),
    },
    body: file,
  });
}

export async function uploadRoomMusic(
  roomId: string,
  file: File
): Promise<{ url: string; title: string }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/music-upload`, {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'track.mp3'),
    },
    body: file,
  });
}

export async function recordRoomVisitApi(roomId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/visit`, { method: 'POST' });
}

export async function fetchRoomContributionsApi(
  roomId: string,
  period: 'day' | 'week' | 'month' | 'all'
): Promise<RoomContributionsResponse> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/contributions?period=${encodeURIComponent(period)}`);
}

export interface RoomModerationUser {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
}

export async function fetchRoomModerationApi(roomId: string): Promise<{
  admins: RoomModerationUser[];
  blacklisted: RoomModerationUser[];
  kickHistory: RoomKickRecord[];
}> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/moderation`);
}

export async function addRoomAdminApi(roomId: string, identifier: string): Promise<{ room: RoomSummary; roomAdminIds?: string[] }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/admins`, {
    method: 'POST',
    body: JSON.stringify({ identifier, targetUserId: identifier }),
  });
}

export async function removeRoomAdminApi(roomId: string, targetUserId: string): Promise<{ room: RoomSummary; roomAdminIds?: string[] }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/admins/${encodeURIComponent(targetUserId)}`, {
    method: 'DELETE',
  });
}

export async function cleanRoomChatApi(roomId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/clean-chat`, { method: 'POST' });
}

export async function fetchRoomActivityApi(roomId: string): Promise<{ activity: RoomActivityItem[]; logs?: RoomActivityItem[] }> {
  const res = await apiFetch<{ activity?: RoomActivityItem[]; logs?: RoomActivityItem[] }>(
    `/api/rooms/${encodeURIComponent(roomId)}/activity`
  );
  return { activity: res.activity || res.logs || [] };
}

export async function fetchRoomLuckyBagsApi(roomId: string): Promise<{ luckyBags: RoomLuckyBagState[] }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/lucky-bags`);
}

export async function createRoomLuckyBagApi(
  roomId: string,
  payload: { totalCoins: number; totalSlots: number; message?: string; durationSec?: number }
): Promise<{ bag?: RoomLuckyBagState; user: UserProfile; id?: string }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/lucky-bags`, {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      totalClaims: payload.totalSlots,
    }),
  });
}

export async function claimRoomLuckyBagApi(
  roomId: string,
  bagId: string
): Promise<{ bag?: RoomLuckyBagState; claimedAmount: number; amount?: number; user: UserProfile }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/lucky-bags/${encodeURIComponent(bagId)}/claim`, {
    method: 'POST',
  });
}

export async function fetchRoomPkApi(roomId: string): Promise<{ pkBattle: RoomPkBattleState | null }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/pk`);
}

export async function startRoomPkApi(
  roomId: string,
  payload: { leftUserId: string; rightUserId: string; durationSec?: number; title?: string }
): Promise<{ pkBattle: RoomPkBattleState }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/pk/start`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function endRoomPkApi(roomId: string): Promise<{ pkBattle: RoomPkBattleState | null; ok?: boolean }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/pk/end`, { method: 'POST' });
}

// Room Galleries
export async function fetchRoomGalleriesApi(roomId: string): Promise<{ galleries: RoomOwnerGalleryRecord[] }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/galleries`);
}

export async function fetchRoomGalleryMediaApi(roomId: string, galleryId: string): Promise<GalleryMediaItem[]> {
  const res = await fetchRoomGalleriesApi(roomId);
  const g = res.galleries.find((x) => x.id === galleryId);
  return ((g as unknown as { mediaItems?: GalleryMediaItem[] })?.mediaItems) || [];
}

export async function saveRoomGalleryApi(
  roomId: string,
  payload: { id?: string; title: string; galleryType: GalleryType; coinPrice: number }
): Promise<{ gallery: RoomOwnerGalleryRecord; galleries: RoomOwnerGalleryRecord[] }> {
  await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/galleries`, {
    method: 'POST',
    body: JSON.stringify({
      id: payload.id,
      name: payload.title,
      isLocked: payload.galleryType !== 'standard' || payload.coinPrice > 0,
      coinPrice: payload.coinPrice,
    }),
  });
  const list = await fetchRoomGalleriesApi(roomId);
  return { galleries: list.galleries, gallery: list.galleries[0] };
}

export async function uploadGalleryMediaApi(
  roomId: string,
  galleryId: string,
  file: File
): Promise<{ galleries: RoomOwnerGalleryRecord[] }> {
  await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/galleries/${encodeURIComponent(galleryId)}/gallery-upload`, {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'gallery.jpg'),
    },
    body: file,
  });
  return fetchRoomGalleriesApi(roomId);
}

export async function deleteGalleryMediaApi(
  roomId: string,
  mediaId: string
): Promise<{ ok: boolean; galleries: RoomOwnerGalleryRecord[] }> {
  await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/galleries/media/${encodeURIComponent(mediaId)}`, {
    method: 'DELETE',
  });
  const list = await fetchRoomGalleriesApi(roomId);
  return { ok: true, galleries: list.galleries };
}

export async function purchaseGalleryAccessApi(
  _roomId: string,
  galleryId: string
): Promise<{ ok: boolean; coinsPaid: number; user: UserProfile }> {
  return apiFetch(`/api/rooms/galleries/${encodeURIComponent(galleryId)}/purchase`, { method: 'POST' });
}

// ============================================================================
// YouTube Music Lookup
// ============================================================================
function extractYouTubeVideoId(input: string): string | null {
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  try {
    const url = new URL(input);
    const id = url.hostname.endsWith('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v');
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function searchYouTube(query: string): Promise<YouTubeSearchResult[]> {
  const cleanQuery = query.trim().slice(0, 120);
  if (!cleanQuery) return [];
  const directId = extractYouTubeVideoId(cleanQuery);
  try {
    const data = await apiFetch<{ results?: YouTubeSearchResult[] }>(
      `/api/youtube/search?q=${encodeURIComponent(cleanQuery)}`
    );
    if (Array.isArray(data?.results) && data.results.length > 0) return data.results;
  } catch {
    // Fallback to direct video ID metadata if available
  }
  if (directId) {
    return [{
      videoId: directId,
      title: 'YouTube Track',
      channel: 'YouTube',
      thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
      durationText: 'Video',
      statistics: null,
    }];
  }
  return [];
}

export async function resolveYouTubeVideo(input: string): Promise<YouTubeSearchResult> {
  const clean = input.trim();
  const data = await apiFetch<{ video?: YouTubeSearchResult } & Partial<YouTubeSearchResult>>(
    `/api/youtube/resolve?url=${encodeURIComponent(clean)}&input=${encodeURIComponent(clean)}`
  );
  if (data.video) return data.video;
  if (data.videoId) {
    return {
      videoId: data.videoId,
      title: data.title || 'YouTube Track',
      channel: data.channel || 'YouTube',
      thumbnail: data.thumbnail || `https://i.ytimg.com/vi/${data.videoId}/hqdefault.jpg`,
      durationText: data.durationText || 'Video',
      statistics: null,
    };
  }
  throw new Error('Could not resolve that YouTube link.');
}

export async function refreshYouTubeStatisticsApi(
  videoIds: string[]
): Promise<Record<string, YouTubeVideoStatistics | null>> {
  return Object.fromEntries(videoIds.slice(0, 50).map((videoId) => [videoId, null]));
}

// ============================================================================
// Wallet, Coin Exchange & PayPal
// ============================================================================
export async function fetchWallet(): Promise<WalletSummaryResponse> {
  return apiFetch('/api/wallet');
}

export async function claimDailyBonus(): Promise<{ user: UserProfile; awarded: number }> {
  const res = await apiFetch<{ user: UserProfile; awarded?: number; amount?: number }>('/api/wallet/daily-bonus', {
    method: 'POST',
  });
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return { user: res.user, awarded: Number(res.awarded ?? res.amount ?? 0) };
}

export async function exchangeCoinsApi(
  amount: number,
  idempotencyKey: string
): Promise<{
  user: UserProfile;
  record: CoinExchangeRecord;
  duplicate: boolean;
  exchangeSettings: CoinExchangeSettings;
  exchangeHistory: CoinExchangeRecord[];
}> {
  const res = await apiFetch<{
    user: UserProfile;
    record: CoinExchangeRecord;
    duplicate: boolean;
    exchangeSettings: CoinExchangeSettings;
    exchangeHistory: CoinExchangeRecord[];
  }>('/api/wallet/exchange', {
    method: 'POST',
    body: JSON.stringify({ amount, idempotencyKey }),
  });
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

export async function createPayPalCoinOrder(
  packageId: string,
  returnUrl?: string,
  cancelUrl?: string
): Promise<{ orderId: string; approvalUrl: string }> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return apiFetch('/api/paypal/create-order', {
    method: 'POST',
    body: JSON.stringify({
      packageId,
      returnUrl: returnUrl || origin,
      cancelUrl: cancelUrl || origin,
    }),
  });
}

export async function capturePayPalCoinPayment(
  orderId: string
): Promise<{ duplicate: boolean; coinsCredited: number; ownCoins: number }> {
  return apiFetch('/api/paypal/capture-order', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
}

export async function fetchAdminCoinExchangeApi(): Promise<{
  settings: CoinExchangeSettings;
  stats: { totalExchanges: number; totalSourceCoins: number; totalExchangeCoinsIssued: number };
  recentExchanges: AdminCoinExchangeLedgerRecord[];
}> {
  return apiFetch('/api/control/coin-exchange');
}

export async function updateAdminCoinExchangeApi(patch: {
  enabled?: boolean;
  rateFromCoins?: number;
  rateToExchangeCoins?: number;
  minExchangeAmount?: number;
}): Promise<{ settings: CoinExchangeSettings }> {
  return apiFetch('/api/control/coin-exchange', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

// ============================================================================
// Gifts & Inventory ('royal-jutt-gifts' R2)
// ============================================================================
export async function fetchGifts(): Promise<{ builtIn: GiftItem[]; custom: GiftItem[] }> {
  return apiFetch('/api/gifts');
}

export async function fetchControlGiftsApi(): Promise<{ builtIn: GiftItem[]; custom: GiftItem[] }> {
  return apiFetch('/api/control/gifts');
}

export async function uploadGiftMedia(file: File): Promise<{ mediaUrl: string; mediaType: 'video' | 'image' }> {
  return apiFetch('/api/gifts/upload-media', {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'gift_media.mp4'),
    },
    body: file,
  });
}

export async function createCustomGift(payload: {
  name: string;
  category: GiftCategory;
  cost: number;
  emoji: string;
  description: string;
  mediaUrl: string | null;
  thumbnailUrl?: string | null;
  mediaType: 'video' | 'image' | 'emoji';
}): Promise<{ gift: GiftItem }> {
  return apiFetch('/api/gifts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateControlGiftApi(
  giftId: string,
  payload: {
    name?: string;
    cost?: number;
    category?: GiftCategory;
    description?: string;
    emoji?: string;
    videoUrl?: string | null;
    thumbnailUrl?: string | null;
    mediaType?: 'video' | 'image' | 'emoji';
    enabled?: boolean;
  }
): Promise<{ gift: GiftItem }> {
  return apiFetch(`/api/control/gifts/${encodeURIComponent(giftId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteCustomGift(giftId: string): Promise<void> {
  await apiFetch(`/api/gifts/${encodeURIComponent(giftId)}`, { method: 'DELETE' });
}

export async function syncCloudGiftsToServerApi(gifts: GiftItem[]): Promise<{
  synced: number;
  catalog: { builtIn: GiftItem[]; custom: GiftItem[] };
}> {
  return apiFetch('/api/control/gifts/restore', {
    method: 'POST',
    body: JSON.stringify({ gifts }),
  });
}

export async function exportGiftsBackupApi(): Promise<{
  exportedAt: string;
  builtIn: GiftItem[];
  custom: GiftItem[];
}> {
  return apiFetch('/api/control/gifts/export');
}

export async function restoreGiftsBackupApi(gifts: GiftItem[]): Promise<{
  restored: number;
  catalog: { builtIn: GiftItem[]; custom: GiftItem[] };
}> {
  return apiFetch('/api/control/gifts/restore', {
    method: 'POST',
    body: JSON.stringify({ gifts }),
  });
}

export interface GiftAdminCandidate {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  isOwner: boolean;
  canManageGifts: boolean;
  explicitGiftPerm: boolean;
}

export async function fetchGiftAdminsApi(): Promise<{ admins: GiftAdminCandidate[] }> {
  return apiFetch('/api/control/gift-admins');
}

export async function setGiftAdminApi(userId: string, canManageGifts: boolean): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/control/gift-admins/${encodeURIComponent(userId)}`, {
    method: 'POST',
    body: JSON.stringify({ canManageGifts }),
  });
}

export async function fetchGiftInventoryApi(): Promise<{ items: UserGiftInventoryItem[] }> {
  return apiFetch('/api/gifts/inventory');
}

export async function buyGiftToInventoryApi(
  giftId: string,
  quantity = 1
): Promise<{
  user: UserProfile;
  item?: UserGiftInventoryItem;
  totalCost: number;
  items: UserGiftInventoryItem[];
}> {
  return apiFetch('/api/gifts/inventory/buy', {
    method: 'POST',
    body: JSON.stringify({ giftId, quantity }),
  });
}

// ============================================================================
// Home Banners (D1 + R2 'royal-jutt-rooms')
// ============================================================================
export async function fetchHomeBannersApi(): Promise<HomeBanner[]> {
  try {
    const res = await apiFetch<{ banners?: HomeBanner[] }>('/api/banners');
    return Array.isArray(res?.banners) ? res.banners : [];
  } catch {
    return [];
  }
}

export async function uploadBannerImageApi(file: File): Promise<{ imageUrl: string }> {
  return apiFetch('/api/banners/upload', {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'banner.jpg'),
    },
    body: file,
  });
}

export async function createHomeBannerApi(payload: {
  title: string;
  subtitle: string;
  imageUrl?: string | null;
  targetTab: BannerTargetTab;
  showTextOverlay?: boolean;
  order?: number;
  enabled?: boolean;
  badge?: string;
  gradient?: string;
  targetRoomId?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<{ ok: boolean; id?: string }> {
  return apiFetch('/api/banners', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateHomeBannerApi(
  id: string,
  payload: Partial<Omit<HomeBanner, 'id' | 'createdAt' | 'createdBy'>>
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/banners/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteHomeBannerApi(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/banners/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// Rankings & Control Panel Admin APIs
// ============================================================================
export async function fetchRankings(): Promise<{
  byCoins: PublicUser[];
  byGifts: PublicUser[];
  byWins: PublicUser[];
  recentGifts: GiftTransactionRecord[];
}> {
  return apiFetch('/api/rankings');
}

export async function fetchTopGiftersApi(period: PeriodType): Promise<{
  period: PeriodType;
  gifters: TopGifterEntry[];
}> {
  return apiFetch(`/api/rankings/gifters?period=${encodeURIComponent(period)}`);
}

export async function fetchControlStatus(): Promise<{
  role: UserRole;
  hasSuperAdmin: boolean;
  envPasscodeConfigured: boolean;
  hasSavedPasscode: boolean;
  firstRunAvailable: boolean;
}> {
  return apiFetch('/api/control/status');
}

export async function claimSuperAdmin(passcode: string): Promise<{ user: UserProfile }> {
  return apiFetch('/api/control/claim-super-admin', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function changeSuperAdminPasscode(
  currentPasscode: string,
  newPasscode: string
): Promise<{ ok: boolean; hasSavedPasscode: boolean }> {
  return apiFetch('/api/control/change-super-admin-passcode', {
    method: 'POST',
    body: JSON.stringify({ currentPasscode, newPasscode }),
  });
}

export interface ControlFinancialReport {
  economy: { circulatingCoins: number; totalUsers: number; totalStaff: number };
  salesSummary: { totalSalesCount: number; totalCoinsSold: number; totalCommissions: number };
  gamesStats: { totalAutoBets: number; totalWagered: number; totalPaidOut: number };
  gifts24h: { giftCount24h: number; giftVolume24h: number };
  sellerBreakdown: Array<{
    sellerId: string;
    sellerName: string;
    salesCount: number;
    coinsSold: number;
    commissionEarned: number;
  }>;
}

export async function fetchControlDashboard(query = ''): Promise<{
  stats: {
    totalUsers: number;
    totalRooms: number;
    totalCoins: number;
    totalGiftsValue: number;
    totalAgencies: number;
    totalBds: number;
    totalAdmins: number;
    minted24h: number;
    deducted24h: number;
  };
  users: PublicUser[];
  bdList: PublicUser[];
  agencyList: PublicUser[];
  hierarchyHosts: PublicUser[];
  agencyRoster: PublicUser[];
  rooms: RoomSummary[];
  auditLogs: AdminAuditRecord[];
  coinPolicy: CoinPolicySettings;
  myCoinQuota: CoinQuotaStatus;
  recentLedger: GlobalCoinLedgerRecord[];
  customRoles: CustomRoleDefinition[];
  staffList: PublicUser[];
  customFrames: CustomFrameDefinition[];
  privilegeGrants: UserPrivilegeGrant[];
  coinPackages: CoinPackageItem[];
  coinSales: CoinSaleRecord[];
  pendingRequests: CoinAdjustmentRequest[];
  reports: ControlFinancialReport | null;
}> {
  return apiFetch(`/api/control/dashboard?q=${encodeURIComponent(query)}`);
}

export async function updateUserRoleApi(userId: string, role: UserRole): Promise<{ user: PublicUser }> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/role`, {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
}

export async function updateUserVipApi(userId: string, vipTier: VipTier): Promise<{ user: PublicUser }> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/vip`, {
    method: 'POST',
    body: JSON.stringify({ vipTier }),
  });
}

export async function adjustUserCoinsApi(
  userId: string,
  delta: number | undefined,
  reason: string,
  setExactBalance?: number
): Promise<{
  user?: PublicUser;
  actorCoins?: number;
  quota?: CoinQuotaStatus;
  pendingApproval?: boolean;
  request?: CoinAdjustmentRequest;
}> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/coins`, {
    method: 'POST',
    body: JSON.stringify({ delta, reason, setExactBalance }),
  });
}

export async function distributeCoinsApi(params: {
  identifier: string;
  delta?: number;
  setExactBalance?: number;
  reason: string;
}): Promise<{
  user?: PublicUser;
  actorCoins?: number;
  quota?: CoinQuotaStatus;
  pendingApproval?: boolean;
  request?: CoinAdjustmentRequest;
}> {
  return apiFetch('/api/control/coins/distribute', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function distributeCoinsAllApi(payload: {
  delta: number;
  reason?: string;
}): Promise<{
  count: number;
  appliedDelta: number;
  totalDistributed: number;
  updatedUserIds: string[];
}> {
  return apiFetch('/api/control/coins/distribute-all', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCoinPolicyApi(policy: Partial<CoinPolicySettings>): Promise<{ coinPolicy: CoinPolicySettings }> {
  return apiFetch('/api/control/coin-policy', {
    method: 'POST',
    body: JSON.stringify(policy),
  });
}

export async function fetchControlLedgerApi(
  query = '',
  category = 'all'
): Promise<{
  ledger: GlobalCoinLedgerRecord[];
  quota: CoinQuotaStatus;
  stats24h: { minted24h: number; deducted24h: number };
}> {
  return apiFetch(`/api/control/ledger?q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}`);
}

export async function toggleUserBanApi(userId: string, banned: boolean): Promise<{ user: PublicUser }> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/ban`, {
    method: 'POST',
    body: JSON.stringify({ banned }),
  });
}

export async function assignBdAgencyApi(identifier: string, bdId?: string, remove = false): Promise<{ user: PublicUser }> {
  return apiFetch('/api/control/bd/assign-agency', {
    method: 'POST',
    body: JSON.stringify({ identifier, bdId, remove }),
  });
}

export async function assignAgencyHostApi(identifier: string, remove = false, agencyId?: string): Promise<{ user: PublicUser }> {
  return apiFetch('/api/control/agency/assign', {
    method: 'POST',
    body: JSON.stringify({ identifier, remove, agencyId }),
  });
}

export async function createCustomRoleApi(payload: {
  name: string;
  baseRole: 'manager' | 'admin' | 'coin_seller';
  badgeColor: string;
  permissions: StaffPermission[];
  description?: string;
}): Promise<{ customRole?: CustomRoleDefinition; id?: string }> {
  return apiFetch('/api/control/custom-roles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteCustomRoleApi(roleId: string): Promise<{ deleted?: boolean; ok?: boolean }> {
  return apiFetch(`/api/control/custom-roles/${encodeURIComponent(roleId)}`, { method: 'DELETE' });
}

export async function createStaffAccountApi(payload: {
  username: string;
  displayName: string;
  email: string;
  password: string;
  role: 'manager' | 'admin' | 'coin_seller';
  customRoleId?: string | null;
  permissions?: StaffPermission[];
  assignedRoomIds?: string[];
  managerId?: string | null;
  commissionRate?: number;
}): Promise<{ staff?: PublicUser; user?: PublicUser }> {
  return apiFetch('/api/control/staff', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateStaffConfigApi(
  staffId: string,
  payload: {
    role?: UserRole;
    customRoleId?: string | null;
    permissions?: StaffPermission[] | null;
    assignedRoomIds?: string[];
    managerId?: string | null;
    commissionRate?: number;
    membershipLevel?: MembershipLevel;
  }
): Promise<{ staff: PublicUser; user?: PublicUser }> {
  return apiFetch(`/api/control/staff/${encodeURIComponent(staffId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// Frames
export interface CustomFramePayload {
  name: string;
  description?: string;
  category: 'frame' | 'entry' | 'membership';
  membershipLevel: MembershipLevel;
  frameStyle?: FrameStylePreset;
  badgeLabel: string;
  primaryColor: string;
  secondaryColor: string;
  animationStyle: 'shimmer' | 'pulse' | 'aurora' | 'crown_rain' | 'none';
  frameImageUrl?: string | null;
  enabled?: boolean;
  isPublished?: boolean;
  shopVisible?: boolean;
  availableUntil?: string | null;
  customText?: string | null;
  textColor?: string;
  textBgColor?: string;
  textFont?: FrameTextFont;
  textSize?: number;
  textPosition?: FrameTextPosition;
  personalizedForUserId?: string | null;
  personalizedForName?: string | null;
  defaultDurationDays: number;
  approvedForStaff: boolean;
  priceCoins: number;
}

export async function fetchFramesCatalogApi(): Promise<{
  frames: CustomFrameDefinition[];
  unlockedFrameIds: string[];
  ownershipMap?: Record<string, FrameOwnershipInfo>;
}> {
  return apiFetch('/api/frames/catalog');
}

export async function purchaseCustomFrameApi(
  frameId: string,
  equip = true
): Promise<{ user: UserProfile; frame?: CustomFrameDefinition; spentCoins: number; expiresAt?: string | null }> {
  const res = await apiFetch<{ user: UserProfile; frame?: CustomFrameDefinition; spentCoins: number; expiresAt?: string | null }>(
    `/api/frames/${encodeURIComponent(frameId)}/purchase`,
    {
      method: 'POST',
      body: JSON.stringify({ equip }),
    }
  );
  if (res?.user && getAuthToken()) savePersistedSession(getAuthToken()!, res.user);
  return res;
}

export async function uploadCustomFrameMediaApi(file: File): Promise<{ frameImageUrl: string }> {
  return apiFetch('/api/control/frames/upload', {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'frame.png'),
    },
    body: file,
  });
}

export async function createCustomFrameApi(payload: CustomFramePayload): Promise<{ frame: CustomFrameDefinition }> {
  return apiFetch('/api/control/frames', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCustomFrameApi(
  frameId: string,
  payload: Partial<CustomFramePayload>
): Promise<{ frame: CustomFrameDefinition }> {
  return apiFetch(`/api/control/frames/${encodeURIComponent(frameId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteCustomFrameApi(frameId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/control/frames/${encodeURIComponent(frameId)}`, { method: 'DELETE' });
}

export async function equipUserFrameApi(userId: string, frameId: string, durationDays = 30): Promise<{ user: PublicUser }> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/equip-frame`, {
    method: 'POST',
    body: JSON.stringify({ frameId, durationDays }),
  });
}

export async function assignUserPrivilegeApi(payload: {
  targetIdentifier: string;
  frameId: string;
  durationDays?: number;
  note?: string;
}): Promise<{ grant: UserPrivilegeGrant }> {
  return apiFetch('/api/control/privileges', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function actOnPrivilegeGrantApi(
  grantId: string,
  action: 'revoke' | 'renew',
  renewDays = 30
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/control/privileges/${encodeURIComponent(grantId)}/action`, {
    method: 'POST',
    body: JSON.stringify({ action, renewDays }),
  });
}

export async function updateRoomPolicyApi(
  roomId: string,
  payload: { entryPolicy?: RoomEntryPolicy; assignedStaffIds?: string[] }
): Promise<{ ok?: boolean; room?: RoomSummary }> {
  return apiFetch(`/api/control/rooms/${encodeURIComponent(roomId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createCoinPackageApi(payload: {
  name: string;
  coins: number;
  bonusCoins: number;
  priceLabel: string;
  commissionPct: number;
  requiresApproval: boolean;
}): Promise<{ package: CoinPackageItem }> {
  return apiFetch('/api/control/coin-packages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleCoinPackageApi(packageId: string, enabled: boolean): Promise<{ ok: boolean }> {
  return apiFetch(`/api/control/coin-packages/${encodeURIComponent(packageId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function sellCoinPackageApi(payload: {
  buyerIdentifier: string;
  packageId: string;
  note?: string;
}): Promise<{ status: 'completed' | 'pending'; sale: CoinSaleRecord; buyerCoins?: number }> {
  return apiFetch('/api/control/coin-sales', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reviewCoinRequestApi(
  requestId: string,
  decision: 'approved' | 'rejected'
): Promise<{ outcome: { targetUserId: string; delta: number; status: 'approved' | 'rejected' } }> {
  return apiFetch(`/api/control/coin-requests/${encodeURIComponent(requestId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

// ============================================================================
// Games, AutoGames, Wheel & Slots
// ============================================================================
export async function wagerGame(gameId: string, wager: number): Promise<{ user: UserProfile }> {
  return apiFetch('/api/games/wager', {
    method: 'POST',
    body: JSON.stringify({ gameId, wager, amount: wager }),
  });
}

export async function completeGame(payload: {
  gameId: string;
  won: boolean;
  wager?: number;
  multiplier?: number;
  summary?: string;
}): Promise<{ user: UserProfile; awarded: number }> {
  return apiFetch('/api/games/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function wagerRoyalRoundApi(payload: {
  gameId: string;
  amount: number;
  choice: string;
}): Promise<{ coins: number; user: UserProfile }> {
  return apiFetch('/api/games/royal-round/wager', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function settleRoyalRoundApi(payload: {
  gameId: string;
  payout: number;
  summary: string;
}): Promise<{ coins: number; user: UserProfile }> {
  return apiFetch('/api/games/royal-round/settle', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchGamesConfigApi(): Promise<{ config: GameControlConfig }> {
  return apiFetch('/api/games/config');
}

export async function updateGamesConfigApi(payload: Partial<GameControlConfig>): Promise<{ config: GameControlConfig }> {
  return apiFetch('/api/control/games', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchFruitWheelState(): Promise<{
  settings: FruitWheelSettings;
  history: FruitWheelRoundRecord[];
  myHistory: FruitWheelRoundRecord[];
  lastBet: { watermelon: number; seven: number; plum: number } | null;
}> {
  return apiFetch('/api/fruit-wheel/state');
}

export async function spinFruitWheel(bets: { watermelon: number; seven: number; plum: number }): Promise<{
  round?: FruitWheelRoundRecord;
  user: UserProfile;
  history: FruitWheelRoundRecord[];
  myHistory: FruitWheelRoundRecord[];
}> {
  return apiFetch('/api/fruit-wheel/spin', {
    method: 'POST',
    body: JSON.stringify({ bets }),
  });
}

export async function fetchAdminFruitWheelDashboard(query = ''): Promise<{
  settings: FruitWheelSettings;
  dailyReward: DailyRewardSettings;
  stats: { totalSpins: number; totalWagered: number; totalPaidOut: number };
  bets: FruitWheelRoundRecord[];
}> {
  return apiFetch(`/api/control/fruit-wheel?q=${encodeURIComponent(query)}`);
}

export async function updateFruitWheelSettingsApi(settings: Partial<FruitWheelSettings>): Promise<{ settings: FruitWheelSettings }> {
  return apiFetch('/api/control/fruit-wheel/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function updateDailyRewardsApi(dailyReward: Partial<DailyRewardSettings>): Promise<{ dailyReward: DailyRewardSettings }> {
  return apiFetch('/api/control/daily-rewards', {
    method: 'PUT',
    body: JSON.stringify(dailyReward),
  });
}

export async function resetUserDailyCooldownApi(userId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/control/users/${encodeURIComponent(userId)}/reset-daily`, { method: 'POST' });
}

export async function fetchJackpotSlotState(): Promise<{
  settings: JackpotSlotSettings;
  history: JackpotSlotRoundRecord[];
  myHistory: JackpotSlotRoundRecord[];
  todayWin: number;
  nextRoundNumber: number;
}> {
  return apiFetch('/api/jackpot-slot/state');
}

export async function spinJackpotSlot(betAmount: number): Promise<{
  round?: JackpotSlotRoundRecord;
  user: UserProfile;
  settings?: JackpotSlotSettings;
  todayWin: number;
  nextRoundNumber: number;
  history: JackpotSlotRoundRecord[];
  myHistory: JackpotSlotRoundRecord[];
}> {
  return apiFetch('/api/jackpot-slot/spin', {
    method: 'POST',
    body: JSON.stringify({ betAmount }),
  });
}

export async function fetchAdminJackpotSlotDashboard(query = ''): Promise<{
  settings: JackpotSlotSettings;
  dailyReward: DailyRewardSettings;
  stats: { totalSpins: number; totalWagered: number; totalPaidOut: number; jackpotHits: number };
  rounds: JackpotSlotRoundRecord[];
}> {
  return apiFetch(`/api/control/jackpot-slot?q=${encodeURIComponent(query)}`);
}

export async function updateJackpotSlotSettingsApi(settings: Partial<JackpotSlotSettings>): Promise<{ settings: JackpotSlotSettings }> {
  return apiFetch('/api/control/jackpot-slot/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function fetchLiveGameRooms(gameId = 'all'): Promise<GameRoomSummary[]> {
  const res = await apiFetch<{ rooms: GameRoomSummary[] }>(`/api/games/rooms?gameId=${encodeURIComponent(gameId)}`);
  return res.rooms || [];
}

export async function fetchGameLeaderboard(gameId = 'all'): Promise<{
  leaders: GameLeaderboardEntry[];
  recentMatches: GameRecentMatchRecord[];
}> {
  return apiFetch(`/api/games/leaderboard?gameId=${encodeURIComponent(gameId)}`);
}

export async function playLucky77Api(bets: Partial<Record<'under' | 'lucky7' | 'over' | 'doubles', number>>): Promise<{
  dice: [number, number];
  total: number;
  totalBet: number;
  payout: number;
  netProfit: number;
  winningChoices: string[];
  user: UserProfile;
}> {
  return apiFetch('/api/games/party/lucky77', {
    method: 'POST',
    body: JSON.stringify({ bets }),
  });
}

export async function playGreedyKingApi(bets: Record<string, number>): Promise<{
  winningSectorIndex: number;
  winningSectorId: string;
  winningMultiplier: number;
  totalBet: number;
  payout: number;
  netProfit: number;
  user: UserProfile;
}> {
  return apiFetch('/api/games/party/greedyking', {
    method: 'POST',
    body: JSON.stringify({ bets }),
  });
}

export async function playColorCrownApi(bets: Record<string, number>): Promise<{
  rolledColors: [string, string, string];
  totalBet: number;
  payout: number;
  netProfit: number;
  user: UserProfile;
}> {
  return apiFetch('/api/games/party/colorcrown', {
    method: 'POST',
    body: JSON.stringify({ bets }),
  });
}

export async function startCrashApi(betAmount: number): Promise<{
  flightId: string;
  betAmount: number;
  crashAt: number;
  startedAt: number;
  user: UserProfile;
}> {
  return apiFetch('/api/games/party/crash/start', {
    method: 'POST',
    body: JSON.stringify({ betAmount }),
  });
}

export async function cashoutCrashApi(params: {
  flightId: string;
  multiplier?: number;
  crashed?: boolean;
}): Promise<{
  payout: number;
  finalMultiplier: number;
  crashAt: number;
  user: UserProfile;
}> {
  return apiFetch('/api/games/party/crash/cashout', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchAutoGameState(gameId: string): Promise<{ state: AutoGamePublicState }> {
  return apiFetch(`/api/autogames/${encodeURIComponent(gameId)}`);
}

export async function placeAutoGameBetApi(
  gameId: string,
  payload: { choice: string; amount: number; clientRequestId?: string; autoCashout?: number }
): Promise<{ state: AutoGamePublicState; bet?: AutoGameBetRecord; user: UserProfile }> {
  return apiFetch(`/api/autogames/${encodeURIComponent(gameId)}/bet`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAutoGameHistoryApi(gameId: string): Promise<{
  roundHistory: AutoGamePublicState['recentRounds'];
  myHistory: AutoGameHistoryRecord[];
  allBetsHistory: AutoGameHistoryRecord[];
}> {
  return apiFetch(`/api/autogames/${encodeURIComponent(gameId)}/history`);
}

// ============================================================================
// Social, Moments, Direct Messages, Announcements & Safety Reports
// ============================================================================
export async function fetchSocialSummaryApi(): Promise<SocialSummary> {
  return apiFetch('/api/social/summary');
}

export async function toggleFollowUserApi(userId: string): Promise<{ following: boolean; followersCount?: number }> {
  return apiFetch(`/api/social/follow/${encodeURIComponent(userId)}`, { method: 'POST' });
}

export async function fetchSocialDirectoryApi(query = ''): Promise<{ users: SocialFriendItem[] }> {
  return apiFetch(`/api/social/directory?q=${encodeURIComponent(query)}`);
}

export async function fetchMomentsApi(tab: 'latest' | 'hot' | 'following' = 'latest'): Promise<{ moments: MomentItem[] }> {
  const res = await apiFetch<{ moments?: MomentItem[]; posts?: MomentItem[] }>(`/api/moments?tab=${encodeURIComponent(tab)}`);
  return { moments: res.moments || res.posts || [] };
}

export async function uploadMomentPhotoApi(file: File): Promise<{ imageUrl: string }> {
  return apiFetch('/api/moments/upload', {
    method: 'POST',
    headers: {
      'Content-Type': mediaContentType(file),
      'X-File-Name': encodeURIComponent(file.name || 'moment.jpg'),
    },
    body: file,
  });
}

export async function createMomentApi(payload: { caption: string; imageUrl?: string | null }): Promise<{ moment: MomentItem; id?: string }> {
  return apiFetch('/api/moments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleMomentLikeApi(momentId: string): Promise<{ liked: boolean; likesCount: number }> {
  return apiFetch(`/api/moments/${encodeURIComponent(momentId)}/like`, { method: 'POST' });
}

export async function fetchMomentCommentsApi(momentId: string): Promise<{ comments: MomentComment[] }> {
  return apiFetch(`/api/moments/${encodeURIComponent(momentId)}/comments`);
}

export async function postMomentCommentApi(momentId: string, text: string): Promise<{ comment: MomentComment; commentsCount: number }> {
  return apiFetch(`/api/moments/${encodeURIComponent(momentId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function deleteMomentApi(momentId: string): Promise<{ deleted?: boolean; ok?: boolean }> {
  return apiFetch(`/api/moments/${encodeURIComponent(momentId)}`, { method: 'DELETE' });
}

export async function fetchMessagesInboxApi(): Promise<{
  conversations: InboxConversation[];
  notifications: CoinTransactionRecord[];
  unreadCount: number;
  unreadAnnouncementsCount: number;
  dmPrivacy?: DmPrivacySetting;
  latestAnnouncement: GlobalAnnouncementRecord | null;
  supportPeer: PublicUser | null;
}> {
  return apiFetch('/api/messages/inbox');
}

export interface DmThreadState {
  allowed: boolean;
  reason: string | null;
  peerPrivacy: DmPrivacySetting;
  isBlockedByMe: boolean;
  isBlockedByPeer: boolean;
  isFollowing: boolean;
  isFollower: boolean;
}

export async function fetchMessageThreadApi(peerId: string): Promise<{
  peer: PublicUser;
  dmState?: DmThreadState;
  messages: DirectMessageRecord[];
}> {
  return apiFetch(`/api/messages/thread/${encodeURIComponent(peerId)}`);
}

export async function markConversationReadApi(peerId: string): Promise<void> {
  await apiFetch(`/api/messages/${encodeURIComponent(peerId)}/read`, { method: 'POST' }).catch(() => {});
}

export async function sendDirectMessageApi(
  peerId: string,
  payload:
    | string
    | {
        messageType?: DmMessageType;
        text?: string;
        mediaUrl?: string | null;
        mediaMime?: string | null;
        mediaSize?: number | null;
        mediaFilename?: string | null;
        stickerId?: string | null;
        durationSec?: number | null;
      }
): Promise<{ message: DirectMessageRecord }> {
  const body = typeof payload === 'string' ? { messageType: 'text', text: payload } : payload;
  return apiFetch(`/api/messages/thread/${encodeURIComponent(peerId)}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function uploadDmMediaApi(
  peerId: string,
  file: Blob & { name?: string },
  kind: 'image' | 'video' | 'voice'
): Promise<{
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'video' | 'voice';
}> {
  const namedFile = file as File;
  return apiFetch('/api/messages/media', {
    method: 'POST',
    headers: {
      'Content-Type': namedFile.type || (kind === 'voice' ? 'audio/webm' : 'image/jpeg'),
      'X-Peer-Id': peerId,
      'X-Media-Kind': kind,
      'X-File-Name': encodeURIComponent(namedFile.name || `${kind}.bin`),
    },
    body: file,
  });
}

export async function deleteDirectMessageApi(messageId: string, _peerId?: string): Promise<{ ok: boolean; deletedAt: string }> {
  const result = await apiFetch<{ ok: boolean; messageId: string; deletedAt: string }>(
    `/api/messages/message/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' }
  );
  return { ok: result.ok, deletedAt: result.deletedAt };
}

export async function deleteConversationApi(peerId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/messages/thread/${encodeURIComponent(peerId)}`, { method: 'DELETE' });
}

export async function fetchDmPrivacyApi(): Promise<{ dmPrivacy: DmPrivacySetting }> {
  return apiFetch('/api/messages/privacy');
}

export async function updateDmPrivacyApi(dmPrivacy: DmPrivacySetting): Promise<{ ok: boolean; dmPrivacy: DmPrivacySetting }> {
  return apiFetch('/api/messages/privacy', {
    method: 'PUT',
    body: JSON.stringify({ dmPrivacy }),
  });
}

export async function fetchBlockedUsersApi(): Promise<{ blocks: BlockedUserItem[] }> {
  return apiFetch('/api/social/blocks');
}

export async function blockUserApi(userId: string): Promise<{ ok: boolean; blocked: boolean }> {
  return apiFetch(`/api/social/block/${encodeURIComponent(userId)}`, { method: 'POST' });
}

export async function unblockUserApi(userId: string): Promise<{ ok: boolean; blocked: boolean }> {
  return apiFetch(`/api/social/block/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export async function submitSafetyReportApi(payload: {
  targetUserId?: string;
  targetName: string;
  messageId?: string | null;
  reason: string;
}): Promise<{ ok: boolean; reportId?: string }> {
  return apiFetch('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchOwnerSafetyReportsApi(): Promise<{ reports: SafetyReportRecord[] }> {
  return apiFetch('/api/admin/safety/reports');
}

export async function updateOwnerSafetyReportApi(
  reportId: string,
  payload: {
    status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
    resolutionNote?: string;
    deleteMessage?: boolean;
    banTarget?: boolean;
  }
): Promise<{ ok: boolean; status: string }> {
  return apiFetch(`/api/admin/safety/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchAnnouncementsApi(): Promise<{
  announcements: GlobalAnnouncementRecord[];
  unreadCount: number;
}> {
  return apiFetch('/api/announcements');
}

export async function markAnnouncementsReadApi(_ids?: string[]): Promise<{ ok: boolean }> {
  return apiFetch('/api/announcements/read-all', { method: 'POST' });
}

export async function createAnnouncementApi(payload: {
  title?: string;
  text: string;
  isPinned?: boolean;
}): Promise<{ announcement: GlobalAnnouncementRecord; reachedUsers: number; id?: string }> {
  return apiFetch('/api/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAnnouncementApi(announcementId: string): Promise<{ deleted?: boolean; ok?: boolean }> {
  return apiFetch(`/api/announcements/${encodeURIComponent(announcementId)}`, { method: 'DELETE' });
}

// ============================================================================
// Families, Family Chat, Invites & Bonds
// ============================================================================
export async function fetchFamiliesApi(
  period: PeriodType,
  query?: string
): Promise<{ period?: PeriodType; families: FamilySummary[]; myFamilyId: string | null }> {
  const qs = new URLSearchParams({ period });
  if (query?.trim()) qs.set('q', query.trim());
  return apiFetch(`/api/families?${qs.toString()}`);
}

export async function createFamilyApi(payload: {
  name: string;
  tag?: string;
  description?: string;
  emblem?: FamilyEmblem;
}): Promise<{ family: FamilySummary; id?: string; ok?: boolean }> {
  return apiFetch('/api/families', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function joinFamilyApi(familyId: string): Promise<{ ok: boolean; familyId?: string; familyName?: string }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/join`, { method: 'POST' });
}

export async function leaveFamilyApi(familyId: string): Promise<{ ok: boolean; deletedFamily?: boolean }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/leave`, { method: 'POST' });
}

export async function fetchFamilyMembersApi(
  familyId: string,
  period: PeriodType
): Promise<{ period?: PeriodType; family: FamilySummary; members: FamilyMemberItem[] }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/members?period=${encodeURIComponent(period)}`);
}

export async function fetchFamilyInvitesApi(): Promise<{ invites: FamilyInviteRecord[] }> {
  return apiFetch('/api/families/invites');
}

export async function inviteToFamilyApi(familyId: string, targetUserId: string): Promise<{ ok: boolean; id?: string }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/invite`, {
    method: 'POST',
    body: JSON.stringify({ targetUserId }),
  });
}

export async function respondToFamilyInviteApi(
  inviteId: string,
  accept: boolean
): Promise<{ ok: boolean; status?: string }> {
  return apiFetch(`/api/families/invites/${encodeURIComponent(inviteId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });
}

export async function fetchFamilyMessagesApi(familyId: string): Promise<{ messages: FamilyChatMessage[] }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/messages`);
}

export async function sendFamilyMessageApi(
  familyId: string,
  payload: Record<string, unknown>
): Promise<{ message: FamilyChatMessage }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteFamilyMessageApi(familyId: string, msgId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/families/${encodeURIComponent(familyId)}/messages/${encodeURIComponent(msgId)}`, {
    method: 'DELETE',
  });
}

export async function fetchBondsApi(search?: string): Promise<BondsOverviewResponse> {
  const qs = search && search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
  return apiFetch(`/api/bonds${qs}`);
}

export async function createBondApi(payload: {
  bondType: BondType;
  slotNumber: 1 | 2 | 3;
  partnerId: string;
}): Promise<{ bond: BondRecord; user: UserProfile }> {
  return apiFetch('/api/bonds', {
    method: 'POST',
    body: JSON.stringify({ ...payload, targetUserId: payload.partnerId }),
  });
}

export async function unbindBondApi(bondId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/bonds/${encodeURIComponent(bondId)}`, { method: 'DELETE' });
}

export async function claimBondMilestoneApi(
  bondId: string,
  tierCoins: number
): Promise<{ ok: boolean; bonusCoins: number; user: UserProfile; claimedTiers: number[] }> {
  return apiFetch(`/api/bonds/${encodeURIComponent(bondId)}/claim`, {
    method: 'POST',
    body: JSON.stringify({ tierCoins }),
  });
}

// ============================================================================
// Progression & Host Center
// ============================================================================
export async function fetchProgressionConfigApi(): Promise<{ config: ProgressionSettings }> {
  return apiFetch('/api/progression/config');
}

export async function updateProgressionConfigApi(config: ProgressionSettings): Promise<{ config: ProgressionSettings }> {
  return apiFetch('/api/admin/progression/config', {
    method: 'PUT',
    body: JSON.stringify({ config }),
  });
}

export async function fetchHostCenterApi(): Promise<HostCenterDashboardResponse> {
  return apiFetch('/api/host-center');
}

export async function updateHostCenterProfileApi(payload: {
  agencyName?: string;
  bio?: string;
  preferredGame?: string;
}): Promise<{ user: UserProfile; dashboard: HostCenterDashboardResponse }> {
  return apiFetch('/api/host-center/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function addHostTeamMemberApi(identifier: string): Promise<{
  member: PublicUser;
  dashboard: HostCenterDashboardResponse;
}> {
  return apiFetch('/api/host-center/team', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  });
}

export async function removeHostTeamMemberApi(memberId: string): Promise<{ ok?: boolean; dashboard: HostCenterDashboardResponse }> {
  return apiFetch(`/api/host-center/team/${encodeURIComponent(memberId)}`, { method: 'DELETE' });
}

export async function saveHostBankAccountApi(payload: {
  id?: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  ibanOrRouting?: string;
  country?: string;
  methodType?: import('../shared/types').BankMethodType;
  isDefault?: boolean;
}): Promise<{ account: HostBankAccountRecord; dashboard: HostCenterDashboardResponse }> {
  const path = payload.id
    ? `/api/host-center/bank-accounts/${encodeURIComponent(payload.id)}`
    : '/api/host-center/bank-accounts';
  return apiFetch(path, {
    method: payload.id ? 'PUT' : 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteHostBankAccountApi(accountId: string): Promise<{ ok?: boolean; dashboard: HostCenterDashboardResponse }> {
  return apiFetch(`/api/host-center/bank-accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' });
}

export async function requestHostWithdrawalApi(payload: {
  bankAccountId: string;
  diamondsAmount: number;
  idempotencyKey: string;
}): Promise<{
  withdrawal: HostWithdrawalRecord;
  duplicate: boolean;
  user: UserProfile;
  dashboard: HostCenterDashboardResponse;
}> {
  return apiFetch('/api/host-center/withdrawals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function exchangeHostDiamondsApi(payload: {
  diamondsAmount: number;
  idempotencyKey: string;
}): Promise<{
  record: HostDiamondExchangeRecord;
  duplicate: boolean;
  user: UserProfile;
  diamondExchanges: HostDiamondExchangeRecord[];
  dashboard: HostCenterDashboardResponse;
}> {
  return apiFetch('/api/host-center/exchange', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function claimHostRewardApi(taskId: string): Promise<{
  awardedDiamonds: number;
  claim: HostRewardClaimRecord;
  user: UserProfile;
  dashboard: HostCenterDashboardResponse;
}> {
  return apiFetch('/api/host-center/rewards/claim', {
    method: 'POST',
    body: JSON.stringify({ taskId }),
  });
}

export async function fetchAdminHostCenterApi(): Promise<import('../shared/types').AdminHostCenterDashboardResponse> {
  return apiFetch('/api/control/host-center');
}

export async function updateAdminHostCenterSettingsApi(
  payload: Partial<Omit<HostCenterSettings, 'updatedAt' | 'updatedBy'>>
): Promise<{ settings: HostCenterSettings; dashboard: import('../shared/types').AdminHostCenterDashboardResponse }> {
  return apiFetch('/api/control/host-center/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminHostRecordApi(
  userId: string,
  payload: {
    hostStatus?: HostStatus;
    hostId?: string | null;
    agencyId?: string | null;
    agencyName?: string | null;
    commissionRate?: number;
    diamondsDelta?: number;
    adjustReason?: string;
  }
): Promise<{ user: PublicUser; dashboard: import('../shared/types').AdminHostCenterDashboardResponse }> {
  return apiFetch(`/api/control/host-center/hosts/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function reviewAdminHostWithdrawalApi(
  withdrawalId: string,
  action: 'approve' | 'reject',
  note?: string
): Promise<{ withdrawal?: HostWithdrawalRecord; dashboard: import('../shared/types').AdminHostCenterDashboardResponse }> {
  return apiFetch(`/api/control/host-center/withdrawals/${encodeURIComponent(withdrawalId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ action, status: action === 'approve' ? 'approved' : 'rejected', note, adminNote: note }),
  });
}

// ============================================================================
// Play Store / TWA Config
// ============================================================================
export interface PlayStoreConfig {
  packageName: string;
  sha256Fingerprints: string[];
  versionName: string;
  versionCode: number;
  supportEmail: string;
}

export async function fetchPlayStoreConfigApi(): Promise<{ config: PlayStoreConfig }> {
  return apiFetch('/api/control/play-store');
}

export async function savePlayStoreConfigApi(payload: {
  packageName: string;
  sha256FingerprintsText: string;
  versionName: string;
  versionCode: number;
  supportEmail: string;
}): Promise<{ config: PlayStoreConfig }> {
  return apiFetch('/api/control/play-store', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchTwaManifestJsonApi(): Promise<Record<string, unknown>> {
  return apiFetch('/api/play-store/twa-manifest');
}
