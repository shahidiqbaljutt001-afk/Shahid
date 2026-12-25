import { hashPassword, isOwnerUser, requireAuth } from '../auth.ts';
import { errorResponse, jsonResponse, matchPath, readJsonBody, type PagesEnv } from '../cfTypes.ts';
import {
  awardUserCoins,
  formatDbRoomSummary,
  getAppSetting,
  getCoinExchangeSettings,
  getCoinPolicySettings,
  getProgressionSettings,
  getUserById,
  getUserByUsernameOrEmail,
  hasPermission,
  listCustomFrames,
  logAdminAction,
  mapPublicUserAsync,
  mapUserProfileAsync,
  parseJsonStringArray,
  setAppSetting,
  type DbRoomRow,
} from '../dbHelpers.ts';
import { ALLOWED_IMAGE_EXTS, detectImageExt, putR2Buffer, readUploadBytes } from '../r2.ts';
import { sanitizeProgressionSettings } from '../../../src/shared/levels.ts';
import type { UserRole, VipTier } from '../../../src/shared/types.ts';

type AutoGameId = 'greedy' | 'dragon_tiger' | 'crazy_777' | 'dice' | 'spin_wheel';

function computeDeterministicAutoGame(gameId: AutoGameId) {
  const BETTING_MS = 20_000;
  const CYCLE_MS = 26_000;
  const now = Date.now();
  const roundNumber = Math.floor(now / CYCLE_MS);
  const roundStartedAt = roundNumber * CYCLE_MS;
  const elapsed = now - roundStartedAt;
  const phase: 'betting' | 'result' = elapsed < BETTING_MS ? 'betting' : 'result';
  const endsAt = phase === 'betting' ? roundStartedAt + BETTING_MS : roundStartedAt + CYCLE_MS;
  const seed = Math.abs(Math.sin(roundNumber * 12.9898 + gameId.length * 78.233) * 43758.5453) % 1;
  const fruitItems = ['🍎', '🍊', '🍇', '🍉', '🍋', '🍒', '💎', '👑'];
  const winningSide =
    gameId === 'greedy'
      ? Math.floor(seed * 8)
      : gameId === 'dragon_tiger'
        ? seed < 0.45 ? 0 : seed < 0.9 ? 1 : 2
        : gameId === 'crazy_777'
          ? Math.floor(seed * 5)
          : Math.floor(seed * 6);
  return {
    gameId,
    roundNumber,
    phase,
    phaseEndsAt: endsAt,
    serverNow: now,
    winningSide,
    resultSummary:
      gameId === 'greedy'
        ? `${fruitItems[winningSide]} Dish #${winningSide + 1}`
        : gameId === 'dragon_tiger'
          ? ['Dragon', 'Tiger', 'Tie'][winningSide] || 'Dragon'
          : `Winner #${winningSide + 1}`,
    history: [winningSide, (winningSide + 2) % 6, (winningSide + 4) % 6],
  };
}

