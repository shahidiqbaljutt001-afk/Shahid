import crypto from 'crypto';
import {
  ALL_STAFF_PERMISSIONS,
  type CoinAdjustmentRequest,
  type CoinPackageItem,
  type CoinSaleRecord,
  type CustomFrameDefinition,
  type CustomRoleDefinition,
  type FrameStylePreset,
  type FrameTextFont,
  type FrameTextPosition,
  type MembershipLevel,
  type PublicUser,
  type RoomEntryPolicy,
  type StaffPermission,
  type UserPrivilegeGrant,
  type UserRole,
} from '../shared/types.ts';
import { hashPassword } from './auth.ts';
import {
  awardUserCoins,
  db,
  getCoinPolicySettings,
  getUserActivePrivileges,
  getUserById,
  getUserEffectivePermissions,
  logAdminAction,
  mapPublicUser,
  normalizeMembershipLevel,
  normalizeRole,
  parseJsonStringArray,
  parseRoomEntryPolicy,
  parseUserDecorations,
  type DbRoomRow,
  type DbUserRow,
} from './db.ts';

const VALID_PERMS = new Set<StaffPermission>(ALL_STAFF_PERMISSIONS.map((p) => p.id));
const LEVEL_RANK: Record<MembershipLevel, number> = {
  standard: 0,
  vip: 1,
  svip: 2,
  royal: 3,
  imperial: 4,
};

export function hasPermission(user: DbUserRow, perm: StaffPermission): boolean {
  if (normalizeRole(user.role) === 'super_admin') return true;
  return getUserEffectivePermissions(user).includes(perm);
}

export function canActorManageRoom(actor: DbUserRow, roomId: string): boolean {
  const role = normalizeRole(actor.role);
  if (role === 'super_admin') return true;
  const assigned = parseJsonStringArray(actor.assigned_room_ids_json);
  const roomRow = db.prepare('SELECT assigned_staff_ids_json, host_id FROM rooms WHERE id = ?').get(roomId) as
    | { assigned_staff_ids_json?: string | null; host_id?: string | null }
    | undefined;
  const roomStaff = parseJsonStringArray(roomRow?.assigned_staff_ids_json);
  if (roomRow?.host_id === actor.id) return true;
  if (assigned.length === 0 && roomStaff.length === 0) {
    // If staff has no specific room restriction assigned, allow if they hold room management permission
    return hasPermission(actor, 'manage_rooms') || hasPermission(actor, 'manage_room_entry') || hasPermission(actor, 'moderate_room_mic');
  }
  return assigned.includes(roomId) || roomStaff.includes(actor.id);
}

export function sanitizePermissions(raw: unknown): StaffPermission[] {
  if (!Array.isArray(raw)) return [];
  const out: StaffPermission[] = [];
  for (const p of raw) {
    if (typeof p === 'string' && VALID_PERMS.has(p as StaffPermission) && !out.includes(p as StaffPermission)) {
      out.push(p as StaffPermission);
    }
  }
  return out;
}

// =========================================================================
// Custom Roles Management (Owner Only)
// =========================================================================

export function listCustomRoles(): CustomRoleDefinition[] {
  const rows = db
    .prepare('SELECT id, name, base_role as baseRole, badge_color as badgeColor, permissions_json as permissionsJson, description, created_at as createdAt FROM custom_roles ORDER BY created_at DESC')
    .all() as Array<{
      id: string;
      name: string;
      baseRole: 'manager' | 'admin' | 'coin_seller';
      badgeColor: string;
      permissionsJson: string;
      description: string;
      createdAt: string;
    }>;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    baseRole: r.baseRole,
    badgeColor: r.badgeColor,
    permissions: sanitizePermissions(parseJsonStringArray(r.permissionsJson)),
    description: r.description,
    createdAt: r.createdAt,
  }));
}

