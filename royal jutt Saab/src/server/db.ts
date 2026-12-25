import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  ALL_STAFF_PERMISSIONS,
  AVATAR_OPTIONS,
  DEFAULT_COIN_EXCHANGE_SETTINGS,
  DEFAULT_HOST_CENTER_SETTINGS,
  DEFAULT_ROLE_PERMISSIONS,
  GIFT_CATALOG,
  calculateExchangeReceiveAmount,
  calculateFixedHalfExchange,
  type ActiveFrameVisual,
  type AdminAuditRecord,
  type AdminCoinExchangeLedgerRecord,
  type AdminHostCenterDashboardResponse,
  type BankMethodType,
  type CoinExchangeRecord,
  type CoinExchangeSettings,
  type CoinLedgerCategory,
  type CoinPolicySettings,
  type CoinQuotaStatus,
  type CoinTransactionRecord,
  type DailyRewardSettings,
  type DiamondTransactionRecord,
  type DiamondTxType,
  type FruitWheelRoundRecord,
  type FruitWheelSettings,
  type FruitWheelSymbol,
  type GameControlConfig,
  type GameLeaderboardEntry,
  type GameRecentMatchRecord,
  type GiftCategory,
  type GiftItem,
  type GiftOverrideEntry,
  type GlobalCoinLedgerRecord,
  type HostBankAccountRecord,
  type HostCenterDashboardResponse,
  type HostCenterSettings,
  type HostIncomeBreakdown,
  type HostIncomePeriod,
  type HostRewardClaimRecord,
  type HostRewardTaskConfig,
  type HostRewardTaskStatus,
  type HostStatus,
  type HostTeamMemberSummary,
  type HostWithdrawalRecord,
  type JackpotFruitSymbol,
  type JackpotSlotPaylineWin,
  type JackpotSlotRoundRecord,
  type JackpotSlotSettings,
  type MembershipLevel,
  type PublicUser,
  type RoomActivityItem,
  type RoomCategory,
  type RoomChatPermission,
  type RoomEntryPolicy,
  type RoomKickRecord,
  type RoomLuckyBagClaim,
  type RoomLuckyBagState,
  type RoomMicPermission,
  type RoomMode,
  type RoomPkBattleState,
  type RoomPkSide,
  type StaffPermission,
  type UserPrivilegeGrant,
  type UserProfile,
  type UserRole,
  type VipTier,
  type GalleryType,
  type GalleryMediaType,
  type GalleryMediaItem,
  type RoomOwnerGalleryRecord,
  type HostDiamondExchangeRecord,
  type UserGiftInventoryItem,
} from '../shared/types.ts';
import {
  DECORATION_CATALOG,
  DEFAULT_UNLOCKED_DECORATION_IDS,
  DEFAULT_USER_DECORATIONS,
  isDecorationUnlockedForUser,
  makeDecorationKey,
  type AvatarFrameId,
  type ChatBubbleId,
  type DecorationCategory,
  type DecorationItem,
  type EntryEffectId,
  type MicWaveId,
  type PersonalBgId,
  type RoomThemeId,
  type UserDecorations,
} from '../shared/decorations.ts';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  computeLevelProgress,
  sanitizeProgressionSettings,
  type ProgressionSettings,
} from '../shared/levels.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'royal_jutt.db');

function openHealthyDatabase(filePath: string): Database.Database {
  const tryOpen = () => {
    const conn = new Database(filePath);
    conn.pragma('busy_timeout = 5000');
    conn.pragma('journal_mode = DELETE');
    conn.pragma('foreign_keys = ON');
    const check = conn.pragma('quick_check', { simple: true });
    if (check !== 'ok') {
      conn.close();
      throw Object.assign(new Error(`SQLite quick_check failed: ${String(check)}`), {
        code: 'SQLITE_CORRUPT',
      });
    }
    return conn;
  };

  try {
    return tryOpen();
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'SQLITE_CORRUPT' || code === 'SQLITE_NOTADB' || /malformed|corrupt|quick_check/i.test(msg)) {
      const stamp = Date.now();
      for (const suffix of ['', '-wal', '-shm']) {
        const target = `${filePath}${suffix}`;
        if (fs.existsSync(target)) {
          try {
            fs.renameSync(target, `${filePath}.corrupt.${stamp}${suffix}`);
          } catch {
            try {
              fs.unlinkSync(target);
            } catch {
              // ignore cleanup failure
            }
          }
        }
      }
      return tryOpen();
    }
    throw err;
  }
}

