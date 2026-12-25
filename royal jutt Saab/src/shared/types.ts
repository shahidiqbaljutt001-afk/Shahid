import type { RoomThemeId, UserDecorations } from './decorations';
export type {
  AvatarFrameId,
  ChatBubbleId,
  DecorationCategory,
  DecorationItem,
  EntryEffectId,
  MicWaveId,
  PersonalBgId,
  RoomThemeId,
  UserDecorations,
} from './decorations';

export type UserRole = 'super_admin' | 'manager' | 'admin' | 'coin_seller' | 'bd' | 'agency' | 'user';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Owner / Super Admin',
  manager: 'Manager',
  admin: 'Admin',
  coin_seller: 'Coin Seller',
  bd: 'BD Manager',
  agency: 'Agency',
  user: 'Member',
};

export type StaffPermission =
  | 'manage_staff'
  | 'manage_assigned_admins'
  | 'manage_users'
  | 'manage_rooms'
  | 'manage_room_entry'
  | 'moderate_room_mic'
  | 'assign_approved_frames'
  | 'create_custom_frames'
  | 'sell_coin_packages'
  | 'adjust_user_coins'
  | 'approve_coin_requests'
  | 'view_reports'
  | 'manage_games_gifts';

export const ALL_STAFF_PERMISSIONS: Array<{ id: StaffPermission; label: string; description: string }> = [
  { id: 'manage_staff', label: 'Manage Staff', description: 'Create, edit, suspend & configure Managers, Admins & Sellers' },
  { id: 'manage_assigned_admins', label: 'Manage Assigned Admins', description: 'Manage Admins assigned under this Manager' },
  { id: 'manage_users', label: 'Manage Users', description: 'Suspend, restore & edit member profiles' },
  { id: 'manage_rooms', label: 'Manage Rooms', description: 'Manage assigned or all voice rooms & mic capacity' },
  { id: 'manage_room_entry', label: 'Room Entry Rules', description: 'Configure room entry restrictions, VIP gates & passcodes' },
  { id: 'moderate_room_mic', label: 'Mic & Room Moderation', description: 'Mute/unmute speakers, lock mics & kick members' },
  { id: 'assign_approved_frames', label: 'Assign Approved Frames', description: 'Assign/renew/revoke Owner-approved frames & VIP privileges' },
  { id: 'create_custom_frames', label: 'Create Frames & Levels', description: 'Create custom frames, VIP entry effects & membership tiers' },
  { id: 'sell_coin_packages', label: 'Sell Coin Packages', description: 'Sell authorized coin packages to members & earn commission' },
  { id: 'adjust_user_coins', label: 'Treasury Coin Adjust', description: 'Add or deduct member coins within configured safety limits' },
  { id: 'approve_coin_requests', label: 'Approve Coin Requests', description: 'Approve or reject pending sensitive coin adjustments' },
  { id: 'view_reports', label: 'View Financial Reports', description: 'Access financial, package sales, commissions & activity reports' },
  { id: 'manage_games_gifts', label: 'Manage Games & Gifts', description: 'Configure game limits, jackpots & gift catalog' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, StaffPermission[]> = {
  super_admin: ALL_STAFF_PERMISSIONS.map((p) => p.id),
  manager: [
    'manage_users',
    'manage_rooms',
    'manage_room_entry',
    'moderate_room_mic',
    'assign_approved_frames',
    'view_reports',
  ],
  admin: ['manage_users', 'manage_rooms', 'manage_room_entry', 'moderate_room_mic', 'assign_approved_frames'],
  coin_seller: ['sell_coin_packages'],
  bd: ['manage_users', 'view_reports'],
  agency: [],
  user: [],
};

export interface CustomRoleDefinition {
  id: string;
  name: string;
  baseRole: 'manager' | 'admin' | 'coin_seller';
  badgeColor: string;
  permissions: StaffPermission[];
  description: string;
  createdAt: string;
}

export type MembershipLevel = 'standard' | 'vip' | 'svip' | 'royal' | 'imperial';

export const MEMBERSHIP_LEVEL_LABELS: Record<MembershipLevel, string> = {
  standard: 'Standard',
  vip: 'VIP',
  svip: 'SVIP',
  royal: 'Royal Crown',
  imperial: 'Imperial Legend',
};

export type FrameStylePreset =
  | 'golden'
  | 'diamond'
  | 'neon'
  | 'luxury'
  | 'modern'
  | 'fashion'
  | 'floral'
  | 'celestial'
  | 'fire'
  | 'royal_gold';

export type FrameTextFont = 'display' | 'serif' | 'modern' | 'bold' | 'mono' | 'script';

export type FrameTextPosition = 'bottom' | 'top' | 'ribbon' | 'top_banner';

export interface FrameOwnershipInfo {
  frameId: string;
  expiresAt: string | null;
  status: 'active' | 'revoked' | 'expired';
  grantedByName?: string;
}

export interface CustomFrameDefinition {
  id: string;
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
  createdBy: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ActiveFrameVisual {
  id: string;
  name: string;
  badgeLabel: string;
  frameStyle?: FrameStylePreset;
  primaryColor: string;
  secondaryColor: string;
  animationStyle: 'shimmer' | 'pulse' | 'aurora' | 'crown_rain' | 'none';
  frameImageUrl?: string | null;
  membershipLevel?: MembershipLevel;
  customText?: string | null;
  textColor?: string;
  textBgColor?: string;
  textFont?: FrameTextFont;
  textSize?: number;
  textPosition?: FrameTextPosition;
}

export interface UserPrivilegeGrant {
  id: string;
  userId: string;
  username?: string;
  displayName?: string;
  frameId: string;
  frameName: string;
  category: 'frame' | 'entry' | 'membership';
  membershipLevel: MembershipLevel;
  badgeLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  animationStyle?: string;
  frameImageUrl?: string | null;
  grantedById: string;
  grantedByName: string;
  startsAt: string;
  expiresAt: string | null;
  status: 'active' | 'revoked' | 'expired';
  note: string;
  createdAt: string;
}

export interface RoomEntryPolicy {
  mode: 'open' | 'vip_only' | 'min_level' | 'frame_required' | 'whitelist_only';
  minMembershipLevel?: MembershipLevel;
  requiredFrameId?: string | null;
  allowedUserIds?: string[];
  note?: string;
}

export interface CoinPackageItem {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceLabel: string;
  commissionPct: number;
  requiresApproval: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface PayPalCoinPackage {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceUsd: number;
  popular?: boolean;
}

export interface CoinSaleRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerUsername: string;
  buyerDisplayName: string;
  packageId: string | null;
  packageName: string;
  coinsCredited: number;
  commissionPct: number;
  commissionCoins: number;
  status: 'completed' | 'pending' | 'rejected';
  approvedByName: string | null;
  note: string;
  createdAt: string;
}

export interface CoinAdjustmentRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterRole: UserRole;
  targetUserId: string;
  targetUsername: string;
  targetDisplayName: string;
  delta: number;
  reason: string;
  requestType: 'adjustment' | 'package_sale';
  packageId?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export type VipTier = 'none' | 'vip' | 'svip';

export const VIP_TIER_LABELS: Record<VipTier, string> = {
  none: 'Standard',
  vip: 'VIP',
  svip: 'SVIP',
};

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  bio: string;
  role: UserRole;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: StaffPermission[];
  effectivePermissions?: StaffPermission[];
  assignedRoomIds?: string[];
  managerId?: string | null;
  commissionRate?: number;
  vipTier: VipTier;
  membershipLevel?: MembershipLevel;
  activePrivileges?: UserPrivilegeGrant[];
  agencyId: string | null;
  bdId?: string | null;
  hostId?: string | null;
  hostStatus?: HostStatus;
  agencyName?: string | null;
  diamonds?: number;
  isBanned: boolean;
  coins: number;
  exchangeCoins?: number;
  xp: number;
  giftingXp?: number;
  gameXp?: number;
  idLevel?: number;
  giftingLevel?: number;
  gameLevel?: number;
  wins: number;
  giftsSentValue: number;
  giftsReceivedValue: number;
  lastDailyBonusAt: string | null;
  createdAt: string;
  decorations?: UserDecorations;
  activeFrameMeta?: ActiveFrameVisual | null;
  unlockedDecorations?: string[];
  isOwner?: boolean;
  canManageGifts?: boolean;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  role: UserRole;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: StaffPermission[];
  effectivePermissions?: StaffPermission[];
  assignedRoomIds?: string[];
  managerId?: string | null;
  commissionRate?: number;
  vipTier: VipTier;
  membershipLevel?: MembershipLevel;
  activePrivileges?: UserPrivilegeGrant[];
  agencyId: string | null;
  bdId?: string | null;
  hostId?: string | null;
  hostStatus?: HostStatus;
  agencyName?: string | null;
  diamonds?: number;
  isBanned?: boolean;
  coins: number;
  xp: number;
  giftingXp?: number;
  gameXp?: number;
  idLevel?: number;
  giftingLevel?: number;
  gameLevel?: number;
  wins: number;
  giftsSentValue: number;
  giftsReceivedValue: number;
  decorations?: UserDecorations;
  activeFrameMeta?: ActiveFrameVisual | null;
  isOwner?: boolean;
  canManageGifts?: boolean;
}

export type RoomCategory = 'Voice & Music' | 'Gaming' | 'VIP Lounge';

export type RoomMode = 'voice' | 'video';
export type RoomChatPermission = 'all' | 'members' | 'seated' | 'admins';
export type RoomMicPermission = 'all' | 'members' | 'admins';

export interface RoomKickRecord {
  id: string;
  roomId: string;
  targetUserId: string;
  targetName: string;
  targetAvatarUrl?: string;
  actorId: string;
  actorName: string;
  reason: string;
  createdAt: string;
}

export interface RoomLuckyBagClaim {
  userId: string;
  displayName: string;
  avatarUrl: string;
  amount: number;
  claimedAt: string;
}

export interface RoomLuckyBagState {
  id: string;
  roomId: string;
  creatorId: string;
  creatorName: string;
  creatorAvatarUrl: string;
  message: string;
  totalCoins: number;
  totalSlots: number;
  remainingCoins: number;
  remainingSlots: number;
  claims: RoomLuckyBagClaim[];
  status: 'active' | 'completed' | 'expired';
  expiresAt: string;
  createdAt: string;
}

export interface RoomPkSide {
  userId: string;
  displayName: string;
  avatarUrl: string;
  score: number;
  supporters: Record<string, { displayName: string; coins: number }>;
}

export interface RoomPkBattleState {
  id: string;
  roomId: string;
  title: string;
  status: 'active' | 'finished';
  left: RoomPkSide;
  right: RoomPkSide;
  durationSec: number;
  startedAt: number;
  endsAt: number;
  winnerSide: 'left' | 'right' | 'draw' | null;
  startedById: string;
  startedByName: string;
}

export interface RoomActivityItem {
  id: string;
  kind: 'gift' | 'lucky_bag' | 'pk' | 'kick' | 'settings' | 'join';
  actorName: string;
  summary: string;
  coins?: number;
  createdAt: string;
}

export interface RoomSummary {
  id: string;
  roomNumber?: string;
  name: string;
  topic: string;
  category: RoomCategory;
  roomMode?: RoomMode;
  hostId: string | null;
  hostName: string;
  hostAvatarUrl?: string | null;
  isPrivate: boolean;
  maxSeats: number;
  themeId?: RoomThemeId;
  customBgUrl?: string | null;
  coverUrl?: string | null;
  announcement?: string;
  memberFee?: number;
  requireMicRequests?: boolean;
  micPermission?: RoomMicPermission;
  chatPermission?: RoomChatPermission;
  superMicEnabled?: boolean;
  roomAdminIds?: string[];
  blacklistIds?: string[];
  entryPolicy?: RoomEntryPolicy;
  assignedStaffIds?: string[];
  roomTrophy?: number;
  roomLevel?: number;
  activeGame: GameType;
  memberCount: number;
  speakerCount: number;
  isPlayingMusic: boolean;
  currentTrackTitle: string | null;
  createdAt: string;
}

export interface RoomMember {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  vipTier: VipTier;
  idLevel?: number;
  giftingLevel?: number;
  gameLevel?: number;
  seatIndex: number | null;
  isMuted: boolean;
  isSpeaking: boolean;
  isHost: boolean;
  decorations?: UserDecorations;
  activeFrameMeta?: ActiveFrameVisual | null;
}

export interface RoomMessage {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string;
  text: string;
  type: 'chat' | 'gift' | 'system';
  bubbleTheme?: string;
  giftId?: string;
  giftCost?: number;
  comboCount?: number;
  receiverId?: string;
  luckyWinbackCoins?: number;
  senderIdLevel?: number;
  senderGiftingLevel?: number;
  senderGameLevel?: number;
  createdAt: string;
}

export interface RoomEntryEffectPayload {
  userId: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  role: UserRole;
  decorations?: UserDecorations;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  durationSec: number;
  synthPreset: 'velvet_lofi' | 'midnight_synth' | 'gold_oasis' | 'crown_piano' | 'royal_pulse';
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationText: string;
  statistics?: YouTubeVideoStatistics | null;
}

export interface YouTubeVideoStatistics {
  viewCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  interactionCount: number | null;
  updatedAt: string;
}

export interface RoomMusicState {
  trackId: string;
  customTitle: string | null;
  customUrl: string | null;
  youtubeVideoId: string | null;
  isPlaying: boolean;
  positionSec: number;
  updatedAt: number;
  controllerName: string;
}

export type GameType = 'none' | 'ludo' | 'tictactoe' | 'dice';

export interface LudoPlayer {
  userId: string;
  displayName: string;
  avatarUrl: string;
  isBot: boolean;
  color: 'gold' | 'violet' | 'emerald' | 'crimson';
  // Each player has 2 tokens. -1 = base, 0..27 = main track relative to player start, 28..31 = home stretch, 32 = finished
  tokens: [number, number];
}

export interface LudoGameState {
  type: 'ludo';
  status: 'lobby' | 'playing' | 'finished';
  players: LudoPlayer[];
  turnIndex: number;
  lastRoll: number | null;
  canRoll: boolean;
  mustMove: boolean;
  winnerId: string | null;
  winnerName: string | null;
  rewardCoins: number;
  lastActionText: string;
  autoStartAt?: number | null;
  serverNow?: number;
}

export interface TicTacToePlayer {
  userId: string;
  displayName: string;
  avatarUrl: string;
  isBot: boolean;
  symbol: '👑' | '💎';
}

export interface TicTacToeGameState {
  type: 'tictactoe';
  mode: '3x3' | '5x5';
  status: 'lobby' | 'playing' | 'finished';
  players: TicTacToePlayer[];
  board: (number | null)[]; // null or player index (0 or 1)
  turnIndex: number;
  winningLine: number[] | null;
  winnerId: string | null;
  winnerName: string | null;
  isDraw: boolean;
  rewardCoins: number;
  autoStartAt?: number | null;
  serverNow?: number;
}

export interface DiceBet {
  userId: string;
  displayName: string;
  choice: 'under' | 'seven' | 'over';
  wager: number;
  payout: number | null;
}

export interface DiceGameState {
  type: 'dice';
  status: 'betting' | 'rolled';
  roundNumber: number;
  bets: DiceBet[];
  dice: [number, number] | null;
  total: number | null;
  lastSummary: string;
  bettingEndsAt?: number | null;
  nextRoundAt?: number | null;
  serverNow?: number;
}

export type RoomGameState =
  | { type: 'none' }
  | LudoGameState
  | TicTacToeGameState
  | DiceGameState;

export type GiftCategory = 'classic' | 'cp' | 'lucky' | 'exclusive' | 'vip' | 'svip';

export type GiftOverlayStyle =
  | 'bouquet_love'
  | 'finger_heart'
  | 'voice_mic'
  | 'heart_dome'
  | 'rose_rain'
  | 'carousel'
  | 'float_cute';

export interface GiftItem {
  id: string;
  name: string;
  cost: number;
  description: string;
  accent: 'gold' | 'violet' | 'rose' | 'cyan';
  emoji: string;
  category: GiftCategory;
  thumbnailUrl?: string | null;
  effectTheme?: 'pearl' | 'aurora' | 'cosmic' | 'lantern' | 'rose' | 'cloud';
  overlayStyle?: GiftOverlayStyle;
  videoUrl?: string | null;
  mediaType?: 'video' | 'image' | 'emoji';
  creatorId?: string | null;
  creatorName?: string | null;
  enabled?: boolean;
  isBuiltIn?: boolean;
}

export interface GiftOverrideEntry {
  name?: string;
  cost?: number;
  category?: GiftCategory;
  description?: string;
  emoji?: string;
  videoUrl?: string | null;
  mediaType?: 'video' | 'image' | 'emoji';
  enabled?: boolean;
}

export interface GiftCelebrationPayload {
  eventId?: string;
  senderId?: string;
  senderName: string;
  receiverId?: string;
  receiverName: string;
  gift: GiftItem;
  quantity?: number;
  totalCost?: number;
  luckyMultiplier?: number | null;
  luckyBonusCoins?: number | null;
  luckyBackupCoins?: number | null;
  luckyBackupEventId?: string | null;
}

export interface UserGiftInventoryItem {
  id: string;
  userId: string;
  giftId: string;
  giftName: string;
  category: GiftCategory;
  unitCost: number;
  emoji: string;
  mediaType: 'video' | 'image' | 'emoji';
  videoUrl?: string | null;
  thumbnailUrl?: string | null;
  quantity: number;
  updatedAt: string;
}

export function isFullScreenGift(gift: Pick<GiftItem, 'category' | 'videoUrl' | 'mediaType' | 'thumbnailUrl'> | null | undefined): boolean {
  if (!gift) return false;
  const rawVideoUrl = typeof gift.videoUrl === 'string' ? gift.videoUrl.trim() : '';
  if (!rawVideoUrl) return false;
  if (gift.mediaType === 'image' || gift.mediaType === 'emoji') return false;
  if (gift.mediaType === 'video') return true;
  // Legacy fallback when mediaType is missing: only actual video files trigger full-screen playback.
  return /\.(mp4|webm|mov|m4v)(?:$|[?#])|^data:video\//i.test(rawVideoUrl);
}

export interface GiftTransactionRecord {
  id: string;
  senderName: string;
  receiverName: string;
  giftName: string;
  coinCost: number;
  createdAt: string;
}

export interface CoinTransactionRecord {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface CoinExchangeSettings {
  enabled: boolean;
  rateFromCoins: number;
  rateToExchangeCoins: number;
  minExchangeAmount: number;
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_COIN_EXCHANGE_SETTINGS: CoinExchangeSettings = {
  enabled: true,
  rateFromCoins: 1_000_000,
  rateToExchangeCoins: 500_000,
  minExchangeAmount: 100,
  updatedAt: '',
  updatedBy: 'System Default',
};

export function calculateFixedHalfExchange(sourceAmount: number): number {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) return 0;
  return Math.floor(Math.floor(sourceAmount) / 2);
}

export function calculateExchangeReceiveAmount(
  sourceAmount: number,
  rateFromCoins: number,
  rateToExchangeCoins: number
): number {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) return 0;
  if (!Number.isFinite(rateFromCoins) || rateFromCoins <= 0) return 0;
  if (!Number.isFinite(rateToExchangeCoins) || rateToExchangeCoins <= 0) return 0;
  const cleanSource = Math.floor(sourceAmount);
  return Math.floor((cleanSource * rateToExchangeCoins) / rateFromCoins);
}

export interface CoinExchangeRecord {
  id: string;
  userId: string;
  type?: 'exchange' | 'gift_received';
  sourceUid?: string;
  sourceName?: string;
  giftName?: string;
  idempotencyKey: string;
  sourceAmount: number;
  receivedAmount: number;
  rateFrom: number;
  rateTo: number;
  ownCoinsAfter: number;
  exchangeCoinsAfter: number;
  createdAt: string;
}

export interface AdminCoinExchangeLedgerRecord extends CoinExchangeRecord {
  username: string;
  displayName: string;
}

export interface WalletSummaryResponse {
  coins: number;
  ownCoins: number;
  exchangeCoins: number;
  canClaimDaily: boolean;
  dailyRewardAmount: number;
  dailyRewardEnabled: boolean;
  lastDailyBonusAt: string | null;
  history: CoinTransactionRecord[];
  exchangeSettings: CoinExchangeSettings;
  exchangeHistory: CoinExchangeRecord[];
}

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'velvet_lofi',
    title: 'Imperial Velvet Lo-Fi',
    artist: 'Royal Jutt Sound',
    genre: 'Warm Lounge',
    bpm: 84,
    durationSec: 180,
    synthPreset: 'velvet_lofi',
  },
  {
    id: 'midnight_synth',
    title: 'Purple Midnight Synth',
    artist: 'Court Electronic',
    genre: 'Deep Synthwave',
    bpm: 102,
    durationSec: 210,
    synthPreset: 'midnight_synth',
  },
  {
    id: 'gold_oasis',
    title: 'Gold Oasis Chill',
    artist: 'Desert Crown Ensemble',
    genre: 'Ambient Groove',
    bpm: 92,
    durationSec: 195,
    synthPreset: 'gold_oasis',
  },
  {
    id: 'crown_piano',
    title: 'Crown Court Keys',
    artist: 'Nocturne Collective',
    genre: 'Neo-Classical',
    bpm: 76,
    durationSec: 165,
    synthPreset: 'crown_piano',
  },
  {
    id: 'royal_pulse',
    title: 'Royal Pulse Lounge',
    artist: 'Afterhours VIP',
    genre: 'House Bass',
    bpm: 118,
    durationSec: 200,
    synthPreset: 'royal_pulse',
  },
];

export const GIFT_CATALOG: GiftItem[] = [
  // Transparent Floating 3D Animated Gifts (screen-recording live-room style)
  {
    id: 'love_bouquet_hands',
    name: 'I Love You',
    cost: 1000,
    description: 'Pink-wrapped red rose bouquet with feathers & glowing I LOVE YOU float',
    accent: 'rose',
    emoji: '💐',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_love_bouquet.png',
    overlayStyle: 'bouquet_love',
    mediaType: 'image',
  },
  {
    id: 'finger_heart',
    name: 'Finger Heart',
    cost: 500,
    description: 'Cute glowing finger heart bursting with floating pink hearts',
    accent: 'rose',
    emoji: '🫰',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_finger_heart.png',
    overlayStyle: 'finger_heart',
    mediaType: 'image',
  },
  {
    id: 'voice_mic_card',
    name: 'Voice Star',
    cost: 2000,
    description: 'Glowing VOICE neon wave card with floating rose-gold microphone',
    accent: 'violet',
    emoji: '🎤',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_voice_mic.png',
    overlayStyle: 'voice_mic',
    mediaType: 'image',
  },
  {
    id: 'heart_dome_bell',
    name: 'Love Dome',
    cost: 1000,
    description: 'Luminous pink crystal heart glowing inside a golden glass dome',
    accent: 'rose',
    emoji: '🔮',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_heart_dome.png',
    overlayStyle: 'heart_dome',
    mediaType: 'image',
  },
  {
    id: 'pink_rose_lollipop',
    name: 'Dream Bouquet',
    cost: 10000,
    description: 'Pink & white rose lollipop bouquet with falling rose petal shower',
    accent: 'rose',
    emoji: '🌹',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_pink_roses.png',
    overlayStyle: 'rose_rain',
    mediaType: 'image',
  },
  {
    id: 'crystal_carousel',
    name: 'Royal Carousel',
    cost: 20000,
    description: 'Winged-horse royal pink & gold carousel with sparkling stardust',
    accent: 'gold',
    emoji: '🎠',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/vgift_crystal_carousel.png',
    overlayStyle: 'carousel',
    mediaType: 'image',
  },

  // Classic — Cute Animals, Flowers & Funny Gifts (transparent floating pop!)
  {
    id: 'rose_bouquet',
    name: 'Rose Bouquet',
    cost: 10,
    description: 'A glowing bouquet of fresh red & pink roses',
    accent: 'rose',
    emoji: '💐',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_rose_bouquet_1798211182448.jpg',
    overlayStyle: 'rose_rain',
    mediaType: 'image',
  },
  {
    id: 'sunflower_smile',
    name: 'Golden Sunflower',
    cost: 25,
    description: 'Bright blooming sunflower with a lucky ladybug',
    accent: 'gold',
    emoji: '🌻',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_sunflower_smile_1798211185711.jpg',
    mediaType: 'image',
  },
  {
    id: 'cute_cat',
    name: 'Cute Kitty',
    cost: 50,
    description: 'Adorable fluffy kitten sending a sparkling heart',
    accent: 'rose',
    emoji: '🐱',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_cute_cat_1798211184129.jpg',
    mediaType: 'image',
  },
  {
    id: 'party_duck',
    name: 'Party Duck',
    cost: 75,
    description: 'Funny yellow duck blowing a party horn in shades',
    accent: 'gold',
    emoji: '🦆',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_party_duck_1798211208801.jpg',
    mediaType: 'image',
  },
  {
    id: 'happy_puppy',
    name: 'Happy Puppy',
    cost: 100,
    description: 'Smiling golden puppy popping out of a gift box',
    accent: 'gold',
    emoji: '🐶',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_happy_puppy_1798211182977.jpg',
    mediaType: 'image',
  },
  {
    id: 'cute_bunny',
    name: 'Lotus Bunny',
    cost: 150,
    description: 'Sweet white bunny hugging a glowing pink lotus flower',
    accent: 'rose',
    emoji: '🐰',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_cute_bunny_1798211207267.jpg',
    mediaType: 'image',
  },
  {
    id: 'funny_monkey',
    name: 'Cool Monkey',
    cost: 200,
    description: 'Laughing cheeky monkey rocking golden sunglasses',
    accent: 'violet',
    emoji: '🐒',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_funny_monkey_1798211183395.jpg',
    mediaType: 'image',
  },
  {
    id: 'cute_panda',
    name: 'Panda Love',
    cost: 300,
    description: 'Chubby baby panda hugging a pink heart balloon',
    accent: 'violet',
    emoji: '🐼',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_cute_panda_1798211184198.jpg',
    mediaType: 'image',
  },
  {
    id: 'funny_frog',
    name: 'King Frog',
    cost: 500,
    description: 'Happy little frog prince wearing a sparkling crown',
    accent: 'cyan',
    emoji: '🐸',
    category: 'classic',
    thumbnailUrl: '/src/assets/images/gift_funny_frog_1798211204936.jpg',
    mediaType: 'image',
  },
  {
    id: 'royal_falcon',
    name: 'Golden Falcon',
    cost: 1000,
    description: 'Symbol of swift victory (full-screen video)',
    accent: 'gold',
    emoji: '🦅',
    category: 'classic',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/royal_falcon.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/royal_falcon.mp4',
    mediaType: 'video',
  },

  // CP Gifts (Couple & Partner Video Shows)
  {
    id: 'cp_twin_hearts',
    name: 'Pearl Seashell Vow',
    cost: 500,
    description: 'Moonlit pearl shell couple full-screen video show',
    accent: 'cyan',
    emoji: '🦪',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_twin_hearts.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_twin_hearts.mp4',
    effectTheme: 'pearl',
    mediaType: 'video',
  },
  {
    id: 'cp_royal_rings',
    name: 'Aurora Ice Waltz',
    cost: 1500,
    description: 'Northern lights crystal palace full-screen CP show',
    accent: 'cyan',
    emoji: '❄️',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_royal_rings.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_royal_rings.mp4',
    effectTheme: 'aurora',
    mediaType: 'video',
  },
  {
    id: 'cp_velvet_carriage',
    name: 'Crescent Moon Whale',
    cost: 5000,
    description: 'Cosmic crescent moon & star whale full-screen CP show',
    accent: 'violet',
    emoji: '🌙',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_velvet_carriage.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_velvet_carriage.mp4',
    effectTheme: 'cosmic',
    mediaType: 'video',
  },
  {
    id: 'cp_lantern_gala',
    name: 'Golden Lantern Gala',
    cost: 25000,
    description: 'Sky lantern terrace dance full-screen CP video show',
    accent: 'gold',
    emoji: '🏮',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_lantern_gala.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_lantern_gala.mp4',
    effectTheme: 'lantern',
    mediaType: 'video',
  },
  {
    id: 'cp_rose_garden',
    name: 'Rose Marble Promise',
    cost: 50000,
    description: 'Blooming marble rose arch full-screen CP video show',
    accent: 'rose',
    emoji: '🌸',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_rose_garden.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_rose_garden.mp4',
    effectTheme: 'rose',
    mediaType: 'video',
  },
  {
    id: 'cp_cloud_kingdom',
    name: 'Skyline Cloud Crown',
    cost: 100000,
    description: 'Sovereign golden cloud kingdom full-screen CP show',
    accent: 'gold',
    emoji: '👑',
    category: 'cp',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_cloud_kingdom.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/cp_cloud_kingdom.mp4',
    effectTheme: 'cloud',
    mediaType: 'video',
  },

  // Lucky Gifts (Multiplier Jackpot Draw — Cute Animals & Flowers)
  {
    id: 'lucky_clover_spin',
    name: 'Lucky Sunflower',
    cost: 200,
    description: 'Spin for 2x to 10x Lucky Coins back!',
    accent: 'gold',
    emoji: '🌻',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_sunflower_smile_1798211185711.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_royal_chest',
    name: 'Lucky King Frog',
    cost: 1000,
    description: 'Jackpot draw up to 25x coins!',
    accent: 'cyan',
    emoji: '🐸',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_funny_frog_1798211204936.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_gold_meteor',
    name: 'Lucky Party Duck',
    cost: 3000,
    description: 'High-roller Lucky combo backup draw (99× unlocks 200K+ backup!)',
    accent: 'gold',
    emoji: '🦆',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_party_duck_1798211208801.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_clover',
    name: 'Lucky Kitty',
    cost: 100,
    description: 'Cute lucky kitten with a coin winback',
    accent: 'rose',
    emoji: '🐱',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_cute_cat_1798211184129.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_star',
    name: 'Lucky Puppy',
    cost: 500,
    description: 'Make a wish with a smiling puppy',
    accent: 'gold',
    emoji: '🐶',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_happy_puppy_1798211182977.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_dice',
    name: 'Lucky Monkey',
    cost: 1000,
    description: 'Funny monkey rolls a sparkling winback',
    accent: 'violet',
    emoji: '🐒',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_funny_monkey_1798211183395.jpg',
    mediaType: 'image',
  },
  {
    id: 'magic_egg',
    name: 'Magic Egg',
    cost: 2500,
    description: 'Crack open the black egg for a lucky coin winback',
    accent: 'gold',
    emoji: '🥚',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_cute_bunny_1798211207267.jpg',
    mediaType: 'image',
  },
  {
    id: 'lucky_crown',
    name: 'Lucky Panda',
    cost: 10000,
    description: 'A chubby panda lucky draw with a bigger combo return',
    accent: 'gold',
    emoji: '🐼',
    category: 'lucky',
    thumbnailUrl: '/src/assets/images/gift_cute_panda_1798211184198.jpg',
    mediaType: 'image',
  },

  // Exclusive Gifts
  {
    id: 'imperial_crown',
    name: 'Imperial Crown',
    cost: 500,
    description: 'The signature Royal Jutt honor',
    accent: 'gold',
    emoji: '👑',
    category: 'exclusive',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/imperial_crown.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/imperial_crown.mp4',
    mediaType: 'video',
  },
  {
    id: 'royal_fireworks',
    name: 'Palace Fireworks',
    cost: 1000,
    description: 'Grand celebration across the room',
    accent: 'cyan',
    emoji: '🎆',
    category: 'exclusive',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/royal_fireworks.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/royal_fireworks.mp4',
    mediaType: 'video',
  },
  {
    id: 'exclusive_throne',
    name: "Emperor's Throne",
    cost: 10000,
    description: 'Supreme VIP throne tribute',
    accent: 'gold',
    emoji: '🏰',
    category: 'exclusive',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/exclusive_throne.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/exclusive_throne.mp4',
    mediaType: 'video',
  },
  {
    id: 'exclusive_dragon',
    name: 'Royal Galaxy Dragon',
    cost: 25000,
    description: 'Mythic imperial room takeover',
    accent: 'violet',
    emoji: '🐉',
    category: 'exclusive',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/exclusive_dragon.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/exclusive_dragon.mp4',
    mediaType: 'video',
  },

  // VIP Luxury Gifts
  {
    id: 'vip_gorilla_gift',
    name: 'Gorilla Gift',
    cost: 20_000_000,
    description: 'Luxury VIP silverback tribute with room spotlight',
    accent: 'gold',
    emoji: '🦍',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_gorilla_gift.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_gorilla_gift.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_video_box',
    name: 'VIP Video Box',
    cost: 30_000_000,
    description: 'Signature VIP cinema gift box',
    accent: 'violet',
    emoji: '🎁',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_video_box.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_video_box.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_royal_entry',
    name: 'VIP Royal Entry',
    cost: 50_000_000,
    description: 'Grand VIP room entrance celebration',
    accent: 'cyan',
    emoji: '✨',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_royal_entry.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_royal_entry.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_sports_car',
    name: 'Sports Car',
    cost: 10000,
    description: 'Race into the room with a sleek sports car',
    accent: 'rose',
    emoji: '🏎️',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_sports_car.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_sports_car.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_royal_yacht',
    name: 'Royal Yacht',
    cost: 25000,
    description: 'A grand yacht for the room’s VIP',
    accent: 'cyan',
    emoji: '🛥️',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_royal_yacht.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_royal_yacht.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_private_jet',
    name: 'Private Jet',
    cost: 50000,
    description: 'Take your favorite speaker above the clouds',
    accent: 'violet',
    emoji: '🛩️',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_private_jet.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_private_jet.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'vip_golden_dragon',
    name: 'Golden Dragon',
    cost: 100000,
    description: 'A dazzling golden dragon for a legendary entrance',
    accent: 'gold',
    emoji: '🐉',
    category: 'vip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_golden_dragon.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/vip_golden_dragon.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },

  // SVIP Sovereign Gifts
  {
    id: 'svip_gorilla_box',
    name: 'Gorilla Box',
    cost: 50_000_000,
    description: 'Supreme SVIP Golden Gorilla Box showcase',
    accent: 'gold',
    emoji: '🦍',
    category: 'svip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_gorilla_box.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_gorilla_box.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'svip_sovereign_video_box',
    name: 'SVIP Video Box',
    cost: 100_000_000,
    description: 'Ultimate SVIP cinema takeover gift box',
    accent: 'rose',
    emoji: '📦',
    category: 'svip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_sovereign_video_box.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_sovereign_video_box.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
  {
    id: 'svip_emperor_dragon_entry',
    name: 'SVIP Dragon Entry',
    cost: 100_000_000,
    description: 'Imperial SVIP Dragon full-room entry tribute',
    accent: 'gold',
    emoji: '🐲',
    category: 'svip',
    thumbnailUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_emperor_dragon_entry.png',
    videoUrl: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Gifts/svip_emperor_dragon_entry.mp4',
    mediaType: 'video',
    isBuiltIn: true,
  },
];

export interface AdminAuditRecord {
  id: string;
  actorName: string;
  action: string;
  targetName: string;
  detail: string;
  createdAt: string;
}

export type FruitWheelSymbol = 'watermelon' | '777' | 'plum';

export interface FruitWheelSettings {
  enabled: boolean;
  minBet: number;
  maxBet: number;
  watermelonMultiplier: number;
  plumMultiplier: number;
  sevenMultiplier: number;
  watermelonWeight: number;
  plumWeight: number;
  sevenWeight: number;
}

export interface FruitWheelRoundRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  roundNumber: number;
  betWatermelon: number;
  betSeven: number;
  betPlum: number;
  totalBet: number;
  winningSymbol: FruitWheelSymbol;
  winningSegment: number;
  multiplier: number;
  payout: number;
  netProfit: number;
  createdAt: string;
}

export interface DailyRewardSettings {
  enabled: boolean;
  amount: number;
}

export type JackpotFruitSymbol =
  | 'strawberry'
  | 'banana'
  | 'watermelon'
  | 'cherry'
  | 'grapes'
  | 'orange'
  | 'plum'
  | 'lemon';

export interface JackpotSlotPaylineWin {
  lineIndex: number;
  lineLabel: string;
  symbol: JackpotFruitSymbol;
  multiplier: number;
  payout: number;
  cells: [number, number, number];
}

export interface JackpotSlotSettings {
  enabled: boolean;
  minBet: number;
  maxBet: number;
  jackpotEnabled: boolean;
  jackpotBase: number;
  jackpotPool: number;
  jackpotContributionPct: number;
  multipliers: Record<JackpotFruitSymbol, number>;
  weights: Record<JackpotFruitSymbol, number>;
}

export interface JackpotSlotRoundRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  roundNumber: number;
  betAmount: number;
  grid: JackpotFruitSymbol[];
  winningLines: JackpotSlotPaylineWin[];
  jackpotWon: number;
  payout: number;
  netProfit: number;
  createdAt: string;
}

export type CoinLedgerCategory = 'treasury' | 'hierarchy' | 'sales' | 'games' | 'gifts' | 'rewards' | 'other';

export interface CoinPolicySettings {
  adminMaxDelta: number;
  managerMaxDelta: number;
  sensitiveApprovalThreshold: number;
  bdMaxPerTransfer: number;
  bdDailyLimit: number;
  agencyMaxPerTransfer: number;
  agencyDailyLimit: number;
  agencyUsesOwnBalance: boolean;
}

export interface CoinQuotaStatus {
  unlimited: boolean;
  maxPerTransfer: number;
  dailyLimit: number;
  used24h: number;
  remaining24h: number;
  usesOwnBalance: boolean;
}

export interface GlobalCoinLedgerRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  actorId: string | null;
  actorName: string | null;
  amount: number;
  reason: string;
  category: CoinLedgerCategory;
  createdAt: string;
}

export const AVATAR_OPTIONS = [
  { id: 'emperor', label: 'Royal Host', url: '/assets/avatars/avatar_emperor.jpg' },
  { id: 'empress', label: 'Royal Empress', url: '/assets/avatars/avatar_empress.jpg' },
  { id: 'crest', label: 'Crown Crest', url: '/assets/avatars/avatar_crest.jpg' },
  { id: 'crown', label: 'Amethyst Crown', url: '/assets/avatars/avatar_crown.jpg' },
];

export const ROOM_COVER_OPTIONS = [
  { id: 'lobby_hero', label: 'Royal Palace Stage', url: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Rooms/room_lobby_hero.jpg' },
  { id: 'velvet_magenta', label: 'Velvet Magenta', url: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Rooms/velvet_magenta_cover.jpg' },
  { id: 'royal_gold', label: 'Imperial Gold', url: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Rooms/royal_gold_cover.jpg' },
  { id: 'cyber_neon', label: 'Neon Cinema', url: 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev/Rooms/cyber_neon_cover.jpg' },
];

export type HdGameId =
  | 'ludo_hd'
  | 'carrom_hd'
  | 'pool_8ball'
  | 'chess_hd'
  | 'dominoes_hd'
  | 'teenpatti'
  | 'lucky_77'
  | 'greedy_king'
  | 'snakes_ladders'
  | 'royal_crash'
  | 'color_crown';

export interface GameRoomPlayer {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  isBot: boolean;
  seatIndex: number;
  paidStake: number;
  connected: boolean;
}

export interface GameRoomChatMessage {
  id: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
}

export interface GameRoomSummary {
  id: string;
  title: string;
  gameId: HdGameId;
  stakeCoins: number;
  maxPlayers: number;
  playerCount: number;
  botCount: number;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  hostName: string;
  isPrivate: boolean;
  potCoins: number;
  createdAt: string;
}

export interface GameRoomSnapshot {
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
  serverNow?: number;
  createdAt: string;
}

export interface GameLeaderboardEntry {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  wins: number;
  totalCoinsWon: number;
  xp: number;
}

export interface GameRecentMatchRecord {
  id: string;
  gameType: string;
  winnerId: string | null;
  rewardCoins: number;
  summary: string;
  createdAt: string;
}

export type AutoGameRoundStatus = 'betting' | 'locked' | 'result';

export interface AutoGameChoiceOption {
  id: string;
  label: string;
  emoji: string;
  multiplierLabel: string;
}

export interface AutoGameBetRecord {
  id: string;
  roundId: string;
  gameId: string;
  roundNumber: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  isComputer?: boolean;
  choice: string;
  amount: number;
  autoCashout?: number | null;
  cashedOutAt?: number | null;
  payout: number;
  multiplier: number;
  settled: boolean;
  createdAt: string;
}

export interface AutoGameResultPayload {
  summary: string;
  winningChoices: string[];
  detail: Record<string, unknown>;
  winnersCount: number;
  totalPot: number;
  totalPayout: number;
}

export interface AutoGamePublicState {
  gameId: string;
  gameName: string;
  roundId: string;
  roundNumber: number;
  status: AutoGameRoundStatus;
  startedAt: number;
  bettingEndsAt: number;
  resultEndsAt: number;
  serverNow: number;
  bettingDurationSec?: number;
  unlimitedBets?: boolean;
  enabled?: boolean;
  allowMultiChoice: boolean;
  choices: AutoGameChoiceOption[];
  chipOptions: number[];
  totalPot: number;
  totalBetsCount: number;
  myBets: AutoGameBetRecord[];
  recentBets: AutoGameBetRecord[];
  result: AutoGameResultPayload | null;
  recentRounds: Array<{
    roundId: string;
    roundNumber: number;
    summary: string;
    winningChoices: string[];
    totalPot: number;
    totalPayout: number;
    createdAt: string;
  }>;
}

export interface PerGameControlSetting {
  enabled: boolean;
  bettingDurationSec?: number;
  minBet?: number;
  maxBet?: number;
  unlimitedBets?: boolean;
  sideMultiplier?: number;
  tieMultiplier?: number;
}

export interface GameControlConfig {
  globalBettingDurationSec: number;
  unlimitedBets: boolean;
  computerBotsEnabled: boolean;
  botsPerRoundMax: number;
  games: Record<string, PerGameControlSetting>;
}

export interface AutoGameHistoryRecord {
  id: string;
  roundId: string;
  gameId: string;
  roundNumber: number;
  userId: string;
  username: string;
  displayName: string;
  isComputer?: boolean;
  choice: string;
  amount: number;
  payout: number;
  multiplier: number;
  settled: boolean;
  resultSummary: string | null;
  createdAt: string;
}

export interface SocialSummary {
  visitorsCount: number;
  followingCount: number;
  followersCount: number;
  unreadMessagesCount: number;
  followingIds: string[];
  visitedRoomIds: string[];
}

export interface MomentItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  role: UserRole;
  activeFrameMeta?: ActiveFrameVisual | null;
  caption: string;
  imageUrl: string | null;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  isFollowing: boolean;
  createdAt: string;
}

export interface MomentComment {
  id: string;
  momentId: string;
  userId: string;
  displayName: string;
  avatarUrl: string;
  text: string;
  createdAt: string;
}

export type DmMessageType = 'text' | 'image' | 'video' | 'voice' | 'sticker';

export type DmDeliveryStatus = 'sent' | 'delivered' | 'read';

export type DmPrivacySetting = 'everyone' | 'following' | 'mutual' | 'nobody';

export interface DirectMessageRecord {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  messageType?: DmMessageType;
  mediaUrl?: string | null;
  mediaMime?: string | null;
  mediaSize?: number | null;
  mediaFilename?: string | null;
  stickerId?: string | null;
  durationSec?: number | null;
  status?: DmDeliveryStatus;
  deliveredAt?: string | null;
  readAt: string | null;
  deletedAt?: string | null;
  createdAt: string;
}

export interface InboxConversation {
  peerId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  role: UserRole;
  lastText: string;
  lastType?: DmMessageType;
  lastSenderId?: string;
  lastAt: string;
  unreadCount: number;
  isFollowing?: boolean;
  isFollower?: boolean;
  isBlocked?: boolean;
  activeFrameMeta?: ActiveFrameVisual | null;
}

export interface BlockedUserItem {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  createdAt: string;
}

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string | null;
  targetName: string;
  targetAvatarUrl?: string | null;
  targetIsBanned?: boolean;
  messageId: string | null;
  messagePreview?: string | null;
  messageType?: DmMessageType | null;
  messageMediaUrl?: string | null;
  messageDeleted?: boolean;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
}

export interface GlobalAnnouncementRecord {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderAvatarUrl: string;
  title: string;
  text: string;
  isPinned: boolean;
  isRead: boolean;
  createdAt: string;
}

export interface SocialFriendItem {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  role: UserRole;
  isFollowing: boolean;
  isFollower: boolean;
  isBlocked?: boolean;
  canMessage?: boolean;
  dmPrivacy?: DmPrivacySetting;
  activeFrameMeta?: ActiveFrameVisual | null;
}

export interface RoomContributionEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  totalCoins: number;
  giftCount: number;
  activeFrameMeta?: ActiveFrameVisual | null;
}

export interface RoomContributionsResponse {
  period: 'day' | 'week' | 'month' | 'all';
  contributors: RoomContributionEntry[];
  receivedTotals?: Record<string, number>;
  sentTotals?: Record<string, number>;
  periodTotal: number;
  roomValueAllTime: number;
  level: number;
  levelFloor: number;
  levelNext: number;
}

export type PeriodType = 'day' | 'week' | 'month';

export type FamilyEmblem = 'crown' | 'flame' | 'shield' | 'star' | 'diamond' | 'swords';

export interface FamilySummary {
  id: string;
  name: string;
  tag: string;
  description: string;
  emblem: FamilyEmblem;
  ownerId: string;
  ownerName: string;
  memberCount: number;
  giftCoins: number;
  rank: number;
  isMember: boolean;
  myRole: 'owner' | 'member' | null;
  createdAt: string;
}

export interface FamilyMemberItem {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: 'owner' | 'member';
  vipTier: VipTier;
  giftCoins: number;
  giftCount: number;
  joinedAt: string;
}

export type FamilyMessageType = 'text' | 'voice' | 'sticker' | 'image';

export interface FamilyMessageRecord {
  id: string;
  familyId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string;
  messageType: FamilyMessageType;
  text: string;
  mediaUrl?: string | null;
  mediaMime?: string | null;
  mediaSize?: number | null;
  stickerId?: string | null;
  durationSec?: number | null;
  deletedAt?: string | null;
  createdAt: string;
}

export interface FamilyInviteRecord {
  id: string;
  familyId: string;
  familyName: string;
  familyTag?: string;
  emblem?: FamilyEmblem;
  inviterUid?: string;
  inviterId?: string;
  inviterName: string;
  inviterAvatarUrl?: string;
  inviteeId?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  respondedAt?: string | null;
}

export interface TopGifterEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  totalCoins: number;
  giftCount: number;
  familyName: string | null;
  familyTag: string | null;
}

export type BondType = 'cp' | 'brother' | 'sister';

export interface BondCandidateUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  vipTier: VipTier;
  activeFrameMeta?: ActiveFrameVisual | null;
}