export function createCustomRole(params: {
  name: string;
  baseRole: 'manager' | 'admin' | 'coin_seller';
  badgeColor: string;
  permissions: StaffPermission[];
  description?: string;
}): CustomRoleDefinition {
  const name = params.name.trim().slice(0, 40);
  if (name.length < 2) throw new Error('Role name must be at least 2 characters.');
  const baseRole = ['manager', 'admin', 'coin_seller'].includes(params.baseRole) ? params.baseRole : 'admin';
  const badgeColor = /^#[0-9a-fA-F]{6}$/.test(params.badgeColor) ? params.badgeColor : '#7C3AED';
  const permissions = sanitizePermissions(params.permissions);
  const id = `crole_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO custom_roles (id, name, base_role, badge_color, permissions_json, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, name, baseRole, badgeColor, JSON.stringify(permissions), (params.description || '').trim().slice(0, 140), now);

  return { id, name, baseRole, badgeColor, permissions, description: (params.description || '').trim().slice(0, 140), createdAt: now };
}

export function deleteCustomRole(roleId: string): boolean {
  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET custom_role_id = NULL WHERE custom_role_id = ?').run(roleId);
    const info = db.prepare('DELETE FROM custom_roles WHERE id = ?').run(roleId);
    return info.changes > 0;
  });
  return tx();
}

// =========================================================================
// Staff Creation, Assignment & Removal
// =========================================================================

export function createStaffAccount(params: {
  actor: DbUserRow;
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
}): PublicUser {
  const actorRole = normalizeRole(params.actor.role);
  if (actorRole !== 'super_admin') {
    if (actorRole === 'manager' && hasPermission(params.actor, 'manage_assigned_admins')) {
      if (params.role !== 'admin') {
        throw new Error('Managers can only create or assign Admin staff.');
      }
    } else {
      throw new Error('Only Owner / Super Admin can create new staff accounts.');
    }
  }

  const cleanUsername = params.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const cleanDisplay = params.displayName.trim().slice(0, 32);
  const cleanEmail = params.email.trim().toLowerCase();
  if (cleanUsername.length < 3 || cleanUsername.length > 20) throw new Error('Username must be 3-20 valid characters.');
  if (cleanDisplay.length < 2) throw new Error('Display name must be at least 2 characters.');
  if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
  if (params.password.length < 6) throw new Error('Password must be at least 6 characters.');

  const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(cleanUsername, cleanEmail);
  if (existing) throw new Error('Username or email already exists.');

  const safeRole: UserRole = params.role;
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const permsJson = params.permissions ? JSON.stringify(sanitizePermissions(params.permissions)) : null;
  const roomsJson = JSON.stringify((params.assignedRoomIds || []).map(String));
  const managerId = actorRole === 'manager' ? params.actor.id : params.managerId || null;
  const commissionRate = Math.max(0, Math.min(50, Number(params.commissionRate ?? 10) || 10));

  db.prepare(`
    INSERT INTO users (
      id, username, display_name, email, password_hash, avatar_url, bio, role,
      custom_role_id, permissions_json, assigned_room_ids_json, manager_id, commission_rate,
      age_verified_at, coins, xp, wins, gifts_sent_value, gifts_received_value, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1000000, 100, 0, 0, 0, ?)
  `).run(
    userId,
    cleanUsername,
    cleanDisplay,
    cleanEmail,
    hashPassword(params.password),
    '/src/assets/images/avatar_emperor_1797175835998.jpg',
    `${safeRole.replace('_', ' ').toUpperCase()} · Royal Jatt Staff`,
    safeRole,
    params.customRoleId || null,
    permsJson,
    roomsJson,
    managerId,
    commissionRate,
    now,
    now
  );

  return mapPublicUser(getUserById(userId)!);
}

export function updateStaffConfig(params: {
  actor: DbUserRow;
  targetId: string;
  role?: UserRole;
  customRoleId?: string | null;
  permissions?: StaffPermission[] | null;
  assignedRoomIds?: string[];
  managerId?: string | null;
  commissionRate?: number;
  membershipLevel?: MembershipLevel;
}): PublicUser {
  const actorRole = normalizeRole(params.actor.role);
  const target = getUserById(params.targetId);
  if (!target) throw new Error('Staff or member account not found.');
  const targetRole = normalizeRole(target.role);

  if (targetRole === 'super_admin' && actorRole !== 'super_admin') {
    throw new Error('Cannot modify Owner / Super Admin.');
  }

  if (actorRole !== 'super_admin') {
    const canManageAssignedAdmin =
      actorRole === 'manager' &&
      hasPermission(params.actor, 'manage_assigned_admins') &&
      targetRole === 'admin' &&
      (target.manager_id === params.actor.id || !target.manager_id);
    if (!canManageAssignedAdmin) {
      throw new Error('Only Owner / Super Admin (or authorized Manager for assigned Admins) can edit staff config.');
    }
    // Managers cannot escalate roles or assign permissions they do not possess
    if (params.role && params.role !== 'admin' && params.role !== 'user') {
      throw new Error('Managers cannot assign Owner, Manager, or Seller roles.');
    }
  }

  if (params.role === 'super_admin' && actorRole !== 'super_admin') {
    throw new Error('Only Owner / Super Admin can grant Owner privileges.');
  }

  const nextRole = params.role ? normalizeRole(params.role) : targetRole;
  const nextCustomRoleId = params.customRoleId !== undefined ? params.customRoleId : target.custom_role_id;
  const nextPermsJson =
    params.permissions === null
      ? null
      : params.permissions !== undefined
        ? JSON.stringify(sanitizePermissions(params.permissions))
        : target.permissions_json ?? null;
  const nextRoomsJson =
    params.assignedRoomIds !== undefined
      ? JSON.stringify(params.assignedRoomIds.map(String))
      : target.assigned_room_ids_json ?? '[]';
  const nextManagerId = params.managerId !== undefined ? params.managerId : target.manager_id ?? null;
  const nextCommission =
    params.commissionRate !== undefined
      ? Math.max(0, Math.min(50, Number(params.commissionRate) || 0))
      : target.commission_rate ?? 10;
  const nextLevel = params.membershipLevel
    ? normalizeMembershipLevel(params.membershipLevel, normalizeRole(nextRole) === 'super_admin' ? 'svip' : 'none')
    : normalizeMembershipLevel(target.membership_level);

  db.prepare(`
    UPDATE users
    SET role = ?, custom_role_id = ?, permissions_json = ?, assigned_room_ids_json = ?,
        manager_id = ?, commission_rate = ?, membership_level = ?
    WHERE id = ?
  `).run(nextRole, nextCustomRoleId, nextPermsJson, nextRoomsJson, nextManagerId, nextCommission, nextLevel, target.id);

  return mapPublicUser(getUserById(target.id)!);
}

export function listStaffMembers(actor: DbUserRow): PublicUser[] {
  const actorRole = normalizeRole(actor.role);
  if (actorRole === 'super_admin') {
    const rows = db
      .prepare("SELECT * FROM users WHERE role != 'user' ORDER BY created_at DESC LIMIT 200")
      .all() as DbUserRow[];
    return rows.map(mapPublicUser);
  }
  if (actorRole === 'manager') {
    const rows = db
      .prepare("SELECT * FROM users WHERE role = 'admin' AND (manager_id = ? OR manager_id IS NULL) ORDER BY created_at DESC LIMIT 100")
      .all(actor.id) as DbUserRow[];
    return rows.map(mapPublicUser);
  }
  return [];
}

// =========================================================================
// Frame, VIP Entry Animation & Membership Level Privileges System
// =========================================================================

const VALID_FRAME_STYLES = new Set<FrameStylePreset>([
  'golden',
  'diamond',
  'neon',
  'luxury',
  'modern',
  'fashion',
  'floral',
  'celestial',
  'fire',
  'royal_gold',
]);
const VALID_TEXT_FONTS = new Set<FrameTextFont>(['display', 'serif', 'modern', 'bold', 'mono', 'script']);
const VALID_TEXT_POSITIONS = new Set<FrameTextPosition>(['bottom', 'top', 'ribbon', 'top_banner']);
const VALID_ANIMS = new Set(['shimmer', 'pulse', 'aurora', 'crown_rain', 'none']);

function safeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;
}

function safeIsoOrNull(val: unknown): string | null {
  if (val === null || val === '') return null;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const ts = Date.parse(trimmed);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString();
}

function mapCustomFrameRow(r: Record<string, unknown>): CustomFrameDefinition {
  const rawStyle = String(r.frame_style || 'royal_gold') as FrameStylePreset;
  const rawFont = String(r.text_font || 'display') as FrameTextFont;
  const rawPos = String(r.text_position || 'bottom') as FrameTextPosition;
  const rawAnim = String(r.animation_style || 'shimmer');
  return {
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ''),
    category: (r.category as CustomFrameDefinition['category']) || 'frame',
    membershipLevel: normalizeMembershipLevel(r.membership_level),
    frameStyle: VALID_FRAME_STYLES.has(rawStyle) ? rawStyle : 'royal_gold',
    badgeLabel: String(r.badge_label || 'VIP'),
    primaryColor: safeHex(r.primary_color, '#D4AF37'),
    secondaryColor: safeHex(r.secondary_color, '#7C3AED'),
    animationStyle: (VALID_ANIMS.has(rawAnim) ? rawAnim : 'shimmer') as CustomFrameDefinition['animationStyle'],
    frameImageUrl: r.frame_image_url ? String(r.frame_image_url) : null,
    enabled: r.enabled === undefined ? true : Boolean(r.enabled),
    isPublished: r.is_published === undefined ? true : Boolean(r.is_published),
    shopVisible: r.shop_visible === undefined ? true : Boolean(r.shop_visible),
    availableUntil: r.available_until ? String(r.available_until) : null,
    customText: r.custom_text ? String(r.custom_text) : null,
    textColor: safeHex(r.text_color, '#FFF3B0'),
    textBgColor: safeHex(r.text_bg_color, '#140826'),
    textFont: VALID_TEXT_FONTS.has(rawFont) ? rawFont : 'display',
    textSize: Math.max(7, Math.min(16, Math.round(Number(r.text_size ?? 9) || 9))),
    textPosition: VALID_TEXT_POSITIONS.has(rawPos) ? rawPos : 'bottom',
    personalizedForUserId: r.personalized_for_user_id ? String(r.personalized_for_user_id) : null,
    personalizedForName: r.personalized_for_name ? String(r.personalized_for_name) : null,
    defaultDurationDays: Number(r.default_duration_days ?? 30),
    approvedForStaff: Boolean(r.approved_for_staff),
    priceCoins: Number(r.price_coins ?? 0),
    createdBy: String(r.created_by || 'Owner'),
    createdAt: String(r.created_at),
    updatedAt: r.updated_at ? String(r.updated_at) : null,
  };
}

export function listCustomFrames(onlyApprovedForStaff = false): CustomFrameDefinition[] {
  const rows = onlyApprovedForStaff
    ? (db.prepare('SELECT * FROM custom_frames WHERE approved_for_staff = 1 AND COALESCE(enabled, 1) = 1 ORDER BY created_at DESC').all() as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM custom_frames ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map(mapCustomFrameRow);
}

export interface CreateCustomFrameInput {
  actorName: string;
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

function resolvePersonalizedUser(identifier?: string | null): { userId: string | null; displayName: string | null } {
  if (!identifier || !identifier.trim()) return { userId: null, displayName: null };
  const clean = identifier.trim();
  const stripped = clean.toLowerCase().replace(/^@/, '');
  const row =
    (db.prepare('SELECT id, username, display_name FROM users WHERE id = ?').get(clean) as
      | { id: string; username: string; display_name: string }
      | undefined) ||
    (db.prepare('SELECT id, username, display_name FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?').get(stripped, stripped) as
      | { id: string; username: string; display_name: string }
      | undefined);
  if (!row) return { userId: null, displayName: clean.slice(0, 40) };
  return { userId: row.id, displayName: `${row.display_name} (@${row.username})` };
}

export function createCustomFrame(params: CreateCustomFrameInput): CustomFrameDefinition {
  const name = params.name.trim().slice(0, 48);
  if (name.length < 2) throw new Error('Frame or privilege name must be at least 2 characters.');
  const id = `cf_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const cat = ['frame', 'entry', 'membership'].includes(params.category) ? params.category : 'frame';
  const level = normalizeMembershipLevel(params.membershipLevel);
  const style: FrameStylePreset =
    params.frameStyle && VALID_FRAME_STYLES.has(params.frameStyle) ? params.frameStyle : 'royal_gold';
  const badgeLabel = (params.badgeLabel || level.toUpperCase()).trim().slice(0, 18);
  const primary = safeHex(params.primaryColor, '#D4AF37');
  const secondary = safeHex(params.secondaryColor, '#7C3AED');
  const anim = (VALID_ANIMS.has(params.animationStyle) ? params.animationStyle : 'shimmer') as CustomFrameDefinition['animationStyle'];
  const frameImageUrl =
    typeof params.frameImageUrl === 'string' && params.frameImageUrl.startsWith('/api/frame-media/')
      ? params.frameImageUrl
      : null;
  const enabled = params.enabled !== false;
  const isPublished = params.isPublished !== false;
  const shopVisible = params.shopVisible !== false;
  const availableUntil = safeIsoOrNull(params.availableUntil);
  const description = typeof params.description === 'string' ? params.description.trim().slice(0, 180) : '';
  const customText = typeof params.customText === 'string' && params.customText.trim() ? params.customText.trim().slice(0, 28) : null;
  const textColor = safeHex(params.textColor, '#FFF3B0');
  const textBgColor = safeHex(params.textBgColor, '#140826');
  const textFont: FrameTextFont = params.textFont && VALID_TEXT_FONTS.has(params.textFont) ? params.textFont : 'display';
  const textSize = Math.max(7, Math.min(16, Math.round(Number(params.textSize ?? 9) || 9)));
  const textPosition: FrameTextPosition =
    params.textPosition && VALID_TEXT_POSITIONS.has(params.textPosition) ? params.textPosition : 'bottom';
  const personal = resolvePersonalizedUser(params.personalizedForUserId || params.personalizedForName);
  const days = Math.max(0, Math.min(3650, Math.floor(params.defaultDurationDays || 0)));
  const price = Math.max(0, Math.min(100_000_000, Math.floor(params.priceCoins || 0)));

  db.prepare(`
    INSERT INTO custom_frames (
      id, name, description, category, membership_level, frame_style, badge_label,
      primary_color, secondary_color, animation_style, frame_image_url, enabled,
      shop_visible, is_published, available_until, custom_text, text_color, text_bg_color,
      text_font, text_size, text_position, personalized_for_user_id, personalized_for_name,
      default_duration_days, approved_for_staff, price_coins, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    name,
    description,
    cat,
    level,
    style,
    badgeLabel,
    primary,
    secondary,
    anim,
    frameImageUrl,
    enabled ? 1 : 0,
    shopVisible ? 1 : 0,
    isPublished ? 1 : 0,
    availableUntil,
    customText,
    textColor,
    textBgColor,
    textFont,
    textSize,
    textPosition,
    personal.userId,
    personal.displayName,
    days,
    params.approvedForStaff ? 1 : 0,
    price,
    params.actorName,
    now,
    now
  );

  return listCustomFrames(false).find((f) => f.id === id)!;
}

export function updateCustomFrame(
  frameId: string,
  patch: Partial<CreateCustomFrameInput>
): CustomFrameDefinition {
  const existing = listCustomFrames(false).find((f) => f.id === frameId);
  if (!existing) throw new Error('Custom frame not found.');

  const nextName =
    typeof patch.name === 'string' && patch.name.trim().length >= 2 ? patch.name.trim().slice(0, 48) : existing.name;
  const nextDesc =
    typeof patch.description === 'string' ? patch.description.trim().slice(0, 180) : existing.description || '';
  const nextCat =
    patch.category && ['frame', 'entry', 'membership'].includes(patch.category) ? patch.category : existing.category;
  const nextLevel = patch.membershipLevel ? normalizeMembershipLevel(patch.membershipLevel) : existing.membershipLevel;
  const nextStyle: FrameStylePreset =
    patch.frameStyle && VALID_FRAME_STYLES.has(patch.frameStyle)
      ? patch.frameStyle
      : existing.frameStyle || 'royal_gold';
  const nextBadge =
    typeof patch.badgeLabel === 'string' && patch.badgeLabel.trim()
      ? patch.badgeLabel.trim().slice(0, 18)
      : existing.badgeLabel;
  const nextPrimary = patch.primaryColor ? safeHex(patch.primaryColor, existing.primaryColor) : existing.primaryColor;
  const nextSecondary = patch.secondaryColor ? safeHex(patch.secondaryColor, existing.secondaryColor) : existing.secondaryColor;
  const nextAnim =
    patch.animationStyle && VALID_ANIMS.has(patch.animationStyle)
      ? patch.animationStyle
      : existing.animationStyle;
  const nextImage =
    patch.frameImageUrl === null
      ? null
      : typeof patch.frameImageUrl === 'string' && patch.frameImageUrl.startsWith('/api/frame-media/')
        ? patch.frameImageUrl
        : existing.frameImageUrl ?? null;
  const nextEnabled = typeof patch.enabled === 'boolean' ? patch.enabled : existing.enabled !== false;
  const nextPublished = typeof patch.isPublished === 'boolean' ? patch.isPublished : existing.isPublished !== false;
  const nextShopVisible = typeof patch.shopVisible === 'boolean' ? patch.shopVisible : existing.shopVisible !== false;
  const nextAvail =
    patch.availableUntil !== undefined ? safeIsoOrNull(patch.availableUntil) : existing.availableUntil || null;
  const nextCustomText =
    patch.customText !== undefined
      ? typeof patch.customText === 'string' && patch.customText.trim()
        ? patch.customText.trim().slice(0, 28)
        : null
      : existing.customText || null;
  const nextTextColor = patch.textColor ? safeHex(patch.textColor, existing.textColor || '#FFF3B0') : existing.textColor || '#FFF3B0';
  const nextTextBgColor = patch.textBgColor ? safeHex(patch.textBgColor, existing.textBgColor || '#140826') : existing.textBgColor || '#140826';
  const nextTextFont: FrameTextFont =
    patch.textFont && VALID_TEXT_FONTS.has(patch.textFont) ? patch.textFont : existing.textFont || 'display';
  const nextTextSize =
    patch.textSize !== undefined && Number.isFinite(Number(patch.textSize))
      ? Math.max(7, Math.min(16, Math.round(Number(patch.textSize))))
      : existing.textSize || 9;
  const nextTextPos: FrameTextPosition =
    patch.textPosition && VALID_TEXT_POSITIONS.has(patch.textPosition)
      ? patch.textPosition
      : existing.textPosition || 'bottom';
  const personal =
    patch.personalizedForUserId !== undefined || patch.personalizedForName !== undefined
      ? resolvePersonalizedUser(patch.personalizedForUserId ?? patch.personalizedForName)
      : { userId: existing.personalizedForUserId || null, displayName: existing.personalizedForName || null };
  const nextApproved = typeof patch.approvedForStaff === 'boolean' ? patch.approvedForStaff : existing.approvedForStaff;
  const nextDays =
    typeof patch.defaultDurationDays === 'number' && Number.isFinite(patch.defaultDurationDays)
      ? Math.max(0, Math.min(3650, Math.floor(patch.defaultDurationDays)))
      : existing.defaultDurationDays;
  const nextPrice =
    typeof patch.priceCoins === 'number' && Number.isFinite(patch.priceCoins)
      ? Math.max(0, Math.min(100_000_000, Math.floor(patch.priceCoins)))
      : existing.priceCoins;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE custom_frames
     SET name = ?, description = ?, category = ?, membership_level = ?, frame_style = ?,
         badge_label = ?, primary_color = ?, secondary_color = ?, animation_style = ?,
         frame_image_url = ?, enabled = ?, is_published = ?, shop_visible = ?, available_until = ?,
         custom_text = ?, text_color = ?, text_bg_color = ?, text_font = ?, text_size = ?, text_position = ?,
         personalized_for_user_id = ?, personalized_for_name = ?,
         approved_for_staff = ?, default_duration_days = ?, price_coins = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextDesc,
    nextCat,
    nextLevel,
    nextStyle,
    nextBadge,
    nextPrimary,
    nextSecondary,
    nextAnim,
    nextImage,
    nextEnabled ? 1 : 0,
    nextPublished ? 1 : 0,
    nextShopVisible ? 1 : 0,
    nextAvail,
    nextCustomText,
    nextTextColor,
    nextTextBgColor,
    nextTextFont,
    nextTextSize,
    nextTextPos,
    personal.userId,
    personal.displayName,
    nextApproved ? 1 : 0,
    nextDays,
    nextPrice,
    now,
    frameId
  );

  return listCustomFrames(false).find((f) => f.id === frameId)!;
}

export function deleteCustomFrame(frameId: string): boolean {
  const customKey = `custom:${frameId}`;
  const tx = db.transaction(() => {
    const equippedRows = db
      .prepare('SELECT * FROM users WHERE decorations_json LIKE ?')
      .all(`%${customKey}%`) as DbUserRow[];
    for (const u of equippedRows) {
      const dec = parseUserDecorations(u);
      if (dec.frame === customKey) {
        dec.frame = 'none';
        db.prepare('UPDATE users SET decorations_json = ? WHERE id = ?').run(JSON.stringify(dec), u.id);
      }
    }
    db.prepare("UPDATE user_privilege_grants SET status = 'revoked' WHERE frame_id = ? AND status = 'active'").run(frameId);
    return db.prepare('DELETE FROM custom_frames WHERE id = ?').run(frameId);
  });
  return tx().changes > 0;
}

export function purchaseCustomFrame(params: {
  userId: string;
  frameId: string;
  equip?: boolean;
}): { user: DbUserRow; frame: CustomFrameDefinition; spentCoins: number; expiresAt: string | null } {
  const frame = listCustomFrames(false).find((f) => f.id === params.frameId);
  if (!frame || frame.enabled === false || frame.isPublished === false) {
    throw new Error('This frame is currently unavailable.');
  }
  if (frame.shopVisible === false) {
    throw new Error('This exclusive frame can only be granted by an Admin.');
  }
  if (frame.availableUntil && Date.parse(frame.availableUntil) <= Date.now()) {
    throw new Error('This limited-edition frame has expired and is no longer available.');
  }
  if (frame.personalizedForUserId && frame.personalizedForUserId !== params.userId) {
    throw new Error('This personalized frame was crafted exclusively for another member.');
  }

  const tx = db.transaction(() => {
    const user = getUserById(params.userId);
    if (!user) throw new Error('User not found.');

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const cost = Math.max(0, Math.floor(frame.priceCoins || 0));

    if (cost > 0) {
      const updateResult = db
        .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
        .run(cost, user.id, cost);
      if (updateResult.changes === 0) {
        throw new Error(`Not enough Royal Coins. Need ${cost.toLocaleString()} coins.`);
      }
      db.prepare(
        'INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        crypto.randomUUID(),
        user.id,
        -cost,
        `Frame Shop: ${frame.name}`,
        user.id,
        user.display_name,
        'shop',
        nowIso
      );
    }

    // Extend active grant if user already owns this frame with a finite expiry
    const existing = db
      .prepare(
        "SELECT id, expires_at FROM user_privilege_grants WHERE user_id = ? AND frame_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1"
      )
      .get(user.id, frame.id) as { id: string; expires_at: string | null } | undefined;

    let expiresAt: string | null = null;
    if (frame.defaultDurationDays > 0) {
      const baseMs =
        existing?.expires_at && Date.parse(existing.expires_at) > now ? Date.parse(existing.expires_at) : now;
      expiresAt = new Date(baseMs + frame.defaultDurationDays * 86400_000).toISOString();
    } else {
      expiresAt = null;
    }

    if (existing) {
      db.prepare(
        "UPDATE user_privilege_grants SET expires_at = ?, status = 'active', frame_name = ?, membership_level = ? WHERE id = ?"
      ).run(expiresAt, frame.name, frame.membershipLevel, existing.id);
    } else {
      db.prepare(`
        INSERT INTO user_privilege_grants (
          id, user_id, frame_id, frame_name, category, membership_level,
          granted_by_id, granted_by_name, starts_at, expires_at, status, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'shop', 'Frame Shop', ?, ?, 'active', ?, ?)
      `).run(
        `grant_${crypto.randomUUID().slice(0, 12)}`,
        user.id,
        frame.id,
        frame.name,
        frame.category,
        frame.membershipLevel,
        nowIso,
        expiresAt,
        cost > 0 ? `Purchased for ${cost.toLocaleString()} coins` : 'Claimed Free from Frame Shop',
        nowIso
      );
    }

    // Elevate membership/VIP tier if this frame is VIP/SVIP/Royal/Imperial
    const currentLevel = normalizeMembershipLevel(user.membership_level);
    if (LEVEL_RANK[frame.membershipLevel] > LEVEL_RANK[currentLevel]) {
      const nextVip =
        frame.membershipLevel === 'vip'
          ? 'vip'
          : frame.membershipLevel !== 'standard'
            ? 'svip'
            : user.vip_tier;
      db.prepare('UPDATE users SET membership_level = ?, vip_tier = ? WHERE id = ?').run(
        frame.membershipLevel,
        nextVip || 'none',
        user.id
      );
    }

    if (params.equip !== false && frame.category === 'frame') {
      const freshUser = getUserById(user.id)!;
      const nextDec = parseUserDecorations(freshUser);
      nextDec.frame = `custom:${frame.id}`;
      db.prepare('UPDATE users SET decorations_json = ? WHERE id = ?').run(JSON.stringify(nextDec), user.id);
    }

    return {
      user: getUserById(user.id)!,
      frame,
      spentCoins: cost,
      expiresAt,
    };
  });

  return tx();
}

export function assignUserPrivilege(params: {
  actor: DbUserRow;
  targetIdentifier: string;
  frameId: string;
  durationDays?: number;
  note?: string;
}): UserPrivilegeGrant {
  const actorRole = normalizeRole(params.actor.role);
  if (actorRole !== 'super_admin' && !hasPermission(params.actor, 'assign_approved_frames')) {
    throw new Error('You do not have permission to assign frames or VIP privileges.');
  }

  const target =
    (db.prepare('SELECT * FROM users WHERE id = ?').get(params.targetIdentifier) as DbUserRow | undefined) ||
    (db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
      .get(params.targetIdentifier.trim().toLowerCase().replace(/^@/, ''), params.targetIdentifier.trim().toLowerCase()) as
      | DbUserRow
      | undefined);
  if (!target) throw new Error('Target user not found.');

  const frame = listCustomFrames(false).find((f) => f.id === params.frameId);
  if (!frame) throw new Error('Frame or privilege item not found.');

  if (actorRole !== 'super_admin' && !frame.approvedForStaff) {
    throw new Error('This frame/privilege is Owner-exclusive and not approved for staff assignment.');
  }

  const days =
    params.durationDays !== undefined
      ? Math.max(0, Math.min(3650, Math.floor(params.durationDays)))
      : frame.defaultDurationDays;
  const now = new Date();
  const startsAt = now.toISOString();
  const expiresAt = days > 0 ? new Date(now.getTime() + days * 86400_000).toISOString() : null;
  const id = `grant_${crypto.randomUUID().slice(0, 12)}`;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO user_privilege_grants (
        id, user_id, frame_id, frame_name, category, membership_level,
        granted_by_id, granted_by_name, starts_at, expires_at, status, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(
      id,
      target.id,
      frame.id,
      frame.name,
      frame.category,
      frame.membershipLevel,
      params.actor.id,
      params.actor.display_name,
      startsAt,
      expiresAt,
      (params.note || '').trim().slice(0, 120),
      startsAt
    );

    // Elevate user membership level / VIP tier if this grant is higher
    const currentLevel = normalizeMembershipLevel(target.membership_level);
    if (LEVEL_RANK[frame.membershipLevel] > LEVEL_RANK[currentLevel]) {
      const nextVip = frame.membershipLevel === 'vip' ? 'vip' : frame.membershipLevel !== 'standard' ? 'svip' : target.vip_tier;
      db.prepare('UPDATE users SET membership_level = ?, vip_tier = ? WHERE id = ?').run(
        frame.membershipLevel,
        nextVip || 'none',
        target.id
      );
    }
  });
  tx();

  const created = getUserActivePrivileges(target.id).find((g) => g.id === id);
  return (
    created || {
      id,
      userId: target.id,
      frameId: frame.id,
      frameName: frame.name,
      category: frame.category,
      membershipLevel: frame.membershipLevel,
      grantedById: params.actor.id,
      grantedByName: params.actor.display_name,
      startsAt,
      expiresAt,
      status: 'active',
      note: (params.note || '').trim(),
      createdAt: startsAt,
    }
  );
}

export function listAllPrivilegeGrants(limit = 100): UserPrivilegeGrant[] {
  const nowIso = new Date().toISOString();
  db.prepare(
    "UPDATE user_privilege_grants SET status = 'expired' WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?"
  ).run(nowIso);

  return db
    .prepare(
      `SELECT
         g.id, g.user_id as userId, u.username, u.display_name as displayName,
         g.frame_id as frameId, g.frame_name as frameName, g.category,
         g.membership_level as membershipLevel, g.granted_by_id as grantedById,
         g.granted_by_name as grantedByName, g.starts_at as startsAt,
         g.expires_at as expiresAt, g.status, g.note, g.created_at as createdAt,
         cf.badge_label as badgeLabel, cf.primary_color as primaryColor,
         cf.secondary_color as secondaryColor, cf.animation_style as animationStyle,
         cf.frame_image_url as frameImageUrl
       FROM user_privilege_grants g
       JOIN users u ON u.id = g.user_id
       LEFT JOIN custom_frames cf ON cf.id = g.frame_id
       ORDER BY g.created_at DESC
       LIMIT ?`
    )
    .all(limit) as UserPrivilegeGrant[];
}

export function updatePrivilegeGrantStatus(params: {
  grantId: string;
  action: 'revoke' | 'renew';
  renewDays?: number;
}): { ok: boolean; userId?: string; frameId?: string } {
  const existing = db.prepare('SELECT id, user_id, frame_id FROM user_privilege_grants WHERE id = ?').get(params.grantId) as
    | { id: string; user_id: string; frame_id: string }
    | undefined;
  if (!existing) return { ok: false };

  if (params.action === 'revoke') {
    db.prepare("UPDATE user_privilege_grants SET status = 'revoked' WHERE id = ?").run(params.grantId);
    const userRow = getUserById(existing.user_id);
    if (userRow) {
      const dec = parseUserDecorations(userRow);
      if (dec.frame === `custom:${existing.frame_id}`) {
        dec.frame = 'none';
        db.prepare('UPDATE users SET decorations_json = ? WHERE id = ?').run(JSON.stringify(dec), existing.user_id);
      }
    }
    return { ok: true, userId: existing.user_id, frameId: existing.frame_id };
  }

  const days = Math.max(1, Math.min(3650, Math.floor(params.renewDays ?? 30)));
  const newExpires = new Date(Date.now() + days * 86400_000).toISOString();
  db.prepare("UPDATE user_privilege_grants SET status = 'active', expires_at = ? WHERE id = ?").run(newExpires, params.grantId);
  return { ok: true, userId: existing.user_id, frameId: existing.frame_id };
}

// =========================================================================
// Room Entry Restrictions & Staff Room Assignment
// =========================================================================

export function updateRoomPolicyAndStaff(params: {
  roomId: string;
  entryPolicy?: RoomEntryPolicy;
  assignedStaffIds?: string[];
}) {
  const row = db.prepare('SELECT id FROM rooms WHERE id = ?').get(params.roomId);
  if (!row) throw new Error('Room not found.');

  if (params.entryPolicy) {
    const cleanPolicy: RoomEntryPolicy = {
      mode: ['open', 'vip_only', 'min_level', 'frame_required', 'whitelist_only'].includes(params.entryPolicy.mode)
        ? params.entryPolicy.mode
        : 'open',
      minMembershipLevel: params.entryPolicy.minMembershipLevel || 'vip',
      requiredFrameId: params.entryPolicy.requiredFrameId || null,
      allowedUserIds: Array.isArray(params.entryPolicy.allowedUserIds)
        ? params.entryPolicy.allowedUserIds.map(String)
        : [],
      note: (params.entryPolicy.note || '').trim().slice(0, 120),
    };
    db.prepare('UPDATE rooms SET entry_policy_json = ? WHERE id = ?').run(JSON.stringify(cleanPolicy), params.roomId);
  }

  if (params.assignedStaffIds) {
    db.prepare('UPDATE rooms SET assigned_staff_ids_json = ? WHERE id = ?').run(
      JSON.stringify(params.assignedStaffIds.map(String)),
      params.roomId
    );
  }
}

export function checkUserRoomEntryAllowed(user: DbUserRow, room: DbRoomRow): { allowed: boolean; reason?: string } {
  const role = normalizeRole(user.role);
  if (role === 'super_admin') return { allowed: true };
  if (room.host_id === user.id) return { allowed: true };

  const roomStaff = parseJsonStringArray(room.assigned_staff_ids_json);
  const userRooms = parseJsonStringArray(user.assigned_room_ids_json);
  if (roomStaff.includes(user.id) || userRooms.includes(room.id)) {
    return { allowed: true };
  }

  const policy = parseRoomEntryPolicy(room.entry_policy_json);
  if (policy.mode === 'open') return { allowed: true };

  if (policy.mode === 'vip_only') {
    const level = normalizeMembershipLevel(user.membership_level, normalizeRole(user.role) === 'admin' ? 'vip' : (user.vip_tier || 'none'));
    if (LEVEL_RANK[level] >= LEVEL_RANK.vip || user.vip_tier === 'vip' || user.vip_tier === 'svip') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'This room is restricted to VIP / SVIP members.' };
  }

  if (policy.mode === 'min_level') {
    const reqLevel = policy.minMembershipLevel || 'vip';
    const level = normalizeMembershipLevel(user.membership_level, user.vip_tier || 'none');
    if (LEVEL_RANK[level] >= LEVEL_RANK[reqLevel]) return { allowed: true };
    return { allowed: false, reason: `Requires ${reqLevel.toUpperCase()} membership level or higher to enter.` };
  }

  if (policy.mode === 'frame_required' && policy.requiredFrameId) {
    const grants = getUserActivePrivileges(user.id);
    if (grants.some((g) => g.frameId === policy.requiredFrameId)) return { allowed: true };
    return { allowed: false, reason: 'This room requires an active Royal VIP Frame or Entry Pass.' };
  }

  if (policy.mode === 'whitelist_only') {
    const allowedIds = policy.allowedUserIds || [];
    if (allowedIds.includes(user.id) || allowedIds.includes(user.username)) return { allowed: true };
    return { allowed: false, reason: 'Room entry is currently whitelist-only.' };
  }

  return { allowed: true };
}

// =========================================================================
// Coin Packages, Coin Seller Sales & Sensitive Approvals
// =========================================================================

export function listCoinPackages(onlyEnabled = false): CoinPackageItem[] {
  const rows = onlyEnabled
    ? (db.prepare('SELECT * FROM coin_packages WHERE enabled = 1 ORDER BY coins ASC').all() as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM coin_packages ORDER BY coins ASC').all() as Array<Record<string, unknown>>);
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    coins: Number(r.coins),
    bonusCoins: Number(r.bonus_coins ?? 0),
    priceLabel: String(r.price_label || '$0.99'),
    commissionPct: Number(r.commission_pct ?? 10),
    requiresApproval: Boolean(r.requires_approval),
    enabled: Boolean(r.enabled),
    createdAt: String(r.created_at),
  }));
}

export function createCoinPackage(params: {
  name: string;
  coins: number;
  bonusCoins: number;
  priceLabel: string;
  commissionPct: number;
  requiresApproval: boolean;
}): CoinPackageItem {
  const name = params.name.trim().slice(0, 48);
  if (name.length < 2) throw new Error('Package name must be at least 2 characters.');
  const coins = Math.max(1000, Math.min(9_999_999_999_999, Math.floor(params.coins)));
  const bonusCoins = Math.max(0, Math.min(9_999_999_999_999, Math.floor(params.bonusCoins || 0)));
  const commissionPct = Math.max(0, Math.min(50, Number(params.commissionPct) || 0));
  const id = `pkg_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO coin_packages (id, name, coins, bonus_coins, price_label, commission_pct, requires_approval, enabled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(id, name, coins, bonusCoins, params.priceLabel.trim().slice(0, 20) || '$1.99', commissionPct, params.requiresApproval ? 1 : 0, now);

  return {
    id,
    name,
    coins,
    bonusCoins,
    priceLabel: params.priceLabel.trim().slice(0, 20) || '$1.99',
    commissionPct,
    requiresApproval: params.requiresApproval,
    enabled: true,
    createdAt: now,
  };
}

export function toggleCoinPackage(packageId: string, enabled: boolean): boolean {
  const info = db.prepare('UPDATE coin_packages SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, packageId);
  return info.changes > 0;
}

export function sellCoinPackage(params: {
  seller: DbUserRow;
  buyerIdentifier: string;
  packageId: string;
  note?: string;
}): {
  status: 'completed' | 'pending';
  sale: CoinSaleRecord;
  buyerCoins?: number;
} {
  const sellerRole = normalizeRole(params.seller.role);
  if (sellerRole !== 'super_admin' && !hasPermission(params.seller, 'sell_coin_packages')) {
    throw new Error('You do not have permission to sell coin packages.');
  }

  const buyer =
    (db.prepare('SELECT * FROM users WHERE id = ?').get(params.buyerIdentifier) as DbUserRow | undefined) ||
    (db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
      .get(params.buyerIdentifier.trim().toLowerCase().replace(/^@/, ''), params.buyerIdentifier.trim().toLowerCase()) as
      | DbUserRow
      | undefined);
  if (!buyer) throw new Error('Buyer @username or email not found.');

  // CRITICAL SECURITY RULE: Coin Sellers cannot sell to themselves or modify their own balance
  if (buyer.id === params.seller.id && sellerRole !== 'super_admin') {
    throw new Error('Security Lock: Coin Sellers cannot credit or modify their own coin balance.');
  }

  const pkg = listCoinPackages(false).find((p) => p.id === params.packageId);
  if (!pkg || !pkg.enabled) throw new Error('Selected coin package is unavailable.');

  const totalCoins = pkg.coins + pkg.bonusCoins;
  const effectivePct =
    typeof params.seller.commission_rate === 'number' && params.seller.commission_rate > 0
      ? Math.max(pkg.commissionPct, params.seller.commission_rate)
      : pkg.commissionPct;
  const commissionCoins = Math.floor((totalCoins * effectivePct) / 100);
  const now = new Date().toISOString();
  const saleId = `sale_${crypto.randomUUID().slice(0, 12)}`;
  const policy = getCoinPolicySettings();

  const needsApproval =
    sellerRole !== 'super_admin' &&
    (pkg.requiresApproval || totalCoins > policy.sensitiveApprovalThreshold);

  const tx = db.transaction(() => {
    if (needsApproval) {
      db.prepare(`
        INSERT INTO coin_sales (
          id, seller_id, seller_name, buyer_id, buyer_username, buyer_display_name,
          package_id, package_name, coins_credited, commission_pct, commission_coins,
          status, approved_by_name, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)
      `).run(
        saleId,
        params.seller.id,
        params.seller.display_name,
        buyer.id,
        buyer.username,
        buyer.display_name,
        pkg.id,
        pkg.name,
        totalCoins,
        effectivePct,
        commissionCoins,
        (params.note || '').trim().slice(0, 120),
        now
      );

      db.prepare(`
        INSERT INTO coin_adjustment_requests (
          id, requester_id, requester_name, requester_role, target_user_id, target_username,
          target_display_name, delta, reason, request_type, package_id, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'package_sale', ?, 'pending', ?)
      `).run(
        saleId,
        params.seller.id,
        params.seller.display_name,
        sellerRole,
        buyer.id,
        buyer.username,
        buyer.display_name,
        totalCoins,
        `Coin Package Sale: ${pkg.name} (+${totalCoins.toLocaleString()})`,
        pkg.id,
        now
      );

      return {
        status: 'pending' as const,
        sale: {
          id: saleId,
          sellerId: params.seller.id,
          sellerName: params.seller.display_name,
          buyerId: buyer.id,
          buyerUsername: buyer.username,
          buyerDisplayName: buyer.display_name,
          packageId: pkg.id,
          packageName: pkg.name,
          coinsCredited: totalCoins,
          commissionPct: effectivePct,
          commissionCoins,
          status: 'pending' as const,
          approvedByName: null,
          note: (params.note || '').trim(),
          createdAt: now,
        },
      };
    }

    const nextCoins = awardUserCoins(
      buyer.id,
      totalCoins,
      `Coin Package: ${pkg.name} (Seller: ${params.seller.display_name})`,
      undefined,
      { actorId: params.seller.id, actorName: params.seller.display_name, category: 'sales' }
    );

    db.prepare(`
      INSERT INTO coin_sales (
        id, seller_id, seller_name, buyer_id, buyer_username, buyer_display_name,
        package_id, package_name, coins_credited, commission_pct, commission_coins,
        status, approved_by_name, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)
    `).run(
      saleId,
      params.seller.id,
      params.seller.display_name,
      buyer.id,
      buyer.username,
      buyer.display_name,
      pkg.id,
      pkg.name,
      totalCoins,
      effectivePct,
      commissionCoins,
      sellerRole === 'super_admin' ? params.seller.display_name : 'Auto-Authorized',
      (params.note || '').trim().slice(0, 120),
      now
    );

    return {
      status: 'completed' as const,
      buyerCoins: nextCoins,
      sale: {
        id: saleId,
        sellerId: params.seller.id,
        sellerName: params.seller.display_name,
        buyerId: buyer.id,
        buyerUsername: buyer.username,
        buyerDisplayName: buyer.display_name,
        packageId: pkg.id,
        packageName: pkg.name,
        coinsCredited: totalCoins,
        commissionPct: effectivePct,
        commissionCoins,
        status: 'completed' as const,
        approvedByName: sellerRole === 'super_admin' ? params.seller.display_name : 'Auto-Authorized',
        note: (params.note || '').trim(),
        createdAt: now,
      },
    };
  });

  return tx();
}

export function listCoinSales(actor: DbUserRow, limit = 80): CoinSaleRecord[] {
  const role = normalizeRole(actor.role);
  const rows =
    role === 'coin_seller'
      ? (db.prepare('SELECT * FROM coin_sales WHERE seller_id = ? ORDER BY created_at DESC LIMIT ?').all(actor.id, limit) as Array<Record<string, unknown>>)
      : (db.prepare('SELECT * FROM coin_sales ORDER BY created_at DESC LIMIT ?').all(limit) as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    sellerId: String(r.seller_id),
    sellerName: String(r.seller_name),
    buyerId: String(r.buyer_id),
    buyerUsername: String(r.buyer_username),
    buyerDisplayName: String(r.buyer_display_name),
    packageId: r.package_id ? String(r.package_id) : null,
    packageName: String(r.package_name),
    coinsCredited: Number(r.coins_credited),
    commissionPct: Number(r.commission_pct),
    commissionCoins: Number(r.commission_coins),
    status: (r.status as CoinSaleRecord['status']) || 'completed',
    approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
    note: String(r.note || ''),
    createdAt: String(r.created_at),
  }));
}

export function createSensitiveCoinRequest(params: {
  requester: DbUserRow;
  target: DbUserRow;
  delta: number;
  reason: string;
}): CoinAdjustmentRequest {
  const id = `creq_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO coin_adjustment_requests (
      id, requester_id, requester_name, requester_role, target_user_id, target_username,
      target_display_name, delta, reason, request_type, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'adjustment', 'pending', ?)
  `).run(
    id,
    params.requester.id,
    params.requester.display_name,
    normalizeRole(params.requester.role),
    params.target.id,
    params.target.username,
    params.target.display_name,
    Math.floor(params.delta),
    params.reason.slice(0, 100),
    now
  );

  return {
    id,
    requesterId: params.requester.id,
    requesterName: params.requester.display_name,
    requesterRole: normalizeRole(params.requester.role),
    targetUserId: params.target.id,
    targetUsername: params.target.username,
    targetDisplayName: params.target.display_name,
    delta: Math.floor(params.delta),
    reason: params.reason.slice(0, 100),
    requestType: 'adjustment',
    status: 'pending',
    createdAt: now,
  };
}