export async function handleAdminAndGamesRoutes(
  request: Request,
  env: PagesEnv,
  pathname: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();

  // Control Panel Dashboard
  if (pathname === '/api/control/dashboard' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const actor = authRes.user;
    if (!['super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency'].includes(actor.role)) {
      return errorResponse('Staff role required.', 403);
    }

    const q = new URL(request.url).searchParams.get('q')?.trim().toLowerCase() || '';
    const totals = await env.DB.prepare(
      `SELECT COUNT(*) as totalUsers, COALESCE(SUM(coins), 0) as totalCoins, COALESCE(SUM(gifts_received_value), 0) as totalGiftsValue,
              SUM(CASE WHEN role = 'agency' THEN 1 ELSE 0 END) as totalAgencies,
              SUM(CASE WHEN role = 'bd' THEN 1 ELSE 0 END) as totalBds,
              SUM(CASE WHEN role IN ('admin', 'super_admin', 'manager', 'coin_seller') THEN 1 ELSE 0 END) as totalAdmins
       FROM users`
    ).first<Record<string, number>>();
    const roomsCnt = await env.DB.prepare('SELECT COUNT(*) as cnt FROM rooms').first<{ cnt: number }>();
    const usersRows = q
      ? await env.DB.prepare('SELECT * FROM users WHERE LOWER(username) LIKE ? OR LOWER(display_name) LIKE ? OR LOWER(email) LIKE ? ORDER BY created_at DESC LIMIT 120')
          .bind(`%${q}%`, `%${q}%`, `%${q}%`).all<Record<string, unknown>>()
      : await env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 120').all<Record<string, unknown>>();
    const users = await Promise.all((usersRows.results || []).map((r) => mapUserProfileAsync(env, r as never)));

    const roomRows = await env.DB.prepare('SELECT * FROM rooms ORDER BY created_at DESC LIMIT 80').all<DbRoomRow>();
    const rooms = await Promise.all((roomRows.results || []).map((r) => formatDbRoomSummary(env, r)));
    const auditLogs = await env.DB.prepare('SELECT * FROM role_audit_logs ORDER BY created_at DESC LIMIT 60').all();
    const ledger = await env.DB.prepare('SELECT * FROM coin_transactions ORDER BY created_at DESC LIMIT 60').all();
    const customRoles = await env.DB.prepare('SELECT * FROM custom_roles ORDER BY created_at DESC').all();
    const coinPackages = await env.DB.prepare('SELECT * FROM coin_packages ORDER BY created_at DESC').all();
    const coinSales = await env.DB.prepare('SELECT * FROM coin_sales ORDER BY created_at DESC LIMIT 60').all();
    const customFrames = await listCustomFrames(env, false);

    return jsonResponse({
      stats: { ...(totals || {}), totalRooms: Number(roomsCnt?.cnt || 0) },
      users,
      bdList: users.filter((u) => u.role === 'bd'),
      agencyList: users.filter((u) => u.role === 'agency'),
      hierarchyHosts: users.filter((u) => u.agencyId || u.bdId),
      agencyRoster: users.filter((u) => u.agencyId === actor.id),
      rooms,
      auditLogs: auditLogs.results || [],
      coinPolicy: await getCoinPolicySettings(env),
      myCoinQuota: { remainingDaily: 99_999_999, dailyLimit: 99_999_999, perTxMax: 99_999_999 },
      recentLedger: (ledger.results || []).map((l: Record<string, unknown>) => ({
        id: l.id,
        userId: l.user_id,
        amount: Number(l.amount || 0),
        reason: l.reason,
        balanceAfter: Number(l.balance_after || 0),
        category: l.category || 'treasury',
        createdAt: l.created_at,
      })),
      customRoles: customRoles.results || [],
      staffList: users.filter((u) => ['super_admin', 'manager', 'admin', 'coin_seller'].includes(u.role)),
      customFrames,
      privilegeGrants: [],
      coinPackages: (coinPackages.results || []).map((p: Record<string, unknown>) => ({
        id: p.id,
        name: p.name,
        coins: Number(p.coins || 0),
        bonusCoins: Number(p.bonus_coins || 0),
        priceLabel: p.price_label || '$0.99',
        commissionPct: Number(p.commission_pct || 10),
        requiresApproval: Boolean(p.requires_approval),
        enabled: Boolean(p.enabled ?? 1),
        createdAt: p.created_at,
      })),
      coinSales: coinSales.results || [],
      pendingRequests: [],
      reports: null,
    });
  }

  if (pathname === '/api/control/coin-policy' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const body = await readJsonBody<Record<string, unknown>>(request);
    const merged = { ...(await getCoinPolicySettings(env)), ...body };
    await setAppSetting(env, 'coin_policy_settings', JSON.stringify(merged));
    return jsonResponse({ coinPolicy: merged });
  }

  if (pathname === '/api/control/ledger' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare('SELECT * FROM coin_transactions ORDER BY created_at DESC LIMIT 120').all();
    return jsonResponse({ ledger: rows.results || [], quota: { remainingDaily: 99_999_999 }, stats24h: {} });
  }

  const roleParams = matchPath(pathname, '/api/control/users/:id/role');
  if (roleParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'manager' && authRes.user.role !== 'admin') {
      return errorResponse('Admin access required.', 403);
    }
    const body = await readJsonBody<{ role?: UserRole }>(request);
    if (!body.role) return errorResponse('Invalid role.', 400);
    await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, roleParams.id).run();
    const target = await getUserById(env, roleParams.id);
    if (!target) return errorResponse('User not found.', 404);
    await logAdminAction(env, authRes.user.id, authRes.user.display_name, 'ROLE_UPDATE', target.display_name, `Role -> ${body.role}`);
    return jsonResponse({ user: await mapPublicUserAsync(env, target) });
  }

  const vipParams = matchPath(pathname, '/api/control/users/:id/vip');
  if (vipParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'assign_approved_frames')) {
      return errorResponse('Permission denied.', 403);
    }
    const body = await readJsonBody<{ vipTier?: VipTier }>(request);
    await env.DB.prepare('UPDATE users SET vip_tier = ? WHERE id = ?').bind(body.vipTier || 'none', vipParams.id).run();
    const target = await getUserById(env, vipParams.id);
    if (!target) return errorResponse('User not found.', 404);
    return jsonResponse({ user: await mapPublicUserAsync(env, target) });
  }

  const coinsParams = matchPath(pathname, '/api/control/users/:id/coins');
  if (coinsParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'adjust_user_coins')) {
      return errorResponse('Permission denied.', 403);
    }
    const target = await getUserById(env, coinsParams.id);
    if (!target) return errorResponse('User not found.', 404);
    const body = await readJsonBody<{ delta?: number; setExactBalance?: number; reason?: string }>(request);
    const delta =
      typeof body.setExactBalance === 'number' && Number.isFinite(body.setExactBalance)
        ? Math.floor(body.setExactBalance) - Number(target.coins || 0)
        : Math.floor(Number(body.delta || 0));
    const updated = await awardUserCoins(env, target.id, delta, body.reason || 'Admin adjustment', {
      category: 'treasury',
      actorId: authRes.user.id,
      actorName: authRes.user.display_name,
    });
    return jsonResponse({ user: await mapPublicUserAsync(env, updated), actorCoins: authRes.user.coins });
  }

  if (pathname === '/api/control/coins/distribute' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'adjust_user_coins')) {
      return errorResponse('Permission denied.', 403);
    }
    const body = await readJsonBody<{ identifier?: string; delta?: number; setExactBalance?: number; reason?: string }>(request);
    const target = (await getUserByUsernameOrEmail(env, String(body.identifier || ''))) || (await getUserById(env, String(body.identifier || '')));
    if (!target) return errorResponse('Target user not found.', 404);
    const delta =
      typeof body.setExactBalance === 'number' && Number.isFinite(body.setExactBalance)
        ? Math.floor(body.setExactBalance) - Number(target.coins || 0)
        : Math.floor(Number(body.delta || 0));
    const updated = await awardUserCoins(env, target.id, delta, body.reason || 'Treasury Transfer', {
      category: 'treasury',
      actorId: authRes.user.id,
      actorName: authRes.user.display_name,
    });
    return jsonResponse({ user: await mapPublicUserAsync(env, updated), actorCoins: authRes.user.coins });
  }

  if (pathname === '/api/control/coins/distribute-all' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const body = await readJsonBody<{ delta?: number; reason?: string }>(request);
    const delta = Math.max(1, Math.floor(Number(body.delta || 0)));
    if (!Number.isFinite(delta) || delta <= 0) {
      return errorResponse('Enter a positive coin amount.', 400);
    }
    const allUsers = await env.DB.prepare('SELECT id, coins FROM users WHERE is_banned = 0').all<{ id: string; coins: number }>();
    const targets = allUsers.results || [];
    const now = new Date().toISOString();
    const reason = (body.reason || 'Owner Unlimited Broadcast Grant').slice(0, 120);
    for (const t of targets) {
      const nextCoins = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Number(t.coins || 0) + delta));
      await env.DB.prepare('UPDATE users SET coins = ? WHERE id = ?').bind(nextCoins, t.id).run();
      await env.DB.prepare(
        `INSERT INTO coin_transactions (id, user_id, amount, reason, actor_id, actor_name, category, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'treasury', ?)`
      )
        .bind(crypto.randomUUID(), t.id, nextCoins - Number(t.coins || 0), reason, authRes.user.id, authRes.user.display_name, now)
        .run();
    }
    const count = targets.length;
    return jsonResponse({ count, appliedDelta: delta, totalDistributed: delta * count, updatedUserIds: targets.map((u) => u.id) });
  }

  const banParams = matchPath(pathname, '/api/control/users/:id/ban');
  if (banParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'manage_users')) {
      return errorResponse('Permission denied.', 403);
    }
    const body = await readJsonBody<{ banned?: boolean }>(request);
    await env.DB.prepare('UPDATE users SET is_banned = ? WHERE id = ?').bind(body.banned ? 1 : 0, banParams.id).run();
    const target = await getUserById(env, banParams.id);
    return jsonResponse({ user: target ? await mapPublicUserAsync(env, target) : null });
  }

  if (pathname === '/api/control/bd/assign-agency' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ identifier?: string; bdId?: string; remove?: boolean }>(request);
    const target = await getUserByUsernameOrEmail(env, String(b.identifier || ''));
    if (!target) return errorResponse('User not found.', 404);
    await env.DB.prepare("UPDATE users SET bd_id = ?, role = CASE WHEN ? THEN role ELSE 'agency' END WHERE id = ?")
      .bind(b.remove ? null : (b.bdId || authRes.user.id), b.remove ? 1 : 0, target.id).run();
    return jsonResponse({ user: await mapPublicUserAsync(env, (await getUserById(env, target.id))!) });
  }

  if (pathname === '/api/control/agency/assign' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ identifier?: string; agencyId?: string; remove?: boolean }>(request);
    const target = await getUserByUsernameOrEmail(env, String(b.identifier || ''));
    if (!target) return errorResponse('User not found.', 404);
    await env.DB.prepare('UPDATE users SET agency_id = ? WHERE id = ?')
      .bind(b.remove ? null : (b.agencyId || authRes.user.id), target.id).run();
    return jsonResponse({ user: await mapPublicUserAsync(env, (await getUserById(env, target.id))!) });
  }

  // Frames Management (Uploads to R2 'royal-jutt-rooms')
  if (pathname === '/api/control/frames' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    return jsonResponse({ frames: await listCustomFrames(env, false) });
  }

  if (pathname === '/api/control/frames/upload' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'create_custom_frames')) {
      return errorResponse('Admin access required.', 403);
    }
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'frame.png');
    const ext = detectImageExt(filename, mimeType);
    if (!ext || bytes.length === 0) return errorResponse('Unsupported image file.', 400);
    const up = await putR2Buffer(env, 'rooms', 'frames', `frame${ext}`, bytes, ALLOWED_IMAGE_EXTS[ext] || 'image/png');
    return jsonResponse({ frameImageUrl: up.url }, 201);
  }

  if (pathname === '/api/control/frames' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'create_custom_frames')) {
      return errorResponse('Admin access required.', 403);
    }
    const b = await readJsonBody<Record<string, unknown>>(request);
    const id = `frame-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO custom_frames (id, name, description, category, membership_level, badge_label, primary_color, secondary_color, animation_style, frame_image_url, enabled, default_duration_days, approved_for_staff, price_coins, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, ?, ?)`
    )
      .bind(
        id,
        String(b.name || 'Royal Frame'),
        String(b.description || ''),
        String(b.category || 'frame'),
        String(b.membershipLevel || 'vip'),
        String(b.badgeLabel || b.badgeText || 'ROYAL'),
        String(b.primaryColor || b.accentHex || '#F3CF65'),
        String(b.secondaryColor || '#7C3AED'),
        String(b.animationStyle || 'shimmer'),
        b.frameImageUrl || null,
        Math.max(1, Math.floor(Number(b.defaultDurationDays || 30))),
        Math.max(0, Math.floor(Number(b.priceCoins ?? b.price ?? 0))),
        authRes.user.display_name,
        now,
        now
      )
      .run();
    return jsonResponse({ frame: (await listCustomFrames(env, false)).find((f) => f.id === id) }, 201);
  }

  const frameDel = matchPath(pathname, '/api/control/frames/:id');
  const framePatch = matchPath(pathname, '/api/control/frames/:id');
  if (framePatch && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'create_custom_frames')) return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    if (b.name !== undefined) await env.DB.prepare('UPDATE custom_frames SET name = ?, updated_at = ? WHERE id = ?').bind(String(b.name), new Date().toISOString(), framePatch.id).run();
    if (b.enabled !== undefined) await env.DB.prepare('UPDATE custom_frames SET enabled = ?, updated_at = ? WHERE id = ?').bind(b.enabled ? 1 : 0, new Date().toISOString(), framePatch.id).run();
    return jsonResponse({ frame: (await listCustomFrames(env, false)).find((f) => f.id === framePatch.id) });
  }
  if (frameDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    await env.DB.prepare('DELETE FROM custom_frames WHERE id = ?').bind(frameDel.id).run();
    return jsonResponse({ deleted: true, ok: true });
  }

  // Control Settings: Coin Exchange, Progression, Staff, Custom Roles, Reports
  if (pathname === '/api/control/coin-exchange' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare('SELECT * FROM coin_exchanges ORDER BY created_at DESC LIMIT 60').all<Record<string, unknown>>();
    const recentExchanges = rows.results || [];
    const totalSourceCoins = recentExchanges.reduce((s, r) => s + Number(r.source_amount ?? r.amount ?? 0), 0);
    const totalExchangeCoinsIssued = recentExchanges.reduce((s, r) => s + Number(r.received_amount ?? r.converted_units ?? 0), 0);
    return jsonResponse({
      settings: await getCoinExchangeSettings(env),
      stats: { totalExchanges: recentExchanges.length, totalSourceCoins, totalExchangeCoinsIssued },
      recentExchanges,
      exchanges: recentExchanges,
    });
  }
  if (
    (pathname === '/api/control/coin-exchange' && method === 'PUT') ||
    (pathname === '/api/control/coin-exchange/settings' && method === 'POST')
  ) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const body = await readJsonBody<Record<string, unknown>>(request);
    const merged = { ...(await getCoinExchangeSettings(env)), ...body };
    await setAppSetting(env, 'coin_exchange_settings', JSON.stringify(merged));
    return jsonResponse({ settings: merged });
  }

  if (pathname === '/api/control/progression-config' && method === 'GET') {
    return jsonResponse({ config: await getProgressionSettings(env) });
  }
  if (
    (pathname === '/api/control/progression-config' && (method === 'POST' || method === 'PUT')) ||
    (pathname === '/api/admin/progression/config' && (method === 'POST' || method === 'PUT'))
  ) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<{ config?: Record<string, unknown> } & Record<string, unknown>>(request);
    const clean = sanitizeProgressionSettings(b.config || b);
    await setAppSetting(env, 'progression_settings', JSON.stringify(clean));
    return jsonResponse({ config: clean });
  }

  if (pathname === '/api/control/staff' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<{ username?: string; displayName?: string; email?: string; password?: string; role?: UserRole; permissions?: string[] }>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, email, password_hash, avatar_url, bio, role, permissions_json, coins, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 500000, ?)`
    )
      .bind(id, String(b.username || 'staff').toLowerCase(), String(b.displayName || 'Staff Member'), String(b.email || `staff_${Date.now()}@royaljutt.app`), await hashPassword(String(b.password || 'RoyalStaff123!')), '/src/assets/images/royal_jutt_crest_1797175834249.jpg', b.role || 'admin', JSON.stringify(b.permissions || []), now)
      .run();
    return jsonResponse({ user: await mapPublicUserAsync(env, (await getUserById(env, id))!) }, 201);
  }

  const staffPatch = matchPath(pathname, '/api/control/staff/:id');
  if (staffPatch && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'manager') return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<{ role?: UserRole; permissions?: string[] }>(request);
    if (b.role) await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role, staffPatch.id).run();
    if (Array.isArray(b.permissions)) await env.DB.prepare('UPDATE users SET permissions_json = ? WHERE id = ?').bind(JSON.stringify(b.permissions), staffPatch.id).run();
    const target = await getUserById(env, staffPatch.id);
    return jsonResponse({ user: target ? await mapPublicUserAsync(env, target) : null });
  }

  if (pathname === '/api/control/custom-roles' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<{ name?: string; baseRole?: string; description?: string; permissions?: string[]; badgeColor?: string; colorHex?: string }>(request);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO custom_roles (id, name, base_role, badge_color, permissions_json, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, String(b.name || 'Custom Role'), String(b.baseRole || 'admin'), String(b.badgeColor || b.colorHex || '#7C3AED'), JSON.stringify(b.permissions || []), String(b.description || ''), new Date().toISOString())
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const crDel = matchPath(pathname, '/api/control/custom-roles/:id');
  if (crDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    await env.DB.prepare('DELETE FROM custom_roles WHERE id = ?').bind(crDel.id).run();
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/control/reports' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const reports = await env.DB.prepare('SELECT * FROM safety_reports ORDER BY created_at DESC LIMIT 80').all();
    return jsonResponse({ reports: reports.results || [] });
  }

  // Games & AutoGames
  if (pathname === '/api/games/config' && method === 'GET') {
    const raw = await getAppSetting(env, 'game_control_config');
    return jsonResponse({ config: raw ? JSON.parse(raw) : { enabled: true, winRatePercent: 55 } });
  }
  if (pathname === '/api/control/games' && method === 'GET') {
    const raw = await getAppSetting(env, 'game_control_config');
    return jsonResponse({ config: raw ? JSON.parse(raw) : { enabled: true, winRatePercent: 55 } });
  }
  if (pathname === '/api/control/games' && (method === 'POST' || method === 'PUT')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    await setAppSetting(env, 'game_control_config', JSON.stringify(b));
    return jsonResponse({ config: b });
  }

  if (pathname === '/api/games/wager' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ amount?: number; wager?: number; gameId?: string }>(request);
    const amt = Math.max(100, Math.floor(Number(b.wager || b.amount || 100)));
    const updated = await awardUserCoins(env, authRes.user.id, -amt, `Game wager (${b.gameId || 'game'})`, { category: 'games' });
    return jsonResponse({ coins: updated.coins, user: await mapUserProfileAsync(env, updated) });
  }

  if (pathname === '/api/games/complete' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ gameId?: string; won?: boolean; payout?: number; wager?: number; multiplier?: number; summary?: string }>(request);
    const payout = Math.max(0, Math.floor(Number(b.payout ?? (b.won && b.wager && b.multiplier ? b.wager * b.multiplier : 0))));
    let user = authRes.user;
    if (payout > 0) {
      user = await awardUserCoins(env, user.id, payout, b.summary || `Game win (${b.gameId || 'game'})`, { category: 'games' });
    }
    if (b.won) {
      await env.DB.prepare('UPDATE users SET wins = wins + 1, xp = xp + 25, game_xp = COALESCE(game_xp, 0) + 45 WHERE id = ?').bind(user.id).run();
    }
    return jsonResponse({ awarded: payout, coins: user.coins, user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!) });
  }

  if (pathname === '/api/games/royal-round/wager' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ amount?: number; gameId?: string; choice?: string }>(request);
    const amt = Math.floor(Number(b.amount || 0));
    if (amt < 100 || amt > 100_000_000) return errorResponse('Invalid wager amount.', 400);
    const updated = await awardUserCoins(env, authRes.user.id, -amt, `Wager (${b.gameId || 'royal'}: ${b.choice || 'bet'})`, { category: 'games' });
    return jsonResponse({ coins: updated.coins, user: await mapUserProfileAsync(env, updated) });
  }

  if (pathname === '/api/games/royal-round/settle' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ payout?: number; gameId?: string; summary?: string }>(request);
    const payout = Math.max(0, Math.floor(Number(b.payout || 0)));
    let user = authRes.user;
    if (payout > 0) {
      user = await awardUserCoins(env, user.id, payout, `${b.gameId || 'royal'}: ${b.summary || 'Round Won'}`, { category: 'games' });
      await env.DB.prepare('UPDATE users SET wins = wins + 1, game_xp = COALESCE(game_xp, 0) + 45, xp = xp + 25 WHERE id = ?').bind(user.id).run();
    }
    return jsonResponse({ coins: user.coins, user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!) });
  }

  if (pathname === '/api/games/leaderboard' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM users ORDER BY wins DESC, game_xp DESC LIMIT 20').all();
    return jsonResponse({ leaders: await Promise.all((rows.results || []).map((r) => mapPublicUserAsync(env, r as never))), recentMatches: [] });
  }

  if (pathname === '/api/games/rooms' && method === 'GET') {
    const rows = await env.DB.prepare("SELECT * FROM game_rooms WHERE status != 'finished' ORDER BY created_at DESC LIMIT 30").all();
    return jsonResponse({ rooms: rows.results || [] });
  }

  if (pathname === '/api/games/rooms' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ gameType?: string; entryFee?: number; title?: string }>(request);
    const id = crypto.randomUUID();
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    await env.DB.prepare(
      'INSERT INTO game_rooms (id, room_code, game_type, title, entry_fee, host_id, host_name, status, state_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, code, String(b.gameType || 'ludo'), String(b.title || 'Royal Table'), Math.max(0, Math.floor(Number(b.entryFee || 500))), authRes.user.id, authRes.user.display_name, 'waiting', '{}', new Date().toISOString())
      .run();
    return jsonResponse({ ok: true, id, roomCode: code }, 201);
  }

  // Deterministic Serverless AutoGames (Greedy, Dragon Tiger, Crazy 777, Dice, Spin Wheel)
  const autoHist = matchPath(pathname, '/api/autogames/:gameId/history');
  if (autoHist && method === 'GET') {
    return jsonResponse({ roundHistory: [], myHistory: [], allBetsHistory: [] });
  }

  const autoState = matchPath(pathname, '/api/autogames/:gameId/state') || matchPath(pathname, '/api/autogames/:gameId');
  if (autoState && method === 'GET') {
    const gid = autoState.gameId as AutoGameId;
    return jsonResponse({ state: computeDeterministicAutoGame(gid) });
  }

  const autoBet = matchPath(pathname, '/api/autogames/:gameId/bet');
  if (autoBet && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ sideIndex?: number; amount?: number }>(request);
    const amt = Math.max(100, Math.floor(Number(b.amount || 1000)));
    const st = computeDeterministicAutoGame(autoBet.gameId as AutoGameId);
    let user = await awardUserCoins(env, authRes.user.id, -amt, `AutoGame Bet (${autoBet.gameId})`, { category: 'games' });
    const won = Number(b.sideIndex ?? 0) === st.winningSide;
    const payout = won ? amt * 2 : 0;
    if (payout > 0) {
      user = await awardUserCoins(env, user.id, payout, `AutoGame Win (${autoBet.gameId})`, { category: 'games' });
    }
    return jsonResponse({ state: st, user: await mapUserProfileAsync(env, user), payout, won });
  }

  // Fruit Wheel & Jackpot Slot
  if (pathname === '/api/fruit-wheel/state' && method === 'GET') {
    return jsonResponse({ settings: { minBet: 1000, maxBet: 1_000_000 }, history: [], myHistory: [], lastBet: null, bigWinners: [] });
  }
  if ((pathname === '/api/fruit-wheel/play' || pathname === '/api/fruit-wheel/spin') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ totalStake?: number; bets?: Array<{ fruitIndex: number; amount: number }> | { watermelon?: number; seven?: number; plum?: number } }>(request);
    let stake = Math.max(100, Math.floor(Number(b.totalStake || 1000)));
    if (!Array.isArray(b.bets) && b.bets && typeof b.bets === 'object') {
      stake = Math.max(100, Number(b.bets.watermelon || 0) + Number(b.bets.seven || 0) + Number(b.bets.plum || 0));
    }
    let user = await awardUserCoins(env, authRes.user.id, -stake, 'Fruit Wheel Stake', { category: 'games' });
    const winIdx = Math.floor(Math.random() * 8);
    const matching = Array.isArray(b.bets) ? b.bets.find((x) => x.fruitIndex === winIdx) : null;
    const payout = matching ? Math.floor(matching.amount * 5) : (Math.random() < 0.35 ? Math.floor(stake * 2) : 0);
    if (payout > 0) user = await awardUserCoins(env, user.id, payout, 'Fruit Wheel Win!', { category: 'games' });
    return jsonResponse({ winningIndex: winIdx, payout, netDelta: payout - stake, user: await mapUserProfileAsync(env, user), history: [], myHistory: [] });
  }

  if (pathname === '/api/jackpot-slot/state' && method === 'GET') {
    return jsonResponse({ settings: { minBet: 1000, maxBet: 1_000_000 }, history: [], myHistory: [], todayWin: 0, nextRoundNumber: 1 });
  }
  if ((pathname === '/api/jackpot-slot/play' || pathname === '/api/jackpot-slot/spin') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ betAmount?: number }>(request);
    const stake = Math.max(100, Math.floor(Number(b.betAmount || 1000)));
    let user = await awardUserCoins(env, authRes.user.id, -stake, 'Jackpot Slot Spin', { category: 'games' });
    const reels = [Math.floor(Math.random() * 6), Math.floor(Math.random() * 6), Math.floor(Math.random() * 6)];
    const payout = reels[0] === reels[1] && reels[1] === reels[2] ? stake * 8 : reels[0] === reels[1] || reels[1] === reels[2] ? Math.floor(stake * 1.5) : 0;
    if (payout > 0) user = await awardUserCoins(env, user.id, payout, 'Jackpot Slot Win!', { category: 'games' });
    return jsonResponse({ reels, payout, netDelta: payout - stake, todayWin: payout, nextRoundNumber: 2, user: await mapUserProfileAsync(env, user), history: [], myHistory: [] });
  }

  if (pathname === '/api/games/play-store' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM play_store_games WHERE is_active = 1 ORDER BY created_at DESC').all();
    return jsonResponse({ games: rows.results || [] });
  }

  if (pathname === '/api/control/coin-packages' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO coin_packages (id, name, coins, bonus_coins, price_label, commission_pct, requires_approval, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
    )
      .bind(id, String(b.name || 'Package'), Number(b.coins || 10000), Number(b.bonusCoins || 0), String(b.priceLabel || '$0.99'), Number(b.commissionPct || 10), b.requiresApproval ? 1 : 0, now)
      .run();
    return jsonResponse({ package: { id, ...b, enabled: true, createdAt: now } }, 201);
  }

  if (pathname === '/api/control/coin-sales' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ buyerIdentifier?: string; packageId?: string; note?: string }>(request);
    const buyer = await getUserByUsernameOrEmail(env, String(b.buyerIdentifier || ''));
    const pkg = await env.DB.prepare('SELECT * FROM coin_packages WHERE id = ?').bind(String(b.packageId || '')).first<Record<string, unknown>>();
    if (!buyer || !pkg) return errorResponse('Buyer or package not found.', 404);
    const total = Number(pkg.coins || 0) + Number(pkg.bonus_coins || 0);
    const updated = await awardUserCoins(env, buyer.id, total, `Coin Sale: ${pkg.name}`, { category: 'treasury', actorId: authRes.user.id, actorName: authRes.user.display_name });
    return jsonResponse({ status: 'completed', sale: { id: crypto.randomUUID(), packageId: pkg.id }, buyerCoins: updated.coins }, 201);
  }

  const equipFrameParams = matchPath(pathname, '/api/control/users/:id/equip-frame');
  if (equipFrameParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const target = await getUserById(env, equipFrameParams.id);
    if (!target) return errorResponse('User not found.', 404);
    return jsonResponse({ user: await mapPublicUserAsync(env, target) });
  }

  if (pathname === '/api/control/privileges' && method === 'POST') {
    return jsonResponse({ grant: { id: crypto.randomUUID() } }, 201);
  }
  const privAction = matchPath(pathname, '/api/control/privileges/:id/action');
  if (privAction && method === 'POST') {
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/control/fruit-wheel' && method === 'GET') {
    return jsonResponse({ settings: { minBet: 1000, maxBet: 1_000_000 }, dailyReward: {}, stats: { totalSpins: 0, totalWagered: 0, totalPaidOut: 0 }, bets: [] });
  }
  if (pathname === '/api/control/fruit-wheel/settings' && method === 'PUT') {
    const b = await readJsonBody<Record<string, unknown>>(request);
    return jsonResponse({ settings: b });
  }
  if (pathname === '/api/control/jackpot-slot' && method === 'GET') {
    return jsonResponse({ settings: { minBet: 1000, maxBet: 1_000_000 }, dailyReward: {}, stats: { totalSpins: 0, totalWagered: 0, totalPaidOut: 0, jackpotHits: 0 }, rounds: [] });
  }
  if (pathname === '/api/control/jackpot-slot/settings' && method === 'PUT') {
    const b = await readJsonBody<Record<string, unknown>>(request);
    return jsonResponse({ settings: b });
  }
  if (pathname === '/api/control/daily-rewards' && method === 'PUT') {
    const b = await readJsonBody<Record<string, unknown>>(request);
    return jsonResponse({ dailyReward: b });
  }
  const resetDaily = matchPath(pathname, '/api/control/users/:id/reset-daily');
  if (resetDaily && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    await env.DB.prepare('UPDATE users SET last_daily_bonus_at = NULL WHERE id = ?').bind(resetDaily.id).run();
    return jsonResponse({ ok: true });
  }
  if (pathname === '/api/control/play-store' && method === 'GET') {
    const raw = await getAppSetting(env, 'play_store_config');
    return jsonResponse({ config: raw ? JSON.parse(raw) : { packageName: 'app.royaljutt', sha256Fingerprints: [], versionName: '1.0.0', versionCode: 1, supportEmail: '' } });
  }
  if (pathname === '/api/control/play-store' && method === 'PUT') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    await setAppSetting(env, 'play_store_config', JSON.stringify(b));
    return jsonResponse({ config: b });
  }

  return null;
}
