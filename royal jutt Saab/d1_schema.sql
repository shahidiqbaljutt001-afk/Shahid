-- ============================================================================
-- ROYAL JUTT — Cloudflare D1 SQLite Schema (100% Firebase-Free)
-- Apply remotely with:
--   npx wrangler d1 execute royal-jutt-db --remote --file=./d1_schema.sql
-- Apply locally with:
--   npx wrangler d1 execute royal-jutt-db --local --file=./d1_schema.sql
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  agency_id TEXT,
  bd_id TEXT,
  is_banned INTEGER NOT NULL DEFAULT 0,
  vip_tier TEXT NOT NULL DEFAULT 'none',
  age_verified_at TEXT,
  decorations_json TEXT,
  unlocked_decorations_json TEXT,
  custom_role_id TEXT,
  permissions_json TEXT,
  assigned_room_ids_json TEXT,
  manager_id TEXT,
  commission_rate REAL NOT NULL DEFAULT 10,
  membership_level TEXT NOT NULL DEFAULT 'standard',
  coins INTEGER NOT NULL DEFAULT 1000000,
  exchange_coins INTEGER NOT NULL DEFAULT 0,
  diamonds INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  gifting_xp INTEGER NOT NULL DEFAULT 0,
  game_xp INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  gifts_sent_value INTEGER NOT NULL DEFAULT 0,
  gifts_received_value INTEGER NOT NULL DEFAULT 0,
  last_daily_bonus_at TEXT,
  last_chat_xp_at TEXT,
  dm_privacy TEXT NOT NULL DEFAULT 'everyone',
  host_id TEXT,
  host_status TEXT NOT NULL DEFAULT 'member',
  agency_name TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_host_id ON users(host_id) WHERE host_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_xp ON users(xp DESC);