export function listCoinAdjustmentRequests(limit = 60): CoinAdjustmentRequest[] {
  const rows = db
    .prepare('SELECT * FROM coin_adjustment_requests ORDER BY CASE WHEN status = \'pending\' THEN 0 ELSE 1 END, created_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    requesterId: String(r.requester_id),
    requesterName: String(r.requester_name),
    requesterRole: normalizeRole(r.requester_role),
    targetUserId: String(r.target_user_id),
    targetUsername: String(r.target_username),
    targetDisplayName: String(r.target_display_name),
    delta: Number(r.delta),
    reason: String(r.reason),
    requestType: (r.request_type as 'adjustment' | 'package_sale') || 'adjustment',
    packageId: r.package_id ? String(r.package_id) : null,
    status: (r.status as CoinAdjustmentRequest['status']) || 'pending',
    reviewedByName: r.reviewed_by_name ? String(r.reviewed_by_name) : null,
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function reviewCoinAdjustmentRequest(params: {
  reviewer: DbUserRow;
  requestId: string;
  decision: 'approved' | 'rejected';
}): { targetUserId: string; delta: number; status: 'approved' | 'rejected' } {
  const tx = db.transaction(() => {
    const reqRow = db
      .prepare('SELECT * FROM coin_adjustment_requests WHERE id = ?')
      .get(params.requestId) as Record<string, unknown> | undefined;
    if (!reqRow) throw new Error('Coin request not found.');
    if (reqRow.status !== 'pending') throw new Error('This request was already reviewed.');

    const now = new Date().toISOString();
    const lock = db
      .prepare("UPDATE coin_adjustment_requests SET status = ?, reviewed_by_name = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'")
      .run(params.decision, params.reviewer.display_name, now, params.requestId);
    if (lock.changes !== 1) throw new Error('Request already processed.');

    const targetId = String(reqRow.target_user_id);
    const delta = Number(reqRow.delta);

    if (params.decision === 'approved') {
      awardUserCoins(
        targetId,
        delta,
        `Authorized (${params.reviewer.display_name}): ${String(reqRow.reason)}`,
        undefined,
        {
          actorId: String(reqRow.requester_id),
          actorName: String(reqRow.requester_name),
          category: reqRow.request_type === 'package_sale' ? 'sales' : 'treasury',
        }
      );
      if (reqRow.request_type === 'package_sale') {
        db.prepare("UPDATE coin_sales SET status = 'completed', approved_by_name = ? WHERE id = ?").run(
          params.reviewer.display_name,
          params.requestId
        );
      }
    } else if (reqRow.request_type === 'package_sale') {
      db.prepare("UPDATE coin_sales SET status = 'rejected', approved_by_name = ? WHERE id = ?").run(
        params.reviewer.display_name,
        params.requestId
      );
    }

    logAdminAction(
      params.reviewer.id,
      params.reviewer.display_name,
      params.decision === 'approved' ? 'COIN_REQUEST_APPROVE' : 'COIN_REQUEST_REJECT',
      String(reqRow.target_display_name),
      `${delta >= 0 ? '+' : ''}${delta.toLocaleString()} coins (${String(reqRow.reason)})`
    );

    return { targetUserId: targetId, delta, status: params.decision };
  });

  return tx();
}

export function buildFinancialAndActivityReport(actor: DbUserRow) {
  const actorRole = normalizeRole(actor.role);
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const economy = db.prepare(`
    SELECT
      COALESCE(SUM(coins), 0) as circulatingCoins,
      COUNT(*) as totalUsers,
      SUM(CASE WHEN role IN ('manager', 'admin', 'coin_seller') THEN 1 ELSE 0 END) as totalStaff
    FROM users
    WHERE id NOT LIKE 'cpu_bot_%'
  `).get() as { circulatingCoins: number; totalUsers: number; totalStaff: number };

  const salesSummary =
    actorRole === 'coin_seller'
      ? (db.prepare(`
          SELECT
            COUNT(*) as totalSalesCount,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN coins_credited ELSE 0 END), 0) as totalCoinsSold,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN commission_coins ELSE 0 END), 0) as totalCommissions
          FROM coin_sales
          WHERE seller_id = ?
        `).get(actor.id) as { totalSalesCount: number; totalCoinsSold: number; totalCommissions: number })
      : (db.prepare(`
          SELECT
            COUNT(*) as totalSalesCount,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN coins_credited ELSE 0 END), 0) as totalCoinsSold,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN commission_coins ELSE 0 END), 0) as totalCommissions
          FROM coin_sales
        `).get() as { totalSalesCount: number; totalCoinsSold: number; totalCommissions: number });

  const gamesStats = db.prepare(`
    SELECT
      COUNT(*) as totalAutoBets,
      COALESCE(SUM(amount), 0) as totalWagered,
      COALESCE(SUM(payout), 0) as totalPaidOut
    FROM auto_game_bets
    WHERE user_id NOT LIKE 'cpu_bot_%'
  `).get() as { totalAutoBets: number; totalWagered: number; totalPaidOut: number };

  const gifts24h = db.prepare(`
    SELECT COUNT(*) as giftCount24h, COALESCE(SUM(coin_cost), 0) as giftVolume24h
    FROM gift_transactions
    WHERE created_at >= ?
  `).get(since24h) as { giftCount24h: number; giftVolume24h: number };

  const sellerBreakdown =
    actorRole === 'coin_seller'
      ? []
      : (db.prepare(`
          SELECT
            seller_id as sellerId,
            seller_name as sellerName,
            COUNT(*) as salesCount,
            COALESCE(SUM(coins_credited), 0) as coinsSold,
            COALESCE(SUM(commission_coins), 0) as commissionEarned
          FROM coin_sales
          WHERE status = 'completed'
          GROUP BY seller_id
          ORDER BY coinsSold DESC
          LIMIT 25
        `).all() as Array<{
          sellerId: string;
          sellerName: string;
          salesCount: number;
          coinsSold: number;
          commissionEarned: number;
        }>);

  return {
    economy,
    salesSummary,
    gamesStats,
    gifts24h,
    sellerBreakdown,
  };
}