export interface BondRecord {
  id: string;
  bondType: BondType;
  slotNumber: 1 | 2 | 3;
  creatorId: string;
  partnerId: string;
  partner: BondCandidateUser;
  costCoins: number;
  giftTotal: number;
  claimedTiers: number[];
  isInitiator: boolean;
  createdAt: string;
}

export interface BondMilestoneDefinition {
  tierCoins: number;
  label: string;
  bonusCoins: number;
  rewards: Array<{
    id: string;
    name: string;
    subtitle: string;
    imageUrl: string;
  }>;
}

export interface BondsOverviewResponse {
  bindCostCoins: number;
  seasonEndsAt: string;
  bonds: BondRecord[];
  candidates: BondCandidateUser[];
  milestones: Record<BondType, BondMilestoneDefinition[]>;
  recentWins: Array<{
    id: string;
    displayName: string;
    avatarUrl: string;
    amount: number;
    label: string;
  }>;
}

// ==========================================
// Host Center, Diamonds, Team & Bank Payouts
// ==========================================

export type HostStatus = 'member' | 'host' | 'agent' | 'agency_owner';

export type HostIncomePeriod = 'today' | 'week' | 'month' | 'all';

export type DiamondTxType =
  | 'gift_received'
  | 'host_commission'
  | 'agent_commission'
  | 'reward_daily'
  | 'reward_weekly'
  | 'withdrawal_hold'
  | 'withdrawal_refund'
  | 'exchange_converted'
  | 'admin_adjust';