CREATE INDEX IF NOT EXISTS idx_users_coins ON users(coins DESC);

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

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  room_number TEXT,
  name TEXT NOT NULL,
  topic TEXT NOT NULL,
  category TEXT NOT NULL,
  host_id TEXT,
  host_name TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0,
  passcode_hash TEXT,
  max_seats INTEGER NOT NULL DEFAULT 8,
  theme_id TEXT NOT NULL DEFAULT 'velvet_magenta',
  custom_bg_url TEXT,
  cover_url TEXT,
  announcement TEXT NOT NULL DEFAULT 'Welcome everyone! Let''s chat and have fun together.',
  member_fee INTEGER NOT NULL DEFAULT 0,
  require_mic_requests INTEGER NOT NULL DEFAULT 0,
  mic_permission TEXT NOT NULL DEFAULT 'all',
  chat_permission TEXT NOT NULL DEFAULT 'all',
  room_mode TEXT NOT NULL DEFAULT 'voice',
  super_mic_enabled INTEGER NOT NULL DEFAULT 0,
  room_admins_json TEXT NOT NULL DEFAULT '[]',
  blacklist_json TEXT,
  entry_policy_json TEXT,
  assigned_staff_ids_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_rooms_created ON rooms(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rooms_number ON rooms(room_number);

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

CREATE TABLE IF NOT EXISTS room_visits (
  user_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  visited_at TEXT NOT NULL,
  PRIMARY KEY (user_id, room_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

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
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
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
CREATE INDEX IF NOT EXISTS idx_gift_tx_sender_created ON gift_transactions(sender_id, created_at DESC);

CREATE TABLE IF NOT EXISTS gift_request_events (
  sender_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (sender_id, event_id),
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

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

CREATE TABLE IF NOT EXISTS coin_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_coin_tx_user_created ON coin_transactions(user_id, created_at DESC);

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

CREATE TABLE IF NOT EXISTS game_matches (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  game_type TEXT NOT NULL,
  winner_id TEXT,
  reward_coins INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_auto_rounds_game ON auto_game_rounds(game_id, round_number DESC);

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
CREATE INDEX IF NOT EXISTS idx_auto_bets_round ON auto_game_bets(round_id);
CREATE INDEX IF NOT EXISTS idx_auto_bets_user ON auto_game_bets(game_id, user_id, created_at DESC);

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
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  membership_level TEXT NOT NULL DEFAULT 'vip',
  frame_style TEXT NOT NULL DEFAULT 'royal_gold',
  badge_label TEXT NOT NULL DEFAULT 'VIP',
  primary_color TEXT NOT NULL DEFAULT '#D4AF37',
  secondary_color TEXT NOT NULL DEFAULT '#7C3AED',
  animation_style TEXT NOT NULL DEFAULT 'shimmer',
  frame_image_url TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  shop_visible INTEGER NOT NULL DEFAULT 1,
  is_published INTEGER NOT NULL DEFAULT 1,
  available_until TEXT,
  custom_text TEXT,
  text_color TEXT NOT NULL DEFAULT '#FFF3B0',
  text_bg_color TEXT NOT NULL DEFAULT '#140826',
  text_font TEXT NOT NULL DEFAULT 'display',
  text_size INTEGER NOT NULL DEFAULT 9,
  text_position TEXT NOT NULL DEFAULT 'bottom',
  personalized_for_user_id TEXT,
  personalized_for_name TEXT,
  default_duration_days INTEGER NOT NULL DEFAULT 30,
  approved_for_staff INTEGER NOT NULL DEFAULT 1,
  price_coins INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT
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
  message_type TEXT NOT NULL DEFAULT 'text',
  media_url TEXT,
  media_mime TEXT,
  media_size INTEGER,
  media_filename TEXT,
  sticker_id TEXT,
  duration_sec REAL,
  status TEXT NOT NULL DEFAULT 'delivered',
  delivered_at TEXT,
  read_at TEXT,
  deleted_at TEXT,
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

-- Seed initial official Royal Jutt frames cleanly (idempotent)
INSERT OR IGNORE INTO custom_frames (
  id, name, description, category, membership_level, frame_style, badge_label,
  primary_color, secondary_color, animation_style, frame_image_url, enabled,
  shop_visible, is_published, available_until, custom_text, text_color, text_bg_color,
  text_font, text_size, text_position, personalized_for_user_id, personalized_for_name,
  default_duration_days, approved_for_staff, price_coins, created_by, created_at, updated_at
) VALUES
  ('rj_free_velvet', 'Velvet Classic Ring', 'Sleek modern pearl & violet ring free for every member.', 'frame', 'standard', 'modern', 'ROYAL', '#C4B5FD', '#7C3AED', 'shimmer', NULL, 1, 1, 1, NULL, 'ROYAL JUTT', '#FFFFFF', '#1E103B', 'modern', 9, 'bottom', NULL, NULL, 0, 1, 0, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_vip_gold_crown', 'Imperial 24K Crown', 'Regal golden filigree frame with crown crest for VIP members.', 'frame', 'vip', 'golden', 'VIP', '#FDE047', '#B45309', 'shimmer', NULL, 1, 1, 1, NULL, 'VIP ROYAL', '#1A0B02', '#F3CF65', 'serif', 9, 'bottom', NULL, NULL, 30, 1, 50000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_vip_neon_cyber', 'Cyber Neon Halo', 'Electric cyan & magenta animated halo built for night stages.', 'frame', 'vip', 'neon', 'NEON', '#22D3EE', '#EC4899', 'pulse', NULL, 1, 1, 1, NULL, 'NEON STAR', '#E0F2FE', '#0F172A', 'bold', 9, 'bottom', NULL, NULL, 30, 1, 45000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_fashion_rose', 'Couture Rose Garland', 'Fashionable velvet rose petals and champagne shimmer.', 'frame', 'vip', 'fashion', 'FASHION', '#FB7185', '#FBBF24', 'shimmer', NULL, 1, 1, 1, NULL, 'ICON', '#FFF1F2', '#4C0519', 'script', 10, 'bottom', NULL, NULL, 30, 1, 60000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_luxury_emerald', 'Emerald Sultan Luxury', 'Deep emerald jewels edged with molten champagne gold.', 'frame', 'vip', 'luxury', 'LUXURY', '#34D399', '#FDE047', 'aurora', NULL, 1, 1, 1, NULL, 'SULTAN', '#ECFDF5', '#064E3B', 'serif', 9, 'bottom', NULL, NULL, 30, 1, 85000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_svip_diamond', 'SVIP Sovereign Diamond', 'Faceted diamond prism wings with radiant aurora shimmer.', 'frame', 'svip', 'diamond', 'SVIP', '#E0F2FE', '#A855F7', 'aurora', NULL, 1, 1, 1, NULL, 'SVIP DIAMOND', '#09080D', '#E0F2FE', 'display', 9, 'bottom', NULL, NULL, 30, 1, 180000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_svip_celestial', 'Celestial Throne Wings', 'Sovereign animated wings with starlight crown rain.', 'frame', 'svip', 'celestial', 'CELESTIAL', '#FEF08A', '#38BDF8', 'crown_rain', NULL, 1, 1, 1, NULL, 'SVIP KING', '#0B0417', '#FDE047', 'serif', 9, 'bottom', NULL, NULL, 30, 1, 220000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('rj_royal_phoenix', 'Phoenix Blaze Crest', 'Animated ember phoenix crest radiating royal fire aura.', 'frame', 'royal', 'fire', 'LEGEND', '#FB923C', '#DC2626', 'pulse', NULL, 1, 1, 1, NULL, 'PHOENIX', '#FFF7ED', '#7C2D12', 'bold', 9, 'bottom', NULL, NULL, 30, 1, 150000, 'ROYAL JUTT', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

INSERT OR IGNORE INTO app_settings (key, value) VALUES ('official_frames_seeded_v1', '1');