export const db = openHealthyDatabase(dbPath);

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      coins INTEGER NOT NULL DEFAULT 1000000,
      xp INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      gifts_sent_value INTEGER NOT NULL DEFAULT 0,
      gifts_received_value INTEGER NOT NULL DEFAULT 0,
      last_daily_bonus_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      topic TEXT NOT NULL,
      category TEXT NOT NULL,
      host_id TEXT,
      host_name TEXT NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 0,
      passcode_hash TEXT,
      max_seats INTEGER NOT NULL DEFAULT 8,
      created_at TEXT NOT NULL,
      FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS gift_transactions (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      coin_cost INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS gift_request_events (
      sender_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (sender_id, event_id),
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coin_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS game_matches (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      game_type TEXT NOT NULL,
      winner_id TEXT,
      reward_coins INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_gifts (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      cost INTEGER NOT NULL,
      emoji TEXT NOT NULL,
      description TEXT NOT NULL,
      video_url TEXT,
      media_type TEXT NOT NULL DEFAULT 'video',
      created_at TEXT NOT NULL,
      FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS role_audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_name TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fruit_wheel_bets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      bet_watermelon INTEGER NOT NULL DEFAULT 0,
      bet_seven INTEGER NOT NULL DEFAULT 0,
      bet_plum INTEGER NOT NULL DEFAULT 0,
      total_bet INTEGER NOT NULL,
      winning_symbol TEXT NOT NULL,
      winning_segment INTEGER NOT NULL,
      multiplier INTEGER NOT NULL,
      payout INTEGER NOT NULL,
      net_profit INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS jackpot_slot_rounds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      bet_amount INTEGER NOT NULL,
      grid_json TEXT NOT NULL,
      winning_lines_json TEXT NOT NULL,
      jackpot_won INTEGER NOT NULL DEFAULT 0,
      payout INTEGER NOT NULL,
      net_profit INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS auto_game_rounds (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      betting_ends_at INTEGER NOT NULL,
      result_ends_at INTEGER NOT NULL,
      result_json TEXT,
      total_pot INTEGER NOT NULL DEFAULT 0,
      total_payout INTEGER NOT NULL DEFAULT 0,
      settled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(game_id, round_number)
    );

    CREATE TABLE IF NOT EXISTS auto_game_bets (
      id TEXT PRIMARY KEY,
      round_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL,
      choice TEXT NOT NULL,
      amount INTEGER NOT NULL,
      auto_cashout REAL,
      cashed_out_at REAL,
      payout INTEGER NOT NULL DEFAULT 0,
      multiplier REAL NOT NULL DEFAULT 0,
      settled INTEGER NOT NULL DEFAULT 0,
      client_request_id TEXT UNIQUE,
      created_at TEXT NOT NULL,
      UNIQUE(round_id, user_id, choice),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_auto_rounds_game ON auto_game_rounds(game_id, round_number DESC);
    CREATE INDEX IF NOT EXISTS idx_auto_bets_round ON auto_game_bets(round_id);
    CREATE INDEX IF NOT EXISTS idx_auto_bets_user ON auto_game_bets(game_id, user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS custom_roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      base_role TEXT NOT NULL,
      badge_color TEXT NOT NULL DEFAULT '#7C3AED',
      permissions_json TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_frames (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      membership_level TEXT NOT NULL DEFAULT 'vip',
      badge_label TEXT NOT NULL DEFAULT 'VIP',
      primary_color TEXT NOT NULL DEFAULT '#D4AF37',
      secondary_color TEXT NOT NULL DEFAULT '#7C3AED',
      animation_style TEXT NOT NULL DEFAULT 'shimmer',
      default_duration_days INTEGER NOT NULL DEFAULT 30,
      approved_for_staff INTEGER NOT NULL DEFAULT 1,
      price_coins INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_privilege_grants (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      frame_id TEXT NOT NULL,
      frame_name TEXT NOT NULL,
      category TEXT NOT NULL,
      membership_level TEXT NOT NULL DEFAULT 'vip',
      granted_by_id TEXT NOT NULL,
      granted_by_name TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      expires_at TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_priv_grants_user ON user_privilege_grants(user_id, status);

    CREATE TABLE IF NOT EXISTS coin_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      coins INTEGER NOT NULL,
      bonus_coins INTEGER NOT NULL DEFAULT 0,
      price_label TEXT NOT NULL DEFAULT '$0.99',
      commission_pct REAL NOT NULL DEFAULT 10,
      requires_approval INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coin_sales (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      buyer_id TEXT NOT NULL,
      buyer_username TEXT NOT NULL,
      buyer_display_name TEXT NOT NULL,
      package_id TEXT,
      package_name TEXT NOT NULL,
      coins_credited INTEGER NOT NULL,
      commission_pct REAL NOT NULL,
      commission_coins INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      approved_by_name TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_coin_sales_seller ON coin_sales(seller_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_follows (
      follower_id TEXT NOT NULL,
      following_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower_id, following_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_profile_visits (
      id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      target_user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (visitor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_profile_visits_target ON user_profile_visits(target_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_visits (
      user_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      visited_at TEXT NOT NULL,
      PRIMARY KEY (user_id, room_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS moments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_moments_created ON moments(created_at DESC);

    CREATE TABLE IF NOT EXISTS moment_likes (
      moment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (moment_id, user_id),
      FOREIGN KEY (moment_id) REFERENCES moments(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS moment_comments (
      id TEXT PRIMARY KEY,
      moment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (moment_id) REFERENCES moments(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_moment_comments_moment ON moment_comments(moment_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      text TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_dm_pair ON direct_messages(sender_id, receiver_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dm_receiver_unread ON direct_messages(receiver_id, read_at);

    CREATE TABLE IF NOT EXISTS user_blocks (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON user_blocks(blocked_id);

    CREATE TABLE IF NOT EXISTS dm_hidden_conversations (
      user_id TEXT NOT NULL,
      peer_id TEXT NOT NULL,
      hidden_before TEXT NOT NULL,
      PRIMARY KEY (user_id, peer_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (peer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dm_media_files (
      filename TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'image',
      created_at TEXT NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS safety_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      reporter_name TEXT NOT NULL,
      target_user_id TEXT,
      target_name TEXT NOT NULL,
      message_id TEXT,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      reviewed_by_id TEXT,
      reviewed_by_name TEXT,
      reviewed_at TEXT,
      resolution_note TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_safety_reports_status ON safety_reports(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS global_announcements (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL DEFAULT 'admin',
      sender_avatar_url TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      text TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_announcements_created ON global_announcements(is_pinned DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS announcement_reads (
      user_id TEXT NOT NULL,
      announcement_id TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (user_id, announcement_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (announcement_id) REFERENCES global_announcements(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coin_adjustment_requests (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      requester_role TEXT NOT NULL,
      target_user_id TEXT NOT NULL,
      target_username TEXT NOT NULL,
      target_display_name TEXT NOT NULL,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      request_type TEXT NOT NULL DEFAULT 'adjustment',
      package_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by_name TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tag TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      emblem TEXT NOT NULL DEFAULT 'crown',
      owner_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS family_members (
      family_id TEXT NOT NULL,
      user_id TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (family_id, user_id),
      FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_family_members_family ON family_members(family_id);
    CREATE INDEX IF NOT EXISTS idx_gift_tx_sender_created ON gift_transactions(sender_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      last_used_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets(email, created_at DESC);

    CREATE TABLE IF NOT EXISTS social_bonds (
      id TEXT PRIMARY KEY,
      bond_type TEXT NOT NULL CHECK (bond_type IN ('cp', 'brother', 'sister')),
      slot_number INTEGER NOT NULL CHECK (slot_number IN (1, 2, 3)),
      creator_id TEXT NOT NULL,
      partner_id TEXT NOT NULL,
      cost_coins INTEGER NOT NULL DEFAULT 1000000,
      created_at TEXT NOT NULL,
      UNIQUE (creator_id, bond_type, slot_number),
      FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (partner_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_social_bonds_creator ON social_bonds(creator_id, bond_type);
    CREATE INDEX IF NOT EXISTS idx_social_bonds_partner ON social_bonds(partner_id, bond_type);

    CREATE TABLE IF NOT EXISTS bond_milestone_claims (
      bond_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      tier_coins INTEGER NOT NULL,
      bonus_coins INTEGER NOT NULL,
      claimed_at TEXT NOT NULL,
      PRIMARY KEY (bond_id, user_id, tier_coins),
      FOREIGN KEY (bond_id) REFERENCES social_bonds(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS home_banners (
      id TEXT PRIMARY KEY,
      image_url TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      subtitle TEXT NOT NULL DEFAULT '',
      show_text_overlay INTEGER NOT NULL DEFAULT 0,
      target_tab TEXT NOT NULL DEFAULT 'none',
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT 'Owner',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_home_banners_order ON home_banners(sort_order ASC, created_at ASC);

    CREATE TABLE IF NOT EXISTS family_messages (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_avatar_url TEXT NOT NULL DEFAULT '',
      sender_role TEXT NOT NULL DEFAULT 'member',
      message_type TEXT NOT NULL DEFAULT 'text',
      text TEXT NOT NULL DEFAULT '',
      media_url TEXT,
      media_mime TEXT,
      media_size INTEGER,
      sticker_id TEXT,
      duration_sec REAL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_family_messages_family_created ON family_messages(family_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS family_invites (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL,
      family_name TEXT NOT NULL,
      inviter_id TEXT NOT NULL,
      inviter_name TEXT NOT NULL,
      invitee_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      responded_at TEXT,
      UNIQUE(family_id, invitee_id),
      FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
      FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (invitee_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_family_invites_invitee ON family_invites(invitee_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_live_state (
      room_id TEXT PRIMARY KEY,
      seats_json TEXT NOT NULL DEFAULT '[]',
      music_json TEXT NOT NULL DEFAULT '{}',
      video_json TEXT,
      active_game TEXT NOT NULL DEFAULT 'none',
      speaker_count INTEGER NOT NULL DEFAULT 0,
      member_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_avatar_url TEXT,
      sender_vip_tier TEXT NOT NULL DEFAULT 'none',
      message_type TEXT NOT NULL DEFAULT 'chat',
      text TEXT NOT NULL,
      gift_id TEXT,
      gift_name TEXT,
      combo_count INTEGER,
      bubble_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_room_messages_room_created ON room_messages(room_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS paypal_orders (
      order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      package_id TEXT NOT NULL,
      package_name TEXT NOT NULL,
      coins INTEGER NOT NULL,
      bonus_coins INTEGER NOT NULL DEFAULT 0,
      coins_credited INTEGER NOT NULL,
      amount_usd TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL DEFAULT 'CREATED',
      capture_id TEXT,
      own_coins_after INTEGER,
      created_at TEXT NOT NULL,
      captured_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_paypal_orders_user ON paypal_orders(user_id, created_at DESC);
  `);

  // Safe migrations for existing databases
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => c.name));
  if (!colNames.has('role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
  }
  if (!colNames.has('agency_id')) {
    db.exec('ALTER TABLE users ADD COLUMN agency_id TEXT');
  }
  if (!colNames.has('bd_id')) {
    db.exec('ALTER TABLE users ADD COLUMN bd_id TEXT');
  }
  if (!colNames.has('is_banned')) {
    db.exec('ALTER TABLE users ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('vip_tier')) {
    db.exec("ALTER TABLE users ADD COLUMN vip_tier TEXT NOT NULL DEFAULT 'none'");
  }
  if (!colNames.has('age_verified_at')) {
    db.exec('ALTER TABLE users ADD COLUMN age_verified_at TEXT');
  }
  if (!colNames.has('decorations_json')) {
    db.exec('ALTER TABLE users ADD COLUMN decorations_json TEXT');
  }
  if (!colNames.has('unlocked_decorations_json')) {
    db.exec('ALTER TABLE users ADD COLUMN unlocked_decorations_json TEXT');
  }
  if (!colNames.has('custom_role_id')) {
    db.exec('ALTER TABLE users ADD COLUMN custom_role_id TEXT');
  }
  if (!colNames.has('permissions_json')) {
    db.exec('ALTER TABLE users ADD COLUMN permissions_json TEXT');
  }
  if (!colNames.has('assigned_room_ids_json')) {
    db.exec('ALTER TABLE users ADD COLUMN assigned_room_ids_json TEXT');
  }
  if (!colNames.has('manager_id')) {
    db.exec('ALTER TABLE users ADD COLUMN manager_id TEXT');
  }
  if (!colNames.has('commission_rate')) {
    db.exec('ALTER TABLE users ADD COLUMN commission_rate REAL NOT NULL DEFAULT 10');
  }
  if (!colNames.has('membership_level')) {
    db.exec("ALTER TABLE users ADD COLUMN membership_level TEXT NOT NULL DEFAULT 'standard'");
  }
  if (!colNames.has('firebase_uid')) {
    db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT');
  }
  if (!colNames.has('gifting_xp')) {
    db.exec('ALTER TABLE users ADD COLUMN gifting_xp INTEGER NOT NULL DEFAULT 0');
    // Preserve historical gifting progress once when adding the new independent column
    db.exec('UPDATE users SET gifting_xp = MAX(0, COALESCE(gifts_sent_value, 0)) WHERE gifting_xp = 0 AND gifts_sent_value > 0');
  }
  if (!colNames.has('game_xp')) {
    db.exec('ALTER TABLE users ADD COLUMN game_xp INTEGER NOT NULL DEFAULT 0');
    // Preserve historical win progress once when adding the new independent column
    db.exec('UPDATE users SET game_xp = MAX(0, COALESCE(wins, 0)) * 45 WHERE game_xp = 0 AND wins > 0');
  }
  if (!colNames.has('last_chat_xp_at')) {
    db.exec('ALTER TABLE users ADD COLUMN last_chat_xp_at TEXT');
  }
  if (!colNames.has('dm_privacy')) {
    db.exec("ALTER TABLE users ADD COLUMN dm_privacy TEXT NOT NULL DEFAULT 'everyone'");
  }
  if (!colNames.has('exchange_coins')) {
    db.exec('ALTER TABLE users ADD COLUMN exchange_coins INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('host_id')) {
    db.exec('ALTER TABLE users ADD COLUMN host_id TEXT');
  }
  if (!colNames.has('host_status')) {
    db.exec("ALTER TABLE users ADD COLUMN host_status TEXT NOT NULL DEFAULT 'member'");
    db.exec("UPDATE users SET host_status = 'agency_owner' WHERE role = 'agency'");
    db.exec("UPDATE users SET host_status = 'host' WHERE role = 'user' AND agency_id IS NOT NULL");
  }
  if (!colNames.has('agency_name')) {
    db.exec('ALTER TABLE users ADD COLUMN agency_name TEXT');
  }
  if (!colNames.has('diamonds')) {
    db.exec('ALTER TABLE users ADD COLUMN diamonds INTEGER NOT NULL DEFAULT 0');
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_host_id ON users(host_id) WHERE host_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS coin_exchanges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      source_amount INTEGER NOT NULL,
      received_amount INTEGER NOT NULL,
      rate_from INTEGER NOT NULL,
      rate_to INTEGER NOT NULL,
      own_coins_after INTEGER NOT NULL,
      exchange_coins_after INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_coin_exchanges_user_created ON coin_exchanges(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS diamond_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_user_id TEXT,
      tx_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      reference_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_diamond_tx_user_created ON diamond_transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS host_bank_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_title TEXT NOT NULL,
      account_number TEXT NOT NULL,
      iban_or_routing TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'Pakistan',
      method_type TEXT NOT NULL DEFAULT 'bank',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_host_bank_user ON host_bank_accounts(user_id, is_default DESC, updated_at DESC);

    CREATE TABLE IF NOT EXISTS host_withdrawals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      bank_account_id TEXT NOT NULL,
      bank_snapshot_json TEXT NOT NULL,
      diamonds_amount INTEGER NOT NULL,
      payout_label TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT,
      reviewed_by_id TEXT,
      reviewed_by_name TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_host_withdrawals_user ON host_withdrawals(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS host_reward_claims (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      period_key TEXT NOT NULL,
      diamonds_awarded INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, task_id, period_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_host_reward_claims_user ON host_reward_claims(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS host_diamond_exchanges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      diamonds_spent INTEGER NOT NULL,
      coins_received INTEGER NOT NULL,
      rate_pct INTEGER NOT NULL DEFAULT 50,
      diamonds_after INTEGER NOT NULL,
      coins_after INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_host_diamond_exchanges_user ON host_diamond_exchanges(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_gift_inventory (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit_cost INTEGER NOT NULL,
      emoji TEXT NOT NULL DEFAULT '🎁',
      media_type TEXT NOT NULL DEFAULT 'emoji',
      video_url TEXT,
      thumbnail_url TEXT,
      quantity INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, gift_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_gift_inventory_user ON user_gift_inventory(user_id);

    CREATE TABLE IF NOT EXISTS lucky_backup_events (
      id TEXT PRIMARY KEY,
      event_key TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      combo_count INTEGER NOT NULL,
      spend_amount INTEGER NOT NULL,
      backup_coins INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_lucky_backup_events_user ON lucky_backup_events(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_owner_galleries (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      gallery_type TEXT NOT NULL DEFAULT 'standard',
      coin_price INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_room_galleries_room ON room_owner_galleries(room_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS gallery_media_items (
      id TEXT PRIMARY KEY,
      gallery_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      media_url TEXT NOT NULL,
      thumbnail_url TEXT,
      media_type TEXT NOT NULL DEFAULT 'image',
      file_size INTEGER,
      filename TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (gallery_id) REFERENCES room_owner_galleries(id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_gallery_media_gallery ON gallery_media_items(gallery_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS gallery_access_purchases (
      id TEXT PRIMARY KEY,
      gallery_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      coins_paid INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(gallery_id, user_id),
      FOREIGN KEY (gallery_id) REFERENCES room_owner_galleries(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_gallery_purchases_user ON gallery_access_purchases(user_id);
  `);

  // One-time backfill of real diamond earnings from existing gift_transactions if diamond ledger is fresh
  const diamondTxCount = (db.prepare('SELECT COUNT(*) as cnt FROM diamond_transactions').get() as { cnt: number })?.cnt || 0;
  const totalDiamondsRow = (db.prepare('SELECT COALESCE(SUM(diamonds), 0) as total FROM users').get() as { total: number })?.total || 0;
  if (diamondTxCount === 0 && totalDiamondsRow === 0) {
    const pastGifts = db
      .prepare(
        `SELECT gt.id, gt.sender_id, gt.receiver_id, gt.gift_name, gt.coin_cost, gt.created_at,
                u_s.display_name as sender_name
         FROM gift_transactions gt
         JOIN users u_r ON u_r.id = gt.receiver_id
         LEFT JOIN users u_s ON u_s.id = gt.sender_id
         WHERE gt.sender_id != gt.receiver_id AND gt.coin_cost > 0
         ORDER BY gt.created_at ASC`
      )
      .all() as Array<{
        id: string;
        sender_id: string;
        receiver_id: string;
        gift_name: string;
        coin_cost: number;
        created_at: string;
        sender_name: string | null;
      }>;
    if (pastGifts.length > 0) {
      const backfillTx = db.transaction(() => {
        const incDiamonds = db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?');
        const insLedger = db.prepare(
          `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
           VALUES (?, ?, ?, 'gift_received', ?, ?, ?, ?)`
        );
        for (const g of pastGifts) {
          const earned = Math.max(1, Math.floor((g.coin_cost * DEFAULT_HOST_CENTER_SETTINGS.hostDiamondSharePct) / 100));
          incDiamonds.run(earned, g.receiver_id);
          insLedger.run(
            `dtx_bf_${crypto.randomUUID()}`,
            g.receiver_id,
            g.sender_id,
            earned,
            `Received ${g.gift_name} from ${g.sender_name || 'Member'}`,
            g.id,
            g.created_at
          );
        }
      });
      backfillTx();
    }
  }

  const dmCols = db.prepare('PRAGMA table_info(direct_messages)').all() as Array<{ name: string }>;
  const dmColNames = new Set(dmCols.map((c) => c.name));
  if (!dmColNames.has('message_type')) {
    db.exec("ALTER TABLE direct_messages ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text'");
  }
  if (!dmColNames.has('media_url')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN media_url TEXT');
  }
  if (!dmColNames.has('media_mime')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN media_mime TEXT');
  }
  if (!dmColNames.has('media_size')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN media_size INTEGER');
  }
  if (!dmColNames.has('media_filename')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN media_filename TEXT');
  }
  if (!dmColNames.has('sticker_id')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN sticker_id TEXT');
  }
  if (!dmColNames.has('duration_sec')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN duration_sec REAL');
  }
  if (!dmColNames.has('status')) {
    db.exec("ALTER TABLE direct_messages ADD COLUMN status TEXT NOT NULL DEFAULT 'delivered'");
    db.exec("UPDATE direct_messages SET status = 'read' WHERE read_at IS NOT NULL");
  }
  if (!dmColNames.has('delivered_at')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN delivered_at TEXT');
  }
  if (!dmColNames.has('deleted_at')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN deleted_at TEXT');
  }
  if (!dmColNames.has('firestore_conv_id')) {
    db.exec('ALTER TABLE direct_messages ADD COLUMN firestore_conv_id TEXT');
  }

  const roomCols = db.prepare('PRAGMA table_info(rooms)').all() as Array<{ name: string }>;
  const roomColNames = new Set(roomCols.map((c) => c.name));
  if (!roomColNames.has('theme_id')) {
    db.exec("ALTER TABLE rooms ADD COLUMN theme_id TEXT NOT NULL DEFAULT 'velvet_magenta'");
  }
  if (!roomColNames.has('entry_policy_json')) {
    db.exec('ALTER TABLE rooms ADD COLUMN entry_policy_json TEXT');
  }
  if (!roomColNames.has('assigned_staff_ids_json')) {
    db.exec('ALTER TABLE rooms ADD COLUMN assigned_staff_ids_json TEXT');
  }
  if (!roomColNames.has('room_number')) {
    db.exec('ALTER TABLE rooms ADD COLUMN room_number TEXT');
  }
  if (!roomColNames.has('custom_bg_url')) {
    db.exec('ALTER TABLE rooms ADD COLUMN custom_bg_url TEXT');
  }
  if (!roomColNames.has('announcement')) {
    db.exec("ALTER TABLE rooms ADD COLUMN announcement TEXT NOT NULL DEFAULT 'Welcome everyone! Let''s chat and have fun together.'");
  }
  if (!roomColNames.has('cover_url')) {
    db.exec('ALTER TABLE rooms ADD COLUMN cover_url TEXT');
  }
  if (!roomColNames.has('member_fee')) {
    db.exec('ALTER TABLE rooms ADD COLUMN member_fee INTEGER NOT NULL DEFAULT 0');
  }
  if (!roomColNames.has('require_mic_requests')) {
    db.exec('ALTER TABLE rooms ADD COLUMN require_mic_requests INTEGER NOT NULL DEFAULT 0');
  }
  if (!roomColNames.has('mic_permission')) {
    db.exec("ALTER TABLE rooms ADD COLUMN mic_permission TEXT NOT NULL DEFAULT 'all'");
  }
  if (!roomColNames.has('blacklist_json')) {
    db.exec('ALTER TABLE rooms ADD COLUMN blacklist_json TEXT');
  }
  if (!roomColNames.has('room_mode')) {
    db.exec("ALTER TABLE rooms ADD COLUMN room_mode TEXT NOT NULL DEFAULT 'voice'");
  }
  if (!roomColNames.has('chat_permission')) {
    db.exec("ALTER TABLE rooms ADD COLUMN chat_permission TEXT NOT NULL DEFAULT 'all'");
  }
  if (!roomColNames.has('super_mic_enabled')) {
    db.exec('ALTER TABLE rooms ADD COLUMN super_mic_enabled INTEGER NOT NULL DEFAULT 0');
  }
  if (!roomColNames.has('room_admins_json')) {
    db.exec("ALTER TABLE rooms ADD COLUMN room_admins_json TEXT NOT NULL DEFAULT '[]'");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS room_kick_history (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      target_user_id TEXT NOT NULL,
      target_name TEXT NOT NULL,
      target_avatar_url TEXT,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_room_kick_history_room_created ON room_kick_history(room_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_lucky_bags (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      creator_avatar_url TEXT,
      message TEXT NOT NULL DEFAULT '',
      total_coins INTEGER NOT NULL,
      total_slots INTEGER NOT NULL,
      remaining_coins INTEGER NOT NULL,
      remaining_slots INTEGER NOT NULL,
      claims_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_room_lucky_bags_room_status ON room_lucky_bags(room_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_pk_battles (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      left_json TEXT NOT NULL,
      right_json TEXT NOT NULL,
      duration_sec INTEGER NOT NULL,
      started_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      winner_side TEXT,
      started_by_id TEXT NOT NULL,
      started_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_room_pk_battles_room_created ON room_pk_battles(room_id, created_at DESC);
  `);

  const cfCols = db.prepare('PRAGMA table_info(custom_frames)').all() as Array<{ name: string }>;
  const cfColNames = new Set(cfCols.map((c) => c.name));
  const addCfCol = (name: string, ddl: string) => {
    if (!cfColNames.has(name)) {
      db.exec(`ALTER TABLE custom_frames ADD COLUMN ${ddl}`);
    }
  };
  addCfCol('frame_image_url', 'frame_image_url TEXT');
  addCfCol('enabled', 'enabled INTEGER NOT NULL DEFAULT 1');
  addCfCol('description', "description TEXT NOT NULL DEFAULT ''");
  addCfCol('frame_style', "frame_style TEXT NOT NULL DEFAULT 'royal_gold'");
  addCfCol('shop_visible', 'shop_visible INTEGER NOT NULL DEFAULT 1');
  addCfCol('is_published', 'is_published INTEGER NOT NULL DEFAULT 1');
  addCfCol('available_until', 'available_until TEXT');
  addCfCol('custom_text', 'custom_text TEXT');
  addCfCol('text_color', "text_color TEXT NOT NULL DEFAULT '#FFF3B0'");
  addCfCol('text_bg_color', "text_bg_color TEXT NOT NULL DEFAULT '#140826'");
  addCfCol('text_font', "text_font TEXT NOT NULL DEFAULT 'display'");
  addCfCol('text_size', 'text_size INTEGER NOT NULL DEFAULT 9');
  addCfCol('text_position', "text_position TEXT NOT NULL DEFAULT 'bottom'");
  addCfCol('personalized_for_user_id', 'personalized_for_user_id TEXT');
  addCfCol('personalized_for_name', 'personalized_for_name TEXT');
  addCfCol('updated_at', 'updated_at TEXT');

  // Seed stylish official shop frames once (Admin/Super Admin can edit, disable, or delete all of them)
  const seededOfficialRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'official_frames_seeded_v1'")
    .get() as { value: string } | undefined;
  if (!seededOfficialRow) {
    const seedNow = new Date().toISOString();
    const insertSeedFrame = db.prepare(`
      INSERT OR IGNORE INTO custom_frames (
        id, name, description, category, membership_level, frame_style, badge_label,
        primary_color, secondary_color, animation_style, frame_image_url, enabled,
        shop_visible, is_published, available_until, custom_text, text_color, text_bg_color,
        text_font, text_size, text_position, personalized_for_user_id, personalized_for_name,
        default_duration_days, approved_for_staff, price_coins, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 'frame', ?, ?, ?, ?, ?, ?, NULL, 1, 1, 1, NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 1, ?, 'ROYAL JUTT', ?, ?)
    `);
    const seedFrames: Array<[string, string, string, string, string, string, string, string, string, string, string, string, string, number, string, number, number]> = [
      ['rj_free_velvet', 'Velvet Classic Ring', 'Sleek modern pearl & violet ring free for every member.', 'standard', 'modern', 'ROYAL', '#C4B5FD', '#7C3AED', 'shimmer', 'ROYAL JUTT', '#FFFFFF', '#1E103B', 'modern', 9, 'bottom', 0, 0],
      ['rj_vip_gold_crown', 'Imperial 24K Crown', 'Regal golden filigree frame with crown crest for VIP members.', 'vip', 'golden', 'VIP', '#FDE047', '#B45309', 'shimmer', 'VIP ROYAL', '#1A0B02', '#F3CF65', 'serif', 9, 'bottom', 30, 50000],
      ['rj_vip_neon_cyber', 'Cyber Neon Halo', 'Electric cyan & magenta animated halo built for night stages.', 'vip', 'neon', 'NEON', '#22D3EE', '#EC4899', 'pulse', 'NEON STAR', '#E0F2FE', '#0F172A', 'bold', 9, 'bottom', 30, 45000],
      ['rj_fashion_rose', 'Couture Rose Garland', 'Fashionable velvet rose petals and champagne shimmer.', 'vip', 'fashion', 'FASHION', '#FB7185', '#FBBF24', 'shimmer', 'ICON', '#FFF1F2', '#4C0519', 'script', 10, 'bottom', 30, 60000],
      ['rj_luxury_emerald', 'Emerald Sultan Luxury', 'Deep emerald jewels edged with molten champagne gold.', 'vip', 'luxury', 'LUXURY', '#34D399', '#FDE047', 'aurora', 'SULTAN', '#ECFDF5', '#064E3B', 'serif', 9, 'bottom', 30, 85000],
      ['rj_svip_diamond', 'SVIP Sovereign Diamond', 'Faceted diamond prism wings with radiant aurora shimmer.', 'svip', 'diamond', 'SVIP', '#E0F2FE', '#A855F7', 'aurora', 'SVIP DIAMOND', '#09080D', '#E0F2FE', 'display', 9, 'bottom', 30, 180000],
      ['rj_svip_celestial', 'Celestial Throne Wings', 'Sovereign animated wings with starlight crown rain.', 'svip', 'celestial', 'CELESTIAL', '#FEF08A', '#38BDF8', 'crown_rain', 'SVIP KING', '#0B0417', '#FDE047', 'serif', 9, 'bottom', 30, 220000],
      ['rj_royal_phoenix', 'Phoenix Blaze Crest', 'Animated ember phoenix crest radiating royal fire aura.', 'royal', 'fire', 'LEGEND', '#FB923C', '#DC2626', 'pulse', 'PHOENIX', '#FFF7ED', '#7C2D12', 'bold', 9, 'bottom', 30, 150000],
    ];
    for (const sf of seedFrames) {
      insertSeedFrame.run(...sf, seedNow, seedNow);
    }
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('official_frames_seeded_v1', '1')").run();
  }

  const cgCols = db.prepare('PRAGMA table_info(custom_gifts)').all() as Array<{ name: string }>;
  const cgColNames = new Set(cgCols.map((c) => c.name));
  if (!cgColNames.has('enabled')) {
    db.exec('ALTER TABLE custom_gifts ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1');
  }

  const txCols = db.prepare('PRAGMA table_info(coin_transactions)').all() as Array<{ name: string }>;
  const txColNames = new Set(txCols.map((c) => c.name));
  if (!txColNames.has('actor_id')) {
    db.exec('ALTER TABLE coin_transactions ADD COLUMN actor_id TEXT');
  }
  if (!txColNames.has('actor_name')) {
    db.exec('ALTER TABLE coin_transactions ADD COLUMN actor_name TEXT');
  }
  if (!txColNames.has('category')) {
    db.exec("ALTER TABLE coin_transactions ADD COLUMN category TEXT NOT NULL DEFAULT 'other'");
  }

  const pkgCount = (db.prepare('SELECT COUNT(*) as cnt FROM coin_packages').get() as { cnt: number }).cnt;
  if (pkgCount === 0) {
    const now = new Date().toISOString();
    const insertPkg = db.prepare(`
      INSERT INTO coin_packages (id, name, coins, bonus_coins, price_label, commission_pct, requires_approval, enabled, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertPkg.run('pkg-starter-100k', 'Royal Starter Pack', 100000, 10000, '$1.99', 10, 0, now);
    insertPkg.run('pkg-crown-500k', 'Crown Treasury Pack', 500000, 75000, '$7.99', 12, 0, now);
    insertPkg.run('pkg-imperial-2m', 'Imperial Vault Pack', 2000000, 400000, '$24.99', 15, 0, now);
    insertPkg.run('pkg-sovereign-10m', 'Sovereign King Chest', 10000000, 2500000, '$99.99', 15, 1, now);
  }

  const frameCount = (db.prepare('SELECT COUNT(*) as cnt FROM custom_frames').get() as { cnt: number }).cnt;
  if (frameCount === 0) {
    const now = new Date().toISOString();
    const insertFrame = db.prepare(`
      INSERT INTO custom_frames (id, name, category, membership_level, badge_label, primary_color, secondary_color, animation_style, default_duration_days, approved_for_staff, price_coins, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ROYAL JUTT', ?)
    `);
    insertFrame.run('cf-imperial-halo', 'Imperial Sovereign Halo', 'frame', 'imperial', 'IMPERIAL', '#F3CF65', '#9333EA', 'crown_rain', 30, 1, 250000, now);
    insertFrame.run('cf-velvet-vip-wing', 'Velvet VIP Wings Frame', 'frame', 'vip', 'VIP', '#D4AF37', '#EC4899', 'shimmer', 30, 1, 50000, now);
    insertFrame.run('cf-royal-falcon-entry', 'Golden Falcon Entry Parade', 'entry', 'royal', 'ROYAL ENTRY', '#F59E0B', '#7C3AED', 'aurora', 14, 1, 120000, now);
    insertFrame.run('cf-svip-diamond-pass', 'SVIP Diamond Palace Pass', 'membership', 'svip', 'SVIP', '#38BDF8', '#7C3AED', 'pulse', 30, 1, 500000, now);
  }

  const roomCount = (db.prepare('SELECT COUNT(*) as cnt FROM rooms').get() as { cnt: number }).cnt;
  if (roomCount === 0) {
    const now = new Date().toISOString();
    const insertRoom = db.prepare(`
      INSERT INTO rooms (id, name, topic, category, host_id, host_name, is_private, passcode_hash, max_seats, created_at)
      VALUES (?, ?, ?, ?, NULL, ?, 0, NULL, ?, ?)
    `);
    insertRoom.run(
      'lounge-imperial-velvet',
      'Imperial Velvet Lounge',
      'Open mic hangout, late-night stories & synchronized chill beats',
      'Voice & Music',
      'ROYAL JUTT Official',
      30,
      now
    );
    insertRoom.run(
      'lounge-crown-ludo',
      'Crown Ludo & Connect Arena',
      'Voice-enabled competitive Ludo Blitz & Crown Connect matches',
      'Gaming',
      'ROYAL JUTT Official',
      30,
      now
    );
    insertRoom.run(
      'lounge-midnight-synth',
      'Purple Midnight DJ Room',
      'Shared room music playback, live requests & gifting stage',
      'Voice & Music',
      'ROYAL JUTT Official',
      30,
      now
    );
    insertRoom.run(
      'lounge-golden-dice',
      'Golden Dice VIP Palace',
      'High-energy voice chat & Lucky 7 dice wagers',
      'VIP Lounge',
      'ROYAL JUTT Official',
      30,
      now
    );
  }

  const migrated30 = db.prepare("SELECT value FROM app_settings WHERE key = 'official_rooms_30_seats_v1'").get();
  if (!migrated30) {
    db.prepare(
      "UPDATE rooms SET max_seats = 30 WHERE id IN ('lounge-imperial-velvet', 'lounge-crown-ludo', 'lounge-midnight-synth', 'lounge-golden-dice') AND max_seats < 30"
    ).run();
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('official_rooms_30_seats_v1', '1')").run();
  }

  // Backfill unique 8-digit numeric room numbers on all rooms missing one
  const allRoomsForNum = db
    .prepare('SELECT id, room_number FROM rooms ORDER BY created_at ASC')
    .all() as Array<{ id: string; room_number?: string | null }>;
  const usedRoomNums = new Set(
    allRoomsForNum.map((r) => (r.room_number ? String(r.room_number).trim() : '')).filter(Boolean)
  );
  const officialRoomNumMap: Record<string, string> = {
    'lounge-imperial-velvet': '10251974',
    'lounge-crown-ludo': '10251975',
    'lounge-midnight-synth': '10251976',
    'lounge-golden-dice': '10251977',
  };
  let nextSeqNum = 10251978;
  for (const r of allRoomsForNum) {
    if (!r.room_number || !r.room_number.trim()) {
      let candidate = officialRoomNumMap[r.id];
      if (!candidate || usedRoomNums.has(candidate)) {
        while (usedRoomNums.has(String(nextSeqNum))) {
          nextSeqNum++;
        }
        candidate = String(nextSeqNum++);
      }
      usedRoomNums.add(candidate);
      db.prepare('UPDATE rooms SET room_number = ? WHERE id = ?').run(candidate, r.id);
    }
  }

  db.prepare("UPDATE users SET avatar_url = ? WHERE avatar_url IS NULL OR trim(avatar_url) = ''").run(
    AVATAR_OPTIONS[0].url
  );
}

export interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  email: string;
  password_hash: string;
  avatar_url: string;
  bio: string;
  role: UserRole;
  custom_role_id?: string | null;
  permissions_json?: string | null;
  assigned_room_ids_json?: string | null;
  manager_id?: string | null;
  commission_rate?: number | null;
  membership_level?: string | null;
  vip_tier?: VipTier;
  agency_id: string | null;
  bd_id: string | null;
  is_banned: number;
  age_verified_at?: string | null;
  coins: number;
  exchange_coins?: number;
  diamonds?: number;
  host_id?: string | null;
  host_status?: string | null;
  agency_name?: string | null;
  xp: number;
  gifting_xp?: number;
  game_xp?: number;
  last_chat_xp_at?: string | null;
  wins: number;
  gifts_sent_value: number;
  gifts_received_value: number;
  last_daily_bonus_at: string | null;
  decorations_json?: string | null;
  unlocked_decorations_json?: string | null;
  created_at: string;
}

export interface DbRoomRow {
  id: string;
  room_number?: string | null;
  name: string;
  topic: string;
  category: RoomCategory;
  host_id: string | null;
  host_name: string;
  is_private: number;
  passcode_hash: string | null;
  max_seats: number;
  theme_id?: string | null;
  custom_bg_url?: string | null;
  announcement?: string | null;
  cover_url?: string | null;
  member_fee?: number | null;
  require_mic_requests?: number | null;
  mic_permission?: string | null;
  chat_permission?: string | null;
  room_mode?: string | null;
  super_mic_enabled?: number | null;
  room_admins_json?: string | null;
  blacklist_json?: string | null;
  entry_policy_json?: string | null;
  assigned_staff_ids_json?: string | null;
  created_at: string;
}

const VALID_ROLES = new Set<UserRole>(['super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency', 'user']);
const VALID_VIP_TIERS = new Set<VipTier>(['none', 'vip', 'svip']);
const VALID_PERM_SET = new Set<StaffPermission>(ALL_STAFF_PERMISSIONS.map((p) => p.id));
const VALID_LEVELS = new Set<MembershipLevel>(['standard', 'vip', 'svip', 'royal', 'imperial']);

export function normalizeRole(raw: unknown): UserRole {
  return typeof raw === 'string' && VALID_ROLES.has(raw as UserRole) ? (raw as UserRole) : 'user';
}

export function normalizeVipTier(raw: unknown): VipTier {
  return typeof raw === 'string' && VALID_VIP_TIERS.has(raw as VipTier) ? (raw as VipTier) : 'none';
}

export function normalizeMembershipLevel(raw: unknown, vipTier: VipTier = 'none'): MembershipLevel {
  if (typeof raw === 'string' && VALID_LEVELS.has(raw as MembershipLevel)) {
    return raw as MembershipLevel;
  }
  if (vipTier === 'svip') return 'svip';
  if (vipTier === 'vip') return 'vip';
  return 'standard';
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function getCustomRoleByIdDb(id: string | null | undefined): { id: string; name: string; permissions: StaffPermission[] } | null {
  if (!id) return null;
  const row = db
    .prepare('SELECT id, name, permissions_json FROM custom_roles WHERE id = ?')
    .get(id) as { id: string; name: string; permissions_json: string } | undefined;
  if (!row) return null;
  const perms = parseJsonStringArray(row.permissions_json).filter((p): p is StaffPermission =>
    VALID_PERM_SET.has(p as StaffPermission)
  );
  return { id: row.id, name: row.name, permissions: perms };
}

export function getUserEffectivePermissions(row: DbUserRow): StaffPermission[] {
  const role = normalizeRole(row.role);
  if (role === 'super_admin') {
    return ALL_STAFF_PERMISSIONS.map((p) => p.id);
  }
  if (row.permissions_json !== null && row.permissions_json !== undefined && row.permissions_json.trim() !== '') {
    const explicit = parseJsonStringArray(row.permissions_json).filter((p): p is StaffPermission =>
      VALID_PERM_SET.has(p as StaffPermission)
    );
    return Array.from(new Set(explicit));
  }
  const customRole = getCustomRoleByIdDb(row.custom_role_id);
  if (customRole) {
    return customRole.permissions;
  }
  return [...(DEFAULT_ROLE_PERMISSIONS[role] || [])];
}

export function getUserActivePrivileges(userId: string): UserPrivilegeGrant[] {
  const nowIso = new Date().toISOString();
  db.prepare(
    "UPDATE user_privilege_grants SET status = 'expired' WHERE user_id = ? AND status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?"
  ).run(userId, nowIso);

  const rows = db
    .prepare(
      `SELECT
         g.id, g.user_id as userId, g.frame_id as frameId, g.frame_name as frameName,
         g.category, g.membership_level as membershipLevel, g.granted_by_id as grantedById,
         g.granted_by_name as grantedByName, g.starts_at as startsAt, g.expires_at as expiresAt,
         g.status, g.note, g.created_at as createdAt,
         cf.badge_label as badgeLabel, cf.primary_color as primaryColor,
         cf.secondary_color as secondaryColor, cf.animation_style as animationStyle,
         cf.frame_image_url as frameImageUrl
       FROM user_privilege_grants g
       LEFT JOIN custom_frames cf ON cf.id = g.frame_id
       WHERE g.user_id = ? AND g.status = 'active'
       ORDER BY g.created_at DESC`
    )
    .all(userId) as UserPrivilegeGrant[];
  return rows;
}

export function parseRoomEntryPolicy(raw: string | null | undefined): RoomEntryPolicy {
  if (!raw) return { mode: 'open' };
  try {
    const parsed = JSON.parse(raw) as Partial<RoomEntryPolicy>;
    const mode =
      parsed.mode && ['open', 'vip_only', 'min_level', 'frame_required', 'whitelist_only'].includes(parsed.mode)
        ? parsed.mode
        : 'open';
    return {
      mode,
      minMembershipLevel: parsed.minMembershipLevel,
      requiredFrameId: parsed.requiredFrameId || null,
      allowedUserIds: Array.isArray(parsed.allowedUserIds) ? parsed.allowedUserIds.map(String) : [],
      note: typeof parsed.note === 'string' ? parsed.note : '',
    };
  } catch {
    return { mode: 'open' };
  }
}

export function normalizeRoomThemeId(raw: unknown): RoomThemeId {
  const found = DECORATION_CATALOG.find((d) => d.category === 'room_bg' && d.id === raw);
  return (found?.id as RoomThemeId) || 'velvet_magenta';
}

function parseRawUnlockedKeys(row: DbUserRow): string[] {
  if (!row.unlocked_decorations_json) return [];
  try {
    const parsed = JSON.parse(row.unlocked_decorations_json);
    return Array.isArray(parsed) ? parsed.map((k) => String(k)) : [];
  } catch {
    return [];
  }
}

export function parseUnlockedDecorations(row: DbUserRow): string[] {
  const role = normalizeRole(row.role);
  const vipTier = normalizeVipTier(row.vip_tier);
  const raw = parseRawUnlockedKeys(row);
  const merged = new Set<string>([...DEFAULT_UNLOCKED_DECORATION_IDS, ...raw]);
  for (const item of DECORATION_CATALOG) {
    if (isDecorationUnlockedForUser(item, raw, vipTier, role)) {
      merged.add(makeDecorationKey(item.category, item.id));
    }
  }
  return Array.from(merged);
}

export function resolveCustomFrameVisual(frameId: string | null | undefined): ActiveFrameVisual | null {
  if (!frameId || typeof frameId !== 'string') return null;
  const cleanId = frameId.startsWith('custom:') ? frameId.slice(7) : frameId;
  if (!cleanId) return null;
  const row = db
    .prepare(
      `SELECT id, name, badge_label as badgeLabel, frame_style as frameStyle,
              primary_color as primaryColor, secondary_color as secondaryColor,
              animation_style as animationStyle, frame_image_url as frameImageUrl,
              membership_level as membershipLevel, custom_text as customText,
              text_color as textColor, text_bg_color as textBgColor,
              text_font as textFont, text_size as textSize,
              text_position as textPosition,
              COALESCE(enabled, 1) as enabled
       FROM custom_frames WHERE id = ?`
    )
    .get(cleanId) as (ActiveFrameVisual & { enabled: number }) | undefined;
  if (!row || !row.enabled) return null;
  return {
    id: row.id,
    name: row.name,
    badgeLabel: row.badgeLabel || 'VIP',
    frameStyle: row.frameStyle || 'royal_gold',
    primaryColor: row.primaryColor || '#F3CF65',
    secondaryColor: row.secondaryColor || '#7C3AED',
    animationStyle: row.animationStyle || 'shimmer',
    frameImageUrl: row.frameImageUrl || null,
    membershipLevel: normalizeMembershipLevel(row.membershipLevel),
    customText: row.customText || null,
    textColor: row.textColor || '#FFF3B0',
    textBgColor: row.textBgColor || '#140826',
    textFont: row.textFont || 'display',
    textSize: Number(row.textSize ?? 9),
    textPosition: row.textPosition || 'bottom',
  };
}

export function parseUserDecorations(row: DbUserRow): UserDecorations {
  let parsed: Partial<UserDecorations> = {};
  if (row.decorations_json) {
    try {
      parsed = JSON.parse(row.decorations_json) as Partial<UserDecorations>;
    } catch {
      parsed = {};
    }
  }
  const hasCat = (cat: DecorationCategory, id: unknown) =>
    typeof id === 'string' && DECORATION_CATALOG.some((d) => d.category === cat && d.id === id);

  let resolvedFrame: string = DEFAULT_USER_DECORATIONS.frame;
  if (hasCat('frame', parsed.frame)) {
    resolvedFrame = parsed.frame as string;
  } else if (typeof parsed.frame === 'string' && parsed.frame.startsWith('custom:')) {
    const customVisual = resolveCustomFrameVisual(parsed.frame);
    if (customVisual) resolvedFrame = parsed.frame;
  }

  return {
    frame: resolvedFrame,
    entryEffect: hasCat('entry', parsed.entryEffect)
      ? (parsed.entryEffect as EntryEffectId)
      : DEFAULT_USER_DECORATIONS.entryEffect,
    chatBubble: hasCat('bubble', parsed.chatBubble)
      ? (parsed.chatBubble as ChatBubbleId)
      : DEFAULT_USER_DECORATIONS.chatBubble,
    micWave: hasCat('mic_wave', parsed.micWave)
      ? (parsed.micWave as MicWaveId)
      : DEFAULT_USER_DECORATIONS.micWave,
    personalBg: hasCat('personal_bg', parsed.personalBg)
      ? (parsed.personalBg as PersonalBgId)
      : DEFAULT_USER_DECORATIONS.personalBg,
    roomTheme: hasCat('room_bg', parsed.roomTheme)
      ? (parsed.roomTheme as RoomThemeId)
      : DEFAULT_USER_DECORATIONS.roomTheme,
  };
}

export function mapUserProfile(row: DbUserRow): UserProfile {
  const vipTier = normalizeVipTier(row.vip_tier);
  const customRole = getCustomRoleByIdDb(row.custom_role_id);
  const explicitPerms =
    row.permissions_json !== null && row.permissions_json !== undefined && row.permissions_json.trim() !== ''
      ? parseJsonStringArray(row.permissions_json).filter((p): p is StaffPermission =>
          VALID_PERM_SET.has(p as StaffPermission)
        )
      : undefined;
  const decorations = parseUserDecorations(row);
  const activeFrameMeta = decorations.frame.startsWith('custom:')
    ? resolveCustomFrameVisual(decorations.frame)
    : null;
  const prog = getProgressionSettings();
  const giftingXp = Math.max(0, Math.floor(row.gifting_xp ?? 0));
  const gameXp = Math.max(0, Math.floor(row.game_xp ?? 0));
  const idLevel = computeLevelProgress('id', row.xp, prog).level;
  const giftingLevel = computeLevelProgress('gift', giftingXp, prog).level;
  const gameLevel = computeLevelProgress('game', gameXp, prog).level;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    avatarUrl: row.avatar_url || AVATAR_OPTIONS[0].url,
    bio: row.bio,
    role: normalizeRole(row.role),
    customRoleId: row.custom_role_id || null,
    customRoleName: customRole?.name || null,
    permissions: explicitPerms,
    effectivePermissions: getUserEffectivePermissions(row),
    assignedRoomIds: parseJsonStringArray(row.assigned_room_ids_json),
    managerId: row.manager_id || null,
    commissionRate: typeof row.commission_rate === 'number' ? row.commission_rate : 10,
    vipTier,
    membershipLevel: normalizeMembershipLevel(row.membership_level, vipTier),
    activePrivileges: getUserActivePrivileges(row.id),
    agencyId: row.agency_id || null,
    bdId: row.bd_id || null,
    hostId: row.host_id || null,
    hostStatus: normalizeHostStatus(row.host_status, row.role, row.agency_id),
    agencyName: row.agency_name || null,
    diamonds: Math.max(0, Math.floor(row.diamonds ?? 0)),
    isBanned: Boolean(row.is_banned),
    coins: row.coins,
    exchangeCoins: Math.max(0, Math.floor(row.exchange_coins ?? 0)),
    xp: row.xp,
    giftingXp,
    gameXp,
    idLevel,
    giftingLevel,
    gameLevel,
    wins: row.wins,
    giftsSentValue: row.gifts_sent_value,
    giftsReceivedValue: row.gifts_received_value,
    lastDailyBonusAt: row.last_daily_bonus_at,
    createdAt: row.created_at,
    decorations,
    activeFrameMeta,
    unlockedDecorations: parseUnlockedDecorations(row),
    isOwner:
      typeof row.email === 'string' && row.email.trim().toLowerCase() === 'saabj7791@gmail.com',
    canManageGifts:
      typeof row.email === 'string' && row.email.trim().toLowerCase() === 'saabj7791@gmail.com',
  };
}

export function mapPublicUser(row: DbUserRow): PublicUser {
  const vipTier = normalizeVipTier(row.vip_tier);
  const customRole = getCustomRoleByIdDb(row.custom_role_id);
  const explicitPerms =
    row.permissions_json !== null && row.permissions_json !== undefined && row.permissions_json.trim() !== ''
      ? parseJsonStringArray(row.permissions_json).filter((p): p is StaffPermission =>
          VALID_PERM_SET.has(p as StaffPermission)
        )
      : undefined;
  const decorations = parseUserDecorations(row);
  const activeFrameMeta = decorations.frame.startsWith('custom:')
    ? resolveCustomFrameVisual(decorations.frame)
    : null;
  const prog = getProgressionSettings();
  const giftingXp = Math.max(0, Math.floor(row.gifting_xp ?? 0));
  const gameXp = Math.max(0, Math.floor(row.game_xp ?? 0));
  const idLevel = computeLevelProgress('id', row.xp, prog).level;
  const giftingLevel = computeLevelProgress('gift', giftingXp, prog).level;
  const gameLevel = computeLevelProgress('game', gameXp, prog).level;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || AVATAR_OPTIONS[0].url,
    bio: row.bio,
    role: normalizeRole(row.role),
    customRoleId: row.custom_role_id || null,
    customRoleName: customRole?.name || null,
    permissions: explicitPerms,
    effectivePermissions: getUserEffectivePermissions(row),
    assignedRoomIds: parseJsonStringArray(row.assigned_room_ids_json),
    managerId: row.manager_id || null,
    commissionRate: typeof row.commission_rate === 'number' ? row.commission_rate : 10,
    vipTier,
    membershipLevel: normalizeMembershipLevel(row.membership_level, vipTier),
    activePrivileges: getUserActivePrivileges(row.id),
    agencyId: row.agency_id || null,
    bdId: row.bd_id || null,
    hostId: row.host_id || null,
    hostStatus: normalizeHostStatus(row.host_status, row.role, row.agency_id),
    agencyName: row.agency_name || null,
    diamonds: Math.max(0, Math.floor(row.diamonds ?? 0)),
    isBanned: Boolean(row.is_banned),
    coins: row.coins,
    xp: row.xp,
    giftingXp,
    gameXp,
    idLevel,
    giftingLevel,
    gameLevel,
    wins: row.wins,
    giftsSentValue: row.gifts_sent_value,
    giftsReceivedValue: row.gifts_received_value,
    decorations,
    activeFrameMeta,
  };
}

export function getUserById(id: string): DbUserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow | undefined;
}

export function getUserByUsernameOrEmail(identifier: string): DbUserRow | undefined {
  const normalized = identifier.trim().toLowerCase().replace(/^@/, '');
  return db
    .prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ? LIMIT 1')
    .get(normalized, normalized) as DbUserRow | undefined;
}

export function inferCoinCategory(reason: string): CoinLedgerCategory {
  const lower = reason.toLowerCase();
  if (lower.includes('gift') || lower.includes('lucky')) return 'gifts';
  if (lower.includes('slot') || lower.includes('wheel') || lower.includes('wager') || lower.includes('dice') || lower.includes('win') || lower.includes('ludo') || lower.includes('connect')) return 'games';
  if (lower.includes('daily') || lower.includes('welcome')) return 'rewards';
  if (lower.includes('bd') || lower.includes('agency') || lower.includes('host reward')) return 'hierarchy';
  if (lower.includes('treasury') || lower.includes('super') || lower.includes('admin')) return 'treasury';
  return 'other';
}

export function awardUserCoins(
  userId: string,
  amount: number,
  reason: string,
  extra?: { xp?: number; gameXp?: number; giftingXp?: number; wins?: number },
  ledgerMeta?: { actorId?: string | null; actorName?: string | null; category?: CoinLedgerCategory }
) {
  const tx = db.transaction(() => {
    const user = getUserById(userId);
    if (!user) throw new Error('User not found');
    const nextCoins = Math.max(0, user.coins + amount);
    const nextXp = user.xp + Math.max(0, Math.round(extra?.xp ?? 0));
    const nextGameXp = Math.max(0, Math.floor(user.game_xp ?? 0)) + Math.max(0, Math.round(extra?.gameXp ?? 0));
    const nextGiftingXp = Math.max(0, Math.floor(user.gifting_xp ?? 0)) + Math.max(0, Math.round(extra?.giftingXp ?? 0));
    const nextWins = user.wins + (extra?.wins ?? 0);
    db.prepare('UPDATE users SET coins = ?, xp = ?, game_xp = ?, gifting_xp = ?, wins = ? WHERE id = ?').run(
      nextCoins,
      nextXp,
      nextGameXp,
      nextGiftingXp,
      nextWins,
      userId
    );
    if (amount !== 0) {
      const cat = ledgerMeta?.category ?? inferCoinCategory(reason);
      db.prepare(
        'INSERT INTO coin_transactions (id, user_id, actor_id, actor_name, amount, reason, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        crypto.randomUUID(),
        userId,
        ledgerMeta?.actorId ?? null,
        ledgerMeta?.actorName ?? null,
        amount,
        reason,
        cat,
        new Date().toISOString()
      );
    }
    return nextCoins;
  });
  return tx();
}

export function getProgressionSettings(): ProgressionSettings {
  const raw = getAppSetting('progression_settings');
  if (!raw) return { ...DEFAULT_PROGRESSION_SETTINGS };
  try {
    return sanitizeProgressionSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PROGRESSION_SETTINGS };
  }
}

export function updateProgressionSettings(raw: unknown): ProgressionSettings {
  const clean = sanitizeProgressionSettings(raw);
  setAppSetting('progression_settings', JSON.stringify(clean));
  return clean;
}

export function tryAwardChatIdXp(userId: string): boolean {
  const prog = getProgressionSettings();
  if (prog.idChatXp <= 0) return false;
  const user = getUserById(userId);
  if (!user) return false;
  const nowMs = Date.now();
  const lastMs = user.last_chat_xp_at ? Date.parse(user.last_chat_xp_at) : 0;
  if (Number.isFinite(lastMs) && nowMs - lastMs < prog.idChatCooldownSec * 1000) {
    return false;
  }
  db.prepare('UPDATE users SET xp = xp + ?, last_chat_xp_at = ? WHERE id = ?').run(
    prog.idChatXp,
    new Date(nowMs).toISOString(),
    userId
  );
  return true;
}

export function computeGameRoundXp(params: { won: boolean; payout?: number }): { idXp: number; gameXp: number } {
  const prog = getProgressionSettings();
  if (params.won) {
    const winCoins = Math.max(0, Math.floor(params.payout ?? 0));
    const bonus = Math.min(
      prog.gameMaxBonusXp,
      Math.floor((winCoins * prog.gameWinCoinXpPct) / 100)
    );
    return {
      idXp: prog.idGameWinXp,
      gameXp: prog.gameWinXp + bonus,
    };
  }
  return {
    idXp: prog.idGamePlayXp,
    gameXp: prog.gamePlayXp,
  };
}

export interface DbCustomGiftRow {
  id: string;
  creator_id: string;
  creator_name: string;
  name: string;
  category: GiftCategory;
  cost: number;
  emoji: string;
  description: string;
  video_url: string | null;
  media_type: 'video' | 'image' | 'emoji';
  enabled?: number;
  created_at: string;
}

export function mapCustomGift(row: DbCustomGiftRow): GiftItem {
  const accentMap: Record<GiftCategory, GiftItem['accent']> = {
    cp: 'rose',
    lucky: 'cyan',
    exclusive: 'gold',
    classic: 'violet',
    vip: 'gold',
    svip: 'rose',
  };
  return {
    id: row.id,
    name: row.name,
    cost: row.cost,
    description: row.description,
    accent: accentMap[row.category] || 'gold',
    emoji: row.emoji,
    category: row.category,
    videoUrl: row.video_url,
    mediaType: row.media_type,
    creatorId: row.creator_id,
    creatorName: row.creator_name,
    enabled: row.enabled === undefined ? true : Boolean(row.enabled),
    isBuiltIn: false,
  };
}

export function listCustomGifts(includeDisabled = false): GiftItem[] {
  const rows = db.prepare('SELECT * FROM custom_gifts ORDER BY created_at DESC LIMIT 1000').all() as DbCustomGiftRow[];
  const mapped = rows.map(mapCustomGift);
  return includeDisabled ? mapped : mapped.filter((g) => g.enabled !== false);
}

export function getCustomGiftById(id: string): GiftItem | null {
  const row = db.prepare('SELECT * FROM custom_gifts WHERE id = ?').get(id) as DbCustomGiftRow | undefined;
  return row ? mapCustomGift(row) : null;
}

export function getGiftOverrides(): Record<string, GiftOverrideEntry> {
  const raw = getAppSetting('gift_overrides');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, GiftOverrideEntry>) : {};
  } catch {
    return {};
  }
}

export function saveGiftOverrides(overrides: Record<string, GiftOverrideEntry>) {
  setAppSetting('gift_overrides', JSON.stringify(overrides));
}

export function getResolvedGiftCatalog(options?: { includeDisabled?: boolean }): {
  builtIn: GiftItem[];
  custom: GiftItem[];
} {
  const includeDisabled = Boolean(options?.includeDisabled);
  const overrides = getGiftOverrides();
  const builtInAll: GiftItem[] = GIFT_CATALOG.map((g) => {
    const ov = overrides[g.id];
    return {
      ...g,
      ...(ov?.name ? { name: ov.name } : {}),
      ...(typeof ov?.cost === 'number' && ov.cost > 0 ? { cost: ov.cost } : {}),
      ...(ov?.category ? { category: ov.category } : {}),
      ...(ov?.description ? { description: ov.description } : {}),
      ...(ov?.emoji ? { emoji: ov.emoji } : {}),
      ...(ov?.videoUrl !== undefined ? { videoUrl: ov.videoUrl } : {}),
      ...(ov?.mediaType ? { mediaType: ov.mediaType } : {}),
      enabled: ov?.enabled !== undefined ? ov.enabled : true,
      isBuiltIn: true,
    };
  });
  const customAll = listCustomGifts(true);
  return {
    builtIn: includeDisabled ? builtInAll : builtInAll.filter((g) => g.enabled !== false),
    custom: includeDisabled ? customAll : customAll.filter((g) => g.enabled !== false),
  };
}

export function getResolvedGiftById(giftId: string, includeDisabled = false): GiftItem | null {
  const { builtIn, custom } = getResolvedGiftCatalog({ includeDisabled });
  return builtIn.find((g) => g.id === giftId) || custom.find((g) => g.id === giftId) || null;
}

export function updateGiftAdmin(
  giftId: string,
  patch: {
    name?: string;
    cost?: number;
    category?: GiftCategory;
    description?: string;
    emoji?: string;
    videoUrl?: string | null;
    mediaType?: 'video' | 'image' | 'emoji';
    enabled?: boolean;
  }
): GiftItem {
  const isBuiltIn = GIFT_CATALOG.some((g) => g.id === giftId);
  if (isBuiltIn) {
    const overrides = getGiftOverrides();
    const cur = overrides[giftId] || {};
    const next: GiftOverrideEntry = { ...cur };
    if (typeof patch.name === 'string' && patch.name.trim().length >= 2) next.name = patch.name.trim().slice(0, 48);
    if (typeof patch.cost === 'number' && Number.isFinite(patch.cost) && patch.cost >= 1) {
      next.cost = Math.min(100_000_000, Math.floor(patch.cost));
    }
    if (patch.category && ['classic', 'cp', 'lucky', 'exclusive'].includes(patch.category)) {
      next.category = patch.category;
    }
    if (typeof patch.description === 'string') next.description = patch.description.trim().slice(0, 120);
    if (typeof patch.emoji === 'string' && patch.emoji.trim()) next.emoji = patch.emoji.trim().slice(0, 8);
    if (patch.videoUrl !== undefined) next.videoUrl = patch.videoUrl;
    if (patch.mediaType && ['video', 'image', 'emoji'].includes(patch.mediaType)) next.mediaType = patch.mediaType;
    if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
    overrides[giftId] = next;
    saveGiftOverrides(overrides);
    return getResolvedGiftById(giftId, true)!;
  }

  const existing = db.prepare('SELECT * FROM custom_gifts WHERE id = ?').get(giftId) as DbCustomGiftRow | undefined;
  if (!existing) throw new Error('Gift not found.');
  const nextName = typeof patch.name === 'string' && patch.name.trim().length >= 2 ? patch.name.trim().slice(0, 48) : existing.name;
  const nextCost =
    typeof patch.cost === 'number' && Number.isFinite(patch.cost) && patch.cost >= 1
      ? Math.min(100_000_000, Math.floor(patch.cost))
      : existing.cost;
  const nextCategory =
    patch.category && ['classic', 'cp', 'lucky', 'exclusive'].includes(patch.category) ? patch.category : existing.category;
  const nextDesc = typeof patch.description === 'string' ? patch.description.trim().slice(0, 120) : existing.description;
  const nextEmoji = typeof patch.emoji === 'string' && patch.emoji.trim() ? patch.emoji.trim().slice(0, 8) : existing.emoji;
  const nextUrl = patch.videoUrl !== undefined ? patch.videoUrl : existing.video_url;
  const nextMediaType =
    patch.mediaType && ['video', 'image', 'emoji'].includes(patch.mediaType) ? patch.mediaType : existing.media_type;
  const nextEnabled = typeof patch.enabled === 'boolean' ? (patch.enabled ? 1 : 0) : existing.enabled ?? 1;

  db.prepare(
    `UPDATE custom_gifts SET name = ?, cost = ?, category = ?, description = ?, emoji = ?, video_url = ?, media_type = ?, enabled = ? WHERE id = ?`
  ).run(nextName, nextCost, nextCategory, nextDesc, nextEmoji, nextUrl, nextMediaType, nextEnabled, giftId);

  return getResolvedGiftById(giftId, true)!;
}

function resolveValidGiftCreatorId(
  preferredId?: string | null,
  fallbackId?: string | null
): string | null {
  const candidates = [preferredId, fallbackId].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );
  for (const candidate of candidates) {
    const clean = candidate.trim();
    const byId = db.prepare('SELECT id FROM users WHERE id = ?').get(clean) as { id: string } | undefined;
    if (byId) return byId.id;
  }
  const ownerRow = db
    .prepare(
      "SELECT id FROM users WHERE LOWER(email) = 'saabj7791@gmail.com' OR role = 'super_admin' ORDER BY created_at ASC LIMIT 1"
    )
    .get() as { id: string } | undefined;
  if (ownerRow) return ownerRow.id;
  const nonBot = db
    .prepare("SELECT id FROM users WHERE id NOT LIKE 'cpu_bot_%' ORDER BY created_at ASC LIMIT 1")
    .get() as { id: string } | undefined;
  if (nonBot) return nonBot.id;
  const anyUser = db.prepare('SELECT id FROM users LIMIT 1').get() as { id: string } | undefined;
  return anyUser?.id || null;
}

export function createCustomGift(params: {
  creatorId: string;
  creatorName: string;
  name: string;
  category: GiftCategory;
  cost: number;
  emoji: string;
  description: string;
  videoUrl: string | null;
  mediaType: 'video' | 'image' | 'emoji';
}): GiftItem {
  const resolvedCreatorId = resolveValidGiftCreatorId(params.creatorId);
  if (!resolvedCreatorId) {
    throw new Error('Cannot create gift without a valid owner account.');
  }
  const id = `custom_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO custom_gifts (id, creator_id, creator_name, name, category, cost, emoji, description, video_url, media_type, enabled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    resolvedCreatorId,
    params.creatorName,
    params.name,
    params.category,
    params.cost,
    params.emoji,
    params.description,
    params.videoUrl,
    params.mediaType,
    now
  );
  return getCustomGiftById(id)!;
}

export function deleteCustomGift(id: string, creatorId: string): boolean {
  const info = db.prepare('DELETE FROM custom_gifts WHERE id = ? AND creator_id = ?').run(id, creatorId);
  return info.changes > 0;
}

export function upsertSyncedGift(params: {
  id: string;
  creatorId: string;
  fallbackCreatorId?: string;
  creatorName: string;
  name: string;
  category: GiftCategory;
  cost: number;
  emoji: string;
  description: string;
  videoUrl: string | null;
  mediaType: 'video' | 'image' | 'emoji';
  enabled: boolean;
  isBuiltIn?: boolean;
}): GiftItem | null {
  if (params.isBuiltIn && GIFT_CATALOG.some((g) => g.id === params.id)) {
    return updateGiftAdmin(params.id, {
      name: params.name,
      cost: params.cost,
      category: params.category,
      description: params.description,
      emoji: params.emoji,
      videoUrl: params.videoUrl,
      mediaType: params.mediaType,
      enabled: params.enabled,
    });
  }
  const existing = db
    .prepare('SELECT id, video_url, media_type FROM custom_gifts WHERE id = ?')
    .get(params.id) as { id: string; video_url: string | null; media_type: string | null } | undefined;
  const now = new Date().toISOString();
  if (existing) {
    // NEVER wipe an existing valid videoUrl/mediaType during sync or restore
    const preservedVideoUrl =
      params.videoUrl && params.videoUrl.trim() ? params.videoUrl.trim() : existing.video_url || null;
    const preservedMediaType =
      params.videoUrl && params.videoUrl.trim()
        ? params.mediaType
        : preservedVideoUrl
          ? ((existing.media_type as 'video' | 'image' | 'emoji') || params.mediaType)
          : params.mediaType;
    db.prepare(
      `UPDATE custom_gifts SET name = ?, category = ?, cost = ?, emoji = ?, description = ?, video_url = ?, media_type = ?, enabled = ? WHERE id = ?`
    ).run(
      params.name,
      params.category,
      params.cost,
      params.emoji,
      params.description,
      preservedVideoUrl,
      preservedMediaType,
      params.enabled ? 1 : 0,
      params.id
    );
  } else {
    const resolvedCreatorId = resolveValidGiftCreatorId(params.creatorId, params.fallbackCreatorId);
    if (!resolvedCreatorId) {
      return null;
    }
    db.prepare(
      `INSERT INTO custom_gifts (id, creator_id, creator_name, name, category, cost, emoji, description, video_url, media_type, enabled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.id,
      resolvedCreatorId,
      params.creatorName,
      params.name,
      params.category,
      params.cost,
      params.emoji,
      params.description,
      params.videoUrl,
      params.mediaType,
      params.enabled ? 1 : 0,
      now
    );
  }
  return getCustomGiftById(params.id);
}

/**
 * Controlled Lucky Backup calculation.
 * Guarantees that a 3,000-coin lucky gift sent 99 times (297,000 spend)
 * yields > 200,000 backup coins (~72%–78% controlled return), never unlimited
 * and never exceeding the actual coin spend.
 */
export function calculateLuckyBackupCoins(params: {
  coinCost: number;
  comboCount: number;
  unitCost?: number;
  eventSeed?: string;
}): { backupCoins: number; returnPct: number } {
  const spend = Math.max(0, Math.floor(params.coinCost));
  const combo = Math.max(1, Math.floor(params.comboCount));
  if (spend <= 0) return { backupCoins: 0, returnPct: 0 };

  // Deterministic pseudo-variation within a tight, controlled band
  let jitter = 0.03;
  if (params.eventSeed) {
    const hash = crypto.createHash('sha256').update(params.eventSeed).digest();
    jitter = (hash[0] / 255) * 0.06; // 0.00 -> 0.06
  } else {
    jitter = Math.random() * 0.06;
  }

  let basePct: number;
  if (combo >= 99) {
    // 99x of 3,000 = 297,000 * 0.72..0.78 => 213,840..231,660 (> 200,000 guaranteed)
    basePct = 0.72 + jitter;
  } else if (combo >= 50) {
    basePct = 0.65 + jitter;
  } else if (combo >= 20) {
    basePct = 0.55 + jitter;
  } else if (combo >= 10) {
    basePct = 0.45 + jitter;
  } else if (combo >= 5) {
    basePct = 0.35 + jitter;
  } else {
    // Single lucky gift returns a fair controlled percentage (20%–35%)
    basePct = 0.22 + jitter * 2;
  }

  // Strictly cap backup strictly below total spend (max 85%) so it can never be infinite
  const cappedPct = Math.min(0.85, Math.max(0.1, basePct));
  const backupCoins = Math.min(Math.max(0, spend - 1), Math.max(1, Math.floor(spend * cappedPct)));
  return { backupCoins, returnPct: Math.round(cappedPct * 100) };
}

interface GiftTransferResult {
  senderCoins: number;
  receiverCoins: number;
  receiverExchangeCoins: number;
  receiverBonus: number;
  receiverDiamonds: number;
  agentDiamonds: number;
  luckyMultiplier: number | null;
  luckyBonusCoins: number;
  luckyBackupCoins: number;
  luckyBackupEventId: string | null;
  senderGiftingXpEarned: number;
  senderIdXpEarned: number;
  receiverIdXpEarned: number;
  duplicate: boolean;
}

export function transferGiftCoins(params: {
  senderId: string;
  receiverId: string;
  roomId: string;
  giftId: string;
  giftName: string;
  coinCost: number;
  category?: GiftCategory;
  comboCount?: number;
  quantity?: number;
  eventId?: string;
}) {
  const tx = db.transaction(() => {
    if (params.eventId && !/^[a-zA-Z0-9_-]{8,100}$/.test(params.eventId)) {
      throw new Error('Invalid gift request ID');
    }
    if (params.eventId) {
      const previous = db
        .prepare('SELECT result_json FROM gift_request_events WHERE sender_id = ? AND event_id = ?')
        .get(params.senderId, params.eventId) as { result_json: string } | undefined;
      if (previous) {
        return {
          ...(JSON.parse(previous.result_json) as Omit<GiftTransferResult, 'duplicate'>),
          duplicate: true,
        };
      }
    }
    const sender = getUserById(params.senderId);
    const receiver = getUserById(params.receiverId);
    if (!sender) throw new Error('Sender not found');
    if (!receiver) throw new Error('Recipient not found');
    const cleanCost = Math.floor(Number(params.coinCost));
    if (!Number.isSafeInteger(cleanCost) || cleanCost <= 0) {
      throw new Error('Invalid gift coin cost');
    }
    if (sender.coins < cleanCost) throw new Error('Insufficient Royal Coins');

    const prog = getProgressionSettings();
    // 100% of received gift coins go DIRECTLY into recipient's Exchange Coins balance
    // (NOT My Own Coins, NOT 80%, NOT halved on receipt)
    const receiverExchangeCredit = cleanCost;
    const categoryMult =
      params.category === 'cp'
        ? prog.cpGiftMultiplier
        : params.category === 'lucky'
          ? prog.luckyGiftMultiplier
          : 1;
    const comboCount = Math.max(1, Math.floor(params.comboCount ?? 1));
    const quantity = Math.max(1, Math.floor(params.quantity ?? 1));
    const comboBonusMult =
      comboCount >= prog.comboBonusThreshold ? 1 + prog.comboBonusXpPct / 100 : 1;

    // Independent Gifting XP (sender only — strictly separate from ID XP and Game XP)
    const senderGiftingXpEarned = Math.max(
      1,
      Math.round(cleanCost * prog.giftXpPerCoin * categoryMult * comboBonusMult)
    );
    // Independent User ID XP (activity XP — configurable %, strictly separate from Gifting XP and Game XP)
    const senderIdXpEarned =
      prog.idGiftSentXpPct > 0
        ? Math.max(1, Math.round((cleanCost * prog.idGiftSentXpPct) / 100))
        : 0;
    const receiverIdXpEarned =
      prog.idGiftSentXpPct > 0 && sender.id !== receiver.id
        ? Math.max(1, Math.round((cleanCost * prog.idGiftSentXpPct) / 200))
        : 0;

    const now = new Date().toISOString();
    const giftTxId = crypto.randomUUID();
    const luckyEventKey = params.eventId
      ? `lb_${params.eventId}`
      : `lb_${giftTxId}`;

    let luckyBackupCoins = 0;
    let luckyReturnPct = 0;
    let luckyMultiplier: number | null = null;
    if (params.category === 'lucky') {
      const existingBackup = db
        .prepare('SELECT id FROM lucky_backup_events WHERE event_key = ?')
        .get(luckyEventKey);
      if (!existingBackup) {
        const effectiveComboForBackup = Math.max(comboCount, quantity);
        const calc = calculateLuckyBackupCoins({
          coinCost: cleanCost,
          comboCount: effectiveComboForBackup,
          unitCost: Math.max(1, Math.floor(cleanCost / quantity)),
          eventSeed: luckyEventKey,
        });
        luckyBackupCoins = calc.backupCoins;
        luckyReturnPct = calc.returnPct;
        luckyMultiplier = luckyReturnPct; // Display return % cleanly
      }
    }

    // Atomic sender debit (+ controlled lucky backup credit only to sender's own coins)
    const senderDebit = db
      .prepare(
        'UPDATE users SET coins = coins - ? + ?, gifts_sent_value = gifts_sent_value + ?, xp = xp + ?, gifting_xp = gifting_xp + ? WHERE id = ? AND coins >= ?'
      )
      .run(
        cleanCost,
        luckyBackupCoins,
        cleanCost,
        senderIdXpEarned,
        senderGiftingXpEarned,
        sender.id,
        cleanCost
      );
    if (senderDebit.changes === 0) {
      throw new Error('Insufficient Royal Coins');
    }

    if (luckyBackupCoins > 0) {
      db.prepare(
        `INSERT INTO lucky_backup_events (id, event_key, user_id, room_id, gift_id, combo_count, spend_amount, backup_coins, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `lbe_${crypto.randomUUID()}`,
        luckyEventKey,
        sender.id,
        params.roomId,
        params.giftId,
        Math.max(comboCount, quantity),
        cleanCost,
        luckyBackupCoins,
        now
      );
    }

    // Receiver gets 100% of gift coin value DIRECTLY into exchange_coins (My Own Coins untouched!)
    if (sender.id !== receiver.id) {
      db.prepare(
        'UPDATE users SET exchange_coins = COALESCE(exchange_coins, 0) + ?, gifts_received_value = gifts_received_value + ?, xp = xp + ? WHERE id = ?'
      ).run(
        receiverExchangeCredit,
        cleanCost,
        receiverIdXpEarned,
        receiver.id
      );
    }

    db.prepare(
      'INSERT INTO gift_transactions (id, sender_id, receiver_id, room_id, gift_id, gift_name, coin_cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(giftTxId, sender.id, receiver.id, params.roomId, params.giftId, params.giftName, cleanCost, now);

    db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      sender.id,
      -cleanCost,
      comboCount > 1 || quantity > 1
        ? `Sent ${params.giftName} (Combo ×${Math.max(comboCount, quantity)}) to ${receiver.display_name}`
        : `Sent ${params.giftName} to ${receiver.display_name}`,
      now
    );

    if (luckyBackupCoins > 0) {
      db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        sender.id,
        luckyBackupCoins,
        `Lucky Backup Coins (+${luckyReturnPct}%) on ${params.giftName}`,
        now
      );
    }

    let receiverDiamonds = 0;
    let agentDiamonds = 0;

    if (sender.id !== receiver.id) {
      db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        receiver.id,
        receiverExchangeCredit,
        `Gift received (→ Exchange Coins): ${params.giftName} from ${sender.display_name}`,
        now
      );

      const hcSettings = getHostCenterSettings();
      receiverDiamonds = Math.max(1, Math.floor((cleanCost * hcSettings.hostDiamondSharePct) / 100));
      db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?').run(receiverDiamonds, receiver.id);
      db.prepare(
        `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
         VALUES (?, ?, ?, 'gift_received', ?, ?, ?, ?)`
      ).run(
        `dtx_${crypto.randomUUID()}`,
        receiver.id,
        sender.id,
        receiverDiamonds,
        `Received ${params.giftName} from ${sender.display_name}`,
        giftTxId,
        now
      );

      if (receiver.agency_id && receiver.agency_id !== receiver.id) {
        const agent = getUserById(receiver.agency_id);
        if (agent && !agent.is_banned) {
          const effectiveRate =
            typeof agent.commission_rate === 'number' && agent.commission_rate > 0
              ? agent.commission_rate
              : hcSettings.agentCommissionPct;
          agentDiamonds = Math.max(1, Math.floor((cleanCost * effectiveRate) / 100));
          db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?').run(agentDiamonds, agent.id);
          db.prepare(
            `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
             VALUES (?, ?, ?, 'agent_commission', ?, ?, ?, ?)`
          ).run(
            `dtx_${crypto.randomUUID()}`,
            agent.id,
            receiver.id,
            agentDiamonds,
            `Agent commission (${effectiveRate}%) from ${receiver.display_name} · ${params.giftName}`,
            giftTxId,
            now
          );
        }
      }
    }

    const freshSender = getUserById(sender.id)!;
    const freshReceiver = getUserById(receiver.id)!;

    const result: GiftTransferResult = {
      senderCoins: freshSender.coins,
      receiverCoins: freshReceiver.coins,
      receiverExchangeCoins: Math.max(0, Number(freshReceiver.exchange_coins) || 0),
      receiverBonus: receiverExchangeCredit,
      receiverDiamonds,
      agentDiamonds,
      luckyMultiplier,
      luckyBonusCoins: luckyBackupCoins,
      luckyBackupCoins,
      luckyBackupEventId: luckyBackupCoins > 0 ? luckyEventKey : null,
      senderGiftingXpEarned,
      senderIdXpEarned,
      receiverIdXpEarned,
      duplicate: false,
    };
    if (params.eventId) {
      db.prepare(
        'INSERT INTO gift_request_events (sender_id, event_id, result_json, created_at) VALUES (?, ?, ?, ?)'
      ).run(params.senderId, params.eventId, JSON.stringify(result), now);
    }
    return result;
  });
  return tx();
}

export function getUserCoinHistory(userId: string): CoinTransactionRecord[] {
  return db
    .prepare('SELECT id, amount, reason, created_at as createdAt FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(userId) as CoinTransactionRecord[];
}

export function getAppSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setAppSetting(key: string, value: string) {
  db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    value
  );
}

export function countSuperAdmins(): number {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'").get() as { cnt: number };
  return row.cnt;
}

export function setUserRole(userId: string, role: UserRole) {
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
}

export function setUserVipTier(userId: string, vipTier: VipTier) {
  db.prepare('UPDATE users SET vip_tier = ? WHERE id = ?').run(vipTier, userId);
}

export function setUserBanned(userId: string, banned: boolean) {
  db.prepare('UPDATE users SET is_banned = ? WHERE id = ?').run(banned ? 1 : 0, userId);
}

export function assignUserAgency(userId: string, agencyId: string | null) {
  db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(agencyId, userId);
}

export function updateRoomMaxSeats(roomId: string, maxSeats: number) {
  const clamped = Math.max(4, Math.min(30, Math.floor(maxSeats)));
  db.prepare('UPDATE rooms SET max_seats = ? WHERE id = ?').run(clamped, roomId);
}

export function updateRoomTheme(roomId: string, themeId: string): RoomThemeId {
  const valid = normalizeRoomThemeId(themeId);
  db.prepare('UPDATE rooms SET theme_id = ? WHERE id = ?').run(valid, roomId);
  return valid;
}

export function generateUniqueRoomNumber(): string {
  const existingRows = db.prepare('SELECT room_number FROM rooms WHERE room_number IS NOT NULL').all() as Array<{ room_number: string }>;
  const used = new Set(existingRows.map((r) => String(r.room_number)));
  for (let i = 0; i < 40; i++) {
    const candidate = String(crypto.randomInt(10000000, 99999999));
    if (!used.has(candidate)) return candidate;
  }
  return String(Date.now()).slice(-8);
}

export function updateRoomDetails(params: {
  roomId: string;
  name?: string;
  roomNumber?: string;
  topic?: string;
  category?: RoomCategory;
  maxSeats?: number;
  themeId?: string;
  customBgUrl?: string | null;
}): DbRoomRow {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(params.roomId) as DbRoomRow | undefined;
  if (!room) throw new Error('Room not found.');

  let nextName = room.name;
  if (typeof params.name === 'string') {
    const cleaned = params.name.trim().slice(0, 48);
    if (cleaned.length < 3) throw new Error('Room name must be at least 3 characters.');
    nextName = cleaned;
  }

  let nextRoomNum = room.room_number || generateUniqueRoomNumber();
  if (typeof params.roomNumber === 'string' && params.roomNumber.trim() !== '') {
    const cleanedNum = params.roomNumber.trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(cleanedNum)) {
      throw new Error('Room ID must be 3 to 24 letters, numbers, underscores, or hyphens.');
    }
    const conflict = db
      .prepare('SELECT id FROM rooms WHERE LOWER(room_number) = LOWER(?) AND id != ?')
      .get(cleanedNum, room.id) as { id: string } | undefined;
    if (conflict) {
      throw new Error(`Room ID "${cleanedNum}" is already used by another room.`);
    }
    nextRoomNum = cleanedNum;
  }

  const nextTopic = typeof params.topic === 'string' ? params.topic.trim().slice(0, 120) : room.topic;
  const validCategories: RoomCategory[] = ['Voice & Music', 'Gaming', 'VIP Lounge'];
  const nextCategory = params.category && validCategories.includes(params.category) ? params.category : room.category;
  const nextSeats =
    typeof params.maxSeats === 'number' && Number.isFinite(params.maxSeats)
      ? Math.max(4, Math.min(30, Math.floor(params.maxSeats)))
      : room.max_seats;
  const nextTheme = params.themeId ? normalizeRoomThemeId(params.themeId) : normalizeRoomThemeId(room.theme_id);
  const nextCustomBg = params.customBgUrl !== undefined ? params.customBgUrl : room.custom_bg_url ?? null;

  db.prepare(
    `UPDATE rooms
     SET name = ?, room_number = ?, topic = ?, category = ?, max_seats = ?, theme_id = ?, custom_bg_url = ?
     WHERE id = ?`
  ).run(nextName, nextRoomNum, nextTopic, nextCategory, nextSeats, nextTheme, nextCustomBg, room.id);

  return db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id) as DbRoomRow;
}

export function distributeCoinsToAllUsers(params: {
  actorId: string;
  delta: number;
  reason: string;
}): { count: number; updatedUserIds: string[]; totalDistributed: number; appliedDelta: number } {
  const cleanDelta = Math.floor(Number(params.delta));
  if (!Number.isFinite(cleanDelta) || cleanDelta <= 0) {
    throw new Error('Broadcast grant must be a positive coin amount.');
  }

  const tx = db.transaction(() => {
    const actor = getUserById(params.actorId);
    const isOwner =
      Boolean(actor) &&
      typeof actor!.email === 'string' &&
      actor!.email.trim().toLowerCase() === 'saabj7791@gmail.com';
    if (!actor || !isOwner) {
      throw new Error('Only Owner / Super Admin can grant coins to everyone.');
    }

    const targets = db
      .prepare("SELECT id, coins FROM users WHERE is_banned = 0 AND id NOT LIKE 'cpu_bot_%'")
      .all() as Array<{ id: string; coins: number }>;

    const now = new Date().toISOString();
    const updateUser = db.prepare('UPDATE users SET coins = ? WHERE id = ?');
    const insertTx = db.prepare(
      'INSERT INTO coin_transactions (id, user_id, actor_id, actor_name, amount, reason, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    const updatedUserIds: string[] = [];
    for (const t of targets) {
      const nextCoins = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Number(t.coins || 0) + cleanDelta));
      updateUser.run(nextCoins, t.id);
      insertTx.run(
        crypto.randomUUID(),
        t.id,
        actor.id,
        actor.display_name,
        cleanDelta,
        params.reason || `Owner Broadcast Gift (+${cleanDelta.toLocaleString()})`,
        'treasury',
        now
      );
      updatedUserIds.push(t.id);
    }

    return {
      count: targets.length,
      updatedUserIds,
      totalDistributed: targets.length * cleanDelta,
      appliedDelta: cleanDelta,
    };
  });

  return tx();
}

export const DEFAULT_GAME_CONTROL_CONFIG: GameControlConfig = {
  globalBettingDurationSec: 10,
  unlimitedBets: true,
  computerBotsEnabled: true,
  botsPerRoundMax: 6,
  games: {},
};

export function getGameControlConfig(): GameControlConfig {
  const raw = getAppSetting('game_control_settings');
  if (!raw) return { ...DEFAULT_GAME_CONTROL_CONFIG, games: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<GameControlConfig>;
    return {
      globalBettingDurationSec:
        Number.isFinite(parsed.globalBettingDurationSec) &&
        (parsed.globalBettingDurationSec ?? 0) >= 5 &&
        (parsed.globalBettingDurationSec ?? 0) <= 60
          ? Math.floor(parsed.globalBettingDurationSec!)
          : DEFAULT_GAME_CONTROL_CONFIG.globalBettingDurationSec,
      unlimitedBets: typeof parsed.unlimitedBets === 'boolean' ? parsed.unlimitedBets : true,
      computerBotsEnabled: typeof parsed.computerBotsEnabled === 'boolean' ? parsed.computerBotsEnabled : true,
      botsPerRoundMax:
        Number.isFinite(parsed.botsPerRoundMax) && (parsed.botsPerRoundMax ?? 0) >= 1
          ? Math.min(8, Math.floor(parsed.botsPerRoundMax!))
          : DEFAULT_GAME_CONTROL_CONFIG.botsPerRoundMax,
      games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {},
    };
  } catch {
    return { ...DEFAULT_GAME_CONTROL_CONFIG, games: {} };
  }
}

export function saveGameControlConfig(next: Partial<GameControlConfig>): GameControlConfig {
  const prev = getGameControlConfig();
  const cleanGames: Record<string, NonNullable<GameControlConfig['games'][string]>> = { ...prev.games };
  if (next.games && typeof next.games === 'object') {
    for (const [gid, g] of Object.entries(next.games)) {
      if (!g || typeof g !== 'object') continue;
      cleanGames[gid] = {
        enabled: typeof g.enabled === 'boolean' ? g.enabled : true,
        ...(g.bettingDurationSec !== undefined
          ? { bettingDurationSec: Math.max(5, Math.min(60, Math.floor(Number(g.bettingDurationSec) || 10))) }
          : {}),
        ...(g.minBet !== undefined ? { minBet: Math.max(100, Math.floor(Number(g.minBet) || 100)) } : {}),
        ...(g.maxBet !== undefined ? { maxBet: Math.max(1000, Math.floor(Number(g.maxBet) || 10000000)) } : {}),
        ...(g.unlimitedBets !== undefined ? { unlimitedBets: Boolean(g.unlimitedBets) } : {}),
        ...(g.sideMultiplier !== undefined
          ? { sideMultiplier: Math.max(1.5, Math.min(10, Number(g.sideMultiplier) || 2)) }
          : {}),
        ...(g.tieMultiplier !== undefined
          ? { tieMultiplier: Math.max(2, Math.min(100, Number(g.tieMultiplier) || 45)) }
          : {}),
      };
    }
  }

  const merged: GameControlConfig = {
    globalBettingDurationSec:
      next.globalBettingDurationSec !== undefined
        ? Math.max(5, Math.min(60, Math.floor(Number(next.globalBettingDurationSec) || 10)))
        : prev.globalBettingDurationSec,
    unlimitedBets: typeof next.unlimitedBets === 'boolean' ? next.unlimitedBets : prev.unlimitedBets,
    computerBotsEnabled: typeof next.computerBotsEnabled === 'boolean' ? next.computerBotsEnabled : prev.computerBotsEnabled,
    botsPerRoundMax:
      next.botsPerRoundMax !== undefined
        ? Math.max(1, Math.min(8, Math.floor(Number(next.botsPerRoundMax) || 6)))
        : prev.botsPerRoundMax,
    games: cleanGames,
  };
  setAppSetting('game_control_settings', JSON.stringify(merged));
  return merged;
}

function applyDecorationToObject(
  current: UserDecorations,
  category: DecorationCategory,
  itemId: string
): UserDecorations {
  const next = { ...current };
  switch (category) {
    case 'frame':
      next.frame = itemId;
      break;
    case 'entry':
      next.entryEffect = itemId as EntryEffectId;
      break;
    case 'bubble':
      next.chatBubble = itemId as ChatBubbleId;
      break;
    case 'mic_wave':
      next.micWave = itemId as MicWaveId;
      break;
    case 'personal_bg':
      next.personalBg = itemId as PersonalBgId;
      break;
    case 'room_bg':
      next.roomTheme = itemId as RoomThemeId;
      break;
  }
  return next;
}

export function unlockUserDecoration(params: {
  userId: string;
  category: DecorationCategory;
  itemId: string;
  equip?: boolean;
}): { user: DbUserRow; unlockedItem: DecorationItem; spentCoins: number } {
  const item = DECORATION_CATALOG.find(
    (d) => d.category === params.category && d.id === params.itemId
  );
  if (!item) {
    throw new Error('Decoration item not found.');
  }

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');

    const role = normalizeRole(user.role);
    const vipTier = normalizeVipTier(user.vip_tier);
    const rawUnlocked = parseRawUnlockedKeys(user);
    const alreadyUnlocked = isDecorationUnlockedForUser(item, rawUnlocked, vipTier, role);

    let spentCoins = 0;
    const key = makeDecorationKey(item.category, item.id);
    const nextUnlocked = new Set<string>([...rawUnlocked, key]);

    if (!alreadyUnlocked && item.cost > 0) {
      if (user.coins < item.cost) {
        throw new Error(`Need ${item.cost.toLocaleString()} Royal Coins to unlock ${item.name}.`);
      }
      spentCoins = item.cost;
      const nextCoins = user.coins - item.cost;
      db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(nextCoins, user.id);
      db.prepare(
        'INSERT INTO coin_transactions (id, user_id, actor_id, actor_name, amount, reason, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        crypto.randomUUID(),
        user.id,
        user.id,
        user.display_name,
        -item.cost,
        `Decoration Unlocked: ${item.name}`,
        'other',
        new Date().toISOString()
      );
    }

    const nextDecorations =
      params.equip !== false
        ? applyDecorationToObject(parseUserDecorations(user), item.category, item.id)
        : parseUserDecorations(user);

    db.prepare(
      'UPDATE users SET unlocked_decorations_json = ?, decorations_json = ? WHERE id = ?'
    ).run(JSON.stringify(Array.from(nextUnlocked)), JSON.stringify(nextDecorations), user.id);

    return {
      user: getUserById(user.id)!,
      unlockedItem: item,
      spentCoins,
    };
  });

  return tx();
}

export function equipUserDecoration(params: {
  userId: string;
  category: DecorationCategory;
  itemId: string;
  bypassUnlockCheck?: boolean;
}): DbUserRow {
  const user = getUserById(params.userId);
  if (!user) throw new Error('User not found.');

  if (params.category === 'frame' && params.itemId.startsWith('custom:')) {
    const customVisual = resolveCustomFrameVisual(params.itemId);
    if (!customVisual) throw new Error('Custom VIP frame not found or disabled.');
    const role = normalizeRole(user.role);
    if (!params.bypassUnlockCheck && role !== 'super_admin') {
      const activeGrants = getUserActivePrivileges(user.id);
      const hasGrant = activeGrants.some((g) => g.frameId === customVisual.id);
      if (!hasGrant) {
        const frameMeta = db
          .prepare('SELECT price_coins, shop_visible, is_published, personalized_for_user_id FROM custom_frames WHERE id = ?')
          .get(customVisual.id) as
          | { price_coins: number; shop_visible: number; is_published: number; personalized_for_user_id: string | null }
          | undefined;
        const canFreeUse =
          frameMeta &&
          frameMeta.price_coins === 0 &&
          frameMeta.shop_visible === 1 &&
          frameMeta.is_published === 1 &&
          (!frameMeta.personalized_for_user_id || frameMeta.personalized_for_user_id === user.id);
        if (!canFreeUse) {
          throw new Error(`Purchase or get granted "${customVisual.name}" first.`);
        }
      }
    }
    const nextDecorations = applyDecorationToObject(parseUserDecorations(user), 'frame', params.itemId);
    db.prepare('UPDATE users SET decorations_json = ? WHERE id = ?').run(JSON.stringify(nextDecorations), user.id);
    return getUserById(user.id)!;
  }

  const item = DECORATION_CATALOG.find(
    (d) => d.category === params.category && d.id === params.itemId
  );
  if (!item) {
    throw new Error('Decoration item not found.');
  }

  const role = normalizeRole(user.role);
  const vipTier = normalizeVipTier(user.vip_tier);
  const rawUnlocked = parseRawUnlockedKeys(user);
  if (!params.bypassUnlockCheck && !isDecorationUnlockedForUser(item, rawUnlocked, vipTier, role)) {
    throw new Error(`Unlock ${item.name} first (${item.cost.toLocaleString()} coins or VIP perk).`);
  }

  const nextDecorations = applyDecorationToObject(
    parseUserDecorations(user),
    item.category,
    item.id
  );
  db.prepare('UPDATE users SET decorations_json = ? WHERE id = ?').run(
    JSON.stringify(nextDecorations),
    user.id
  );
  return getUserById(user.id)!;
}

export function listAllUsersAdmin(search = ''): PublicUser[] {
  const q = `%${search.trim().toLowerCase()}%`;
  const rows = search.trim()
    ? (db
        .prepare(
          "SELECT * FROM users WHERE id NOT LIKE 'cpu_bot_%' AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ? OR LOWER(email) LIKE ?) ORDER BY created_at DESC LIMIT 100"
        )
        .all(q, q, q) as DbUserRow[])
    : (db.prepare("SELECT * FROM users WHERE id NOT LIKE 'cpu_bot_%' ORDER BY created_at DESC LIMIT 100").all() as DbUserRow[]);
  return rows.map(mapPublicUser);
}

export function listAgencyRoster(agencyId: string): PublicUser[] {
  const rows = db.prepare('SELECT * FROM users WHERE agency_id = ? ORDER BY gifts_received_value DESC').all(agencyId) as DbUserRow[];
  return rows.map(mapPublicUser);
}

export function logAdminAction(actorId: string, actorName: string, action: string, targetName: string, detail: string) {
  db.prepare(
    'INSERT INTO role_audit_logs (id, actor_id, actor_name, action, target_name, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), actorId, actorName, action, targetName, detail, new Date().toISOString());
}

export function getRecentAuditLogs(limit = 30): AdminAuditRecord[] {
  return db
    .prepare(
      'SELECT id, actor_name as actorName, action, target_name as targetName, detail, created_at as createdAt FROM role_audit_logs ORDER BY created_at DESC LIMIT ?'
    )
    .all(limit) as AdminAuditRecord[];
}

export const DEFAULT_FRUIT_WHEEL_SETTINGS: FruitWheelSettings = {
  enabled: true,
  minBet: 10000,
  maxBet: 5000000,
  watermelonMultiplier: 2,
  plumMultiplier: 2,
  sevenMultiplier: 8,
  watermelonWeight: 45,
  plumWeight: 45,
  sevenWeight: 10,
};

export function getFruitWheelSettings(): FruitWheelSettings {
  const raw = getAppSetting('fruit_wheel_settings');
  if (!raw) return { ...DEFAULT_FRUIT_WHEEL_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<FruitWheelSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_FRUIT_WHEEL_SETTINGS.enabled,
      minBet: Number.isFinite(parsed.minBet) && (parsed.minBet ?? 0) >= 1000 ? Math.floor(parsed.minBet!) : DEFAULT_FRUIT_WHEEL_SETTINGS.minBet,
      maxBet: Number.isFinite(parsed.maxBet) && (parsed.maxBet ?? 0) >= 10000 ? Math.floor(parsed.maxBet!) : DEFAULT_FRUIT_WHEEL_SETTINGS.maxBet,
      watermelonMultiplier: Number.isFinite(parsed.watermelonMultiplier) && (parsed.watermelonMultiplier ?? 0) >= 1 ? Math.floor(parsed.watermelonMultiplier!) : DEFAULT_FRUIT_WHEEL_SETTINGS.watermelonMultiplier,
      plumMultiplier: Number.isFinite(parsed.plumMultiplier) && (parsed.plumMultiplier ?? 0) >= 1 ? Math.floor(parsed.plumMultiplier!) : DEFAULT_FRUIT_WHEEL_SETTINGS.plumMultiplier,
      sevenMultiplier: Number.isFinite(parsed.sevenMultiplier) && (parsed.sevenMultiplier ?? 0) >= 2 ? Math.floor(parsed.sevenMultiplier!) : DEFAULT_FRUIT_WHEEL_SETTINGS.sevenMultiplier,
      watermelonWeight: Number.isFinite(parsed.watermelonWeight) && (parsed.watermelonWeight ?? 0) >= 1 ? Math.floor(parsed.watermelonWeight!) : DEFAULT_FRUIT_WHEEL_SETTINGS.watermelonWeight,
      plumWeight: Number.isFinite(parsed.plumWeight) && (parsed.plumWeight ?? 0) >= 1 ? Math.floor(parsed.plumWeight!) : DEFAULT_FRUIT_WHEEL_SETTINGS.plumWeight,
      sevenWeight: Number.isFinite(parsed.sevenWeight) && (parsed.sevenWeight ?? 0) >= 1 ? Math.floor(parsed.sevenWeight!) : DEFAULT_FRUIT_WHEEL_SETTINGS.sevenWeight,
    };
  } catch {
    return { ...DEFAULT_FRUIT_WHEEL_SETTINGS };
  }
}

export function saveFruitWheelSettings(next: FruitWheelSettings): FruitWheelSettings {
  const clean: FruitWheelSettings = {
    enabled: Boolean(next.enabled),
    minBet: Math.max(1000, Math.min(1000000, Math.floor(next.minBet))),
    maxBet: Math.max(10000, Math.min(50000000, Math.floor(next.maxBet))),
    watermelonMultiplier: Math.max(1, Math.min(20, Math.floor(next.watermelonMultiplier))),
    plumMultiplier: Math.max(1, Math.min(20, Math.floor(next.plumMultiplier))),
    sevenMultiplier: Math.max(2, Math.min(50, Math.floor(next.sevenMultiplier))),
    watermelonWeight: Math.max(1, Math.min(100, Math.floor(next.watermelonWeight))),
    plumWeight: Math.max(1, Math.min(100, Math.floor(next.plumWeight))),
    sevenWeight: Math.max(1, Math.min(100, Math.floor(next.sevenWeight))),
  };
  if (clean.maxBet < clean.minBet) clean.maxBet = clean.minBet;
  setAppSetting('fruit_wheel_settings', JSON.stringify(clean));
  return clean;
}

export function getDailyRewardSettings(): DailyRewardSettings {
  const enabledRaw = getAppSetting('daily_reward_enabled');
  const amountRaw = getAppSetting('daily_reward_amount');
  const parsedAmount = amountRaw ? Number(amountRaw) : 1000000;
  return {
    enabled: enabledRaw !== '0',
    amount: Number.isFinite(parsedAmount) && parsedAmount >= 0 ? Math.floor(parsedAmount) : 1000000,
  };
}

export function saveDailyRewardSettings(next: DailyRewardSettings): DailyRewardSettings {
  const clean: DailyRewardSettings = {
    enabled: Boolean(next.enabled),
    amount: Math.max(0, Math.min(100000000, Math.floor(next.amount))),
  };
  setAppSetting('daily_reward_enabled', clean.enabled ? '1' : '0');
  setAppSetting('daily_reward_amount', String(clean.amount));
  return clean;
}

// 10-segment symmetrical LUCK 77 wheel: 0 & 5 = 77, 1/3/6/8 = watermelon, 2/4/7/9 = plum
const WATERMELON_SEGMENTS = [1, 3, 6, 8];
const PLUM_SEGMENTS = [2, 4, 7, 9];
const SEVEN_SEGMENTS = [0, 5];

export function playFruitWheelRound(params: {
  userId: string;
  betWatermelon: number;
  betSeven: number;
  betPlum: number;
}): { round: FruitWheelRoundRecord; updatedUser: DbUserRow } {
  const settings = getFruitWheelSettings();
  if (!settings.enabled) {
    throw new Error('Fruit Wheel is currently paused by the Admin.');
  }

  const bw = Math.max(0, Math.floor(params.betWatermelon));
  const bs = Math.max(0, Math.floor(params.betSeven));
  const bp = Math.max(0, Math.floor(params.betPlum));
  const totalBet = bw + bs + bp;

  if (totalBet < settings.minBet) {
    throw new Error(`Minimum total bet is ${settings.minBet.toLocaleString()} Royal Coins.`);
  }
  if (totalBet > settings.maxBet) {
    throw new Error(`Maximum total bet is ${settings.maxBet.toLocaleString()} Royal Coins.`);
  }

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < totalBet) {
      throw new Error('Insufficient Royal Coins for this bet.');
    }

    const totalWeight = settings.watermelonWeight + settings.plumWeight + settings.sevenWeight;
    const roll = crypto.randomInt(0, totalWeight);
    let winningSymbol: FruitWheelSymbol;
    let winningSegment: number;
    let multiplier: number;
    let winningStake: number;

    if (roll < settings.watermelonWeight) {
      winningSymbol = 'watermelon';
      winningSegment = WATERMELON_SEGMENTS[crypto.randomInt(0, WATERMELON_SEGMENTS.length)];
      multiplier = settings.watermelonMultiplier;
      winningStake = bw;
    } else if (roll < settings.watermelonWeight + settings.plumWeight) {
      winningSymbol = 'plum';
      winningSegment = PLUM_SEGMENTS[crypto.randomInt(0, PLUM_SEGMENTS.length)];
      multiplier = settings.plumMultiplier;
      winningStake = bp;
    } else {
      winningSymbol = '777';
      winningSegment = SEVEN_SEGMENTS[crypto.randomInt(0, SEVEN_SEGMENTS.length)];
      multiplier = settings.sevenMultiplier;
      winningStake = bs;
    }

    const payout = winningStake * multiplier;
    const netProfit = payout - totalBet;
    const nextCoins = Math.max(0, user.coins - totalBet + payout);
    const wonRound = netProfit > 0 ? 1 : 0;
    const roundXp = computeGameRoundXp({ won: Boolean(wonRound), payout });
    const nextXp = user.xp + roundXp.idXp;
    const nextGameXp = Math.max(0, Math.floor(user.game_xp ?? 0)) + roundXp.gameXp;
    const nextWins = user.wins + wonRound;

    const maxRoundRow = db.prepare('SELECT COALESCE(MAX(round_number), 0) as maxR FROM fruit_wheel_bets').get() as { maxR: number };
    const roundNumber = maxRoundRow.maxR + 1;
    const now = new Date().toISOString();
    const roundId = crypto.randomUUID();

    db.prepare('UPDATE users SET coins = ?, xp = ?, game_xp = ?, wins = ? WHERE id = ?').run(
      nextCoins,
      nextXp,
      nextGameXp,
      nextWins,
      user.id
    );

    db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      user.id,
      -totalBet,
      `Fruit Wheel #${roundNumber} Bet`,
      now
    );

    if (payout > 0) {
      db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        user.id,
        payout,
        `Fruit Wheel #${roundNumber} Win (${winningSymbol.toUpperCase()} x${multiplier})`,
        now
      );
    }

    db.prepare(`
      INSERT INTO fruit_wheel_bets (
        id, user_id, username, display_name, round_number,
        bet_watermelon, bet_seven, bet_plum, total_bet,
        winning_symbol, winning_segment, multiplier, payout, net_profit, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      roundId,
      user.id,
      user.username,
      user.display_name,
      roundNumber,
      bw,
      bs,
      bp,
      totalBet,
      winningSymbol,
      winningSegment,
      multiplier,
      payout,
      netProfit,
      now
    );

    const round: FruitWheelRoundRecord = {
      id: roundId,
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      roundNumber,
      betWatermelon: bw,
      betSeven: bs,
      betPlum: bp,
      totalBet,
      winningSymbol,
      winningSegment,
      multiplier,
      payout,
      netProfit,
      createdAt: now,
    };

    const updatedUser = getUserById(user.id)!;
    return { round, updatedUser };
  });

  return tx();
}

export function listFruitWheelHistory(limit = 20, userId?: string, search = ''): FruitWheelRoundRecord[] {
  const baseSelect = `
    SELECT
      id,
      user_id as userId,
      username,
      display_name as displayName,
      round_number as roundNumber,
      bet_watermelon as betWatermelon,
      bet_seven as betSeven,
      bet_plum as betPlum,
      total_bet as totalBet,
      winning_symbol as winningSymbol,
      winning_segment as winningSegment,
      multiplier,
      payout,
      net_profit as netProfit,
      created_at as createdAt
    FROM fruit_wheel_bets
  `;

  if (userId) {
    return db
      .prepare(`${baseSelect} WHERE user_id = ? ORDER BY round_number DESC LIMIT ?`)
      .all(userId, limit) as FruitWheelRoundRecord[];
  }
  if (search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    return db
      .prepare(`${baseSelect} WHERE LOWER(username) LIKE ? OR LOWER(display_name) LIKE ? ORDER BY round_number DESC LIMIT ?`)
      .all(q, q, limit) as FruitWheelRoundRecord[];
  }
  return db.prepare(`${baseSelect} ORDER BY round_number DESC LIMIT ?`).all(limit) as FruitWheelRoundRecord[];
}

export const JACKPOT_SLOT_SYMBOLS: JackpotFruitSymbol[] = [
  'strawberry',
  'banana',
  'watermelon',
  'cherry',
  'grapes',
  'orange',
  'plum',
  'lemon',
];

export const DEFAULT_JACKPOT_SLOT_SETTINGS: JackpotSlotSettings = {
  enabled: true,
  minBet: 20000,
  maxBet: 5000000,
  jackpotEnabled: true,
  jackpotBase: 10000000,
  jackpotPool: 10000000,
  jackpotContributionPct: 2,
  multipliers: {
    strawberry: 5,
    banana: 5,
    watermelon: 5,
    cherry: 40,
    grapes: 5,
    orange: 20,
    plum: 10,
    lemon: 10,
  },
  weights: {
    strawberry: 16,
    banana: 16,
    watermelon: 16,
    grapes: 16,
    plum: 12,
    lemon: 12,
    orange: 7,
    cherry: 5,
  },
};

const SLOT_PAYLINES: Array<{ label: string; cells: [number, number, number] }> = [
  { label: 'Row 1', cells: [0, 1, 2] },
  { label: 'Row 2 (Center)', cells: [3, 4, 5] },
  { label: 'Row 3', cells: [6, 7, 8] },
  { label: 'Col 1', cells: [0, 3, 6] },
  { label: 'Col 2', cells: [1, 4, 7] },
  { label: 'Col 3', cells: [2, 5, 8] },
  { label: 'Diag ↘', cells: [0, 4, 8] },
  { label: 'Diag ↙', cells: [2, 4, 6] },
];

export function getJackpotSlotSettings(): JackpotSlotSettings {
  const raw = getAppSetting('jackpot_slot_settings');
  if (!raw) {
    return {
      ...DEFAULT_JACKPOT_SLOT_SETTINGS,
      multipliers: { ...DEFAULT_JACKPOT_SLOT_SETTINGS.multipliers },
      weights: { ...DEFAULT_JACKPOT_SLOT_SETTINGS.weights },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<JackpotSlotSettings>;
    const mults = { ...DEFAULT_JACKPOT_SLOT_SETTINGS.multipliers };
    const weights = { ...DEFAULT_JACKPOT_SLOT_SETTINGS.weights };
    for (const sym of JACKPOT_SLOT_SYMBOLS) {
      const m = Number(parsed.multipliers?.[sym]);
      if (Number.isFinite(m) && m >= 1) mults[sym] = Math.min(200, Math.floor(m));
      const w = Number(parsed.weights?.[sym]);
      if (Number.isFinite(w) && w >= 1) weights[sym] = Math.min(100, Math.floor(w));
    }
    const minBet =
      Number.isFinite(parsed.minBet) && (parsed.minBet ?? 0) >= 1000
        ? Math.floor(parsed.minBet!)
        : DEFAULT_JACKPOT_SLOT_SETTINGS.minBet;
    const maxBet =
      Number.isFinite(parsed.maxBet) && (parsed.maxBet ?? 0) >= minBet
        ? Math.floor(parsed.maxBet!)
        : Math.max(minBet, DEFAULT_JACKPOT_SLOT_SETTINGS.maxBet);
    const jackpotBase =
      Number.isFinite(parsed.jackpotBase) && (parsed.jackpotBase ?? -1) >= 0
        ? Math.floor(parsed.jackpotBase!)
        : DEFAULT_JACKPOT_SLOT_SETTINGS.jackpotBase;
    const jackpotPool =
      Number.isFinite(parsed.jackpotPool) && (parsed.jackpotPool ?? -1) >= 0
        ? Math.floor(parsed.jackpotPool!)
        : jackpotBase;
    const jackpotContributionPct =
      Number.isFinite(parsed.jackpotContributionPct) && (parsed.jackpotContributionPct ?? -1) >= 0
        ? Math.min(25, Math.floor(parsed.jackpotContributionPct!))
        : DEFAULT_JACKPOT_SLOT_SETTINGS.jackpotContributionPct;

    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      minBet,
      maxBet,
      jackpotEnabled: typeof parsed.jackpotEnabled === 'boolean' ? parsed.jackpotEnabled : true,
      jackpotBase,
      jackpotPool,
      jackpotContributionPct,
      multipliers: mults,
      weights,
    };
  } catch {
    return {
      ...DEFAULT_JACKPOT_SLOT_SETTINGS,
      multipliers: { ...DEFAULT_JACKPOT_SLOT_SETTINGS.multipliers },
      weights: { ...DEFAULT_JACKPOT_SLOT_SETTINGS.weights },
    };
  }
}

export function saveJackpotSlotSettings(next: JackpotSlotSettings): JackpotSlotSettings {
  const minBet = Math.max(1000, Math.min(5000000, Math.floor(next.minBet)));
  const maxBet = Math.max(minBet, Math.min(100000000, Math.floor(next.maxBet)));
  const jackpotBase = Math.max(0, Math.min(500000000, Math.floor(next.jackpotBase)));
  const jackpotPool = Math.max(0, Math.min(500000000, Math.floor(next.jackpotPool)));
  const jackpotContributionPct = Math.max(0, Math.min(25, Math.floor(next.jackpotContributionPct)));
  const multipliers = { ...DEFAULT_JACKPOT_SLOT_SETTINGS.multipliers };
  const weights = { ...DEFAULT_JACKPOT_SLOT_SETTINGS.weights };
  for (const sym of JACKPOT_SLOT_SYMBOLS) {
    const m = Number(next.multipliers?.[sym]);
    if (Number.isFinite(m)) multipliers[sym] = Math.max(1, Math.min(200, Math.floor(m)));
    const w = Number(next.weights?.[sym]);
    if (Number.isFinite(w)) weights[sym] = Math.max(1, Math.min(100, Math.floor(w)));
  }

  const clean: JackpotSlotSettings = {
    enabled: Boolean(next.enabled),
    minBet,
    maxBet,
    jackpotEnabled: Boolean(next.jackpotEnabled),
    jackpotBase,
    jackpotPool,
    jackpotContributionPct,
    multipliers,
    weights,
  };
  setAppSetting('jackpot_slot_settings', JSON.stringify(clean));
  return clean;
}

export function getUserJackpotTodayWin(userId: string): number {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare('SELECT COALESCE(SUM(payout), 0) as total FROM jackpot_slot_rounds WHERE user_id = ? AND substr(created_at, 1, 10) = ?')
    .get(userId, todayPrefix) as { total: number };
  return row.total;
}

export function getJackpotSlotNextRoundNumber(): number {
  const row = db.prepare('SELECT COALESCE(MAX(round_number), 0) as maxR FROM jackpot_slot_rounds').get() as { maxR: number };
  return row.maxR + 1;
}

function drawSlotSymbol(weights: Record<JackpotFruitSymbol, number>): JackpotFruitSymbol {
  let total = 0;
  for (const sym of JACKPOT_SLOT_SYMBOLS) total += weights[sym];
  let roll = crypto.randomInt(0, total);
  for (const sym of JACKPOT_SLOT_SYMBOLS) {
    roll -= weights[sym];
    if (roll < 0) return sym;
  }
  return JACKPOT_SLOT_SYMBOLS[0];
}

export function playJackpotSlotRound(params: {
  userId: string;
  betAmount: number;
}): { round: JackpotSlotRoundRecord; updatedUser: DbUserRow; settings: JackpotSlotSettings; todayWin: number } {
  const betAmount = Math.floor(params.betAmount);
  if (!Number.isFinite(betAmount) || betAmount <= 0) {
    throw new Error('Select a valid bet chip.');
  }

  const tx = db.transaction(() => {
    const settings = getJackpotSlotSettings();
    if (!settings.enabled) {
      throw new Error('Jackpot Fruit Slot is currently paused by the Admin.');
    }
    if (betAmount < settings.minBet) {
      throw new Error(`Minimum bet is ${settings.minBet.toLocaleString()} Royal Coins.`);
    }
    if (betAmount > settings.maxBet) {
      throw new Error(`Maximum bet is ${settings.maxBet.toLocaleString()} Royal Coins.`);
    }

    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < betAmount) {
      throw new Error('Insufficient Royal Coins for this bet.');
    }

    const grid: JackpotFruitSymbol[] = Array.from({ length: 9 }, () => drawSlotSymbol(settings.weights));
    const winningLines: JackpotSlotPaylineWin[] = [];
    let linePayoutTotal = 0;

    SLOT_PAYLINES.forEach((line, lineIndex) => {
      const [a, b, c] = line.cells;
      const sym = grid[a];
      if (sym === grid[b] && sym === grid[c]) {
        const multiplier = settings.multipliers[sym];
        const linePayout = betAmount * multiplier;
        linePayoutTotal += linePayout;
        winningLines.push({
          lineIndex,
          lineLabel: line.label,
          symbol: sym,
          multiplier,
          payout: linePayout,
          cells: line.cells,
        });
      }
    });

    const cherryJackpotHit =
      settings.jackpotEnabled &&
      winningLines.some((w) => w.symbol === 'cherry' && w.lineIndex === 1);

    let jackpotWon = 0;
    let nextPool = settings.jackpotPool;
    if (cherryJackpotHit && settings.jackpotPool > 0) {
      jackpotWon = settings.jackpotPool;
      nextPool = settings.jackpotBase;
    } else if (settings.jackpotEnabled && settings.jackpotContributionPct > 0) {
      nextPool = settings.jackpotPool + Math.floor((betAmount * settings.jackpotContributionPct) / 100);
    }

    const savedSettings = saveJackpotSlotSettings({
      ...settings,
      jackpotPool: nextPool,
    });

    const payout = linePayoutTotal + jackpotWon;
    const netProfit = payout - betAmount;
    const nextCoins = Math.max(0, user.coins - betAmount + payout);
    const wonRound = payout > 0 ? 1 : 0;
    const roundXp = computeGameRoundXp({ won: Boolean(wonRound), payout });
    const nextXp = user.xp + roundXp.idXp;
    const nextGameXp = Math.max(0, Math.floor(user.game_xp ?? 0)) + roundXp.gameXp;
    const nextWins = user.wins + wonRound;

    const roundNumber = getJackpotSlotNextRoundNumber();
    const now = new Date().toISOString();
    const roundId = crypto.randomUUID();

    db.prepare('UPDATE users SET coins = ?, xp = ?, game_xp = ?, wins = ? WHERE id = ?').run(
      nextCoins,
      nextXp,
      nextGameXp,
      nextWins,
      user.id
    );

    db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      user.id,
      -betAmount,
      `Jackpot Slot #${roundNumber} Bet`,
      now
    );

    if (payout > 0) {
      const winLabel = jackpotWon > 0
        ? `Jackpot Slot #${roundNumber} MEGA JACKPOT!`
        : `Jackpot Slot #${roundNumber} Win (${winningLines.map((l) => `${l.symbol.toUpperCase()} ${l.multiplier}x`).join(', ')})`;
      db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        user.id,
        payout,
        winLabel,
        now
      );
    }

    db.prepare(`
      INSERT INTO jackpot_slot_rounds (
        id, user_id, username, display_name, round_number, bet_amount,
        grid_json, winning_lines_json, jackpot_won, payout, net_profit, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      roundId,
      user.id,
      user.username,
      user.display_name,
      roundNumber,
      betAmount,
      JSON.stringify(grid),
      JSON.stringify(winningLines),
      jackpotWon,
      payout,
      netProfit,
      now
    );

    const round: JackpotSlotRoundRecord = {
      id: roundId,
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      roundNumber,
      betAmount,
      grid,
      winningLines,
      jackpotWon,
      payout,
      netProfit,
      createdAt: now,
    };

    const updatedUser = getUserById(user.id)!;
    const todayWin = getUserJackpotTodayWin(user.id);
    return { round, updatedUser, settings: savedSettings, todayWin };
  });

  return tx();
}

export function listJackpotSlotHistory(limit = 20, userId?: string, search = ''): JackpotSlotRoundRecord[] {
  interface RawSlotRow {
    id: string;
    userId: string;
    username: string;
    displayName: string;
    roundNumber: number;
    betAmount: number;
    gridJson: string;
    winningLinesJson: string;
    jackpotWon: number;
    payout: number;
    netProfit: number;
    createdAt: string;
  }

  const baseSelect = `
    SELECT
      id,
      user_id as userId,
      username,
      display_name as displayName,
      round_number as roundNumber,
      bet_amount as betAmount,
      grid_json as gridJson,
      winning_lines_json as winningLinesJson,
      jackpot_won as jackpotWon,
      payout,
      net_profit as netProfit,
      created_at as createdAt
    FROM jackpot_slot_rounds
  `;

  let rows: RawSlotRow[];
  if (userId) {
    rows = db.prepare(`${baseSelect} WHERE user_id = ? ORDER BY round_number DESC LIMIT ?`).all(userId, limit) as RawSlotRow[];
  } else if (search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    rows = db
      .prepare(`${baseSelect} WHERE LOWER(username) LIKE ? OR LOWER(display_name) LIKE ? ORDER BY round_number DESC LIMIT ?`)
      .all(q, q, limit) as RawSlotRow[];
  } else {
    rows = db.prepare(`${baseSelect} ORDER BY round_number DESC LIMIT ?`).all(limit) as RawSlotRow[];
  }

  return rows.map((r) => {
    let grid: JackpotFruitSymbol[] = [];
    let winningLines: JackpotSlotPaylineWin[] = [];
    try {
      grid = JSON.parse(r.gridJson) as JackpotFruitSymbol[];
    } catch {
      grid = [];
    }
    try {
      winningLines = JSON.parse(r.winningLinesJson) as JackpotSlotPaylineWin[];
    } catch {
      winningLines = [];
    }
    return {
      id: r.id,
      userId: r.userId,
      username: r.username,
      displayName: r.displayName,
      roundNumber: r.roundNumber,
      betAmount: r.betAmount,
      grid,
      winningLines,
      jackpotWon: r.jackpotWon,
      payout: r.payout,
      netProfit: r.netProfit,
      createdAt: r.createdAt,
    };
  });
}

// =========================================================================
// Full Hierarchy (BD -> Agency -> Host) & Coin Treasury Policy / Ledger
// =========================================================================

export const DEFAULT_COIN_POLICY: CoinPolicySettings = {
  adminMaxDelta: 9_999_999_999_999,
  managerMaxDelta: 999_999_999_999,
  sensitiveApprovalThreshold: 500_000_000,
  bdMaxPerTransfer: 100_000_000,
  bdDailyLimit: 500_000_000,
  agencyMaxPerTransfer: 50_000_000,
  agencyDailyLimit: 200_000_000,
  agencyUsesOwnBalance: false,
};

export function getCoinPolicySettings(): CoinPolicySettings {
  const raw = getAppSetting('coin_policy_settings');
  if (!raw) return { ...DEFAULT_COIN_POLICY };
  try {
    const parsed = JSON.parse(raw) as Partial<CoinPolicySettings>;
    return {
      adminMaxDelta:
        Number.isFinite(parsed.adminMaxDelta) && (parsed.adminMaxDelta ?? 0) >= 100000
          ? Math.floor(parsed.adminMaxDelta!)
          : DEFAULT_COIN_POLICY.adminMaxDelta,
      managerMaxDelta:
        Number.isFinite(parsed.managerMaxDelta) && (parsed.managerMaxDelta ?? 0) >= 100000
          ? Math.floor(parsed.managerMaxDelta!)
          : DEFAULT_COIN_POLICY.managerMaxDelta,
      sensitiveApprovalThreshold:
        Number.isFinite(parsed.sensitiveApprovalThreshold) && (parsed.sensitiveApprovalThreshold ?? 0) >= 100000
          ? Math.floor(parsed.sensitiveApprovalThreshold!)
          : DEFAULT_COIN_POLICY.sensitiveApprovalThreshold,
      bdMaxPerTransfer:
        Number.isFinite(parsed.bdMaxPerTransfer) && (parsed.bdMaxPerTransfer ?? 0) >= 10000
          ? Math.floor(parsed.bdMaxPerTransfer!)
          : DEFAULT_COIN_POLICY.bdMaxPerTransfer,
      bdDailyLimit:
        Number.isFinite(parsed.bdDailyLimit) && (parsed.bdDailyLimit ?? 0) >= 50000
          ? Math.floor(parsed.bdDailyLimit!)
          : DEFAULT_COIN_POLICY.bdDailyLimit,
      agencyMaxPerTransfer:
        Number.isFinite(parsed.agencyMaxPerTransfer) && (parsed.agencyMaxPerTransfer ?? 0) >= 10000
          ? Math.floor(parsed.agencyMaxPerTransfer!)
          : DEFAULT_COIN_POLICY.agencyMaxPerTransfer,
      agencyDailyLimit:
        Number.isFinite(parsed.agencyDailyLimit) && (parsed.agencyDailyLimit ?? 0) >= 50000
          ? Math.floor(parsed.agencyDailyLimit!)
          : DEFAULT_COIN_POLICY.agencyDailyLimit,
      agencyUsesOwnBalance:
        typeof parsed.agencyUsesOwnBalance === 'boolean'
          ? parsed.agencyUsesOwnBalance
          : DEFAULT_COIN_POLICY.agencyUsesOwnBalance,
    };
  } catch {
    return { ...DEFAULT_COIN_POLICY };
  }
}

export function saveCoinPolicySettings(next: Partial<CoinPolicySettings>): CoinPolicySettings {
  const prev = getCoinPolicySettings();
  const MAX_SAFE = Number.MAX_SAFE_INTEGER;
  const merged: CoinPolicySettings = {
    adminMaxDelta: Math.max(100000, Math.min(MAX_SAFE, Math.floor(next.adminMaxDelta ?? prev.adminMaxDelta))),
    managerMaxDelta: Math.max(100000, Math.min(MAX_SAFE, Math.floor(next.managerMaxDelta ?? prev.managerMaxDelta))),
    sensitiveApprovalThreshold: Math.max(
      100000,
      Math.min(MAX_SAFE, Math.floor(next.sensitiveApprovalThreshold ?? prev.sensitiveApprovalThreshold))
    ),
    bdMaxPerTransfer: Math.max(10000, Math.min(MAX_SAFE, Math.floor(next.bdMaxPerTransfer ?? prev.bdMaxPerTransfer))),
    bdDailyLimit: Math.max(50000, Math.min(MAX_SAFE, Math.floor(next.bdDailyLimit ?? prev.bdDailyLimit))),
    agencyMaxPerTransfer: Math.max(
      10000,
      Math.min(MAX_SAFE, Math.floor(next.agencyMaxPerTransfer ?? prev.agencyMaxPerTransfer))
    ),
    agencyDailyLimit: Math.max(50000, Math.min(MAX_SAFE, Math.floor(next.agencyDailyLimit ?? prev.agencyDailyLimit))),
    agencyUsesOwnBalance:
      typeof next.agencyUsesOwnBalance === 'boolean' ? next.agencyUsesOwnBalance : prev.agencyUsesOwnBalance,
  };
  if (merged.bdDailyLimit < merged.bdMaxPerTransfer) merged.bdDailyLimit = merged.bdMaxPerTransfer;
  if (merged.agencyDailyLimit < merged.agencyMaxPerTransfer) merged.agencyDailyLimit = merged.agencyMaxPerTransfer;
  setAppSetting('coin_policy_settings', JSON.stringify(merged));
  return merged;
}

export function getActorDistribution24h(actorId: string): number {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM coin_transactions
       WHERE actor_id = ? AND amount > 0 AND created_at >= ?`
    )
    .get(actorId, since) as { total: number };
  return row.total;
}

export function getActorQuotaStatus(actor: DbUserRow): CoinQuotaStatus {
  const role = normalizeRole(actor.role);
  const policy = getCoinPolicySettings();
  const used24h = getActorDistribution24h(actor.id);

  const isOwner =
    typeof actor.email === 'string' && actor.email.trim().toLowerCase() === 'saabj7791@gmail.com';
  if (isOwner) {
    return {
      unlimited: true,
      maxPerTransfer: Number.MAX_SAFE_INTEGER,
      dailyLimit: 0,
      used24h,
      remaining24h: Number.MAX_SAFE_INTEGER,
      usesOwnBalance: false,
    };
  }
  if (role === 'manager') {
    return {
      unlimited: true,
      maxPerTransfer: policy.managerMaxDelta,
      dailyLimit: 0,
      used24h,
      remaining24h: policy.managerMaxDelta,
      usesOwnBalance: false,
    };
  }
  if (role === 'admin') {
    return {
      unlimited: true,
      maxPerTransfer: policy.adminMaxDelta,
      dailyLimit: 0,
      used24h,
      remaining24h: policy.adminMaxDelta,
      usesOwnBalance: false,
    };
  }
  if (role === 'bd') {
    return {
      unlimited: false,
      maxPerTransfer: policy.bdMaxPerTransfer,
      dailyLimit: policy.bdDailyLimit,
      used24h,
      remaining24h: Math.max(0, policy.bdDailyLimit - used24h),
      usesOwnBalance: false,
    };
  }
  if (role === 'agency') {
    return {
      unlimited: false,
      maxPerTransfer: policy.agencyMaxPerTransfer,
      dailyLimit: policy.agencyDailyLimit,
      used24h,
      remaining24h: Math.max(0, policy.agencyDailyLimit - used24h),
      usesOwnBalance: policy.agencyUsesOwnBalance,
    };
  }
  return {
    unlimited: false,
    maxPerTransfer: 0,
    dailyLimit: 0,
    used24h: 0,
    remaining24h: 0,
    usesOwnBalance: true,
  };
}

export function distributeCoinsWithPolicy(params: {
  actorId: string;
  targetId: string;
  delta?: number;
  setExactBalance?: number;
  reason: string;
}): { target: DbUserRow; actor: DbUserRow; appliedDelta: number; quota: CoinQuotaStatus } {
  const tx = db.transaction(() => {
    const actor = getUserById(params.actorId);
    const target = getUserById(params.targetId);
    if (!actor) throw new Error('Actor account not found.');
    if (!target) throw new Error('Target member not found.');

    const actorRole = normalizeRole(actor.role);
    const isOwner =
      typeof actor.email === 'string' && actor.email.trim().toLowerCase() === 'saabj7791@gmail.com';
    const targetRole = normalizeRole(target.role);
    const actorPerms = getUserEffectivePermissions(actor);
    const policy = getCoinPolicySettings();

    if (!isOwner && actorRole === 'coin_seller') {
      throw new Error('Coin Sellers can only credit coins through authorized Coin Package sales.');
    }

    let appliedDelta =
      typeof params.setExactBalance === 'number' && Number.isFinite(params.setExactBalance)
        ? Math.floor(params.setExactBalance) - target.coins
        : typeof params.delta === 'number' && Number.isFinite(params.delta)
          ? Math.floor(params.delta)
          : 0;

    if (typeof params.setExactBalance === 'number') {
      if (!isOwner) {
        throw new Error('Only Owner / Super Admin can set exact wallet balances.');
      }
      if (!Number.isFinite(params.setExactBalance) || params.setExactBalance < 0) {
        throw new Error('Balance must be a valid non-negative number.');
      }
      appliedDelta = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(params.setExactBalance)) - target.coins;
      if (appliedDelta === 0) {
        throw new Error('Target already has that exact balance.');
      }
    } else if (appliedDelta === 0) {
      throw new Error('Coin amount cannot be zero.');
    }

    if (isOwner) {
      // Owner / Super Admin can mint and send unlimited coins (even trillions) with zero deductions or limits.
      const clampedNext = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Number(target.coins || 0) + appliedDelta));
      appliedDelta = clampedNext - Number(target.coins || 0);
    } else if (actorRole === 'manager' || actorRole === 'admin') {
      if (!actorPerms.includes('adjust_user_coins')) {
        throw new Error('You do not have Treasury Coin Adjust permission.');
      }
      if (targetRole === 'super_admin' || (targetRole === 'admin' && target.id !== actor.id && actorRole === 'admin')) {
        throw new Error('Cannot modify Super Admin or peer Admin balances.');
      }
      if (target.id === actor.id) {
        throw new Error('Staff cannot modify their own coin balance directly.');
      }
      const cap = actorRole === 'manager' ? policy.managerMaxDelta : policy.adminMaxDelta;
      if (Math.abs(appliedDelta) > cap) {
        throw new Error(`Coin adjustment limit is ±${cap.toLocaleString()} coins.`);
      }
    } else if (actorRole === 'bd') {
      if (appliedDelta <= 0) {
        throw new Error('BD managers can only issue positive coin grants.');
      }
      if (!['agency', 'user'].includes(targetRole)) {
        throw new Error('BD managers can only distribute coins to Agency or Member accounts.');
      }
      if (target.bd_id && target.bd_id !== actor.id) {
        throw new Error('This account belongs to another BD network.');
      }
      if (appliedDelta > policy.bdMaxPerTransfer) {
        throw new Error(`BD single transfer limit is ${policy.bdMaxPerTransfer.toLocaleString()} coins.`);
      }
      const used24h = getActorDistribution24h(actor.id);
      if (used24h + appliedDelta > policy.bdDailyLimit) {
        const rem = Math.max(0, policy.bdDailyLimit - used24h);
        throw new Error(`BD 24h quota reached. Remaining today: ${rem.toLocaleString()} coins.`);
      }
    } else if (actorRole === 'agency') {
      if (appliedDelta <= 0) {
        throw new Error('Agencies can only issue positive host rewards.');
      }
      if (target.agency_id !== actor.id || targetRole !== 'user') {
        throw new Error('Agencies can only reward active Hosts in their own roster.');
      }
      if (appliedDelta > policy.agencyMaxPerTransfer) {
        throw new Error(`Agency per-host transfer limit is ${policy.agencyMaxPerTransfer.toLocaleString()} coins.`);
      }
      const used24h = getActorDistribution24h(actor.id);
      if (used24h + appliedDelta > policy.agencyDailyLimit) {
        const rem = Math.max(0, policy.agencyDailyLimit - used24h);
        throw new Error(`Agency 24h quota reached. Remaining today: ${rem.toLocaleString()} coins.`);
      }
      if (policy.agencyUsesOwnBalance && actor.coins < appliedDelta) {
        throw new Error('Insufficient Agency wallet coins for this host reward.');
      }
    } else {
      throw new Error('Insufficient privileges to distribute coins.');
    }

    const now = new Date().toISOString();
    const nextTargetCoins = Math.max(0, target.coins + appliedDelta);
    const actualApplied = nextTargetCoins - target.coins;

    db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(nextTargetCoins, target.id);

    const ledgerCategory: CoinLedgerCategory =
      actorRole === 'bd' || actorRole === 'agency' ? 'hierarchy' : 'treasury';

    db.prepare(
      'INSERT INTO coin_transactions (id, user_id, actor_id, actor_name, amount, reason, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      target.id,
      actor.id,
      actor.display_name,
      actualApplied,
      params.reason,
      ledgerCategory,
      now
    );

    if (actorRole === 'agency' && policy.agencyUsesOwnBalance && actualApplied > 0) {
      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(actualApplied, actor.id);
      db.prepare(
        'INSERT INTO coin_transactions (id, user_id, actor_id, actor_name, amount, reason, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        crypto.randomUUID(),
        actor.id,
        actor.id,
        actor.display_name,
        -actualApplied,
        `Agency Host Reward to @${target.username}`,
        'hierarchy',
        now
      );
    }

    const updatedTarget = getUserById(target.id)!;
    const updatedActor = getUserById(actor.id)!;
    const quota = getActorQuotaStatus(updatedActor);
    return { target: updatedTarget, actor: updatedActor, appliedDelta: actualApplied, quota };
  });

  return tx();
}

export function assignAgencyToBd(agencyUserId: string, bdId: string | null) {
  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET bd_id = ? WHERE id = ?').run(bdId, agencyUserId);
    // Keep all hosts under this agency aligned with the supervising BD
    db.prepare('UPDATE users SET bd_id = ? WHERE agency_id = ?').run(bdId, agencyUserId);
  });
  tx();
}

export function assignHostToAgency(hostUserId: string, agencyId: string | null) {
  const tx = db.transaction(() => {
    if (!agencyId) {
      db.prepare('UPDATE users SET agency_id = NULL, bd_id = NULL WHERE id = ?').run(hostUserId);
      return;
    }
    const agency = getUserById(agencyId);
    const bdId = agency?.bd_id ?? null;
    db.prepare('UPDATE users SET agency_id = ?, bd_id = ? WHERE id = ?').run(agencyId, bdId, hostUserId);
  });
  tx();
}

export function listBdManagers(): PublicUser[] {
  const rows = db
    .prepare("SELECT * FROM users WHERE role = 'bd' ORDER BY gifts_received_value DESC, created_at DESC")
    .all() as DbUserRow[];
  return rows.map(mapPublicUser);
}

export function listAgencies(bdId?: string): PublicUser[] {
  const rows = bdId
    ? (db
        .prepare("SELECT * FROM users WHERE role = 'agency' AND bd_id = ? ORDER BY gifts_received_value DESC, created_at DESC")
        .all(bdId) as DbUserRow[])
    : (db
        .prepare("SELECT * FROM users WHERE role = 'agency' ORDER BY gifts_received_value DESC, created_at DESC")
        .all() as DbUserRow[]);
  return rows.map(mapPublicUser);
}

export function listAllHostsForBd(bdId: string): PublicUser[] {
  const rows = db
    .prepare(
      `SELECT h.* FROM users h
       LEFT JOIN users a ON a.id = h.agency_id
       WHERE h.agency_id IS NOT NULL AND (h.bd_id = ? OR a.bd_id = ?)
       ORDER BY h.gifts_received_value DESC`
    )
    .all(bdId, bdId) as DbUserRow[];
  return rows.map(mapPublicUser);
}

export function listAllAssignedHosts(): PublicUser[] {
  const rows = db
    .prepare('SELECT * FROM users WHERE agency_id IS NOT NULL ORDER BY gifts_received_value DESC LIMIT 200')
    .all() as DbUserRow[];
  return rows.map(mapPublicUser);
}

export function getEconomy24hStats(): { minted24h: number; deducted24h: number } {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as minted24h,
         COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) as deducted24h
       FROM coin_transactions
       WHERE created_at >= ?`
    )
    .get(since) as { minted24h: number; deducted24h: number };
  return row;
}

export function listGlobalCoinLedger(params: {
  actor: DbUserRow;
  search?: string;
  category?: string;
  limit?: number;
}): GlobalCoinLedgerRecord[] {
  const limit = Math.max(10, Math.min(200, params.limit ?? 80));
  const actorRole = normalizeRole(params.actor.role);
  const search = (params.search ?? '').trim().toLowerCase();
  const cat = (params.category ?? 'all').trim().toLowerCase();

  let where = '1=1';
  const args: Array<string | number> = [];

  if (actorRole === 'bd') {
    where += ` AND (
      ct.actor_id = ?
      OR ct.user_id = ?
      OR u.bd_id = ?
      OR u.agency_id IN (SELECT id FROM users WHERE bd_id = ?)
    )`;
    args.push(params.actor.id, params.actor.id, params.actor.id, params.actor.id);
  } else if (actorRole === 'agency') {
    where += ` AND (ct.actor_id = ? OR ct.user_id = ? OR u.agency_id = ?)`;
    args.push(params.actor.id, params.actor.id, params.actor.id);
  }

  if (search) {
    const q = `%${search}%`;
    where += ` AND (LOWER(u.username) LIKE ? OR LOWER(u.display_name) LIKE ? OR LOWER(ct.reason) LIKE ? OR LOWER(COALESCE(ct.actor_name, '')) LIKE ?)`;
    args.push(q, q, q, q);
  }

  const rows = db
    .prepare(
      `SELECT
         ct.id,
         ct.user_id as userId,
         u.username,
         u.display_name as displayName,
         ct.actor_id as actorId,
         ct.actor_name as actorName,
         ct.amount,
         ct.reason,
         ct.category,
         ct.created_at as createdAt
       FROM coin_transactions ct
       JOIN users u ON u.id = ct.user_id
       WHERE ${where}
       ORDER BY ct.created_at DESC
       LIMIT ?`
    )
    .all(...args, limit) as Array<Omit<GlobalCoinLedgerRecord, 'category'> & { category: string }>;

  const mapped: GlobalCoinLedgerRecord[] = rows.map((r) => {
    const resolvedCat: CoinLedgerCategory =
      r.category && r.category !== 'other'
        ? (r.category as CoinLedgerCategory)
        : inferCoinCategory(r.reason);
    return {
      ...r,
      category: resolvedCat,
    };
  });

  if (cat && cat !== 'all') {
    return mapped.filter((m) => m.category === cat);
  }
  return mapped;
}

export const GREEDY_KING_SECTORS = [
  { id: 'crown', label: 'Imperial Crown', emoji: '👑', multiplier: 45, weight: 2 },
  { id: 'scepter', label: 'Royal Scepter', emoji: '🔱', multiplier: 25, weight: 4 },
  { id: 'ring', label: 'Diamond Ring', emoji: '💍', multiplier: 15, weight: 6 },
  { id: 'goblet', label: 'Gold Goblet', emoji: '🏆', multiplier: 10, weight: 10 },
  { id: 'fan', label: 'Royal Fan', emoji: '🪶', multiplier: 5, weight: 19 },
  { id: 'rose', label: 'Velvet Rose', emoji: '🌹', multiplier: 5, weight: 19 },
  { id: 'scroll', label: 'Royal Decree', emoji: '📜', multiplier: 5, weight: 20 },
  { id: 'gem', label: 'Amethyst Gem', emoji: '💎', multiplier: 5, weight: 20 },
] as const;

export const COLOR_CROWN_OPTIONS = ['gold', 'amethyst', 'ruby', 'emerald', 'sapphire', 'pearl'] as const;

export function playLucky77Round(params: {
  userId: string;
  bets: Partial<Record<'under' | 'lucky7' | 'over' | 'doubles', number>>;
}): {
  dice: [number, number];
  total: number;
  totalBet: number;
  payout: number;
  netProfit: number;
  winningChoices: string[];
  updatedUser: DbUserRow;
} {
  const choices = ['under', 'lucky7', 'over', 'doubles'] as const;
  const cleanBets: Record<'under' | 'lucky7' | 'over' | 'doubles', number> = {
    under: 0,
    lucky7: 0,
    over: 0,
    doubles: 0,
  };
  let totalBet = 0;
  for (const ch of choices) {
    const val = Math.floor(Number(params.bets?.[ch] ?? 0));
    if (Number.isFinite(val) && val > 0) {
      if (val < 1000 || val > 5000000) throw new Error('Each bet must be between 1,000 and 5,000,000 coins.');
      cleanBets[ch] = val;
      totalBet += val;
    }
  }
  if (totalBet <= 0) throw new Error('Place at least one chip on Under 7, Lucky 7, Over 7, or Doubles.');

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < totalBet) throw new Error('Insufficient Royal Coins.');

    const d1 = crypto.randomInt(1, 7);
    const d2 = crypto.randomInt(1, 7);
    const total = d1 + d2;
    let payout = 0;
    const winningChoices: string[] = [];

    if (total < 7) {
      winningChoices.push('under');
      payout += cleanBets.under * 2;
    } else if (total === 7) {
      winningChoices.push('lucky7');
      payout += cleanBets.lucky7 * 5;
    } else {
      winningChoices.push('over');
      payout += cleanBets.over * 2;
    }

    if (d1 === d2) {
      const mult = d1 === 6 ? 15 : 5;
      winningChoices.push(d1 === 6 ? 'doubles_77' : 'doubles');
      payout += cleanBets.doubles * mult;
    }

    const netProfit = payout - totalBet;
    const playXp = computeGameRoundXp({ won: false });
    awardUserCoins(user.id, -totalBet, `Lucky 77 Bet (${totalBet.toLocaleString()})`, { xp: playXp.idXp, gameXp: playXp.gameXp });
    if (payout > 0) {
      const winXp = computeGameRoundXp({ won: true, payout });
      awardUserCoins(user.id, payout, `Won Lucky 77 (${d1}+${d2}=${total})`, { xp: winXp.idXp, gameXp: winXp.gameXp, wins: 1 });
    }
    db.prepare(
      'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      'arena',
      'lucky_77',
      payout > 0 ? user.id : null,
      payout,
      `${user.display_name} rolled ${d1}+${d2}=${total} in Lucky 77${payout > 0 ? ` (+${payout.toLocaleString()} coins)` : ''}`,
      new Date().toISOString()
    );

    return {
      dice: [d1, d2] as [number, number],
      total,
      totalBet,
      payout,
      netProfit,
      winningChoices,
      updatedUser: getUserById(user.id)!,
    };
  });

  return tx();
}

export function playGreedyKingRound(params: {
  userId: string;
  bets: Record<string, number>;
}): {
  winningSectorIndex: number;
  winningSectorId: string;
  winningMultiplier: number;
  totalBet: number;
  payout: number;
  netProfit: number;
  updatedUser: DbUserRow;
} {
  const cleanBets: Record<string, number> = {};
  let totalBet = 0;
  for (const s of GREEDY_KING_SECTORS) {
    const val = Math.floor(Number(params.bets?.[s.id] ?? 0));
    if (Number.isFinite(val) && val > 0) {
      if (val < 1000 || val > 5000000) throw new Error('Each sector bet must be 1,000 to 5,000,000 coins.');
      cleanBets[s.id] = val;
      totalBet += val;
    }
  }
  if (totalBet <= 0) throw new Error('Place chips on at least one Royal Sector before spinning.');

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < totalBet) throw new Error('Insufficient Royal Coins.');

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
    const winSector = GREEDY_KING_SECTORS[winIdx];
    const payout = (cleanBets[winSector.id] || 0) * winSector.multiplier;
    const netProfit = payout - totalBet;

    const playXp = computeGameRoundXp({ won: false });
    awardUserCoins(user.id, -totalBet, `Greedy King Bet (${totalBet.toLocaleString()})`, { xp: playXp.idXp, gameXp: playXp.gameXp });
    if (payout > 0) {
      const winXp = computeGameRoundXp({ won: true, payout });
      awardUserCoins(user.id, payout, `Won Greedy King (${winSector.label} ${winSector.multiplier}x)`, {
        xp: winXp.idXp,
        gameXp: winXp.gameXp,
        wins: 1,
      });
    }

    db.prepare(
      'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      'arena',
      'greedy_king',
      payout > 0 ? user.id : null,
      payout,
      `${user.display_name} spun ${winSector.emoji} ${winSector.label} (${winSector.multiplier}x) in Greedy King`,
      new Date().toISOString()
    );

    return {
      winningSectorIndex: winIdx,
      winningSectorId: winSector.id,
      winningMultiplier: winSector.multiplier,
      totalBet,
      payout,
      netProfit,
      updatedUser: getUserById(user.id)!,
    };
  });

  return tx();
}

export function playColorCrownRound(params: {
  userId: string;
  bets: Record<string, number>;
}): {
  rolledColors: [string, string, string];
  totalBet: number;
  payout: number;
  netProfit: number;
  updatedUser: DbUserRow;
} {
  const cleanBets: Record<string, number> = {};
  let totalBet = 0;
  for (const col of COLOR_CROWN_OPTIONS) {
    const val = Math.floor(Number(params.bets?.[col] ?? 0));
    if (Number.isFinite(val) && val > 0) {
      if (val < 1000 || val > 5000000) throw new Error('Each color bet must be 1,000 to 5,000,000 coins.');
      cleanBets[col] = val;
      totalBet += val;
    }
  }
  if (totalBet <= 0) throw new Error('Place chips on one or more gem colors first.');

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    if (user.is_banned) throw new Error('Account is suspended.');
    if (user.coins < totalBet) throw new Error('Insufficient Royal Coins.');

    const rolledColors: [string, string, string] = [
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
      COLOR_CROWN_OPTIONS[crypto.randomInt(0, COLOR_CROWN_OPTIONS.length)],
    ];

    let payout = 0;
    for (const col of COLOR_CROWN_OPTIONS) {
      const bet = cleanBets[col] || 0;
      if (bet <= 0) continue;
      const matches = rolledColors.filter((r) => r === col).length;
      if (matches === 1) payout += bet * 2;
      else if (matches === 2) payout += bet * 4;
      else if (matches === 3) payout += bet * 10;
    }

    const netProfit = payout - totalBet;
    const playXp = computeGameRoundXp({ won: false });
    awardUserCoins(user.id, -totalBet, `Color Crown Party Bet (${totalBet.toLocaleString()})`, { xp: playXp.idXp, gameXp: playXp.gameXp });
    if (payout > 0) {
      const winXp = computeGameRoundXp({ won: true, payout });
      awardUserCoins(user.id, payout, `Won Color Crown Party (${rolledColors.join('/')})`, { xp: winXp.idXp, gameXp: winXp.gameXp, wins: 1 });
    }

    db.prepare(
      'INSERT INTO game_matches (id, room_id, game_type, winner_id, reward_coins, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      'arena',
      'color_crown',
      payout > 0 ? user.id : null,
      payout,
      `${user.display_name} spun [${rolledColors.join(', ')}] in Color Crown Party`,
      new Date().toISOString()
    );

    return {
      rolledColors,
      totalBet,
      payout,
      netProfit,
      updatedUser: getUserById(user.id)!,
    };
  });

  return tx();
}

export function getGameLeaderboard(gameId?: string, limit = 20): {
  leaders: GameLeaderboardEntry[];
  recentMatches: GameRecentMatchRecord[];
} {
  const safeLimit = Math.max(5, Math.min(50, limit));
  const cleanGame = gameId && gameId !== 'all' ? gameId.trim() : null;

  const leaders = cleanGame
    ? (db
        .prepare(
          `SELECT
             u.id as userId,
             u.username,
             u.display_name as displayName,
             u.avatar_url as avatarUrl,
             COUNT(gm.id) as wins,
             COALESCE(SUM(gm.reward_coins), 0) as totalCoinsWon,
             u.xp
           FROM game_matches gm
           JOIN users u ON u.id = gm.winner_id
           WHERE gm.game_type = ? AND gm.winner_id IS NOT NULL AND u.is_banned = 0
           GROUP BY u.id
           ORDER BY totalCoinsWon DESC, wins DESC
           LIMIT ?`
        )
        .all(cleanGame, safeLimit) as GameLeaderboardEntry[])
    : (db
        .prepare(
          `SELECT
             u.id as userId,
             u.username,
             u.display_name as displayName,
             u.avatar_url as avatarUrl,
             u.wins as wins,
             COALESCE((SELECT SUM(gm.reward_coins) FROM game_matches gm WHERE gm.winner_id = u.id), 0) as totalCoinsWon,
             u.xp
           FROM users u
           WHERE u.is_banned = 0 AND u.wins > 0
           ORDER BY u.wins DESC, totalCoinsWon DESC, u.xp DESC
           LIMIT ?`
        )
        .all(safeLimit) as GameLeaderboardEntry[]);

  const recentMatches = cleanGame
    ? (db
        .prepare(
          `SELECT
             id,
             game_type as gameType,
             winner_id as winnerId,
             reward_coins as rewardCoins,
             summary,
             created_at as createdAt
           FROM game_matches
           WHERE game_type = ?
           ORDER BY created_at DESC
           LIMIT 20`
        )
        .all(cleanGame) as GameRecentMatchRecord[])
    : (db
        .prepare(
          `SELECT
             id,
             game_type as gameType,
             winner_id as winnerId,
             reward_coins as rewardCoins,
             summary,
             created_at as createdAt
           FROM game_matches
           ORDER BY created_at DESC
           LIMIT 20`
        )
        .all() as GameRecentMatchRecord[]);

  return {
    leaders: leaders.map((l) => ({ ...l, avatarUrl: l.avatarUrl || AVATAR_OPTIONS[0].url })),
    recentMatches,
  };
}

// ==========================================
// Dual Coin Wallet & Coin Exchange Engine
// ==========================================

export function sanitizeCoinExchangeSettings(raw: Partial<CoinExchangeSettings> | null | undefined): CoinExchangeSettings {
  const rateFromRaw = Number(raw?.rateFromCoins);
  const rateToRaw = Number(raw?.rateToExchangeCoins);
  const minRaw = Number(raw?.minExchangeAmount);
  const rateFromCoins =
    Number.isFinite(rateFromRaw) && rateFromRaw >= 1
      ? Math.min(1_000_000_000, Math.floor(rateFromRaw))
      : DEFAULT_COIN_EXCHANGE_SETTINGS.rateFromCoins;
  const rateToExchangeCoins =
    Number.isFinite(rateToRaw) && rateToRaw >= 1
      ? Math.min(1_000_000_000, Math.floor(rateToRaw))
      : DEFAULT_COIN_EXCHANGE_SETTINGS.rateToExchangeCoins;
  const migratedRateToExchangeCoins =
    rateFromCoins === 1_000_000 && rateToExchangeCoins === 5_000_000
      ? DEFAULT_COIN_EXCHANGE_SETTINGS.rateToExchangeCoins
      : rateToExchangeCoins;
  const minExchangeAmount =
    Number.isFinite(minRaw) && minRaw >= 1
      ? Math.min(100_000_000, Math.floor(minRaw))
      : DEFAULT_COIN_EXCHANGE_SETTINGS.minExchangeAmount;
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_COIN_EXCHANGE_SETTINGS.enabled,
    rateFromCoins,
    rateToExchangeCoins: migratedRateToExchangeCoins,
    minExchangeAmount,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : DEFAULT_COIN_EXCHANGE_SETTINGS.updatedAt,
    updatedBy: typeof raw?.updatedBy === 'string' && raw.updatedBy.trim() ? raw.updatedBy.trim() : DEFAULT_COIN_EXCHANGE_SETTINGS.updatedBy,
  };
}

export function getCoinExchangeSettings(): CoinExchangeSettings {
  const raw = getAppSetting('coin_exchange_settings');
  if (!raw) return { ...DEFAULT_COIN_EXCHANGE_SETTINGS };
  try {
    return sanitizeCoinExchangeSettings(JSON.parse(raw) as Partial<CoinExchangeSettings>);
  } catch {
    return { ...DEFAULT_COIN_EXCHANGE_SETTINGS };
  }
}

export function saveCoinExchangeSettings(
  patch: Partial<CoinExchangeSettings>,
  actorName: string
): CoinExchangeSettings {
  const current = getCoinExchangeSettings();
  const next = sanitizeCoinExchangeSettings({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName || current.updatedBy,
  });
  setAppSetting('coin_exchange_settings', JSON.stringify(next));
  return next;
}

export function listUserCoinExchanges(userId: string, limit = 50): CoinExchangeRecord[] {
  const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
  return db
    .prepare(
      `SELECT
         id,
         user_id as userId,
         idempotency_key as idempotencyKey,
         source_amount as sourceAmount,
         received_amount as receivedAmount,
         rate_from as rateFrom,
         rate_to as rateTo,
         own_coins_after as ownCoinsAfter,
         exchange_coins_after as exchangeCoinsAfter,
         created_at as createdAt
       FROM coin_exchanges
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, safeLimit) as CoinExchangeRecord[];
}

export function listAllCoinExchangesAdmin(limit = 100): AdminCoinExchangeLedgerRecord[] {
  const safeLimit = Math.min(300, Math.max(1, Math.floor(limit)));
  return db
    .prepare(
      `SELECT
         ce.id,
         ce.user_id as userId,
         COALESCE(u.username, 'unknown') as username,
         COALESCE(u.display_name, 'Member') as displayName,
         ce.idempotency_key as idempotencyKey,
         ce.source_amount as sourceAmount,
         ce.received_amount as receivedAmount,
         ce.rate_from as rateFrom,
         ce.rate_to as rateTo,
         ce.own_coins_after as ownCoinsAfter,
         ce.exchange_coins_after as exchangeCoinsAfter,
         ce.created_at as createdAt
       FROM coin_exchanges ce
       LEFT JOIN users u ON u.id = ce.user_id
       ORDER BY ce.created_at DESC
       LIMIT ?`
    )
    .all(safeLimit) as AdminCoinExchangeLedgerRecord[];
}

export function getCoinExchangeGlobalStats(): {
  totalExchanges: number;
  totalSourceCoins: number;
  totalExchangeCoinsIssued: number;
} {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) as totalExchanges,
         COALESCE(SUM(source_amount), 0) as totalSourceCoins,
         COALESCE(SUM(received_amount), 0) as totalExchangeCoinsIssued
       FROM coin_exchanges`
    )
    .get() as { totalExchanges: number; totalSourceCoins: number; totalExchangeCoinsIssued: number } | undefined;
  return {
    totalExchanges: Number(row?.totalExchanges || 0),
    totalSourceCoins: Number(row?.totalSourceCoins || 0),
    totalExchangeCoinsIssued: Number(row?.totalExchangeCoinsIssued || 0),
  };
}

export function executeAtomicCoinExchange(params: {
  userId: string;
  amount: number;
  idempotencyKey: string;
}): { user: DbUserRow; record: CoinExchangeRecord; duplicate: boolean } {
  const cleanKey = (params.idempotencyKey || '').trim().slice(0, 128);
  if (cleanKey.length < 8) {
    throw new Error('Missing valid exchange transaction key.');
  }
  const cleanAmount = Math.floor(Number(params.amount));
  if (!Number.isSafeInteger(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Enter a valid positive amount of Exchange Coins to exchange.');
  }

  const runTx = db.transaction((): { user: DbUserRow; record: CoinExchangeRecord; duplicate: boolean } => {
    // 1. Idempotency / duplicate transaction guard
    const existingByKey = db
      .prepare(
        `SELECT
           id,
           user_id as userId,
           idempotency_key as idempotencyKey,
           source_amount as sourceAmount,
           received_amount as receivedAmount,
           rate_from as rateFrom,
           rate_to as rateTo,
           own_coins_after as ownCoinsAfter,
           exchange_coins_after as exchangeCoinsAfter,
           created_at as createdAt
         FROM coin_exchanges
         WHERE idempotency_key = ?`
      )
      .get(cleanKey) as CoinExchangeRecord | undefined;

    if (existingByKey) {
      if (existingByKey.userId !== params.userId) {
        throw new Error('Unauthorized duplicate transaction key.');
      }
      const userNow = getUserById(params.userId);
      if (!userNow) throw new Error('Account not found.');
      return { user: userNow, record: existingByKey, duplicate: true };
    }

    // 2. Check Admin Exchange Settings and calculate the configured rate server-side
    const settings = getCoinExchangeSettings();
    if (!settings.enabled) {
      throw new Error('Coin exchange is currently disabled by the Admin.');
    }
    if (cleanAmount < settings.minExchangeAmount) {
      throw new Error(
        `Minimum exchange amount is ${settings.minExchangeAmount.toLocaleString()} Exchange Coins.`
      );
    }

    const receivedAmount = calculateExchangeReceiveAmount(
      cleanAmount,
      settings.rateFromCoins,
      settings.rateToExchangeCoins
    );
    if (!Number.isSafeInteger(receivedAmount) || receivedAmount <= 0) {
      throw new Error('Amount is too small to yield at least 1 Coin at the current exchange rate.');
    }

    // 3. Atomic balance update: deduct exchange coins and credit My Own Coins
    const info = db
      .prepare(
        `UPDATE users
         SET exchange_coins = COALESCE(exchange_coins, 0) - ?, coins = coins + ?
         WHERE id = ? AND COALESCE(exchange_coins, 0) >= ? AND is_banned = 0`
      )
      .run(cleanAmount, receivedAmount, params.userId, cleanAmount);

    if (info.changes === 0) {
      const checkUser = getUserById(params.userId);
      if (!checkUser) throw new Error('Account not found.');
      if (checkUser.is_banned) throw new Error('Account is suspended.');
      throw new Error(
        `Insufficient Exchange Coins balance (Available: ${Math.max(0, Number(checkUser.exchange_coins) || 0).toLocaleString()}).`
      );
    }

    const updatedUser = getUserById(params.userId)!;
    const ownAfter = Math.max(0, Number(updatedUser.coins) || 0);
    const exchAfter = Math.max(0, Number(updatedUser.exchange_coins) || 0);
    const nowIso = new Date().toISOString();
    const recordId = `exch_${crypto.randomUUID()}`;

    db.prepare(
      `INSERT INTO coin_exchanges (
         id, user_id, idempotency_key, source_amount, received_amount,
         rate_from, rate_to, own_coins_after, exchange_coins_after, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      recordId,
      params.userId,
      cleanKey,
      cleanAmount,
      receivedAmount,
      settings.rateFromCoins,
      settings.rateToExchangeCoins,
      ownAfter,
      exchAfter,
      nowIso
    );

    db.prepare(
      `INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'treasury', ?)`
    ).run(
      crypto.randomUUID(),
      params.userId,
      receivedAmount,
      `Coin Exchange (${settings.rateFromCoins.toLocaleString()} → ${settings.rateToExchangeCoins.toLocaleString()}): ${cleanAmount.toLocaleString()} Exchange Coins → +${receivedAmount.toLocaleString()} My Own Coins`,
      params.userId,
      updatedUser.display_name,
      nowIso
    );

    return {
      user: updatedUser,
      record: {
        id: recordId,
        userId: params.userId,
        idempotencyKey: cleanKey,
        sourceAmount: cleanAmount,
        receivedAmount,
        rateFrom: settings.rateFromCoins,
        rateTo: settings.rateToExchangeCoins,
        ownCoinsAfter: ownAfter,
        exchangeCoinsAfter: exchAfter,
        createdAt: nowIso,
      },
      duplicate: false,
    };
  });

  return runTx();
}

export function listHostDiamondExchanges(userId: string, limit = 50): HostDiamondExchangeRecord[] {
  const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
  return db
    .prepare(
      `SELECT
         id,
         user_id as userId,
         idempotency_key as idempotencyKey,
         diamonds_spent as diamondsSpent,
         coins_received as coinsReceived,
         rate_pct as ratePct,
         diamonds_after as diamondsAfter,
         coins_after as coinsAfter,
         created_at as createdAt
       FROM host_diamond_exchanges
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, safeLimit) as HostDiamondExchangeRecord[];
}

export function executeHostDiamondExchange(params: {
  userId: string;
  diamondsAmount: number;
  idempotencyKey: string;
}): { user: DbUserRow; record: HostDiamondExchangeRecord; duplicate: boolean } {
  const cleanKey = (params.idempotencyKey || '').trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(cleanKey)) {
    throw new Error('Invalid exchange transaction key.');
  }
  const amount = Math.floor(Number(params.diamondsAmount));
  if (!Number.isSafeInteger(amount) || amount < 2) {
    throw new Error('Enter at least 2 diamonds to exchange at the 50% rate.');
  }

  const runTx = db.transaction(() => {
    const existing = db
      .prepare(
        `SELECT
           id,
           user_id as userId,
           idempotency_key as idempotencyKey,
           diamonds_spent as diamondsSpent,
           coins_received as coinsReceived,
           rate_pct as ratePct,
           diamonds_after as diamondsAfter,
           coins_after as coinsAfter,
           created_at as createdAt
         FROM host_diamond_exchanges
         WHERE idempotency_key = ?`
      )
      .get(cleanKey) as HostDiamondExchangeRecord | undefined;

    if (existing) {
      if (existing.userId !== params.userId) {
        throw new Error('Unauthorized duplicate exchange key.');
      }
      return {
        user: getUserById(params.userId)!,
        record: existing,
        duplicate: true,
      };
    }

    const coinsReceived = calculateFixedHalfExchange(amount);
    if (!Number.isSafeInteger(coinsReceived) || coinsReceived <= 0) {
      throw new Error('Amount is too small to convert at 50%.');
    }

    const info = db
      .prepare(
        `UPDATE users
         SET diamonds = COALESCE(diamonds, 0) - ?, coins = coins + ?
         WHERE id = ? AND COALESCE(diamonds, 0) >= ? AND is_banned = 0`
      )
      .run(amount, coinsReceived, params.userId, amount);

    if (info.changes === 0) {
      const checkUser = getUserById(params.userId);
      if (!checkUser) throw new Error('Account not found.');
      if (checkUser.is_banned) throw new Error('Account is suspended.');
      throw new Error(
        `Insufficient Diamonds balance (Available: ${Math.max(0, Number(checkUser.diamonds || 0)).toLocaleString()}).`
      );
    }

    const updated = getUserById(params.userId)!;
    const nowIso = new Date().toISOString();
    const recordId = `hdx_${crypto.randomUUID()}`;
    const diamondsAfter = Math.max(0, Number(updated.diamonds || 0));
    const coinsAfter = Math.max(0, Number(updated.coins || 0));

    db.prepare(
      `INSERT INTO host_diamond_exchanges (
         id, user_id, idempotency_key, diamonds_spent, coins_received,
         rate_pct, diamonds_after, coins_after, created_at
       ) VALUES (?, ?, ?, ?, ?, 50, ?, ?, ?)`
    ).run(recordId, params.userId, cleanKey, amount, coinsReceived, diamondsAfter, coinsAfter, nowIso);

    db.prepare(
      `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
       VALUES (?, ?, NULL, 'exchange_converted', ?, ?, ?, ?)`
    ).run(
      `dtx_${crypto.randomUUID()}`,
      params.userId,
      -amount,
      `Exchanged ${amount.toLocaleString()} diamonds → +${coinsReceived.toLocaleString()} coins (50% rate)`,
      recordId,
      nowIso
    );

    db.prepare(
      `INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'treasury', ?)`
    ).run(
      crypto.randomUUID(),
      params.userId,
      coinsReceived,
      `Diamond Exchange (50%): ${amount.toLocaleString()} 💎 → +${coinsReceived.toLocaleString()} Coins`,
      params.userId,
      updated.display_name,
      nowIso
    );

    return {
      user: updated,
      record: {
        id: recordId,
        userId: params.userId,
        idempotencyKey: cleanKey,
        diamondsSpent: amount,
        coinsReceived,
        ratePct: 50,
        diamondsAfter,
        coinsAfter,
        createdAt: nowIso,
      },
      duplicate: false,
    };
  });

  return runTx();
}

export function getUserGiftInventory(userId: string): UserGiftInventoryItem[] {
  return db
    .prepare(
      `SELECT
         id,
         user_id as userId,
         gift_id as giftId,
         gift_name as giftName,
         category,
         unit_cost as unitCost,
         emoji,
         media_type as mediaType,
         video_url as videoUrl,
         thumbnail_url as thumbnailUrl,
         quantity,
         updated_at as updatedAt
       FROM user_gift_inventory
       WHERE user_id = ? AND quantity > 0
       ORDER BY updated_at DESC`
    )
    .all(userId) as UserGiftInventoryItem[];
}

export function purchaseGiftToInventory(params: {
  userId: string;
  gift: GiftItem;
  quantity: number;
}): { user: DbUserRow; item: UserGiftInventoryItem; totalCost: number } {
  const qty = Math.max(1, Math.min(999, Math.floor(params.quantity)));
  const unitCost = Math.floor(params.gift.cost);
  const totalCost = unitCost * qty;
  if (!Number.isSafeInteger(totalCost) || totalCost <= 0) {
    throw new Error('Invalid gift purchase total.');
  }

  const runTx = db.transaction(() => {
    const debit = db
      .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ? AND is_banned = 0')
      .run(totalCost, params.userId, totalCost);
    if (debit.changes === 0) {
      const u = getUserById(params.userId);
      if (!u) throw new Error('Account not found.');
      if (u.is_banned) throw new Error('Account is suspended.');
      throw new Error(`Insufficient My Own Coins (Need ${totalCost.toLocaleString()}).`);
    }

    const nowIso = new Date().toISOString();
    const existing = db
      .prepare('SELECT id FROM user_gift_inventory WHERE user_id = ? AND gift_id = ?')
      .get(params.userId, params.gift.id) as { id: string } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE user_gift_inventory
         SET quantity = quantity + ?, gift_name = ?, unit_cost = ?, category = ?, emoji = ?,
             media_type = ?, video_url = COALESCE(?, video_url), thumbnail_url = COALESCE(?, thumbnail_url),
             updated_at = ?
         WHERE id = ?`
      ).run(
        qty,
        params.gift.name,
        unitCost,
        params.gift.category,
        params.gift.emoji || '🎁',
        params.gift.mediaType || 'emoji',
        params.gift.videoUrl || null,
        params.gift.thumbnailUrl || null,
        nowIso,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO user_gift_inventory (
           id, user_id, gift_id, gift_name, category, unit_cost, emoji, media_type, video_url, thumbnail_url, quantity, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `ugi_${crypto.randomUUID()}`,
        params.userId,
        params.gift.id,
        params.gift.name,
        params.gift.category,
        unitCost,
        params.gift.emoji || '🎁',
        params.gift.mediaType || 'emoji',
        params.gift.videoUrl || null,
        params.gift.thumbnailUrl || null,
        qty,
        nowIso
      );
    }

    const u = getUserById(params.userId)!;
    db.prepare(
      `INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'shop', ?)`
    ).run(
      crypto.randomUUID(),
      params.userId,
      -totalCost,
      `Purchased ${qty}× ${params.gift.name} to Gift Bag`,
      params.userId,
      u.display_name,
      nowIso
    );

    const item = db
      .prepare(
        `SELECT
           id, user_id as userId, gift_id as giftId, gift_name as giftName, category,
           unit_cost as unitCost, emoji, media_type as mediaType, video_url as videoUrl,
           thumbnail_url as thumbnailUrl, quantity, updated_at as updatedAt
         FROM user_gift_inventory
         WHERE user_id = ? AND gift_id = ?`
      )
      .get(params.userId, params.gift.id) as UserGiftInventoryItem;

    return { user: u, item, totalCost };
  });

  return runTx();
}

// ==========================================
// Host Center, Diamonds, Team, Bank & Rewards
// ==========================================

const VALID_HOST_STATUSES = new Set<HostStatus>(['member', 'host', 'agent', 'agency_owner']);
const VALID_BANK_METHODS = new Set<BankMethodType>(['bank', 'jazzcash', 'easypaisa', 'wise', 'usdt']);

export function normalizeHostStatus(
  rawStatus?: string | null,
  role?: string | null,
  agencyId?: string | null
): HostStatus {
  if (rawStatus && VALID_HOST_STATUSES.has(rawStatus as HostStatus)) {
    if (rawStatus === 'member' && role === 'agency') return 'agency_owner';
    return rawStatus as HostStatus;
  }
  if (role === 'agency') return 'agency_owner';
  if (agencyId) return 'host';
  return 'member';
}

export function generateUniqueHostId(): string {
  for (let i = 0; i < 30; i += 1) {
    const num = 100_000 + crypto.randomInt(0, 899_999);
    const candidate = `HJ-${num}`;
    const exists = db.prepare('SELECT 1 FROM users WHERE host_id = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `HJ-${Date.now().toString().slice(-6)}`;
}

export function ensureUserHasHostId(userId: string): string {
  const user = getUserById(userId);
  if (!user) throw new Error('Account not found.');
  if (user.host_id && user.host_id.trim()) return user.host_id.trim();
  const generated = generateUniqueHostId();
  db.prepare('UPDATE users SET host_id = ? WHERE id = ?').run(generated, userId);
  return generated;
}

function sanitizeHostRewardTaskList(
  raw: unknown,
  period: 'daily' | 'weekly',
  fallback: HostRewardTaskConfig[]
): HostRewardTaskConfig[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned = raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const id =
        typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{2,48}$/.test(obj.id.trim())
          ? obj.id.trim()
          : `${period}_task_${idx + 1}`;
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 60) : '';
      const description = typeof obj.description === 'string' ? obj.description.trim().slice(0, 140) : '';
      const targetDiamonds = Math.max(100, Math.min(1_000_000_000, Math.floor(Number(obj.targetDiamonds) || 1000)));
      const rewardDiamonds = Math.max(10, Math.min(100_000_000, Math.floor(Number(obj.rewardDiamonds) || 100)));
      if (!title) return null;
      return {
        id,
        period,
        title,
        description: description || `Earn ${targetDiamonds.toLocaleString()} diamonds`,
        targetDiamonds,
        rewardDiamonds,
        enabled: obj.enabled !== false,
      } satisfies HostRewardTaskConfig;
    })
    .filter((x): x is HostRewardTaskConfig => Boolean(x));
  return cleaned.length > 0 ? cleaned.slice(0, 12) : fallback;
}

export function getHostCenterSettings(): HostCenterSettings {
  const raw = getAppSetting('host_center_settings');
  if (!raw) {
    return {
      ...DEFAULT_HOST_CENTER_SETTINGS,
      dailyTasks: DEFAULT_HOST_CENTER_SETTINGS.dailyTasks.map((t) => ({ ...t })),
      weeklyTasks: DEFAULT_HOST_CENTER_SETTINGS.weeklyTasks.map((t) => ({ ...t })),
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<HostCenterSettings>;
    return {
      hostDiamondSharePct: Math.min(
        100,
        Math.max(1, Number(parsed.hostDiamondSharePct ?? DEFAULT_HOST_CENTER_SETTINGS.hostDiamondSharePct))
      ),
      agentCommissionPct: Math.min(
        50,
        Math.max(0, Number(parsed.agentCommissionPct ?? DEFAULT_HOST_CENTER_SETTINGS.agentCommissionPct))
      ),
      minWithdrawalDiamonds: Math.min(
        100_000_000,
        Math.max(100, Math.floor(Number(parsed.minWithdrawalDiamonds ?? DEFAULT_HOST_CENTER_SETTINGS.minWithdrawalDiamonds)))
      ),
      diamondsPerUsd: Math.min(
        10_000_000,
        Math.max(100, Math.floor(Number(parsed.diamondsPerUsd ?? DEFAULT_HOST_CENTER_SETTINGS.diamondsPerUsd)))
      ),
      dailyTasks: sanitizeHostRewardTaskList(parsed.dailyTasks, 'daily', DEFAULT_HOST_CENTER_SETTINGS.dailyTasks),
      weeklyTasks: sanitizeHostRewardTaskList(parsed.weeklyTasks, 'weekly', DEFAULT_HOST_CENTER_SETTINGS.weeklyTasks),
      updatedAt: typeof parsed.updatedAt === 'string' && parsed.updatedAt ? parsed.updatedAt : new Date().toISOString(),
      updatedBy: typeof parsed.updatedBy === 'string' && parsed.updatedBy ? parsed.updatedBy : 'Owner',
    };
  } catch {
    return {
      ...DEFAULT_HOST_CENTER_SETTINGS,
      dailyTasks: DEFAULT_HOST_CENTER_SETTINGS.dailyTasks.map((t) => ({ ...t })),
      weeklyTasks: DEFAULT_HOST_CENTER_SETTINGS.weeklyTasks.map((t) => ({ ...t })),
      updatedAt: new Date().toISOString(),
    };
  }
}

export function saveHostCenterSettings(
  patch: Partial<Omit<HostCenterSettings, 'updatedAt' | 'updatedBy'>>,
  actorName: string
): HostCenterSettings {
  const current = getHostCenterSettings();
  const next: HostCenterSettings = {
    hostDiamondSharePct:
      patch.hostDiamondSharePct !== undefined
        ? Math.min(100, Math.max(1, Number(patch.hostDiamondSharePct)))
        : current.hostDiamondSharePct,
    agentCommissionPct:
      patch.agentCommissionPct !== undefined
        ? Math.min(50, Math.max(0, Number(patch.agentCommissionPct)))
        : current.agentCommissionPct,
    minWithdrawalDiamonds:
      patch.minWithdrawalDiamonds !== undefined
        ? Math.min(100_000_000, Math.max(100, Math.floor(Number(patch.minWithdrawalDiamonds))))
        : current.minWithdrawalDiamonds,
    diamondsPerUsd:
      patch.diamondsPerUsd !== undefined
        ? Math.min(10_000_000, Math.max(100, Math.floor(Number(patch.diamondsPerUsd))))
        : current.diamondsPerUsd,
    dailyTasks:
      patch.dailyTasks !== undefined
        ? sanitizeHostRewardTaskList(patch.dailyTasks, 'daily', current.dailyTasks)
        : current.dailyTasks,
    weeklyTasks:
      patch.weeklyTasks !== undefined
        ? sanitizeHostRewardTaskList(patch.weeklyTasks, 'weekly', current.weeklyTasks)
        : current.weeklyTasks,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName || current.updatedBy,
  };
  setAppSetting('host_center_settings', JSON.stringify(next));
  return next;
}

function getPeriodBoundaries(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const todayStart = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));

  const dayOfWeek = now.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (dayOfWeek + 6) % 7;
  const weekStart = new Date(Date.UTC(y, m, d - diffToMon, 0, 0, 0, 0));
  const monthStart = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));

  // ISO week number for period key
  const thursday = new Date(Date.UTC(y, m, d + 4 - (dayOfWeek || 7)));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);

  return {
    todayIso: todayStart.toISOString(),
    weekIso: weekStart.toISOString(),
    monthIso: monthStart.toISOString(),
    dailyKey: todayStart.toISOString().slice(0, 10),
    weeklyKey: `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
  };
}

export function getHostIncomeByPeriod(userId: string): Record<HostIncomePeriod, HostIncomeBreakdown> {
  const bounds = getPeriodBoundaries();
  const compute = (period: HostIncomePeriod, sinceIso: string | null): HostIncomeBreakdown => {
    const whereSince = sinceIso ? 'AND created_at >= ?' : '';
    const args: unknown[] = sinceIso ? [userId, sinceIso] : [userId];
    const row = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN tx_type IN ('gift_received', 'host_commission') AND amount > 0 THEN amount ELSE 0 END), 0) as hostIncome,
           COALESCE(SUM(CASE WHEN tx_type = 'agent_commission' AND amount > 0 THEN amount ELSE 0 END), 0) as agentIncome,
           COALESCE(SUM(CASE WHEN tx_type IN ('reward_daily', 'reward_weekly') AND amount > 0 THEN amount ELSE 0 END), 0) as rewardIncome,
           COALESCE(SUM(CASE WHEN tx_type = 'gift_received' AND amount > 0 THEN 1 ELSE 0 END), 0) as giftsCount
         FROM diamond_transactions
         WHERE user_id = ? ${whereSince}`
      )
      .get(...args) as {
        hostIncome: number;
        agentIncome: number;
        rewardIncome: number;
        giftsCount: number;
      };
    const hostIncome = Number(row?.hostIncome || 0);
    const agentIncome = Number(row?.agentIncome || 0);
    const rewardIncome = Number(row?.rewardIncome || 0);
    return {
      period,
      totalIncome: hostIncome + agentIncome + rewardIncome,
      hostIncome,
      agentIncome,
      rewardIncome,
      giftsCount: Number(row?.giftsCount || 0),
    };
  };

  return {
    today: compute('today', bounds.todayIso),
    week: compute('week', bounds.weekIso),
    month: compute('month', bounds.monthIso),
    all: compute('all', null),
  };
}

export function updateHostCenterProfile(
  userId: string,
  params: { agencyName?: string | null }
): DbUserRow {
  const user = getUserById(userId);
  if (!user) throw new Error('Account not found.');
  ensureUserHasHostId(userId);
  if (params.agencyName !== undefined) {
    const cleaned = (params.agencyName || '').trim().slice(0, 48);
    db.prepare('UPDATE users SET agency_name = ? WHERE id = ?').run(cleaned || null, userId);
  }
  return getUserById(userId)!;
}

function mapWithdrawalRow(r: {
  id: string;
  user_id: string;
  username?: string;
  display_name?: string;
  host_id?: string | null;
  bank_account_id: string;
  bank_snapshot_json: string;
  diamonds_amount: number;
  payout_label: string;
  idempotency_key: string;
  status: string;
  admin_note: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}): HostWithdrawalRecord {
  let snapshot = {
    bankName: 'Bank Account',
    accountTitle: '',
    accountNumber: '',
    ibanOrRouting: '',
    country: '',
    methodType: 'bank',
  };
  try {
    snapshot = { ...snapshot, ...(JSON.parse(r.bank_snapshot_json) as Record<string, string>) };
  } catch {
    // fallback
  }
  return {
    id: r.id,
    userId: r.user_id,
    username: r.username,
    displayName: r.display_name,
    hostId: r.host_id ?? null,
    bankAccountId: r.bank_account_id,
    bankSnapshot: snapshot,
    diamondsAmount: Number(r.diamonds_amount || 0),
    payoutLabel: r.payout_label,
    idempotencyKey: r.idempotency_key,
    status: r.status === 'approved' ? 'approved' : r.status === 'rejected' ? 'rejected' : 'pending',
    adminNote: r.admin_note,
    reviewedByName: r.reviewed_by_name,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  };
}

export function getHostCenterDashboard(userId: string): HostCenterDashboardResponse {
  ensureUserHasHostId(userId);
  const user = getUserById(userId);
  if (!user) throw new Error('Account not found.');

  const settings = getHostCenterSettings();
  const bounds = getPeriodBoundaries();
  const incomeByPeriod = getHostIncomeByPeriod(userId);

  const supervisor = user.agency_id ? getUserById(user.agency_id) : undefined;
  const effectiveStatus = normalizeHostStatus(user.host_status, user.role, user.agency_id);

  const earnedRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as earned,
         COALESCE(SUM(CASE WHEN tx_type = 'gift_received' AND amount > 0 THEN amount ELSE 0 END), 0) as received
       FROM diamond_transactions WHERE user_id = ?`
    )
    .get(userId) as { earned: number; received: number };

  const pendingRow = db
    .prepare(`SELECT COALESCE(SUM(diamonds_amount), 0) as pending FROM host_withdrawals WHERE user_id = ? AND status = 'pending'`)
    .get(userId) as { pending: number };

  const diamondHistory = db
    .prepare(
      `SELECT
         dt.id,
         dt.user_id as userId,
         dt.source_user_id as sourceUserId,
         u.display_name as sourceDisplayName,
         dt.tx_type as txType,
         dt.amount,
         dt.description,
         dt.reference_id as referenceId,
         dt.created_at as createdAt
       FROM diamond_transactions dt
       LEFT JOIN users u ON u.id = dt.source_user_id
       WHERE dt.user_id = ?
       ORDER BY dt.created_at DESC
       LIMIT 80`
    )
    .all(userId) as DiamondTransactionRecord[];

  const teamRows = db
    .prepare(
      `SELECT
         u.id, u.username, u.display_name, u.avatar_url, u.host_id, u.host_status,
         u.role, u.commission_rate, u.diamonds, u.gifts_received_value, u.agency_id,
         COALESCE((SELECT SUM(amount) FROM diamond_transactions dt WHERE dt.user_id = u.id AND dt.amount > 0 AND dt.created_at >= ?), 0) as todayIncome,
         COALESCE((SELECT SUM(amount) FROM diamond_transactions dt WHERE dt.user_id = u.id AND dt.amount > 0 AND dt.created_at >= ?), 0) as monthIncome,
         COALESCE((SELECT SUM(amount) FROM diamond_transactions dt WHERE dt.user_id = u.id AND dt.amount > 0), 0) as allTimeIncome
       FROM users u
       WHERE u.agency_id = ? AND u.id != ? AND u.is_banned = 0
       ORDER BY allTimeIncome DESC, u.created_at DESC`
    )
    .all(bounds.todayIso, bounds.monthIso, userId, userId) as Array<{
      id: string;
      username: string;
      display_name: string;
      avatar_url: string;
      host_id: string | null;
      host_status: string | null;
      role: string;
      commission_rate: number | null;
      diamonds: number;
      gifts_received_value: number;
      agency_id: string | null;
      todayIncome: number;
      monthIncome: number;
      allTimeIncome: number;
    }>;

  const teamMembers: HostTeamMemberSummary[] = teamRows.map((m) => ({
    id: m.id,
    username: m.username,
    displayName: m.display_name,
    avatarUrl: m.avatar_url || AVATAR_OPTIONS[0].url,
    hostId: m.host_id || null,
    hostStatus: normalizeHostStatus(m.host_status, m.role, m.agency_id),
    commissionRate: Number(m.commission_rate ?? settings.agentCommissionPct),
    totalDiamonds: Math.max(0, Number(m.diamonds || 0)),
    todayIncome: Number(m.todayIncome || 0),
    monthIncome: Number(m.monthIncome || 0),
    allTimeIncome: Number(m.allTimeIncome || 0),
    giftsReceivedValue: Number(m.gifts_received_value || 0),
    agencyId: m.agency_id,
  }));

  const bankAccounts = (
    db
      .prepare(
        `SELECT
           id,
           user_id as userId,
           bank_name as bankName,
           account_title as accountTitle,
           account_number as accountNumber,
           iban_or_routing as ibanOrRouting,
           country,
           method_type as methodType,
           is_default as isDefault,
           created_at as createdAt,
           updated_at as updatedAt
         FROM host_bank_accounts
         WHERE user_id = ?
         ORDER BY is_default DESC, updated_at DESC`
      )
      .all(userId) as Array<Omit<HostBankAccountRecord, 'isDefault'> & { isDefault: number }>
  ).map((b) => ({
    ...b,
    isDefault: Boolean(b.isDefault),
  }));

  const withdrawalRows = db
    .prepare(
      `SELECT * FROM host_withdrawals
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 40`
    )
    .all(userId) as Array<Parameters<typeof mapWithdrawalRow>[0]>;

  const claimRows = db
    .prepare(
      `SELECT id, task_id as taskId, period_key as periodKey, diamonds_awarded as diamondsAwarded, created_at as createdAt
       FROM host_reward_claims
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 40`
    )
    .all(userId) as HostRewardClaimRecord[];

  const claimedSet = new Set(claimRows.map((c) => `${c.taskId}:${c.periodKey}`));
  const dailyProgress = incomeByPeriod.today.hostIncome + incomeByPeriod.today.agentIncome;
  const weeklyProgress = incomeByPeriod.week.hostIncome + incomeByPeriod.week.agentIncome;

  const rewardTasks: HostRewardTaskStatus[] = [
    ...settings.dailyTasks
      .filter((t) => t.enabled)
      .map((t) => {
        const claimed = claimedSet.has(`${t.id}:${bounds.dailyKey}`);
        return {
          ...t,
          periodKey: bounds.dailyKey,
          currentProgress: dailyProgress,
          claimed,
          claimable: !claimed && dailyProgress >= t.targetDiamonds,
        };
      }),
    ...settings.weeklyTasks
      .filter((t) => t.enabled)
      .map((t) => {
        const claimed = claimedSet.has(`${t.id}:${bounds.weeklyKey}`);
        return {
          ...t,
          periodKey: bounds.weeklyKey,
          currentProgress: weeklyProgress,
          claimed,
          claimable: !claimed && weeklyProgress >= t.targetDiamonds,
        };
      }),
  ];

  const resolvedAgencyName =
    (user.agency_name && user.agency_name.trim()) ||
    (supervisor?.agency_name && supervisor.agency_name.trim()) ||
    (supervisor ? `${supervisor.display_name} Agency` : 'Independent Host');

  return {
    profile: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      avatarUrl: user.avatar_url || AVATAR_OPTIONS[0].url,
      role: normalizeRole(user.role),
      hostId: user.host_id || null,
      hostStatus: effectiveStatus,
      agencyId: user.agency_id || null,
      agencyName: resolvedAgencyName,
      supervisingAgentName: supervisor ? supervisor.display_name : null,
      commissionRate: Number(user.commission_rate ?? settings.agentCommissionPct),
      diamonds: Math.max(0, Math.floor(user.diamonds ?? 0)),
      earnedDiamonds: Number(earnedRow?.earned || 0),
      receivedDiamonds: Number(earnedRow?.received || 0),
      pendingWithdrawDiamonds: Number(pendingRow?.pending || 0),
    },
    settings,
    diamondHistory,
    teamMembers,
    bankAccounts,
    withdrawals: withdrawalRows.map(mapWithdrawalRow),
    diamondExchanges: listHostDiamondExchanges(userId, 50),
    incomeByPeriod,
    rewardTasks,
    rewardHistory: claimRows,
  };
}

export function addHostTeamMember(actorId: string, identifier: string): { member: DbUserRow } {
  const actor = getUserById(actorId);
  if (!actor) throw new Error('Account not found.');
  const actorStatus = normalizeHostStatus(actor.host_status, actor.role, actor.agency_id);
  const canManageTeam =
    actor.role === 'super_admin' ||
    actor.role === 'admin' ||
    actor.role === 'manager' ||
    actor.role === 'agency' ||
    actorStatus === 'agent' ||
    actorStatus === 'agency_owner' ||
    actor.email.trim().toLowerCase() === 'saabj7791@gmail.com';
  if (!canManageTeam) {
    throw new Error('Only verified Agents, Agency Owners, or Admins can add team members.');
  }

  const raw = identifier.trim();
  if (!raw) throw new Error('Enter a username or Host ID.');
  const cleanedUsername = raw.toLowerCase().replace(/^@/, '');
  const target = db
    .prepare(
      `SELECT * FROM users
       WHERE LOWER(username) = ? OR UPPER(host_id) = UPPER(?) OR id = ?
       LIMIT 1`
    )
    .get(cleanedUsername, raw, raw) as DbUserRow | undefined;
  if (!target) throw new Error('Member not found with that username or Host ID.');
  if (target.id === actor.id) throw new Error('You cannot add yourself as a team member.');
  if (target.is_banned) throw new Error('Cannot add a suspended user to your team.');

  const hostId = target.host_id || generateUniqueHostId();
  const nextStatus =
    normalizeHostStatus(target.host_status, target.role, target.agency_id) === 'member'
      ? 'host'
      : target.host_status || 'host';
  const nextAgencyName = target.agency_name || actor.agency_name || `${actor.display_name} Agency`;

  db.prepare(
    `UPDATE users
     SET agency_id = ?, host_id = ?, host_status = ?, agency_name = COALESCE(agency_name, ?)
     WHERE id = ?`
  ).run(actor.id, hostId, nextStatus, nextAgencyName, target.id);

  return { member: getUserById(target.id)! };
}

export function removeHostTeamMember(actorId: string, memberUserId: string): void {
  const actor = getUserById(actorId);
  if (!actor) throw new Error('Account not found.');
  const target = getUserById(memberUserId);
  if (!target) throw new Error('Team member not found.');
  const isAdminActor =
    actor.role === 'super_admin' ||
    actor.role === 'admin' ||
    actor.role === 'manager' ||
    actor.email.trim().toLowerCase() === 'saabj7791@gmail.com';
  if (!isAdminActor && target.agency_id !== actor.id) {
    throw new Error('This member does not belong to your agency team.');
  }
  db.prepare('UPDATE users SET agency_id = NULL WHERE id = ?').run(memberUserId);
}

export function upsertHostBankAccount(
  userId: string,
  payload: {
    id?: string;
    bankName: string;
    accountTitle: string;
    accountNumber: string;
    ibanOrRouting?: string;
    country?: string;
    methodType?: BankMethodType;
    isDefault?: boolean;
  }
): HostBankAccountRecord {
  const user = getUserById(userId);
  if (!user) throw new Error('Account not found.');

  const bankName = (payload.bankName || '').trim().slice(0, 64);
  const accountTitle = (payload.accountTitle || '').trim().slice(0, 64);
  const accountNumber = (payload.accountNumber || '').trim().slice(0, 48);
  const ibanOrRouting = (payload.ibanOrRouting || '').trim().slice(0, 48);
  const country = (payload.country || 'Pakistan').trim().slice(0, 40) || 'Pakistan';
  const methodType: BankMethodType = VALID_BANK_METHODS.has(payload.methodType as BankMethodType)
    ? (payload.methodType as BankMethodType)
    : 'bank';

  if (bankName.length < 2) throw new Error('Enter a valid bank or payout provider name.');
  if (accountTitle.length < 2) throw new Error('Enter the account holder full name.');
  if (accountNumber.length < 4) throw new Error('Enter a valid account number or wallet ID.');

  const now = new Date().toISOString();
  const tx = db.transaction((): HostBankAccountRecord => {
    const existingCount =
      (db.prepare('SELECT COUNT(*) as cnt FROM host_bank_accounts WHERE user_id = ?').get(userId) as { cnt: number })
        ?.cnt || 0;
    const makeDefault = payload.isDefault === true || existingCount === 0;
    if (makeDefault) {
      db.prepare('UPDATE host_bank_accounts SET is_default = 0 WHERE user_id = ?').run(userId);
    }

    if (payload.id) {
      const existing = db
        .prepare('SELECT * FROM host_bank_accounts WHERE id = ? AND user_id = ?')
        .get(payload.id, userId) as { id: string; created_at: string; is_default: number } | undefined;
      if (!existing) throw new Error('Bank account not found.');
      const finalDefault = payload.isDefault !== undefined ? (payload.isDefault ? 1 : 0) : existing.is_default;
      db.prepare(
        `UPDATE host_bank_accounts
         SET bank_name = ?, account_title = ?, account_number = ?, iban_or_routing = ?,
             country = ?, method_type = ?, is_default = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(bankName, accountTitle, accountNumber, ibanOrRouting, country, methodType, finalDefault, now, payload.id, userId);

      return {
        id: payload.id,
        userId,
        bankName,
        accountTitle,
        accountNumber,
        ibanOrRouting,
        country,
        methodType,
        isDefault: Boolean(finalDefault),
        createdAt: existing.created_at,
        updatedAt: now,
      };
    }

    if (existingCount >= 8) {
      throw new Error('Maximum of 8 saved bank accounts reached.');
    }

    const id = `bank_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO host_bank_accounts (
         id, user_id, bank_name, account_title, account_number, iban_or_routing,
         country, method_type, is_default, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, userId, bankName, accountTitle, accountNumber, ibanOrRouting, country, methodType, makeDefault ? 1 : 0, now, now);

    return {
      id,
      userId,
      bankName,
      accountTitle,
      accountNumber,
      ibanOrRouting,
      country,
      methodType,
      isDefault: makeDefault,
      createdAt: now,
      updatedAt: now,
    };
  });

  return tx();
}

export function deleteHostBankAccount(userId: string, accountId: string): void {
  const info = db
    .prepare('DELETE FROM host_bank_accounts WHERE id = ? AND user_id = ?')
    .run(accountId, userId);
  if (info.changes === 0) throw new Error('Bank account not found.');
}

export function requestHostWithdrawal(params: {
  userId: string;
  bankAccountId: string;
  diamondsAmount: number;
  idempotencyKey: string;
}): { withdrawal: HostWithdrawalRecord; user: DbUserRow; duplicate: boolean } {
  const cleanKey = (params.idempotencyKey || '').trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(cleanKey)) {
    throw new Error('Invalid withdrawal request key.');
  }
  const amount = Math.floor(Number(params.diamondsAmount));
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Enter a valid positive number of diamonds to withdraw.');
  }

  const tx = db.transaction((): { withdrawal: HostWithdrawalRecord; user: DbUserRow; duplicate: boolean } => {
    const dup = db
      .prepare('SELECT * FROM host_withdrawals WHERE idempotency_key = ?')
      .get(cleanKey) as Parameters<typeof mapWithdrawalRow>[0] | undefined;
    if (dup) {
      if (dup.user_id !== params.userId) {
        throw new Error('Unauthorized duplicate withdrawal key.');
      }
      return {
        withdrawal: mapWithdrawalRow(dup),
        user: getUserById(params.userId)!,
        duplicate: true,
      };
    }

    const settings = getHostCenterSettings();
    if (amount < settings.minWithdrawalDiamonds) {
      throw new Error(
        `Minimum withdrawal is ${settings.minWithdrawalDiamonds.toLocaleString()} diamonds.`
      );
    }

    const bank = db
      .prepare('SELECT * FROM host_bank_accounts WHERE id = ? AND user_id = ?')
      .get(params.bankAccountId, params.userId) as
      | {
          id: string;
          bank_name: string;
          account_title: string;
          account_number: string;
          iban_or_routing: string;
          country: string;
          method_type: string;
        }
      | undefined;
    if (!bank) {
      throw new Error('Select a valid saved bank account for withdrawal.');
    }

    const debit = db
      .prepare(
        `UPDATE users
         SET diamonds = COALESCE(diamonds, 0) - ?
         WHERE id = ? AND COALESCE(diamonds, 0) >= ? AND is_banned = 0`
      )
      .run(amount, params.userId, amount);
    if (debit.changes === 0) {
      const current = getUserById(params.userId);
      if (!current) throw new Error('Account not found.');
      if (current.is_banned) throw new Error('Account is suspended.');
      throw new Error(
        `Insufficient Diamonds balance (Available: ${Math.max(0, Number(current.diamonds || 0)).toLocaleString()}).`
      );
    }

    const now = new Date().toISOString();
    const withdrawalId = `wdr_${crypto.randomUUID()}`;
    const usdValue = (amount / Math.max(1, settings.diamondsPerUsd)).toFixed(2);
    const payoutLabel = `$${usdValue} USD`;
    const snapshot = {
      bankName: bank.bank_name,
      accountTitle: bank.account_title,
      accountNumber: bank.account_number,
      ibanOrRouting: bank.iban_or_routing,
      country: bank.country,
      methodType: bank.method_type,
    };

    db.prepare(
      `INSERT INTO host_withdrawals (
         id, user_id, bank_account_id, bank_snapshot_json, diamonds_amount, payout_label,
         idempotency_key, status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(withdrawalId, params.userId, bank.id, JSON.stringify(snapshot), amount, payoutLabel, cleanKey, now);

    db.prepare(
      `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
       VALUES (?, ?, NULL, 'withdrawal_hold', ?, ?, ?, ?)`
    ).run(
      `dtx_${crypto.randomUUID()}`,
      params.userId,
      -amount,
      `Withdrawal requested to ${bank.bank_name} (${payoutLabel})`,
      withdrawalId,
      now
    );

    const savedRow = db.prepare('SELECT * FROM host_withdrawals WHERE id = ?').get(withdrawalId) as Parameters<
      typeof mapWithdrawalRow
    >[0];
    return {
      withdrawal: mapWithdrawalRow(savedRow),
      user: getUserById(params.userId)!,
      duplicate: false,
    };
  });

  return tx();
}

export function claimHostRewardTask(
  userId: string,
  taskId: string
): { awardedDiamonds: number; user: DbUserRow; claim: HostRewardClaimRecord } {
  const settings = getHostCenterSettings();
  const allTasks = [...settings.dailyTasks, ...settings.weeklyTasks];
  const task = allTasks.find((t) => t.id === taskId && t.enabled);
  if (!task) throw new Error('Host reward task not found or currently disabled.');

  const bounds = getPeriodBoundaries();
  const periodKey = task.period === 'daily' ? bounds.dailyKey : bounds.weeklyKey;
  const income = getHostIncomeByPeriod(userId);
  const progress =
    task.period === 'daily'
      ? income.today.hostIncome + income.today.agentIncome
      : income.week.hostIncome + income.week.agentIncome;

  if (progress < task.targetDiamonds) {
    throw new Error(
      `Task progress not met yet (${progress.toLocaleString()} / ${task.targetDiamonds.toLocaleString()} diamonds).`
    );
  }

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT id FROM host_reward_claims WHERE user_id = ? AND task_id = ? AND period_key = ?')
      .get(userId, task.id, periodKey);
    if (existing) {
      throw new Error('You have already claimed this reward for the current period.');
    }

    const now = new Date().toISOString();
    const claimId = `hrc_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO host_reward_claims (id, user_id, task_id, period_key, diamonds_awarded, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(claimId, userId, task.id, periodKey, task.rewardDiamonds, now);

    db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?').run(task.rewardDiamonds, userId);

    const txType: DiamondTxType = task.period === 'daily' ? 'reward_daily' : 'reward_weekly';
    db.prepare(
      `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`
    ).run(
      `dtx_${crypto.randomUUID()}`,
      userId,
      txType,
      task.rewardDiamonds,
      `Host Reward Claimed: ${task.title} (${periodKey})`,
      claimId,
      now
    );

    return {
      awardedDiamonds: task.rewardDiamonds,
      user: getUserById(userId)!,
      claim: {
        id: claimId,
        taskId: task.id,
        periodKey,
        diamondsAwarded: task.rewardDiamonds,
        createdAt: now,
      },
    };
  });

  return tx();
}

export function getAdminHostCenterDashboard(): AdminHostCenterDashboardResponse {
  const settings = getHostCenterSettings();

  const hostRows = db
    .prepare(
      `SELECT
         u.id, u.username, u.display_name, u.avatar_url, u.role, u.host_id, u.host_status,
         u.agency_id, u.agency_name, u.commission_rate, u.diamonds,
         COALESCE((SELECT SUM(CASE WHEN dt.tx_type IN ('gift_received', 'host_commission') AND dt.amount > 0 THEN dt.amount ELSE 0 END) FROM diamond_transactions dt WHERE dt.user_id = u.id), 0) as hostIncome,
         COALESCE((SELECT SUM(CASE WHEN dt.tx_type = 'agent_commission' AND dt.amount > 0 THEN dt.amount ELSE 0 END) FROM diamond_transactions dt WHERE dt.user_id = u.id), 0) as agentIncome,
         COALESCE((SELECT SUM(CASE WHEN dt.amount > 0 THEN dt.amount ELSE 0 END) FROM diamond_transactions dt WHERE dt.user_id = u.id), 0) as totalIncome
       FROM users u
       WHERE u.is_banned = 0
       ORDER BY (CASE WHEN u.host_status IN ('agency_owner', 'agent', 'host') OR u.role = 'agency' THEN 0 ELSE 1 END) ASC, totalIncome DESC, u.created_at DESC
       LIMIT 150`
    )
    .all() as Array<{
      id: string;
      username: string;
      display_name: string;
      avatar_url: string;
      role: string;
      host_id: string | null;
      host_status: string | null;
      agency_id: string | null;
      agency_name: string | null;
      commission_rate: number | null;
      diamonds: number;
      hostIncome: number;
      agentIncome: number;
      totalIncome: number;
    }>;

  const hosts = hostRows.map((h) => ({
    id: h.id,
    username: h.username,
    displayName: h.display_name,
    avatarUrl: h.avatar_url || AVATAR_OPTIONS[0].url,
    role: normalizeRole(h.role),
    hostId: h.host_id || null,
    hostStatus: normalizeHostStatus(h.host_status, h.role, h.agency_id),
    agencyId: h.agency_id || null,
    agencyName: h.agency_name || null,
    commissionRate: Number(h.commission_rate ?? settings.agentCommissionPct),
    diamonds: Math.max(0, Number(h.diamonds || 0)),
    totalIncome: Number(h.totalIncome || 0),
    hostIncome: Number(h.hostIncome || 0),
    agentIncome: Number(h.agentIncome || 0),
  }));

  const withdrawalRows = db
    .prepare(
      `SELECT hw.*, u.username, u.display_name, u.host_id
       FROM host_withdrawals hw
       LEFT JOIN users u ON u.id = hw.user_id
       ORDER BY (CASE WHEN hw.status = 'pending' THEN 0 ELSE 1 END) ASC, hw.created_at DESC
       LIMIT 100`
    )
    .all() as Array<Parameters<typeof mapWithdrawalRow>[0]>;

  const txRows = db
    .prepare(
      `SELECT
         dt.id,
         dt.user_id as userId,
         COALESCE(u.username, 'unknown') as username,
         COALESCE(u.display_name, 'Member') as displayName,
         dt.source_user_id as sourceUserId,
         src.display_name as sourceDisplayName,
         dt.tx_type as txType,
         dt.amount,
         dt.description,
         dt.reference_id as referenceId,
         dt.created_at as createdAt
       FROM diamond_transactions dt
       LEFT JOIN users u ON u.id = dt.user_id
       LEFT JOIN users src ON src.id = dt.source_user_id
       ORDER BY dt.created_at DESC
       LIMIT 120`
    )
    .all() as Array<DiamondTransactionRecord & { username: string; displayName: string }>;

  const statsRow = db
    .prepare(
      `SELECT
         COUNT(CASE WHEN host_status = 'host' OR agency_id IS NOT NULL THEN 1 END) as totalHosts,
         COUNT(CASE WHEN host_status IN ('agent', 'agency_owner') OR role = 'agency' THEN 1 END) as totalAgents,
         COALESCE(SUM(diamonds), 0) as totalDiamondsInCirculation
       FROM users`
    )
    .get() as { totalHosts: number; totalAgents: number; totalDiamondsInCirculation: number };

  const pendingRow = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(diamonds_amount), 0) as total
       FROM host_withdrawals WHERE status = 'pending'`
    )
    .get() as { cnt: number; total: number };

  return {
    settings,
    hosts,
    withdrawals: withdrawalRows.map(mapWithdrawalRow),
    transactions: txRows,
    stats: {
      totalHosts: Number(statsRow?.totalHosts || 0),
      totalAgents: Number(statsRow?.totalAgents || 0),
      totalDiamondsInCirculation: Number(statsRow?.totalDiamondsInCirculation || 0),
      pendingWithdrawalsCount: Number(pendingRow?.cnt || 0),
      pendingWithdrawalsDiamonds: Number(pendingRow?.total || 0),
    },
  };
}

export function updateHostAdminRecord(params: {
  actorId: string;
  actorName: string;
  targetUserId: string;
  hostStatus?: HostStatus;
  hostId?: string | null;
  agencyId?: string | null;
  agencyName?: string | null;
  commissionRate?: number;
  diamondsDelta?: number;
  adjustReason?: string;
}): DbUserRow {
  const tx = db.transaction(() => {
    const target = getUserById(params.targetUserId);
    if (!target) throw new Error('Target member not found.');

    let nextHostId = target.host_id || null;
    if (params.hostId !== undefined) {
      const cleaned = (params.hostId || '').trim().toUpperCase().slice(0, 24);
      if (cleaned) {
        if (!/^[A-Z0-9_-]{3,24}$/.test(cleaned)) {
          throw new Error('Host ID must be 3–24 characters (letters, numbers, hyphen or underscore).');
        }
        const conflict = db
          .prepare('SELECT id FROM users WHERE UPPER(host_id) = UPPER(?) AND id != ?')
          .get(cleaned, target.id);
        if (conflict) throw new Error(`Host ID ${cleaned} is already assigned to another member.`);
        nextHostId = cleaned;
      } else {
        nextHostId = generateUniqueHostId();
      }
    } else if (!nextHostId) {
      nextHostId = generateUniqueHostId();
    }

    const nextStatus: HostStatus =
      params.hostStatus && VALID_HOST_STATUSES.has(params.hostStatus)
        ? params.hostStatus
        : normalizeHostStatus(target.host_status, target.role, target.agency_id);

    let nextAgencyId = target.agency_id;
    if (params.agencyId !== undefined) {
      if (!params.agencyId) {
        nextAgencyId = null;
      } else {
        if (params.agencyId === target.id) {
          throw new Error('A host cannot be their own supervising agent.');
        }
        const ag = getUserById(params.agencyId);
        if (!ag) throw new Error('Selected supervising agent was not found.');
        nextAgencyId = ag.id;
      }
    }

    const nextAgencyName =
      params.agencyName !== undefined ? (params.agencyName || '').trim().slice(0, 48) || null : target.agency_name || null;

    const nextComm =
      params.commissionRate !== undefined
        ? Math.min(50, Math.max(0, Number(params.commissionRate)))
        : Number(target.commission_rate ?? 10);

    // Sync base role when promoting to agency_owner if currently regular user
    let nextRole = target.role;
    if ((nextStatus === 'agency_owner' || nextStatus === 'agent') && target.role === 'user') {
      nextRole = 'agency';
    }

    db.prepare(
      `UPDATE users
       SET host_id = ?, host_status = ?, agency_id = ?, agency_name = ?, commission_rate = ?, role = ?
       WHERE id = ?`
    ).run(nextHostId, nextStatus, nextAgencyId, nextAgencyName, nextComm, nextRole, target.id);

    const delta = params.diamondsDelta ? Math.floor(Number(params.diamondsDelta)) : 0;
    if (delta !== 0) {
      if (delta < 0) {
        const res = db
          .prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ? AND COALESCE(diamonds, 0) + ? >= 0')
          .run(delta, target.id, delta);
        if (res.changes === 0) {
          throw new Error('Diamond deduction cannot push host balance below 0.');
        }
      } else {
        db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?').run(delta, target.id);
      }
      db.prepare(
        `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
         VALUES (?, ?, ?, 'admin_adjust', ?, ?, NULL, ?)`
      ).run(
        `dtx_${crypto.randomUUID()}`,
        target.id,
        params.actorId,
        delta,
        (params.adjustReason || '').trim().slice(0, 120) ||
          `Admin adjustment by ${params.actorName} (${delta > 0 ? `+${delta.toLocaleString()}` : delta.toLocaleString()})`,
        new Date().toISOString()
      );
    }

    return getUserById(target.id)!;
  });

  return tx();
}

export function reviewHostWithdrawalAdmin(params: {
  actorId: string;
  actorName: string;
  withdrawalId: string;
  action: 'approve' | 'reject';
  note?: string;
}): { withdrawal: HostWithdrawalRecord; user: DbUserRow } {
  const tx = db.transaction(() => {
    const row = db
      .prepare('SELECT * FROM host_withdrawals WHERE id = ?')
      .get(params.withdrawalId) as Parameters<typeof mapWithdrawalRow>[0] | undefined;
    if (!row) throw new Error('Withdrawal request not found.');
    if (row.status !== 'pending') {
      throw new Error(`Withdrawal request was already ${row.status}.`);
    }

    const now = new Date().toISOString();
    const nextStatus = params.action === 'approve' ? 'approved' : 'rejected';
    const note = (params.note || '').trim().slice(0, 160) || null;

    db.prepare(
      `UPDATE host_withdrawals
       SET status = ?, admin_note = ?, reviewed_by_id = ?, reviewed_by_name = ?, reviewed_at = ?
       WHERE id = ?`
    ).run(nextStatus, note, params.actorId, params.actorName, now, row.id);

    if (nextStatus === 'rejected') {
      db.prepare('UPDATE users SET diamonds = COALESCE(diamonds, 0) + ? WHERE id = ?').run(
        row.diamonds_amount,
        row.user_id
      );
      db.prepare(
        `INSERT INTO diamond_transactions (id, user_id, source_user_id, tx_type, amount, description, reference_id, created_at)
         VALUES (?, ?, ?, 'withdrawal_refund', ?, ?, ?, ?)`
      ).run(
        `dtx_${crypto.randomUUID()}`,
        row.user_id,
        params.actorId,
        row.diamonds_amount,
        `Withdrawal rejected & refunded${note ? `: ${note}` : ''}`,
        row.id,
        now
      );
    }

    const updated = db
      .prepare(
        `SELECT hw.*, u.username, u.display_name, u.host_id
         FROM host_withdrawals hw
         LEFT JOIN users u ON u.id = hw.user_id
         WHERE hw.id = ?`
      )
      .get(row.id) as Parameters<typeof mapWithdrawalRow>[0];

    return {
      withdrawal: mapWithdrawalRow(updated),
      user: getUserById(row.user_id)!,
    };
  });

  return tx();
}

export function listRoomGalleries(roomId: string, userId: string): RoomOwnerGalleryRecord[] {
  const galleries = db.prepare('SELECT * FROM room_owner_galleries WHERE room_id = ? ORDER BY CASE gallery_type WHEN \'standard\' THEN 1 WHEN \'vip\' THEN 2 ELSE 3 END, created_at DESC').all(roomId) as Array<{
    id: string;
    room_id: string;
    owner_id: string;
    title: string;
    gallery_type: string;
    coin_price: number;
    created_at: string;
    updated_at: string;
  }>;

  return galleries.map((g) => {
    const items = db.prepare('SELECT * FROM gallery_media_items WHERE gallery_id = ? ORDER BY created_at DESC').all(g.id) as Array<{
      id: string;
      gallery_id: string;
      room_id: string;
      owner_id: string;
      media_url: string;
      thumbnail_url: string | null;
      media_type: string;
      file_size: number | null;
      filename: string | null;
      created_at: string;
    }>;

    const mappedItems: GalleryMediaItem[] = items.map((i) => ({
      id: i.id,
      galleryId: i.gallery_id,
      roomId: i.room_id,
      ownerId: i.owner_id,
      mediaUrl: i.media_url,
      thumbnailUrl: i.thumbnail_url,
      mediaType: i.media_type === 'video' ? 'video' : 'image',
      fileSize: i.file_size,
      filename: i.filename,
      createdAt: i.created_at,
    }));

    const isOwner = userId && userId === g.owner_id;
    const isFree = g.coin_price <= 0;
    const purchased = userId
      ? Boolean(db.prepare('SELECT 1 FROM gallery_access_purchases WHERE gallery_id = ? AND user_id = ?').get(g.id, userId))
      : false;
    const isUnlocked = isOwner || isFree || purchased;

    return {
      id: g.id,
      roomId: g.room_id,
      ownerId: g.owner_id,
      title: g.title,
      galleryType: (['standard', 'vip', 'svip'].includes(g.gallery_type) ? g.gallery_type : 'standard') as GalleryType,
      coinPrice: g.coin_price,
      items: mappedItems,
      isUnlocked,
      createdAt: g.created_at,
      updatedAt: g.updated_at,
    };
  });
}

export function upsertRoomGallery(params: {
  roomId: string;
  ownerId: string;
  galleryId?: string;
  title: string;
  galleryType: GalleryType;
  coinPrice: number;
}): RoomOwnerGalleryRecord {
  const now = new Date().toISOString();
  const galleryId = params.galleryId || `gal_${crypto.randomUUID()}`;

  const room = db.prepare('SELECT id, host_id FROM rooms WHERE id = ?').get(params.roomId) as { id: string; host_id: string } | undefined;
  if (!room) throw new Error('Room not found.');

  const actor = getUserById(params.ownerId);
  const isOwnerOrAdmin = actor && (actor.role === 'super_admin' || actor.role === 'admin' || room.host_id === params.ownerId);
  if (!isOwnerOrAdmin) {
    throw new Error('Only the room owner or admin can create and manage galleries.');
  }

  const existing = db.prepare('SELECT * FROM room_owner_galleries WHERE id = ?').get(galleryId) as any;
  if (existing) {
    db.prepare(`UPDATE room_owner_galleries SET title = ?, gallery_type = ?, coin_price = ?, updated_at = ? WHERE id = ?`).run(
      params.title.trim().slice(0, 60) || 'Gallery',
      params.galleryType,
      Math.max(0, Math.floor(params.coinPrice)),
      now,
      galleryId
    );
  } else {
    db.prepare(`INSERT INTO room_owner_galleries (id, room_id, owner_id, title, gallery_type, coin_price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      galleryId,
      params.roomId,
      room.host_id,
      params.title.trim().slice(0, 60) || 'Gallery',
      params.galleryType,
      Math.max(0, Math.floor(params.coinPrice)),
      now,
      now
    );
  }

  const list = listRoomGalleries(params.roomId, params.ownerId);
  return list.find((g) => g.id === galleryId) || list[0];
}

export function addGalleryMediaItem(params: {
  galleryId: string;
  ownerId: string;
  mediaUrl: string;
  thumbnailUrl?: string | null;
  mediaType: GalleryMediaType;
  fileSize?: number | null;
  filename?: string | null;
}): GalleryMediaItem {
  const now = new Date().toISOString();
  const gallery = db.prepare('SELECT * FROM room_owner_galleries WHERE id = ?').get(params.galleryId) as any;
  if (!gallery) throw new Error('Gallery not found.');

  const actor = getUserById(params.ownerId);
  const isOwnerOrAdmin = actor && (actor.role === 'super_admin' || actor.role === 'admin' || gallery.owner_id === params.ownerId);
  if (!isOwnerOrAdmin) {
    throw new Error('Only the gallery owner or admin can upload media.');
  }

  const mediaId = `gitem_${crypto.randomUUID()}`;
  db.prepare(`INSERT INTO gallery_media_items (id, gallery_id, room_id, owner_id, media_url, thumbnail_url, media_type, file_size, filename, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    mediaId,
    gallery.id,
    gallery.room_id,
    gallery.owner_id,
    params.mediaUrl,
    params.thumbnailUrl || null,
    params.mediaType,
    params.fileSize || null,
    params.filename || null,
    now
  );

  const row = db.prepare('SELECT * FROM gallery_media_items WHERE id = ?').get(mediaId) as any;
  return {
    id: row.id,
    galleryId: row.gallery_id,
    roomId: row.room_id,
    ownerId: row.owner_id,
    mediaUrl: row.media_url,
    thumbnailUrl: row.thumbnail_url,
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    fileSize: row.file_size,
    filename: row.filename,
    createdAt: row.created_at,
  };
}

export function deleteGalleryMediaItem(mediaId: string, actorId: string): void {
  const item = db.prepare('SELECT * FROM gallery_media_items WHERE id = ?').get(mediaId) as any;
  if (!item) throw new Error('Media item not found.');

  const actor = getUserById(actorId);
  const isOwnerOrAdmin = actor && (actor.role === 'super_admin' || actor.role === 'admin' || item.owner_id === actorId);
  if (!isOwnerOrAdmin) {
    throw new Error('Only the gallery owner or admin can delete media.');
  }

  db.prepare('DELETE FROM gallery_media_items WHERE id = ?').run(mediaId);
}

export function purchaseGalleryAccess(galleryId: string, userId: string): { ok: boolean; coinsPaid: number; user: DbUserRow } {
  const tx = db.transaction(() => {
    const gallery = db.prepare('SELECT * FROM room_owner_galleries WHERE id = ?').get(galleryId) as any;
    if (!gallery) throw new Error('Gallery not found.');

    const user = getUserById(userId);
    if (!user) throw new Error('User not found.');

    if (user.id === gallery.owner_id || gallery.coin_price <= 0) {
      return { ok: true, coinsPaid: 0, user };
    }

    const existing = db.prepare('SELECT 1 FROM gallery_access_purchases WHERE gallery_id = ? AND user_id = ?').get(galleryId, userId);
    if (existing) {
      return { ok: true, coinsPaid: gallery.coin_price, user };
    }

    const currentCoins = Number(user.coins || 0);
    if (currentCoins < gallery.coin_price) {
      throw new Error(`Insufficient coins. You need ${gallery.coin_price.toLocaleString()} coins to unlock this gallery.`);
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(gallery.coin_price, userId);
    db.prepare('INSERT INTO gallery_access_purchases (id, gallery_id, user_id, coins_paid, created_at) VALUES (?, ?, ?, ?, ?)').run(
      `gpurchase_${crypto.randomUUID()}`,
      galleryId,
      userId,
      gallery.coin_price,
      now
    );

    if (gallery.owner_id && gallery.owner_id !== userId) {
      db.prepare('UPDATE users SET coins = COALESCE(coins, 0) + ? WHERE id = ?').run(gallery.coin_price, gallery.owner_id);
      db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
        `dtx_${crypto.randomUUID()}`,
        gallery.owner_id,
        gallery.coin_price,
        `Gallery Access Sale: ${gallery.title}`,
        now
      );
    }

    db.prepare('INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(
      `dtx_${crypto.randomUUID()}`,
      userId,
      -gallery.coin_price,
      `Unlocked Gallery: ${gallery.title}`,
      now
    );

    const updatedUser = getUserById(userId)!;
    return { ok: true, coinsPaid: gallery.coin_price, user: updatedUser };
  });

  return tx();
}

// ==========================================
// Advanced Room System: Kick History, Lucky Bag, PK Battle & Activity
// ==========================================

export function normalizeRoomMode(raw: unknown): RoomMode {
  return raw === 'video' ? 'video' : 'voice';
}

export function normalizeRoomChatPermission(raw: unknown): RoomChatPermission {
  if (raw === 'members' || raw === 'seated' || raw === 'admins') return raw;
  return 'all';
}

export function normalizeRoomMicPermission(raw: unknown): RoomMicPermission {
  if (raw === 'members' || raw === 'admins') return raw;
  return 'all';
}

export function recordRoomKick(params: {
  roomId: string;
  targetUserId: string;
  targetName: string;
  targetAvatarUrl?: string | null;
  actorId: string;
  actorName: string;
  reason?: string;
}): RoomKickRecord {
  const id = `rkick_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  const reason = (params.reason || 'Removed by room moderator').slice(0, 200);
  db.prepare(
    `INSERT INTO room_kick_history (id, room_id, target_user_id, target_name, target_avatar_url, actor_id, actor_name, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.roomId,
    params.targetUserId,
    params.targetName,
    params.targetAvatarUrl || null,
    params.actorId,
    params.actorName,
    reason,
    createdAt
  );
  return {
    id,
    roomId: params.roomId,
    targetUserId: params.targetUserId,
    targetName: params.targetName,
    targetAvatarUrl: params.targetAvatarUrl || undefined,
    actorId: params.actorId,
    actorName: params.actorName,
    reason,
    createdAt,
  };
}

export function listRoomKickHistory(roomId: string, limit = 50): RoomKickRecord[] {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = db
    .prepare(
      `SELECT * FROM room_kick_history
       WHERE room_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(roomId, safeLimit) as Array<{
    id: string;
    room_id: string;
    target_user_id: string;
    target_name: string;
    target_avatar_url: string | null;
    actor_id: string;
    actor_name: string;
    reason: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    roomId: r.room_id,
    targetUserId: r.target_user_id,
    targetName: r.target_name,
    targetAvatarUrl: r.target_avatar_url || undefined,
    actorId: r.actor_id,
    actorName: r.actor_name,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

function mapLuckyBagRow(row: {
  id: string;
  room_id: string;
  creator_id: string;
  creator_name: string;
  creator_avatar_url: string | null;
  message: string;
  total_coins: number;
  total_slots: number;
  remaining_coins: number;
  remaining_slots: number;
  claims_json: string;
  status: string;
  expires_at: string;
  created_at: string;
}): RoomLuckyBagState {
  let claims: RoomLuckyBagClaim[] = [];
  try {
    const parsed = JSON.parse(row.claims_json);
    if (Array.isArray(parsed)) claims = parsed as RoomLuckyBagClaim[];
  } catch {
    claims = [];
  }
  const nowIso = new Date().toISOString();
  const effectiveStatus: RoomLuckyBagState['status'] =
    row.remaining_slots <= 0
      ? 'completed'
      : row.status === 'active' && row.expires_at <= nowIso
        ? 'expired'
        : row.status === 'completed'
          ? 'completed'
          : row.status === 'expired'
            ? 'expired'
            : 'active';
  return {
    id: row.id,
    roomId: row.room_id,
    creatorId: row.creator_id,
    creatorName: row.creator_name,
    creatorAvatarUrl: row.creator_avatar_url || AVATAR_OPTIONS[0].url,
    message: row.message || 'Good luck everyone!',
    totalCoins: Number(row.total_coins) || 0,
    totalSlots: Number(row.total_slots) || 1,
    remainingCoins: Number(row.remaining_coins) || 0,
    remainingSlots: Number(row.remaining_slots) || 0,
    claims,
    status: effectiveStatus,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export function expireAndRefundLuckyBags(roomId?: string): string[] {
  const nowIso = new Date().toISOString();
  const rows = (
    roomId
      ? db
          .prepare(
            "SELECT * FROM room_lucky_bags WHERE room_id = ? AND status = 'active' AND (expires_at <= ? OR remaining_slots <= 0)"
          )
          .all(roomId, nowIso)
      : db
          .prepare(
            "SELECT * FROM room_lucky_bags WHERE status = 'active' AND (expires_at <= ? OR remaining_slots <= 0)"
          )
          .all(nowIso)
  ) as Array<{
    id: string;
    room_id: string;
    creator_id: string;
    remaining_coins: number;
    remaining_slots: number;
  }>;

  const refundedUserIds: string[] = [];
  const tx = db.transaction(() => {
    for (const r of rows) {
      if (r.remaining_slots <= 0) {
        db.prepare("UPDATE room_lucky_bags SET status = 'completed' WHERE id = ? AND status = 'active'").run(r.id);
        continue;
      }
      const changed = db
        .prepare("UPDATE room_lucky_bags SET status = 'expired', remaining_coins = 0, remaining_slots = 0 WHERE id = ? AND status = 'active'")
        .run(r.id);
      if (changed.changes > 0 && r.remaining_coins > 0) {
        db.prepare('UPDATE users SET coins = COALESCE(coins, 0) + ? WHERE id = ?').run(r.remaining_coins, r.creator_id);
        db.prepare(
          'INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
        ).run(
          `lbr_${crypto.randomUUID()}`,
          r.creator_id,
          r.remaining_coins,
          'Lucky Bag expired refund',
          nowIso
        );
        refundedUserIds.push(r.creator_id);
      }
    }
  });
  tx();
  return refundedUserIds;
}

export function listRoomLuckyBags(roomId: string, includeCompleted = true): RoomLuckyBagState[] {
  expireAndRefundLuckyBags(roomId);
  const rows = (
    includeCompleted
      ? db
          .prepare('SELECT * FROM room_lucky_bags WHERE room_id = ? ORDER BY created_at DESC LIMIT 20')
          .all(roomId)
      : db
          .prepare("SELECT * FROM room_lucky_bags WHERE room_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 10")
          .all(roomId)
  ) as Array<Parameters<typeof mapLuckyBagRow>[0]>;
  return rows.map(mapLuckyBagRow);
}

export function createRoomLuckyBag(params: {
  roomId: string;
  creatorId: string;
  totalCoins: number;
  totalSlots: number;
  message?: string;
  durationSec?: number;
}): { bag: RoomLuckyBagState; updatedCreator: DbUserRow } {
  const cleanCoins = Math.floor(Number(params.totalCoins));
  const cleanSlots = Math.floor(Number(params.totalSlots));
  if (!Number.isSafeInteger(cleanCoins) || cleanCoins < 100) {
    throw new Error('Lucky Bag requires at least 100 coins.');
  }
  if (!Number.isSafeInteger(cleanSlots) || cleanSlots < 1 || cleanSlots > 50) {
    throw new Error('Lucky Bag slots must be between 1 and 50.');
  }
  if (cleanCoins < cleanSlots * 10) {
    throw new Error('Total coins must be at least 10 coins per slot.');
  }
  const cleanMsg = (params.message || 'Good luck everyone! Tap fast to grab coins!').trim().slice(0, 120);
  const durSec = Math.max(60, Math.min(3600, Math.floor(Number(params.durationSec) || 600)));

  const tx = db.transaction(() => {
    const creator = getUserById(params.creatorId);
    if (!creator) throw new Error('User not found.');
    const debit = db
      .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
      .run(cleanCoins, creator.id, cleanCoins);
    if (debit.changes === 0) {
      throw new Error('Insufficient My Own Coins to launch this Lucky Bag.');
    }

    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + durSec * 1000).toISOString();
    const id = `lbag_${crypto.randomUUID()}`;

    db.prepare(
      `INSERT INTO room_lucky_bags (
         id, room_id, creator_id, creator_name, creator_avatar_url, message,
         total_coins, total_slots, remaining_coins, remaining_slots, claims_json, status, expires_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'active', ?, ?)`
    ).run(
      id,
      params.roomId,
      creator.id,
      creator.display_name,
      creator.avatar_url || AVATAR_OPTIONS[0].url,
      cleanMsg,
      cleanCoins,
      cleanSlots,
      cleanCoins,
      cleanSlots,
      expiresAt,
      createdAt
    );

    db.prepare(
      'INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(
      `lbtx_${crypto.randomUUID()}`,
      creator.id,
      -cleanCoins,
      `Launched Lucky Bag (${cleanSlots} slots)`,
      createdAt
    );

    const row = db.prepare('SELECT * FROM room_lucky_bags WHERE id = ?').get(id) as Parameters<typeof mapLuckyBagRow>[0];
    return {
      bag: mapLuckyBagRow(row),
      updatedCreator: getUserById(creator.id)!,
    };
  });

  return tx();
}

export function claimRoomLuckyBag(params: {
  roomId: string;
  bagId: string;
  userId: string;
}): { bag: RoomLuckyBagState; claimedAmount: number; updatedUser: DbUserRow } {
  expireAndRefundLuckyBags(params.roomId);

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');
    const row = db
      .prepare('SELECT * FROM room_lucky_bags WHERE id = ? AND room_id = ?')
      .get(params.bagId, params.roomId) as Parameters<typeof mapLuckyBagRow>[0] | undefined;
    if (!row) throw new Error('Lucky Bag not found.');
    const bag = mapLuckyBagRow(row);
    if (bag.status !== 'active' || bag.remainingSlots <= 0 || bag.remainingCoins <= 0) {
      throw new Error('This Lucky Bag has already ended.');
    }
    if (bag.claims.some((c) => c.userId === user.id)) {
      throw new Error('You already claimed from this Lucky Bag.');
    }

    let amount = 0;
    if (bag.remainingSlots === 1) {
      amount = bag.remainingCoins;
    } else {
      const minReserve = (bag.remainingSlots - 1) * 1;
      const maxAllowed = Math.max(1, bag.remainingCoins - minReserve);
      const fairAvg = Math.floor(bag.remainingCoins / bag.remainingSlots);
      const upper = Math.min(maxAllowed, Math.max(1, fairAvg * 2));
      amount = crypto.randomInt(1, upper + 1);
    }

    const nowIso = new Date().toISOString();
    const nextClaims: RoomLuckyBagClaim[] = [
      ...bag.claims,
      {
        userId: user.id,
        displayName: user.display_name,
        avatarUrl: user.avatar_url || AVATAR_OPTIONS[0].url,
        amount,
        claimedAt: nowIso,
      },
    ];
    const nextRemCoins = Math.max(0, bag.remainingCoins - amount);
    const nextRemSlots = Math.max(0, bag.remainingSlots - 1);
    const nextStatus = nextRemSlots === 0 ? 'completed' : 'active';

    db.prepare(
      `UPDATE room_lucky_bags
       SET remaining_coins = ?, remaining_slots = ?, claims_json = ?, status = ?
       WHERE id = ?`
    ).run(nextRemCoins, nextRemSlots, JSON.stringify(nextClaims), nextStatus, bag.id);

    db.prepare('UPDATE users SET coins = COALESCE(coins, 0) + ? WHERE id = ?').run(amount, user.id);
    db.prepare(
      'INSERT INTO coin_transactions (id, user_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(
      `lbc_${crypto.randomUUID()}`,
      user.id,
      amount,
      `Lucky Bag claimed from ${bag.creatorName}`,
      nowIso
    );

    const updatedRow = db.prepare('SELECT * FROM room_lucky_bags WHERE id = ?').get(bag.id) as Parameters<typeof mapLuckyBagRow>[0];
    return {
      bag: mapLuckyBagRow(updatedRow),
      claimedAmount: amount,
      updatedUser: getUserById(user.id)!,
    };
  });

  return tx();
}

function mapPkBattleRow(row: {
  id: string;
  room_id: string;
  title: string;
  status: string;
  left_json: string;
  right_json: string;
  duration_sec: number;
  started_at: number;
  ends_at: number;
  winner_side: string | null;
  started_by_id: string;
  started_by_name: string;
}): RoomPkBattleState {
  const defaultSide: RoomPkSide = {
    userId: '',
    displayName: 'Contestant',
    avatarUrl: AVATAR_OPTIONS[0].url,
    score: 0,
    supporters: {},
  };
  let left = defaultSide;
  let right = defaultSide;
  try {
    left = { ...defaultSide, ...(JSON.parse(row.left_json) as RoomPkSide) };
  } catch {
    // keep default
  }
  try {
    right = { ...defaultSide, ...(JSON.parse(row.right_json) as RoomPkSide) };
  } catch {
    // keep default
  }
  return {
    id: row.id,
    roomId: row.room_id,
    title: row.title,
    status: row.status === 'finished' ? 'finished' : 'active',
    left,
    right,
    durationSec: Number(row.duration_sec) || 180,
    startedAt: Number(row.started_at) || 0,
    endsAt: Number(row.ends_at) || 0,
    winnerSide:
      row.winner_side === 'left' || row.winner_side === 'right' || row.winner_side === 'draw'
        ? row.winner_side
        : null,
    startedById: row.started_by_id,
    startedByName: row.started_by_name,
  };
}

export function saveRoomPkBattle(pk: RoomPkBattleState): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO room_pk_battles (
       id, room_id, title, status, left_json, right_json, duration_sec,
       started_at, ends_at, winner_side, started_by_id, started_by_name, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       status = excluded.status,
       left_json = excluded.left_json,
       right_json = excluded.right_json,
       ends_at = excluded.ends_at,
       winner_side = excluded.winner_side`
  ).run(
    pk.id,
    pk.roomId,
    pk.title.slice(0, 80),
    pk.status,
    JSON.stringify(pk.left),
    JSON.stringify(pk.right),
    pk.durationSec,
    pk.startedAt,
    pk.endsAt,
    pk.winnerSide,
    pk.startedById,
    pk.startedByName,
    nowIso
  );
}

export function getActiveRoomPkBattle(roomId: string): RoomPkBattleState | null {
  const row = db
    .prepare(
      "SELECT * FROM room_pk_battles WHERE room_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1"
    )
    .get(roomId) as Parameters<typeof mapPkBattleRow>[0] | undefined;
  return row ? mapPkBattleRow(row) : null;
}

export function getLatestRoomPkBattle(roomId: string): RoomPkBattleState | null {
  const row = db
    .prepare('SELECT * FROM room_pk_battles WHERE room_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(roomId) as Parameters<typeof mapPkBattleRow>[0] | undefined;
  return row ? mapPkBattleRow(row) : null;
}

export function getRoomActivityFeed(roomId: string, limit = 40): RoomActivityItem[] {
  const items: RoomActivityItem[] = [];
  const gifts = db
    .prepare(
      `SELECT g.id, g.gift_name, g.coin_cost, g.created_at,
              s.display_name AS sender_name, r.display_name AS receiver_name
       FROM gift_transactions g
       LEFT JOIN users s ON s.id = g.sender_id
       LEFT JOIN users r ON r.id = g.receiver_id
       WHERE g.room_id = ?
       ORDER BY g.created_at DESC
       LIMIT 20`
    )
    .all(roomId) as Array<{
    id: string;
    gift_name: string;
    coin_cost: number;
    created_at: string;
    sender_name: string | null;
    receiver_name: string | null;
  }>;
  for (const g of gifts) {
    items.push({
      id: `act_g_${g.id}`,
      kind: 'gift',
      actorName: g.sender_name || 'Member',
      summary: `sent ${g.gift_name} to ${g.receiver_name || 'Member'}`,
      coins: Number(g.coin_cost) || 0,
      createdAt: g.created_at,
    });
  }

  const bags = listRoomLuckyBags(roomId, true).slice(0, 10);
  for (const b of bags) {
    items.push({
      id: `act_lb_${b.id}`,
      kind: 'lucky_bag',
      actorName: b.creatorName,
      summary: `launched Lucky Bag (${b.totalSlots - b.remainingSlots}/${b.totalSlots} claimed)`,
      coins: b.totalCoins,
      createdAt: b.createdAt,
    });
  }

  const pks = db
    .prepare('SELECT * FROM room_pk_battles WHERE room_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(roomId) as Array<Parameters<typeof mapPkBattleRow>[0] & { created_at: string }>;
  for (const row of pks) {
    const pk = mapPkBattleRow(row);
    const winnerText =
      pk.status === 'active'
        ? 'LIVE'
        : pk.winnerSide === 'left'
          ? `${pk.left.displayName} won`
          : pk.winnerSide === 'right'
            ? `${pk.right.displayName} won`
            : 'Draw';
    items.push({
      id: `act_pk_${pk.id}`,
      kind: 'pk',
      actorName: pk.startedByName,
      summary: `PK: ${pk.left.displayName} (${pk.left.score.toLocaleString()}) vs ${pk.right.displayName} (${pk.right.score.toLocaleString()}) · ${winnerText}`,
      coins: pk.left.score + pk.right.score,
      createdAt: row.created_at,
    });
  }

  const kicks = listRoomKickHistory(roomId, 10);
  for (const k of kicks) {
    items.push({
      id: `act_k_${k.id}`,
      kind: 'kick',
      actorName: k.actorName,
      summary: `removed ${k.targetName} (${k.reason})`,
      createdAt: k.createdAt,
    });
  }

  return items
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, Math.max(1, Math.min(80, Math.floor(limit))));
}