export interface HostRewardTaskConfig {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  description: string;
  targetDiamonds: number;
  rewardDiamonds: number;
  enabled: boolean;
}

export interface HostCenterSettings {
  hostDiamondSharePct: number;
  agentCommissionPct: number;
  minWithdrawalDiamonds: number;
  diamondsPerUsd: number;
  dailyTasks: HostRewardTaskConfig[];
  weeklyTasks: HostRewardTaskConfig[];
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_HOST_CENTER_SETTINGS: HostCenterSettings = {
  hostDiamondSharePct: 50,
  agentCommissionPct: 10,
  minWithdrawalDiamonds: 10_000,
  diamondsPerUsd: 10_000,
  dailyTasks: [
    {
      id: 'daily_active_host',
      period: 'daily',
      title: 'Daily Active Host',
      description: 'Earn 5,000 diamonds from voice room gifts today',
      targetDiamonds: 5_000,
      rewardDiamonds: 250,
      enabled: true,
    },
    {
      id: 'daily_royal_star',
      period: 'daily',
      title: 'Daily Royal Star',
      description: 'Earn 25,000 diamonds from voice room gifts today',
      targetDiamonds: 25_000,
      rewardDiamonds: 1_500,
      enabled: true,
    },
  ],
  weeklyTasks: [
    {
      id: 'weekly_diamond_crown',
      period: 'weekly',
      title: 'Weekly Diamond Crown',
      description: 'Reach 100,000 diamonds earned this week',
      targetDiamonds: 100_000,
      rewardDiamonds: 8_000,
      enabled: true,
    },
    {
      id: 'weekly_empire_bonus',
      period: 'weekly',
      title: 'Weekly Agency Milestone',
      description: 'Reach 500,000 diamonds earned this week',
      targetDiamonds: 500_000,
      rewardDiamonds: 45_000,
      enabled: true,
    },
  ],
  updatedAt: '',
  updatedBy: 'System Default',
};

export interface DiamondTransactionRecord {
  id: string;
  userId: string;
  sourceUserId: string | null;
  sourceDisplayName?: string | null;
  txType: DiamondTxType;
  amount: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

export type BankMethodType = 'bank' | 'jazzcash' | 'easypaisa' | 'wise' | 'usdt';

export interface HostBankAccountRecord {
  id: string;
  userId: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  ibanOrRouting: string;
  country: string;
  methodType: BankMethodType;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BannerTargetTab =
  | 'none'
  | 'games'
  | 'rankings'
  | 'family'
  | 'bonds'
  | 'wallet'
  | 'create_room';

export interface HomeBanner {
  id: string;
  imageUrl: string;
  title: string;
  subtitle: string;
  showTextOverlay: boolean;
  targetTab: BannerTargetTab;
  order: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface FamilyChatMessage {
  id: string;
  familyId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string;
  senderRole: string;
  messageType: 'text' | 'voice' | 'sticker' | 'image';
  text: string;
  mediaUrl: string | null;
  mediaMime: string | null;
  mediaSize: number | null;
  stickerId: string | null;
  durationSec: number | null;
  createdAt: string;
}

export interface PayPalCoinPackage {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceUsd: number;
  popular?: boolean;
}

export interface HostWithdrawalRecord {
  id: string;
  userId: string;
  username?: string;
  displayName?: string;
  hostId?: string | null;
  bankAccountId: string;
  bankSnapshot: {
    bankName: string;
    accountTitle: string;
    accountNumber: string;
    ibanOrRouting: string;
    country: string;
    methodType: string;
  };
  diamondsAmount: number;
  payoutLabel: string;
  idempotencyKey: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface HostDiamondExchangeRecord {
  id: string;
  userId: string;
  idempotencyKey: string;
  diamondsSpent: number;
  coinsReceived: number;
  ratePct: number;
  diamondsAfter: number;
  coinsAfter: number;
  createdAt: string;
}

export interface HostRewardTaskStatus extends HostRewardTaskConfig {
  periodKey: string;
  currentProgress: number;
  claimed: boolean;
  claimable: boolean;
}

export interface HostRewardClaimRecord {
  id: string;
  taskId: string;
  periodKey: string;
  diamondsAwarded: number;
  createdAt: string;
}

export interface HostIncomeBreakdown {
  period: HostIncomePeriod;
  totalIncome: number;
  hostIncome: number;
  agentIncome: number;
  rewardIncome: number;
  giftsCount: number;
}

export interface HostTeamMemberSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  hostId: string | null;
  hostStatus: HostStatus;
  commissionRate: number;
  totalDiamonds: number;
  todayIncome: number;
  monthIncome: number;
  allTimeIncome: number;
  giftsReceivedValue: number;
  agencyId: string | null;
}

export interface HostCenterDashboardResponse {
  profile: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    role: UserRole;
    hostId: string | null;
    hostStatus: HostStatus;
    agencyId: string | null;
    agencyName: string;
    supervisingAgentName: string | null;
    commissionRate: number;
    diamonds: number;
    earnedDiamonds: number;
    receivedDiamonds: number;
    pendingWithdrawDiamonds: number;
  };
  settings: HostCenterSettings;
  diamondHistory: DiamondTransactionRecord[];
  teamMembers: HostTeamMemberSummary[];
  bankAccounts: HostBankAccountRecord[];
  withdrawals: HostWithdrawalRecord[];
  diamondExchanges?: HostDiamondExchangeRecord[];
  incomeByPeriod: Record<HostIncomePeriod, HostIncomeBreakdown>;
  rewardTasks: HostRewardTaskStatus[];
  rewardHistory: HostRewardClaimRecord[];
}

export interface AdminHostCenterDashboardResponse {
  settings: HostCenterSettings;
  hosts: Array<{
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    role: UserRole;
    hostId: string | null;
    hostStatus: HostStatus;
    agencyId: string | null;
    agencyName: string | null;
    commissionRate: number;
    diamonds: number;
    totalIncome: number;
    hostIncome: number;
    agentIncome: number;
  }>;
  withdrawals: HostWithdrawalRecord[];
  transactions: Array<DiamondTransactionRecord & { username: string; displayName: string }>;
  stats: {
    totalHosts: number;
    totalAgents: number;
    totalDiamondsInCirculation: number;
    pendingWithdrawalsCount: number;
    pendingWithdrawalsDiamonds: number;
  };
}

export type GalleryType = 'standard' | 'vip' | 'svip';
export type GalleryMediaType = 'image' | 'video';

export interface GalleryMediaItem {
  id: string;
  galleryId: string;
  roomId: string;
  ownerId: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
  mediaType: GalleryMediaType;
  fileSize: number | null;
  filename: string | null;
  createdAt: string;
}

export interface RoomOwnerGalleryRecord {
  id: string;
  roomId: string;
  ownerId: string;
  title: string;
  galleryType: GalleryType;
  coinPrice: number;
  items: GalleryMediaItem[];
  isUnlocked: boolean;
  createdAt: string;
  updatedAt: string;
}
